import { supabase, unwrap } from '../lib/supabase.js';
import { esc, toast } from '../lib/ui.js';
import { isManager } from '../state.js';
import { fetchAll } from '../lib/export.js';
import { usageByItem, mostUsed, unused, mostDamaged, utilizationByRoom, totals } from '../lib/stats.js';
import { emptyState } from '../components/emptyState.js';

const RANGES = [[30, 'Letzte 30 Tage'], [90, 'Letzte 90 Tage'], [365, 'Letztes Jahr']];
let days = 90;

const bar = (pct, label, sub = '') => `<div class="mb-2"><div class="flex justify-between gap-2 text-sm"><span class="min-w-0 truncate font-semibold">${label}</span><span class="shrink-0 text-xs text-slate-600">${sub}</span></div>
  <div class="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100" role="presentation"><div class="h-full rounded-full bg-brand-700" style="width:${Math.max(2, Math.min(100, pct))}%"></div></div></div>`;
const fmt = (n) => String(n).replace('.', ',');

export async function render(el) {
  if (!isManager()) { el.innerHTML = '<div class="card text-center text-slate-500">Nur für Raum-Manager und Administratoren.</div>'; return; }
  el.innerHTML = `<div class="mb-4 flex flex-wrap items-center gap-2"><h1 class="mr-auto text-2xl font-bold">Auswertung</h1>
      <label class="sr-only" for="rng">Zeitraum</label><select id="rng" class="input !w-auto">${RANGES.map(([d, l]) => `<option value="${d}" ${d === days ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div id="body"><p class="text-sm text-slate-500">Lade…</p></div>`;
  el.querySelector('#rng').onchange = (e) => { days = Number(e.target.value); load(el); };
  load(el);
}

async function load(el) {
  const box = el.querySelector('#body');
  try {
    const to = new Date(); const from = new Date(to.getTime() - days * 86400000);
    const [rentals, items] = await Promise.all([
      fetchAll(() => supabase.from('rentals').select('item_id, start_at, end_at, returned_at, status, damage_report').order('start_at', { ascending: false })),
      fetchAll(() => supabase.from('items').select('id, name, room_id, item_type, created_at').order('id')),
    ]);
    const usage = usageByItem(rentals, items, { from, to });
    if (!usage.length) { box.innerHTML = emptyState({ icon: '📊', title: 'Noch keine Daten', text: 'Sobald Artikel angelegt und ausgeliehen werden, erscheinen hier Auswertungen.' }); return; }
    const t = totals(usage, from, to);
    const top = mostUsed(usage, 10); const topMax = Math.max(1, ...top.map((u) => u.days));
    const idle = unused(usage, Math.max(days, 90)).slice(0, 15);
    const dmg = mostDamaged(usage, 10);
    const rooms = utilizationByRoom(usage, from, to);
    const kpi = (n, label) => `<div class="rounded-xl bg-slate-50 p-3 text-center"><div class="text-2xl font-black">${n}</div><div class="text-[13px] font-semibold text-slate-600">${label}</div></div>`;
    box.innerHTML = `
      <section class="card mb-3"><div class="grid grid-cols-2 gap-2 md:grid-cols-4">${kpi(t.loans, 'Ausleihen')}${kpi(fmt(t.avgDays) + ' Tage', 'Ø Leihdauer')}${kpi(fmt(t.utilization) + ' %', 'Auslastung gesamt')}${kpi(t.damages, 'Schäden gemeldet')}</div></section>
      <div class="grid items-start gap-3 md:grid-cols-2">
        <section class="card"><h2 class="mb-2 font-bold">🔥 Meistgenutzt</h2>${top.length ? top.map((u) => bar((u.days / topMax) * 100, esc(u.item.name), `${fmt(Math.round(u.days * 10) / 10)} Tage · ${u.loans}×`)).join('') : '<p class="text-sm text-slate-500">Im Zeitraum wurde nichts ausgeliehen.</p>'}</section>
        <section class="card"><h2 class="mb-2 font-bold">🏠 Auslastung je Raum</h2>${rooms.map((r) => bar(r.percent, esc(r.room), `${fmt(r.percent)} % · ${r.items} Artikel`)).join('')}<p class="mt-1 text-xs text-slate-500">Anteil der Tage, an denen die Artikel eines Raums ausgeliehen waren.</p></section>
        <section class="card"><h2 class="mb-1 font-bold">💤 Lange nicht genutzt</h2><p class="mb-2 text-xs text-slate-500">Seit mindestens ${Math.max(days, 90)} Tagen nicht ausgeliehen – Kandidaten zum Aussortieren oder Verleihen anzubieten.</p>
          ${idle.length ? idle.map((u) => `<div class="mb-1.5 flex justify-between gap-2 rounded-xl bg-slate-50 p-2 text-sm"><span class="min-w-0 truncate"><b>${esc(u.item.name)}</b> <span class="text-xs text-slate-500">${esc(u.item.room_id)}</span></span><span class="shrink-0 text-xs text-slate-500">${u.last ? 'zuletzt ' + u.last.toLocaleDateString('de-DE') : 'nie'}</span></div>`).join('') : '<p class="text-sm text-slate-500">Alles wird genutzt. 👍</p>'}</section>
        <section class="card"><h2 class="mb-2 font-bold">🛠 Oft defekt zurückgekommen</h2>
          ${dmg.length ? dmg.map((u) => `<div class="mb-1.5 flex justify-between gap-2 rounded-xl bg-slate-50 p-2 text-sm"><span class="min-w-0 truncate"><b>${esc(u.item.name)}</b> <span class="text-xs text-slate-500">${esc(u.item.room_id)}</span></span><span class="badge bg-red-100 text-red-800">${u.damages}×</span></div>`).join('') : '<p class="text-sm text-slate-500">Keine gemeldeten Schäden. 👍</p>'}</section>
      </div>`;
  } catch (e) { toast(e.message, 'error'); box.innerHTML = `<div class="card text-red-700">${esc(e.message)}</div>`; }
}
