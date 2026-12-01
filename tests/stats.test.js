import { describe, it, expect } from 'vitest';
import { effectiveEnd, daysInRange, usageByItem, mostUsed, unused, mostDamaged, utilizationByRoom, totals } from '../src/lib/stats.js';

const d = (s) => new Date(s);
const NOW = d('2026-06-30T12:00:00Z');
const FROM = d('2026-06-01T00:00:00Z'); const TO = d('2026-07-01T00:00:00Z');
const items = [
  { id: 'A', name: 'Kamera', room_id: 'Technik', item_type: 'standard', created_at: '2025-01-01T00:00:00Z' },
  { id: 'B', name: 'Zelt', room_id: 'Freizeit', item_type: 'standard', created_at: '2025-01-01T00:00:00Z' },
  { id: 'C', name: 'Papier', room_id: 'Büro', item_type: 'consumable', created_at: '2025-01-01T00:00:00Z' },
  { id: 'D', name: 'Neu', room_id: 'Technik', item_type: 'standard', created_at: '2026-06-20T00:00:00Z' },
];
const rental = (o) => ({ status: 'returned', ...o });

describe('Auswertung', () => {
  it('früh zurückgegeben zählt nur bis zur Rückgabe', () => {
    const r = rental({ item_id: 'A', start_at: '2026-06-10T00:00:00Z', end_at: '2026-06-20T00:00:00Z', returned_at: '2026-06-12T00:00:00Z' });
    expect(effectiveEnd(r, NOW)).toEqual(d('2026-06-12T00:00:00Z'));
    expect(daysInRange(r, FROM, TO, NOW)).toBe(2);
  });
  it('überfällig und nicht zurück: bis jetzt', () => {
    const r = { item_id: 'A', status: 'active', start_at: '2026-06-25T12:00:00Z', end_at: '2026-06-27T12:00:00Z', returned_at: null };
    expect(daysInRange(r, FROM, TO, NOW)).toBe(5);
  });
  it('wird an den Zeitraum gekürzt', () => {
    const r = rental({ item_id: 'A', start_at: '2026-05-28T00:00:00Z', end_at: '2026-06-03T00:00:00Z' });
    expect(daysInRange(r, FROM, TO, NOW)).toBe(2);
  });
  it('Verbrauchsmaterial und abgesagte Ausleihen zählen nicht', () => {
    const rs = [rental({ item_id: 'C', start_at: '2026-06-01T00:00:00Z', end_at: '2026-06-02T00:00:00Z' }), rental({ item_id: 'A', status: 'cancelled', start_at: '2026-06-01T00:00:00Z', end_at: '2026-06-09T00:00:00Z' })];
    const u = usageByItem(rs, items, { from: FROM, to: TO, now: NOW });
    expect(u.find((x) => x.item.id === 'C')).toBeUndefined();
    expect(u.find((x) => x.item.id === 'A').loans).toBe(0);
  });
  const rs = [
    rental({ item_id: 'A', start_at: '2026-06-01T00:00:00Z', end_at: '2026-06-11T00:00:00Z', damage_report: 'Linse' }),
    rental({ item_id: 'A', start_at: '2026-06-15T00:00:00Z', end_at: '2026-06-20T00:00:00Z' }),
    rental({ item_id: 'B', start_at: '2026-06-02T00:00:00Z', end_at: '2026-06-04T00:00:00Z' }),
  ];
  const usage = usageByItem(rs, items, { from: FROM, to: TO, now: NOW });
  it('Rangliste und Schäden', () => {
    expect(mostUsed(usage).map((u) => u.item.id)).toEqual(['A', 'B']);
    expect(usage.find((x) => x.item.id === 'A')).toMatchObject({ loans: 2, days: 15, damages: 1 });
    expect(mostDamaged(usage).map((u) => u.item.id)).toEqual(['A']);
  });
  it('„selten genutzt“ ignoriert neue Artikel', () => {
    const ids = unused(usage, 20, NOW).map((u) => u.item.id);
    expect(ids).toEqual(['B']);       // B zuletzt am 02.06. (>20 Tage); A am 15.06.; D ist zu neu
    expect(ids).not.toContain('D');
  });
  it('Auslastung je Raum und gesamt', () => {
    const rooms = utilizationByRoom(usage, FROM, TO);
    expect(rooms.find((r) => r.room === 'Technik')).toMatchObject({ items: 2, days: 15 });
    expect(rooms.find((r) => r.room === 'Technik').percent).toBe(25); // 15 / (2 × 30)
    const t = totals(usage, FROM, TO);
    expect(t).toMatchObject({ loans: 3, damages: 1, items: 3 });
    expect(t.avgDays).toBe(5.7);
  });
});
