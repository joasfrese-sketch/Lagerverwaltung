// @ts-check
// Darstellung von Protokolleinträgen (Protokoll-Seite und Verlauf eines Artikels).

export const ACTIONS = ['AUSLEIHE', 'RÜCKGABE', 'DEFEKT', 'STATUS', 'ENTNAHME', 'ANGELEGT', 'GEÄNDERT', 'GELÖSCHT', 'VERLÄNGERUNG', 'ANTRAG', 'PRÜFUNG', 'INVENTUR', 'PASSWORT', 'WIEDERHERGESTELLT', 'AUFGERÄUMT'];

/** @type {Record<string, string>} */
export const ACTION_ICON = { AUSLEIHE: '📤', RÜCKGABE: '📥', DEFEKT: '🛠', STATUS: '🔁', ENTNAHME: '📦', ANGELEGT: '➕', GEÄNDERT: '✏️', GELÖSCHT: '🗑', VERLÄNGERUNG: '⏱', ANTRAG: '🙋', PRÜFUNG: '🔧', INVENTUR: '📋', PASSWORT: '🔑', WIEDERHERGESTELLT: '♻️', AUFGERÄUMT: '🧹' };

/** @type {Record<string, string>} */
export const FIELD = { name: 'Bezeichnung', room_id: 'Raum', category: 'Kategorie', item_type: 'Typ', shelf: 'Regal', compartment: 'Fach', accessories: 'Zubehör', stock_quantity: 'Bestand', min_stock: 'Mindestbestand', required_permission: 'Berechtigung', inspection_interval_months: 'Prüfintervall (Monate)', photos: 'Fotos' };

/** @param {unknown} v */
export const val = (v) => (v == null || v === '' ? '–' : Array.isArray(v) ? v.join(', ') || '–' : String(v));

/** Lesbare Einzelheiten eines Protokolleintrags
 * @param {Record<string, any>} [d] @param {(id: string) => string} [nameOf] Name einer Person zur ID @param {(iso: string) => string} [fmt] Datumsformat */
export function logDetail(d = {}, nameOf = () => '?', fmt = (iso) => iso) {
  return [
    d.project && `Projekt: ${d.project}`, d.borrower && `Ausleiher: ${d.borrower}`, d.note && `Notiz: ${d.note}`, d.damage && `Schaden: ${d.damage}`,
    d.status && `Status: ${d.status}`, d.qty != null && `Menge: ${d.qty}${d.remaining != null ? ` (Rest ${d.remaining})` : ''}`, d.reason && `Grund: ${d.reason}`,
    d.returned_by && `abgegeben durch ${nameOf(d.returned_by)}`, d.new_end && `neues Ende ${fmt(d.new_end)}`, d.room && `Raum: ${d.room}`,
    d.result && `Ergebnis: ${d.result}`, d.next && `nächste Prüfung ${fmt(d.next).slice(0, 10)}`,
    d.expected != null && `Soll ${d.expected} · Ist ${d.found} · fehlt ${d.missing} · fremd ${d.unexpected}${d.marked ? ' · Fehlende gesperrt' : ''}`,
    d.deleted != null && `${d.deleted} Einträge gelöscht`,
    d.changes && Object.entries(d.changes).map(([k, c]) => `${FIELD[k] || k}: ${val(c.alt)} → ${val(c.neu)}`).join('; '),
  ].filter(Boolean).join(' · ');
}
