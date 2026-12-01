// Kleine Übergabestelle: andere Teile der App (Scanner, Suche) können dem Katalog sagen, welchen Raum er zeigen soll,
// ohne die ganze Katalogseite beim Start mitzuladen.
export const nav = { room: null, search: '', fresh: false };
export function openRoom(id, term = '') { nav.room = id; nav.search = term; nav.fresh = true; }
