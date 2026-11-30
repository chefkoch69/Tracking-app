import { describe, expect, it } from 'vitest';
import { MOOD_COLORS, faceOf, moodFromScore, moodScoreOf } from '../diary/mood';
import { SYMPTOM_LIBRARY } from '../diary/library';
import { FEATURES } from '../body/features';

describe('Stimmung 1–10', () => {
  it('rechnet 1–10 auf 1–5 um und alte 1–5-Einträge hoch', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(moodFromScore)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(moodScoreOf({ mood: 4 })).toBe(8);
    expect(moodScoreOf({ mood: 4, moodScore: 7 })).toBe(7);
    expect(moodScoreOf({})).toBeUndefined();
  });
  it('hat für jede Stufe eine eigene Farbe und ein Gesicht', () => {
    expect(new Set(Object.values(MOOD_COLORS)).size).toBe(10);
    expect(faceOf(1)).toBe('face1');
    expect(faceOf(10)).toBe('face5');
  });
});

describe('Beschwerden mit Körperstelle', () => {
  it('verweisen nur auf vorhandene Körper-Merkmale', () => {
    const ids = new Set(FEATURES.map((f) => f.id));
    for (const x of SYMPTOM_LIBRARY.filter((x) => x.body)) expect(ids.has(x.body!)).toBe(true);
    expect(SYMPTOM_LIBRARY.find((x) => x.label === 'Knieschmerz')?.body).toBe('schmerz');
    expect(SYMPTOM_LIBRARY.find((x) => x.label === 'Übelkeit')?.body).toBeUndefined();
  });
});
