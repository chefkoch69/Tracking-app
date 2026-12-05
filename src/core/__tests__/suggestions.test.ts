import { describe, expect, it } from 'vitest';
import { rankSuggestions, suggestionHistory, type SuggestionUse } from '../diary/suggestions';
import type { Entry } from '../model/types';

// K3 (D-039): Vorschläge zuerst nach Tageszeit (±3 Std), dann nach Häufigkeit. Nur synthetische Daten.
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const use = (text: string, d: number, h: number, m = 0): SuggestionUse => ({ text, at: at(d, h, m) });

const history: SuggestionUse[] = [
  // morgens
  use('Müsli', 1, 7, 30),
  use('Müsli', 2, 7, 45),
  use('Kaffee', 1, 8, 0),
  // mittags, aber am häufigsten
  use('Nudeln', 1, 12, 30),
  use('Nudeln', 2, 13, 0),
  use('Nudeln', 3, 12, 45),
  use('200 g Nudeln', 4, 12, 30),
  // abends
  use('Brot', 2, 19, 0),
  use('Tee', 3, 23, 30),
];

describe('rankSuggestions (K3)', () => {
  it('morgens zuerst, was es morgens gab – danach der Rest nach Häufigkeit', () => {
    expect(rankSuggestions(history, '08:00').map((s) => s.text)).toEqual(['Müsli', 'Kaffee', '200 g Nudeln', 'Tee', 'Brot']);
  });
  it('mittags zuerst Nudeln (zuletzt verwendeter Wortlaut mit Menge)', () => {
    const r = rankSuggestions(history, '12:00');
    expect(r[0]).toEqual({ key: 'nudeln', text: '200 g Nudeln', count: 4, near: 4 });
  });
  it('Fenster ±3 Std zählt über Mitternacht (Tee 23:30 um 01:00)', () => {
    expect(rankSuggestions(history, '01:00')[0].text).toBe('Tee');
  });
  it('genau 3 Std zählt noch, 3 Std 1 Min nicht', () => {
    expect(rankSuggestions([use('A', 1, 10, 0), use('B', 1, 22, 0), use('B', 2, 22, 0)], '13:00').map((s) => s.text)).toEqual(['A', 'B']);
    expect(rankSuggestions([use('A', 1, 9, 59), use('B', 1, 22, 0), use('B', 2, 22, 0)], '13:00').map((s) => s.text)).toEqual(['B', 'A']);
  });
  it('ohne Uhrzeit nur nach Häufigkeit, bei Gleichstand das zuletzt Verwendete zuerst', () => {
    expect(rankSuggestions(history).map((s) => s.text)).toEqual(['200 g Nudeln', 'Müsli', 'Tee', 'Brot', 'Kaffee']);
  });
  it('höchstens `max` Vorschläge; leere Liste bleibt leer', () => {
    expect(rankSuggestions(history, '08:00', { max: 2 })).toHaveLength(2);
    expect(rankSuggestions([], '08:00')).toEqual([]);
  });
  it('suggestionHistory: Listen-Text je Eintrag in einzelne Dinge', () => {
    const e = (id: string, ts: Date, v: string): Entry => ({ id, trackerId: 't', timestamp: ts.toISOString(), values: { f: v } });
    const h = suggestionHistory([e('1', at(1, 8), 'Brot, Kaffee'), e('2', at(1, 9), ''), { id: '3', trackerId: 't', timestamp: at(1, 10).toISOString(), values: { f: 3 } }], 'f');
    expect(h.map((x) => x.text)).toEqual(['Brot', 'Kaffee']);
  });
});
