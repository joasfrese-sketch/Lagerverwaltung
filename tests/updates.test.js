import { describe, it, expect } from 'vitest';
import { isNewVersion } from '../src/lib/updates.js';

describe('Update-Erkennung', () => {
  it('neue Version nur bei abweichender Kennung', () => {
    expect(isNewVersion('abc1234', 'def5678')).toBe(true);
    expect(isNewVersion('abc1234', 'abc1234')).toBe(false);
  });
  it('keine Meldung bei fehlender Antwort oder in der Entwicklung', () => {
    expect(isNewVersion('abc1234', null)).toBe(false);
    expect(isNewVersion('dev', 'def5678')).toBe(false);
  });
});
