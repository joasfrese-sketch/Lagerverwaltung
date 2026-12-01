import { supabase, unwrap } from '../lib/supabase.js';
import { esc, openModal, toast, fmtDateTime } from '../lib/ui.js';
import { state, isManager } from '../state.js';
import { rentModal } from './rentModals.js';
import { openRoom } from '../lib/roomNav.js';
import { getPref, setPref } from '../lib/prefs.js';

// Unterstützte Codes: ITEM:<id> | USER:<uuid> | ROOM:<id> | reine Artikel-ID | URL mit ?item=<id>
export async function openScanner(onCode, { continuous = false, title = '📷 Code scannen' } = {}) {
  let scanner = null; let last = ''; let lastAt = 0;
  const stop = async () => { try { if (scanner) { await scanner.stop(); scanner.clear(); } } catch { /* ignore */ } scanner = null; };
  const { el, close } = openModal(`
    <h3 class="mb-2 text-lg font-bold">${title}</h3>
    <div id="reader" class="overflow-hidden rounded-xl bg-slate-100"></div>
    <p id="scanHint" class="mt-2 text-xs text-slate-500">${continuous ? 'Mehrere Codes nacheinander scannen – das Fenster bleibt offen.' : 'Artikel-, Personen- oder Raum-QR vor die Kamera halten.'}</p>
    ${continuous ? '<div id="feed" class="mt-2 max-h-28 space-y-1 overflow-y-auto rounded-xl bg-slate-50 p-2 text-sm"></div>' : ''}
    ${continuous ? '' : `<label class="mt-3 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" id="serial" ${getPref('scan_serial') === '1' ? 'checked' : ''}> Danach weiter scannen</label>`}
    <form id="manual" class="mt-3 flex gap-2"><input name="code" class="input" placeholder="oder Code manuell eingeben" autocomplete="off"><button class="btn-primary">OK</button></form>
    <button data-close class="btn-ghost mt-3 w-full">${continuous ? 'Fertig' : 'Schließen'}</button>`, { onClose: stop });
  const feed = (msg) => {
    const box = el.querySelector('#feed'); if (!box || !msg) return;
    const row = document.createElement('div'); row.textContent = msg; box.prepend(row);
  };
  const handle = async (text) => {
    if (!continuous) { const serial = !!el.querySelector('#serial')?.checked; setPref('scan_serial', serial ? '1' : '0'); await stop(); close(); onCode(text, { serial }); return; }
    const now = Date.now();
    if (text === last && now - lastAt < 2500) return; // gleiche Etikette nicht doppelt lesen
    last = text; lastAt = now;
    try { feed(await onCode(text)); } catch (e) { feed('❌ ' + e.message); }
    if (navigator.vibrate) navigator.vibrate(60);
  };
  el.querySelector('#manual').onsubmit = (e) => { e.preventDefault(); const f = e.target; const v = new FormData(f).get('code').trim(); f.reset(); if (v) { last = ''; handle(v); } };
  try {
    const { Html5Qrcode } = await import('html5-qrcode');
    scanner = new Html5Qrcode('reader');
    await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (text) => handle(text), () => {});
  } catch {
    el.querySelector('#scanHint').textContent = 'Kamera nicht verfügbar oder nicht erlaubt – bitte Code manuell eingeben.';
  }
}

// opts.serial: nach erledigter Aktion die Kamera wieder öffnen (viele Artikel hintereinander zurückgeben/ausleihen)
export async function routeScan(raw, opts = {}) {
  const again = () => { window.dispatchEvent(new Event('hashchange')); if (opts.serial) setTimeout(() => openScanner(routeScan), 350); };
  let code = String(raw || '').trim();
  try { const u = new URL(code); if (u.searchParams.get('item')) code = 'ITEM:' + u.searchParams.get('item'); } catch { /* kein URL */ }
  try {
    if (code.startsWith('USER:')) {
      if (!isManager()) return toast('Personen-Codes können nur Lagerwarte/Admins verwenden.', 'error');
      location.hash = `#/terminal?user=${encodeURIComponent(code.slice(5))}`;
      window.dispatchEvent(new Event('hashchange'));
      return;
    }
    if (code.startsWith('ROOM:')) { openRoom(code.slice(5)); location.hash = '#/katalog'; window.dispatchEvent(new Event('hashchange')); return; }
    const id = code.startsWith('ITEM:') ? code.slice(5) : code;
    const item = unwrap(await supabase.from('items').select('*').eq('id', id).maybeSingle());
    if (!item) { toast(`Kein Artikel zu „${code}" gefunden.`, 'error'); return opts.serial ? setTimeout(() => openScanner(routeScan), 900) : undefined; }
    // Aktive Ausleihe, die ich sehen darf (eigene bzw. verantwortete Räume)
    const rentals = unwrap(await supabase.from('rentals').select('id, item_id, start_at, end_at, project, items(name, item_type, accessories)')
      .eq('item_id', id).eq('status', 'active').order('start_at'));
    const current = rentals.find((r) => new Date(r.start_at) <= new Date());
    if (current) { const { returnModal } = await import('../pages/me.js'); return returnModal(current, again); }
    if (item.item_type === 'consumable') { openRoom(item.room_id); location.hash = '#/katalog'; window.dispatchEvent(new Event('hashchange')); return toast('Verbrauchsmaterial: im Katalog „Entnehmen" wählen.'); }
    if (item.status !== 'active') { toast(`${item.name}: ${item.status === 'maintenance' ? 'Defekt / in Wartung' : 'in Inventur'}`, 'error'); return opts.serial ? setTimeout(() => openScanner(routeScan), 900) : undefined; }
    const busyRows = unwrap(await supabase.from('rental_calendar').select('end_at').eq('item_id', id).eq('status', 'active').lte('start_at', new Date().toISOString()));
    if (busyRows.length) { toast(`${item.name} ist ausgeliehen bis ${fmtDateTime(busyRows[0].end_at)}.`, 'error'); return opts.serial ? setTimeout(() => openScanner(routeScan), 900) : undefined; }
    rentModal(item, again);
  } catch (e) { toast(e.message, 'error'); }
}
