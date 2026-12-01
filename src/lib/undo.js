// @ts-check
/**
 * Führt `run` erst nach einer Wartezeit aus; bis dahin kann die Aktion abgebrochen werden („Rückgängig“).
 * Wird die Seite vorher geschlossen, passiert nichts – das ist der sichere Standard.
 * @param {() => Promise<unknown>|unknown} run
 * @param {{ ms?: number, timer?: typeof setTimeout, clear?: typeof clearTimeout }} [opts]
 * @returns {{ cancel: () => boolean, flush: () => Promise<void>, settled: Promise<{ status: 'done'|'cancelled'|'failed', error?: Error }> }}
 */
export function undoable(run, { ms = 8000, timer = setTimeout, clear = clearTimeout } = {}) {
  /** @type {'pending'|'running'|'done'|'cancelled'|'failed'} */
  let status = 'pending';
  /** @type {(v: { status: 'done'|'cancelled'|'failed', error?: Error }) => void} */
  let resolve = () => {};
  const settled = new Promise((r) => { resolve = r; });
  const exec = async () => {
    if (status !== 'pending') return;
    status = 'running';
    try { await run(); status = 'done'; resolve({ status: 'done' }); }
    catch (e) { status = 'failed'; resolve({ status: 'failed', error: /** @type {Error} */ (e) }); }
  };
  const id = timer(exec, ms);
  return {
    cancel() { if (status !== 'pending') return false; clear(id); status = 'cancelled'; resolve({ status: 'cancelled' }); return true; },
    async flush() { clear(id); await exec(); },
    settled,
  };
}
