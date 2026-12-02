import { describe, expect, it } from 'vitest';
import { LEVEL_COLORS, levelLooks } from '../fields/levelLook';

describe('E1: ein Skala-System', () => {
  it('Beschwerden 0 · ½ · 1 · 2 · 3: Punkte 0–4, keine = grün, stark = rot, Wörter vorgegeben', () => {
    const l = levelLooks([0, 0.5, 1, 2, 3].map((value) => ({ value, label: '' })), 'higher-worse');
    expect(l.map((x) => x.dots)).toEqual([0, 1, 2, 3, 4]);
    expect(l.map((x) => x.label)).toEqual(['keine', 'sehr leicht', 'leicht', 'mittel', 'stark']);
    expect(l[0].color).toBe(LEVEL_COLORS[4]);
    expect(l[4].color).toBe(LEVEL_COLORS[0]);
    expect(l.every((x) => x.face === undefined)).toBe(true);
  });

  it('Befinden mit 5 Stufen (Stimmung, Schlaf, Energie): Gesichter 1–5, gut (grün) links wie bei Beschwerden', () => {
    const l = levelLooks([1, 2, 3, 4, 5].map((value) => ({ value, label: `s${value}` })), 'higher-better');
    expect(l.map((x) => x.value)).toEqual([5, 4, 3, 2, 1]);
    expect(l.map((x) => x.face)).toEqual([5, 4, 3, 2, 1]);
    expect(l[0].color).toBe(LEVEL_COLORS[4]);
    expect(l[4].color).toBe(LEVEL_COLORS[0]);
    expect(l[2].label).toBe('s3');
  });

  it('Reihenfolge überall gleich: links grün (gut), rechts rot (schlecht)', () => {
    const mood = levelLooks([1, 2, 3, 4, 5].map((value) => ({ value, label: '' })), 'higher-better');
    const pain = levelLooks([0, 0.5, 1, 2, 3].map((value) => ({ value, label: '' })), 'higher-worse');
    expect(mood.map((x) => x.color)).toEqual(pain.map((x) => x.color));
  });

  it('eigene Wörter des Feldes gehen vor; die gespeicherten Werte bleiben unverändert', () => {
    const l = levelLooks([{ value: 3, label: 'schwer' }, { value: 0, label: '' }], 'higher-worse');
    expect(l.map((x) => x.value)).toEqual([0, 3]);
    expect(l[1].label).toBe('schwer');
  });

  it('neutral oder viele Stufen: Zahl statt Gesicht/Punkte', () => {
    const n = levelLooks([1, 2, 3].map((value) => ({ value, label: '' })), 'neutral');
    expect(n.map((x) => x.label)).toEqual(['1', '2', '3']);
    expect(n.every((x) => x.goodness === null && x.face === undefined && x.dots === undefined)).toBe(true);
    const many = levelLooks(Array.from({ length: 10 }, (_, i) => ({ value: i, label: '' })), 'higher-worse');
    expect(many.every((x) => x.dots === undefined)).toBe(true);
  });
});

import { MOOD_WORD } from '../diary/mood';
import { MOODS } from '../diary/feedback';
describe('E1: Stimmungswörter überall gleich', () => {
  it('Kartentext (1–10) nennt dasselbe Wort wie die Taste (1–5)', () => {
    for (const m of MOODS) expect(MOOD_WORD(m.value * 2)).toBe(m.label);
  });
});
