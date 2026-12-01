import { describe, it, expect } from 'vitest';
import { norm, editDistance, tokenScore, rankItems } from '../src/lib/search.js';

const items = [
  { id: 'T-CAM', name: 'Kamera Canon', room_id: 'Technik', category: 'Foto', shelf: 'A', compartment: '3', accessories: ['Akku', 'Ladekabel', 'Tasche'] },
  { id: 'T-DRILL', name: 'Bohrmaschine', room_id: 'Technik', category: 'Werkzeug', shelf: 'B', compartment: '1', accessories: ['Bohrersatz'] },
  { id: 'K-TOPF', name: 'Großer Topf', room_id: 'Küche', category: 'Geschirr', shelf: 'K1', compartment: null, accessories: [] },
  { id: 'K-PAPIER', name: 'Küchenrolle', room_id: 'Küche', category: 'Verbrauch', shelf: null, compartment: null, accessories: [] },
];
const ids = (term) => rankItems(items, term).map((i) => i.id);

describe('Suche', () => {
  it('normalisiert Umlaute und Sonderzeichen', () => {
    expect(norm('Küche & Größe')).toBe('kueche groesse');
    expect(norm('  Café  ')).toBe('cafe');
  });
  it('Edit-Abstand mit Vertauschungen', () => {
    expect(editDistance('kamera', 'kamear')).toBe(1);
    expect(editDistance('bohrmaschine', 'bormaschine')).toBe(1);
    expect(editDistance('abc', 'xyz', 1)).toBeGreaterThan(1);
  });
  it('findet exakt, am Wortanfang und mittendrin', () => {
    expect(ids('kamera')).toEqual(['T-CAM']);
    expect(ids('bohr')).toContain('T-DRILL');
    expect(ids('maschine')).toEqual(['T-DRILL']);
  });
  it('verzeiht Tippfehler (ab 4 Zeichen)', () => {
    expect(ids('kamear')).toEqual(['T-CAM']);
    expect(ids('bormaschine')).toEqual(['T-DRILL']);
    expect(ids('topff')).toEqual(['K-TOPF']);
  });
  it('findet über Zubehör, Regal und Raum', () => {
    expect(ids('ladekabel')).toEqual(['T-CAM']);
    expect(ids('akku')).toEqual(['T-CAM']);
    expect(ids('technik').sort()).toEqual(['T-CAM', 'T-DRILL']);
    expect(ids('k1')).toContain('K-TOPF');
  });
  it('Umlaute und ASCII sind gleichwertig', () => {
    expect(ids('kueche').sort()).toEqual(['K-PAPIER', 'K-TOPF']);
    expect(ids('küche').sort()).toEqual(['K-PAPIER', 'K-TOPF']);
    expect(ids('gross')).toEqual(['K-TOPF']);
  });
  it('mehrere Suchwörter müssen alle passen', () => {
    expect(ids('technik foto')).toEqual(['T-CAM']);
    expect(ids('technik geschirr')).toEqual([]);
  });
  it('Treffer im Namen stehen vor Treffern im Zubehör', () => {
    const list = [{ id: 'A', name: 'Tasche', accessories: [] }, { id: 'B', name: 'Kamera', accessories: ['Tasche'] }];
    expect(rankItems(list, 'tasche').map((i) => i.id)).toEqual(['A', 'B']);
  });
  it('zu kurze Wörter werden nicht unscharf gesucht', () => {
    expect(tokenScore('abc', 'abd')).toBe(0);
  });
  it('leere Suche ändert nichts', () => {
    expect(rankItems(items, '  ').length).toBe(4);
  });
});
