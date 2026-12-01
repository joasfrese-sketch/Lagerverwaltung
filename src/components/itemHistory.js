import { supabase, unwrap } from '../lib/supabase.js';
import { esc, openModal, fmtDateTime } from '../lib/ui.js';
import { ACTION_ICON, logDetail } from '../lib/logFormat.js';
import { emptyState } from './emptyState.js';

// Verlauf eines Artikels: wann wurde er angelegt, geändert, ausgeliehen, zurückgegeben, geprüft, als defekt gemeldet
export async function openItemHistory(item) {
  const { el } = openModal(`
    <div class="mb-1 flex items-center justify-between gap-2"><h3 class="min-w-0 truncate text-lg font-bold">🕘 Verlauf</h3><button data-close class="btn-ghost !py-1">Schließen</button></div>
    <p class="mb-3 text-sm text-slate-500">${esc(item.name)} · <span class="font-mono text-xs">${esc(item.id)}</span></p>
    <div id="sum" class="mb-3 grid grid-cols-3 gap-2 text-center"></div>
    <div id="tl" class="max-h-[55vh] space-y-1.5 overflow-y-auto"><p class="text-sm text-slate-500">Lade…</p></div>`, { wide: true });
  try {
    const [log, rentals] = await Promise.all([
      supabase.from('activity_log').select('id, action, details, created_at').eq('item_id', item.id).order('created_at', { ascending: false }).limit(200),
      supabase.from('rentals').select('id, status, damage_report').eq('item_id', item.id),
    ]);
    const rows = unwrap(log); const rs = unwrap(rentals);
    const loans = rs.filter((r) => r.status !== 'cancelled').length; const dmg = rs.filter((r) => r.damage_report).length;
    const cell = (n, l) => `<div class="rounded-xl bg-slate-50 p-2"><div class="text-xl font-black">${n}</div><div class="text-[13px] font-semibold text-slate-600">${l}</div></div>`;
    el.querySelector('#sum').innerHTML = cell(loans, 'Ausleihen') + cell(dmg, 'Schäden') + cell(rows.filter((l) => l.action === 'PRÜFUNG').length, 'Prüfungen');
    el.querySelector('#tl').innerHTML = rows.length ? rows.map((l) => `<div class="flex gap-3 rounded-xl bg-slate-50 p-2.5 text-sm"><span class="text-lg" aria-hidden="true">${ACTION_ICON[l.action] || '•'}</span>
        <span class="min-w-0 flex-1"><b>${esc(l.action)}</b><span class="ml-2 text-xs text-slate-500">${fmtDateTime(l.created_at)}</span>
        ${logDetail(l.details, () => '?', fmtDateTime) ? `<span class="block break-words text-xs text-slate-600">${esc(logDetail(l.details, () => '?', fmtDateTime))}</span>` : ''}</span></div>`).join('')
      : emptyState({ icon: '🕘', title: 'Noch kein Verlauf', text: 'Für diesen Artikel gibt es noch keine Einträge.' });
  } catch (e) { el.querySelector('#tl').innerHTML = `<p class="text-sm text-red-700">${esc(e.message)}</p>`; }
}
