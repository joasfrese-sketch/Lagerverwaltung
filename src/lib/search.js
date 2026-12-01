// @ts-check
// Suche mit Tippfehler-Toleranz: durchsucht Name, ID, Kategorie, Raum, Regal, Fach und Zubehör.

/** Kleinschreibung, ohne Akzente, ä→ae usw., damit „Küche“ auch bei „kueche“ und „kuche“ gefunden wird
 * @param {unknown} v */
export const norm = (v) => String(v ?? '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Edit-Abstand (Damerau-Levenshtein, begrenzt) – zwei Wörter, die sich nur durch Tippfehler unterscheiden
 * @param {string} a @param {string} b @param {number} max */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  /** @type {number[][]} */
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Wie gut passt ein Suchwort auf einen Text? 0 = gar nicht
 * @param {string} token @param {string} text */
export function tokenScore(token, text) {
  if (!text) return 0;
  const words = text.split(' ');
  if (words.includes(token)) return 100;
  if (words.some((w) => w.startsWith(token))) return 80;
  if (text.includes(token)) return 60;
  if (token.length >= 4) {
    const max = token.length >= 8 ? 2 : 1;
    // Tippfehler: gegen jedes Wort und gegen gleich lange Wortanfänge prüfen
    if (words.some((w) => editDistance(token, w, max) <= max || (w.length > token.length && editDistance(token, w.slice(0, token.length), max) <= max))) return 40;
  }
  return 0;
}

const FIELD_WEIGHT = { name: 1, id: 0.9, category: 0.6, room_id: 0.5, shelf: 0.5, compartment: 0.5, accessories: 0.55 };

/** @param {Record<string, any>} item */
const fieldsOf = (item) => ({
  name: norm(item.name), id: norm(item.id), category: norm(item.category), room_id: norm(item.room_id),
  shelf: norm(item.shelf), compartment: norm(item.compartment),
  accessories: norm(Array.isArray(item.accessories) ? item.accessories.join(' ') : item.accessories),
});

/** Punktzahl eines Artikels für die Suchanfrage; 0 = passt nicht. Jedes Suchwort muss irgendwo passen.
 * @param {Record<string, any>} item @param {string[]} tokens */
export function scoreItem(item, tokens) {
  const f = fieldsOf(item); let total = 0;
  for (const t of tokens) {
    let best = 0;
    for (const [k, text] of Object.entries(f)) best = Math.max(best, tokenScore(t, text) * FIELD_WEIGHT[/** @type {keyof typeof FIELD_WEIGHT} */ (k)]);
    if (!best) return 0;
    total += best;
  }
  return total;
}

/** Artikel nach Relevanz sortiert; ohne Suchwort bleibt die Reihenfolge unverändert
 * @template {Record<string, any>} T
 * @param {T[]} items @param {string} term @returns {T[]} */
export function rankItems(items, term) {
  const tokens = norm(term).split(' ').filter(Boolean);
  if (!tokens.length) return items;
  return items.map((it, i) => ({ it, i, s: scoreItem(it, tokens) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.it);
}
