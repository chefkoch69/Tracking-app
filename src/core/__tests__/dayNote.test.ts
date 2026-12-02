import { describe, expect, it } from 'vitest';
import { isEmptyDayNote } from '../model/dayNote';
import { emptyData } from '../model/storage';
import type { AppData, DayNote } from '../model/types';
import { reducer } from '../../state/store';

/** Synthetische Testdaten. */
const D = '2026-11-23';
const withDay = (note: DayNote): AppData => ({ ...emptyData(), days: { [D]: note } });
const update = (state: AppData, patch: DayNote) => reducer(state, { type: 'day/update', date: D, patch });

describe('isEmptyDayNote (V-04)', () => {
  it('leer: nichts, nur leere Werte', () => {
    expect(isEmptyDayNote(undefined)).toBe(true);
    expect(isEmptyDayNote({})).toBe(true);
    expect(isEmptyDayNote({ mood: undefined, note: '   ', moodNote: '', feelings: [], strength: {}, closed: false })).toBe(true);
    expect(isEmptyDayNote({ note: null } as unknown as DayNote)).toBe(true);
  });

  it('nicht leer: jede Zahl (auch 0), Text, Liste, Schalter, Objekt mit Inhalt', () => {
    expect(isEmptyDayNote({ sleepHours: 0 })).toBe(false);
    expect(isEmptyDayNote({ moodMidday: 3 })).toBe(false);
    expect(isEmptyDayNote({ note: 'x' })).toBe(false);
    expect(isEmptyDayNote({ feelings: ['ruhig'] })).toBe(false);
    expect(isEmptyDayNote({ closed: true })).toBe(false);
    expect(isEmptyDayNote({ strength: { Wetter: 1 } })).toBe(false);
  });

  it('unbekanntes Zusatzfeld zählt als Inhalt', () => {
    expect(isEmptyDayNote({ zukunft: 'x' } as unknown as DayNote)).toBe(false);
  });
});

describe('Reducer day/update (V-04)', () => {
  it('Stimmung leeren behält die Notiz', () => {
    const s = update(withDay({ mood: 3, note: 'Testnotiz' }), { mood: undefined });
    expect(s.days?.[D]).toEqual({ mood: undefined, note: 'Testnotiz' });
  });

  it('Energie leeren behält die Mittags-Stimmung (fehlte früher in der festen Liste)', () => {
    const s = update(withDay({ moodMidday: 4, energy: 2 }), { energy: undefined });
    expect(s.days?.[D]?.moodMidday).toBe(4);
  });

  it('ein ganz leerer Tag wird entfernt', () => {
    const s = update(withDay({ note: 'Testnotiz' }), { note: '  ' });
    expect(s.days).toEqual({});
  });

  it('ein unbekanntes Zusatzfeld behält den Tag', () => {
    const s = update(withDay({ note: 'x', zukunft: 1 } as unknown as DayNote), { note: '' });
    expect(s.days?.[D]).toMatchObject({ zukunft: 1 });
  });

  it('neuer Tag wird angelegt, andere Tage bleiben unberührt', () => {
    const s = update(withDay({ note: 'a' }), {});
    const s2 = reducer(s, { type: 'day/update', date: '2026-11-24', patch: { energy: 3 } });
    expect(s2.days).toEqual({ [D]: { note: 'a' }, '2026-11-24': { energy: 3 } });
  });
});
