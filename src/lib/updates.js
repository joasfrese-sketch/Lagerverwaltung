// Neue App-Version erkennen: Die Bereitstellung schreibt /version.json; weicht sie von der laufenden Version ab,
// erscheint ein Hinweis mit „Jetzt laden“. Geprüft wird beim Zurückkehren in die App und alle 15 Minuten.
const RUNNING = typeof __APP_VERSION__ === 'undefined' ? 'dev' : __APP_VERSION__;
let shown = false;

export const isNewVersion = (running, latest) => !!latest && running !== 'dev' && latest !== running;

async function latestVersion() {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return (await r.json()).version || null;
  } catch { return null; }
}

function showBanner() {
  if (shown) return; shown = true;
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.className = 'fixed inset-x-3 bottom-20 z-[95] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#0f172a] p-3 text-sm text-white shadow-2xl md:bottom-6';
  el.innerHTML = '<span class="min-w-0 flex-1"><b>Neue Version verfügbar</b><span class="block text-[13px] text-[#cbd5e1]">Lade neu, um Verbesserungen zu bekommen.</span></span><button type="button" id="updNow" class="btn-primary !py-1.5">Jetzt laden</button><button type="button" id="updLater" class="px-1 text-[#94a3b8]" aria-label="Später">✕</button>';
  document.body.appendChild(el);
  el.querySelector('#updNow').onclick = () => location.reload();
  el.querySelector('#updLater').onclick = () => { el.remove(); setTimeout(() => { shown = false; }, 30 * 60 * 1000); };
}

export async function checkForUpdate() {
  if (isNewVersion(RUNNING, await latestVersion())) showBanner();
}

export function watchForUpdates() {
  if (RUNNING === 'dev') return;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });
  setInterval(checkForUpdate, 15 * 60 * 1000);
  setTimeout(checkForUpdate, 20 * 1000);
}
