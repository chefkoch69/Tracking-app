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

import { momentMood, momentMoodPatch } from '../diary/mood';
describe('Stimmung Mittag und Abend getrennt (Rückmeldung 02.12.)', () => {
  it('Abend überschreibt den Mittag nicht mehr; Tageswert = Abend, sonst Mittag', () => {
    let day = { ...momentMoodPatch(undefined, 'midday', 4) };
    expect(day).toMatchObject({ moodMidday: 4, mood: 4, moodScore: 8 });
    day = { ...day, ...momentMoodPatch(day, 'evening', 2) };
    expect(day).toMatchObject({ moodMidday: 4, moodEvening: 2, mood: 2, moodScore: 4 });
    expect(momentMood(day, 'midday')).toBe(4);
    expect(momentMood(day, 'evening')).toBe(2);
    // Abend wieder leeren → Tageswert ist wieder der Mittag
    day = { ...day, ...momentMoodPatch(day, 'evening', 2) };
    expect(day).toMatchObject({ moodMidday: 4, moodEvening: undefined, mood: 4, moodScore: 8 });
  });
  it('ältere Tage ohne getrennte Angabe: Tageswert erscheint am Mittag und bleibt erhalten', () => {
    const old = { mood: 3, moodScore: 6 };
    expect(momentMood(old, 'midday')).toBe(3);
    expect(momentMood(old, 'evening')).toBeUndefined();
    expect(momentMoodPatch(old, 'evening', 5)).toMatchObject({ moodMidday: 3, moodEvening: 5, mood: 5 });
    expect(momentMoodPatch(old, 'midday', 3)).toMatchObject({ moodMidday: undefined, mood: undefined });
  });
});
