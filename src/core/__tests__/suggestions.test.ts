import { describe, expect, it } from 'vitest';
import { rankSuggestions, suggestionHistory, type SuggestionUse } from '../diary/suggestions';
import type { Entry } from '../model/types';
import { favorites } from '../diary/favorites';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';

// K3 (D-039): Vorschläge zuerst nach Tageszeit (±3 Std), dann nach Häufigkeit. Nur synthetische Daten.
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const usage = (text: string, d: number, h: number, m = 0): SuggestionUse => ({ text, at: at(d, h, m) });

const history: SuggestionUse[] = [
  // morgens
  usage('Müsli', 1, 7, 30),
  usage('Müsli', 2, 7, 45),
  usage('Kaffee', 1, 8, 0),
  // mittags, aber am häufigsten
  usage('Nudeln', 1, 12, 30),
  usage('Nudeln', 2, 13, 0),
  usage('Nudeln', 3, 12, 45),
  usage('200 g Nudeln', 4, 12, 30),
  // abends
  usage('Brot', 2, 19, 0),
  usage('Tee', 3, 23, 30),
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
    expect(rankSuggestions([usage('A', 1, 10, 0), usage('B', 1, 22, 0), usage('B', 2, 22, 0)], '13:00').map((s) => s.text)).toEqual(['A', 'B']);
    expect(rankSuggestions([usage('A', 1, 9, 59), usage('B', 1, 22, 0), usage('B', 2, 22, 0)], '13:00').map((s) => s.text)).toEqual(['B', 'A']);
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

describe('Ein-Tipp-Favoriten nach Tageszeit (K3, Review)', () => {
  const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
  const food = t.fields.find((f) => f.label === 'Was gegessen?')!.id;
  const med = t.fields.find((f) => f.label === 'Medikamente')!.id;
  const e = (id: string, d: number, h: number, m: number, values: Record<string, string>): Entry => ({ id, trackerId: t.id, timestamp: at(d, h, m).toISOString(), values });
  // synthetisch: morgens Haferbrei, Kaffee, Testomed (2 Tage), abends Brot, Pfefferminztee, Abendmittel (3 Tage)
  const es = [
    ...[2, 3].flatMap((d) => [e(`f${d}`, d, 7, 15, { [food]: 'Haferbrei' }), e(`k${d}`, d, 7, 30, { [food]: 'Kaffee' }), e(`m${d}`, d, 7, 15, { [med]: 'Testomed 5 mg' })]),
    ...[1, 2, 3].flatMap((d) => [e(`b${d}`, d, 19, 0, { [food]: 'Brot' }), e(`p${d}`, d, 21, 0, { [food]: 'Pfefferminztee' }), e(`a${d}`, d, 21, 30, { [med]: 'Abendmittel 10 mg' })]),
  ];
  const now = at(5, 7, 10);
  it('um 07:10 zuerst, was es morgens gab – auch bei den Medikamenten', () => {
    const fav = favorites(t, es, now, 50, '07:10');
    expect(fav.filter((f) => f.kind === 'med').map((f) => f.text)).toEqual(['Testomed 5 mg', 'Abendmittel 10 mg']);
    // gleich oft um diese Zeit: das zuletzt Verwendete zuerst (Kaffee 07:30 nach Haferbrei 07:15)
    expect(fav.filter((f) => f.kind !== 'med').map((f) => f.text).slice(0, 2)).toEqual(['Kaffee', 'Haferbrei']);
  });
  it('abends zuerst das Abendmittel', () => {
    expect(favorites(t, es, at(5, 21, 0), 50, '21:00').filter((f) => f.kind === 'med')[0].text).toBe('Abendmittel 10 mg');
  });
  it('ohne Uhrzeit (Nachtragen, noch nicht gewählt) wie bisher nach Häufigkeit', () => {
    expect(favorites(t, es, now, 50).filter((f) => f.kind === 'med')[0].text).toBe('Abendmittel 10 mg');
  });
  it('erst sortieren, dann kürzen: ein morgendliches Mittel fällt nicht aus der Liste', () => {
    expect(favorites(t, es, now, 3, '07:10').map((f) => f.text).sort()).toEqual(['Haferbrei', 'Kaffee', 'Testomed 5 mg']);
  });
});
