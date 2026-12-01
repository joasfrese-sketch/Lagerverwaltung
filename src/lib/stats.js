// @ts-check
// Auswertungen über Ausleihen (reine Funktionen, ohne Datenbank und Oberfläche).

const DAY = 86400000;

/** @typedef {{ item_id: string, start_at: string, end_at: string, returned_at?: string|null, status: string, damage_report?: string|null }} RentalRow */
/** @typedef {{ id: string, name: string, room_id: string, item_type: string, created_at?: string|null }} ItemRow */

/** Tatsächlich belegtes Ende: früher zurückgegeben = früheres Ende; überfällig und nicht zurück = bis jetzt
 * @param {RentalRow} r @param {Date} now */
export function effectiveEnd(r, now) {
  const end = new Date(r.end_at);
  if (r.returned_at) { const ret = new Date(r.returned_at); return ret < end ? ret : end; }
  if (r.status === 'active' && end < now) return now;
  return end;
}

/** Tage, die die Ausleihe in [from, to) belegt war
 * @param {RentalRow} r @param {Date} from @param {Date} to @param {Date} now */
export function daysInRange(r, from, to, now) {
  const s = Math.max(new Date(r.start_at).getTime(), from.getTime());
  const e = Math.min(effectiveEnd(r, now).getTime(), to.getTime());
  return e > s ? (e - s) / DAY : 0;
}

/** Nutzung je Artikel im Zeitraum (nur ausleihbare Artikel, keine Verbrauchsmaterialien)
 * @param {RentalRow[]} rentals @param {ItemRow[]} items @param {{ from: Date, to: Date, now?: Date }} range */
export function usageByItem(rentals, items, { from, to, now = new Date() }) {
  const byItem = new Map(items.filter((i) => i.item_type !== 'consumable').map((i) => [i.id, { item: i, loans: 0, days: 0, damages: 0, last: /** @type {Date|null} */ (null) }]));
  for (const r of rentals) {
    const u = byItem.get(r.item_id); if (!u) continue;
    if (r.status === 'cancelled') continue;
    const d = daysInRange(r, from, to, now);
    if (d > 0) { u.loans++; u.days += d; }
    if (r.damage_report) u.damages++;
    const start = new Date(r.start_at);
    if (!u.last || start > u.last) u.last = start;
  }
  return [...byItem.values()];
}

/** @param {ReturnType<typeof usageByItem>} usage @param {number} n */
export const mostUsed = (usage, n = 10) => usage.filter((u) => u.loans > 0).sort((a, b) => b.days - a.days || b.loans - a.loans).slice(0, n);

/** Artikel ohne Ausleihe seit `sinceDays` Tagen (neu angelegte Artikel zählen nicht, sie hatten noch keine Gelegenheit)
 * @param {ReturnType<typeof usageByItem>} usage @param {number} sinceDays @param {Date} [now] */
export function unused(usage, sinceDays, now = new Date()) {
  const limit = now.getTime() - sinceDays * DAY;
  return usage.filter((u) => (!u.last || u.last.getTime() < limit) && (!u.item.created_at || new Date(u.item.created_at).getTime() < limit))
    .sort((a, b) => (a.last?.getTime() ?? 0) - (b.last?.getTime() ?? 0));
}

/** Artikel mit gemeldeten Schäden, häufigste zuerst @param {ReturnType<typeof usageByItem>} usage @param {number} n */
export const mostDamaged = (usage, n = 10) => usage.filter((u) => u.damages > 0).sort((a, b) => b.damages - a.damages).slice(0, n);

/** Auslastung je Raum in Prozent: belegte Tage / (Anzahl Artikel × Tage im Zeitraum)
 * @param {ReturnType<typeof usageByItem>} usage @param {Date} from @param {Date} to */
export function utilizationByRoom(usage, from, to) {
  const span = Math.max((to.getTime() - from.getTime()) / DAY, 1);
  /** @type {Map<string, { room: string, items: number, days: number }>} */
  const rooms = new Map();
  for (const u of usage) {
    const r = rooms.get(u.item.room_id) ?? { room: u.item.room_id, items: 0, days: 0 };
    r.items++; r.days += u.days; rooms.set(u.item.room_id, r);
  }
  return [...rooms.values()].map((r) => ({ ...r, percent: r.items ? Math.min(100, Math.round((r.days / (r.items * span)) * 1000) / 10) : 0 })).sort((a, b) => b.percent - a.percent);
}

/** Kennzahlen insgesamt @param {ReturnType<typeof usageByItem>} usage @param {Date} from @param {Date} to */
export function totals(usage, from, to) {
  const span = Math.max((to.getTime() - from.getTime()) / DAY, 1);
  const loans = usage.reduce((a, u) => a + u.loans, 0);
  const days = usage.reduce((a, u) => a + u.days, 0);
  const damages = usage.reduce((a, u) => a + u.damages, 0);
  return { loans, avgDays: loans ? Math.round((days / loans) * 10) / 10 : 0, damages, utilization: usage.length ? Math.min(100, Math.round((days / (usage.length * span)) * 1000) / 10) : 0, items: usage.length };
}
