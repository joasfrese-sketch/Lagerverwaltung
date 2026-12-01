import { describe, it, expect, vi } from 'vitest';
import { undoable } from '../src/lib/undo.js';

describe('Rückgängig-Verzögerung', () => {
  it('führt die Aktion erst nach der Wartezeit aus', async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {});
    const u = undoable(run, { ms: 5000 });
    await vi.advanceTimersByTimeAsync(4999); expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2); expect(run).toHaveBeenCalledTimes(1);
    expect((await u.settled).status).toBe('done');
    vi.useRealTimers();
  });
  it('Abbrechen verhindert die Aktion für immer', async () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const u = undoable(run, { ms: 5000 });
    expect(u.cancel()).toBe(true);
    await vi.advanceTimersByTimeAsync(10000);
    expect(run).not.toHaveBeenCalled();
    expect((await u.settled).status).toBe('cancelled');
    expect(u.cancel()).toBe(false);
    vi.useRealTimers();
  });
  it('nach der Ausführung ist Abbrechen nicht mehr möglich', async () => {
    vi.useFakeTimers();
    const u = undoable(() => {}, { ms: 100 });
    await vi.advanceTimersByTimeAsync(200);
    expect(u.cancel()).toBe(false);
    vi.useRealTimers();
  });
  it('Fehler werden gemeldet, nicht verschluckt', async () => {
    vi.useFakeTimers();
    const u = undoable(() => { throw new Error('Datenbank nicht erreichbar'); }, { ms: 100 });
    await vi.advanceTimersByTimeAsync(200);
    const r = await u.settled;
    expect(r.status).toBe('failed'); expect(r.error.message).toMatch(/Datenbank/);
    vi.useRealTimers();
  });
  it('flush führt sofort aus (z. B. beim Verlassen der Seite)', async () => {
    const run = vi.fn(async () => {});
    const u = undoable(run, { ms: 60000 });
    await u.flush(); await u.flush();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
