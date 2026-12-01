import { makeDialog } from './a11y.js';
import { undoable } from './undo.js';

// Alle dynamischen Texte MÜSSEN durch esc() laufen (Schutz vor XSS).
export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const fmtDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–';

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('de-DE') : '–');

// Wert für <input type="datetime-local"> in lokaler Zeit
export function toLocalInput(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function toast(message, type = 'info') {
  const colors = { info: 'bg-[#1e293b]', success: 'bg-brand-700', error: 'bg-red-600' };
  const el = document.createElement('div');
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.className = `fixed left-1/2 top-4 z-[100] -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg ${colors[type] || colors.info}`;
  el.textContent = message;
  document.body.appendChild(el);
  // Fehler bleiben länger stehen, damit man sie in Ruhe lesen kann
  setTimeout(() => el.remove(), type === 'error' ? 8000 : 3500);
}

// Hinweis mit „Rückgängig“-Knopf. onExpire wird gerufen, wenn die Zeit abläuft, ohne dass jemand zurückgenommen hat.
export function toastUndo(message, { onUndo, onExpire = null, seconds = 8 } = {}) {
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.className = 'fixed bottom-24 left-1/2 z-[100] flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl bg-[#0f172a] px-4 py-3 text-sm font-semibold text-white shadow-2xl md:bottom-6';
  el.innerHTML = '<span class="min-w-0 flex-1" data-msg></span><button type="button" class="rounded-lg bg-white/15 px-3 py-1.5 font-bold hover:bg-white/25">Rückgängig</button>';
  el.querySelector('[data-msg]').textContent = message;
  document.body.appendChild(el);
  let finished = false;
  const t = setTimeout(() => { if (finished) return; finished = true; el.remove(); onExpire?.(); }, seconds * 1000);
  el.querySelector('button').onclick = async () => { if (finished) return; finished = true; clearTimeout(t); el.remove(); await onUndo?.(); };
  return { dismiss: () => { finished = true; clearTimeout(t); el.remove(); } };
}

/** Aktion mit Rückgängig-Frist: `run` läuft erst nach `seconds`, außer es wird zurückgenommen.
 * onSettled('done'|'cancelled'|'failed', error) meldet das Ergebnis. */
export function runUndoable(message, run, { seconds = 8, onSettled = () => {} } = {}) {
  const u = undoable(run, { ms: seconds * 1000 });
  toastUndo(message, { seconds, onUndo: () => u.cancel() });
  u.settled.then((r) => { if (r.status === 'failed') toast(r.error?.message || 'Fehlgeschlagen', 'error'); onSettled(r.status, r.error); });
  return u;
}

// Einfaches Modal. Gibt { el, close } zurück; Inhalt als HTML-String.
export function openModal(html, { wide = false, onClose = null } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4';
  wrap.innerHTML = `<div class="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}">${html}</div>`;
  let release = () => {};
  const close = () => { if (!wrap.isConnected) return; wrap.remove(); release(); if (onClose) onClose(); };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  document.body.appendChild(wrap);
  release = makeDialog(wrap, wrap.firstElementChild, close);
  return { el: wrap, close };
}

// offlineOk: reine Leseaktionen, die auch aus dem Zwischenspeicher funktionieren
export async function busy(btn, fn, { offlineOk = false } = {}) {
  if (!offlineOk && typeof navigator !== 'undefined' && navigator.onLine === false) { toast('Offline – diese Aktion ist erst wieder mit Verbindung möglich.', 'error'); return undefined; }
  if (btn) btn.disabled = true;
  try { return await fn(); }
  catch (e) { toast(e.message, 'error'); }
  finally { if (btn) btn.disabled = false; }
}
