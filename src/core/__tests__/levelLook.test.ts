import { describe, expect, it } from 'vitest';
import { LEVEL_COLORS, levelLooks } from '../fields/levelLook';

describe('E1: ein Skala-System (D-035: gut links)', () => {
  it('Beschwerden 0 · ½ · 1 · 2 · 3: Punkte 0–4, keine (grün) links, stark (rot) rechts, Wörter vorgegeben', () => {
    const l = levelLooks([0, 0.5, 1, 2, 3].map((value) => ({ value, label: '' })), 'higher-worse');
    expect(l.map((x) => x.value)).toEqual([0, 0.5, 1, 2, 3]);
    expect(l.map((x) => x.dots)).toEqual([0, 1, 2, 3, 4]);
    expect(l.map((x) => x.label)).toEqual(['keine', 'sehr leicht', 'leicht', 'mittel', 'stark']);
    expect(l[0].color).toBe(LEVEL_COLORS[4]);
    expect(l[4].color).toBe(LEVEL_COLORS[0]);
    expect(l.every((x) => x.face === undefined)).toBe(true);
  });

  it('Befinden mit 5 Stufen (Stimmung, Schlaf, Energie): sehr gut (grün, Gesicht 5) links, sehr schlecht (rot, Gesicht 1) rechts', () => {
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
    expect(mood[0].color).toBe(LEVEL_COLORS[4]);
    for (const row of [mood, pain]) expect(row.map((x) => x.goodness)).toEqual([...row.map((x) => x.goodness)].sort((a, b) => b! - a!));
  });

  it('Energie (leer … voll) und Schlafqualität (0–3) laufen ebenfalls gut → schlecht', () => {
    const energy = levelLooks(['leer', 'wenig', 'mittel', 'gut', 'voll'].map((label, i) => ({ value: i + 1, label })), 'higher-better');
    expect(energy.map((x) => x.label)).toEqual(['voll', 'gut', 'mittel', 'wenig', 'leer']);
    const sleep = levelLooks(['schlecht', 'mäßig', 'gut', 'sehr gut'].map((label, value) => ({ value, label })), 'higher-better');
    expect(sleep.map((x) => x.label)).toEqual(['sehr gut', 'gut', 'mäßig', 'schlecht']);
    expect(sleep[0].goodness).toBe(1);
  });

  it('neutrale Skalen haben keine Richtung und bleiben aufsteigend', () => {
    const n = levelLooks([0, 1, 2, 3, 4].map((value) => ({ value, label: '' })), 'neutral');
    expect(n.map((x) => x.value)).toEqual([0, 1, 2, 3, 4]);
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

import { scaleWord } from '../fields/scaleWord';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
describe('D-035: nur die Anzeige dreht sich – gespeicherte Werte und ihre Wörter bleiben gleich', () => {
  const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
  // So stand es vor D-035 auf den Tasten (Wert → Wort); dieselben gespeicherten Werte müssen dasselbe Wort ergeben.
  const BEFORE: Record<string, [number, string][]> = {
    Bauchschmerz: [[0, 'keine'], [0.5, 'sehr leicht'], [1, 'leicht'], [2, 'mittel'], [3, 'stark']],
    Schlafqualität: [[1, 'sehr schlecht'], [2, 'schlecht'], [3, 'okay'], [4, 'gut'], [5, 'sehr gut']],
  };
  it('scaleWord(Wert) ist vor und nach dem Umdrehen gleich', () => {
    for (const [label, pairs] of Object.entries(BEFORE)) {
      const f = t.fields.find((x) => x.label === label)!;
      for (const [v, w] of pairs) expect(scaleWord(f, v)).toBe(w);
    }
  });
  it('jede Taste trägt ihren gespeicherten Wert – die Menge der Werte ist unverändert', () => {
    for (const f of t.fields.filter((x) => x.type === 'scale')) {
      const levels = (f.config.levels ?? []).map((l) => l.value);
      if (!levels.length) continue;
      const shown = levelLooks(f.config.levels!, f.config.polarity ?? 'higher-worse').map((l) => l.value);
      expect([...shown].sort((a, b) => a - b)).toEqual([...levels].sort((a, b) => a - b));
    }
  });
});
