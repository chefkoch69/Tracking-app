import { describe, expect, it } from 'vitest';
import type { Entry } from '../model/types';
import { cleanDetail, detailParts, diaryDayEnd, lastOnset, lastSymptomOnset, observationDetails, onsetDays, onsetFrom, onsetText } from '../body/anamnesis';

const ref = new Date(2026, 11, 1, 14, 20); // 1.12.2026, 14:20

describe('B2: Beginn einer Beschwerde', () => {
  it('„gerade eben“ speichert Datum und Uhrzeit', () => {
    expect(onsetFrom('now', ref)).toEqual({ date: '2026-12-01', time: '14:20' });
  });
  it('heute/gestern mit optionaler Uhrzeit, ungültige Uhrzeit fällt weg', () => {
    expect(onsetFrom('today', ref, { time: '07:30', mode: 'sudden' })).toEqual({ date: '2026-12-01', time: '07:30', mode: 'sudden' });
    expect(onsetFrom('yesterday', ref, { time: '25:00' })).toEqual({ date: '2026-11-30' });
  });
  it('eigenes Datum, ungefähr nur dort; Zukunft wird abgelehnt', () => {
    expect(onsetFrom('date', ref, { date: '2026-10-03', approx: true })).toEqual({ date: '2026-10-03', approx: true });
    expect(onsetFrom('today', ref, { approx: true })).toEqual({ date: '2026-12-01' });
    expect(onsetFrom('date', ref, { date: '2026-12-05' })).toBeUndefined();
    expect(onsetFrom('date', ref, {})).toBeUndefined();
  });
  it('Text: heute, gestern, Tage, Wochen, Monate, Jahre', () => {
    expect(onsetText({ date: '2026-12-01', time: '14:20' }, ref)).toBe('seit heute 14:20');
    expect(onsetText({ date: '2026-11-30', mode: 'gradual' }, ref)).toBe('seit gestern, allmählich');
    expect(onsetText({ date: '2026-11-27' }, ref)).toBe('seit 27.11. (4 Tage)');
    expect(onsetText({ date: '2026-10-03', approx: true }, ref)).toBe('seit ca. 3.10. (8 Wochen)');
    expect(onsetText({ date: '2026-03-01' }, ref)).toBe('seit 1.3. (9 Monate)');
    expect(onsetText({ date: '2023-06-01' }, ref)).toBe('seit 1.6.2023 (3 Jahre)');
    expect(onsetDays({ date: '2026-11-27' }, ref)).toBe(4);
  });
  it('übernimmt den Beginn der letzten Angabe zur selben Stelle', () => {
    const obs = [
      { region: 'nacken', feature: 'schmerz', timestamp: new Date(2026, 10, 28).toISOString(), onset: { date: '2026-11-27' } },
      { region: 'nacken', feature: 'schmerz', timestamp: new Date(2026, 10, 30).toISOString(), onset: { date: '2026-11-29', mode: 'sudden' as const } },
      { region: 'knie-r', feature: 'schmerz', timestamp: new Date(2026, 10, 30).toISOString(), onset: { date: '2026-11-01' } },
    ];
    expect(lastOnset(obs, 'nacken', 'schmerz', ref)).toEqual({ date: '2026-11-29', mode: 'sudden' });
    expect(lastOnset(obs, 'nacken', 'kaelte', ref)).toBeUndefined();
    expect(lastOnset(obs, 'nacken', 'schmerz', new Date(2027, 2, 1))).toBeUndefined();
  });
});

describe('B2: Beschreibung in fester Reihenfolge', () => {
  it('Charakter, Beginn, Anlass, Verlauf, Tageszeit, verstärkt/lindert, Ausstrahlung, dazu, Notiz', () => {
    expect(
      observationDetails(
        {
          region: 'nacken',
          feature: 'schmerz',
          quality: ['ziehend'],
          onset: { date: '2026-11-29', mode: 'sudden' },
          context: ['nach dem Aufwachen'],
          pattern: 'episodes',
          episode: 'minutes',
          daytime: ['morgens'],
          worse: ['Bewegung'],
          better: ['Wärme'],
          radiates: ['schulter-r'],
          with: ['müde'],
          note: 'beim Drehen',
        },
        ref,
      ),
    ).toEqual(['ziehend', 'seit 29.11. (2 Tage), plötzlich', 'nach dem Aufwachen', 'kommt und geht (je Minuten)', 'morgens', 'schlimmer bei Bewegung', 'besser durch Wärme', 'strahlt aus in Schulter rechts', 'dazu: müde', '„beim Drehen“']);
  });
  it('„nichts hilft“ allein', () => {
    expect(observationDetails({ region: 'kopf', feature: 'schmerz', better: ['nichts hilft'] }, ref)).toEqual(['nichts hilft']);
  });
  it('„Wo im Bauch?“: gewählte Felder stehen vorne (Durchsicht 02.12.)', () => {
    expect(observationDetails({ region: 'oberbauch', feature: 'schmerz', zones: ['1', '2'], quality: ['krampfartig'] }, ref)).toEqual(['Oberbauch Mitte, Oberbauch rechts', 'krampfartig']);
    expect(observationDetails({ region: 'unterbauch', feature: 'schmerz', zones: ['6', '9'] }, ref)).toEqual(['Nabelregion, 9']);
  });
  it('alte Einträge ohne neue Angaben bleiben gleich lesbar', () => {
    expect(observationDetails({ region: 'kopf', feature: 'schmerz', context: ['schon länger'] }, ref)).toEqual(['schon länger']);
  });
});

describe('B3: jede Beschwerde genau (ohne Körperstelle)', () => {
  it('Teile wie bei Körperstellen, leere Angaben werden nicht gespeichert', () => {
    expect(detailParts({ onset: { date: '2026-11-29', mode: 'gradual' }, pattern: 'episodes', episode: 'hours', worse: ['Essen'], with: ['müde'] }, ref)).toEqual(['seit 29.11. (2 Tage), allmählich', 'kommt und geht (je Stunden)', 'schlimmer bei Essen', 'dazu: müde']);
    expect(detailParts(undefined, ref)).toEqual([]);
    expect(cleanDetail({ worse: [], better: [] })).toBeUndefined();
    expect(cleanDetail({ pattern: 'constant', episode: 'hours', daytime: [] })).toEqual({ pattern: 'constant' });
  });
  it('„wie zuletzt“: Beginn nur, solange die Beschwerde anhält', () => {
    const e = (id: string, day: number, v: number | undefined, onset?: { date: string }): Entry => ({ id, trackerId: 't', timestamp: new Date(2026, 10, day, 12).toISOString(), values: v === undefined ? {} : { kopf: v }, ...(onset ? { symptomDetails: { kopf: { onset } } } : {}) });
    const entries = [e('a', 20, 2, { date: '2026-11-19' }), e('b', 28, 2, { date: '2026-11-27' }), e('c', 30, 1)];
    expect(lastSymptomOnset(entries, 'kopf', ref)).toEqual({ date: '2026-11-27' });
    expect(lastSymptomOnset(entries, 'bauch', ref)).toBeUndefined();
    // danach „keine“ eingetragen → vorbei
    expect(lastSymptomOnset([...entries, e('d', 30, 0)], 'kopf', ref)).toBeUndefined();
    // seit mehr als 3 Tagen nicht mehr eingetragen → neue Episode
    expect(lastSymptomOnset([e('a', 20, 2, { date: '2026-11-19' })], 'kopf', ref)).toBeUndefined();
    expect(lastSymptomOnset(entries, 'kopf', new Date(2027, 1, 15))).toBeUndefined();
  });
});

describe('Tagebuch-Tag (bis 4 Uhr zählt der Vortag)', () => {
  const night = new Date(2026, 11, 2, 1, 30); // 2.12. 01:30 → Tagebuch-Tag 1.12.
  it('„heute“ und „gestern“ meinen den Tagebuch-Tag; „gerade eben“ das echte Datum', () => {
    expect(onsetFrom('today', night)).toEqual({ date: '2026-12-01' });
    expect(onsetFrom('yesterday', night)).toEqual({ date: '2026-11-30' });
    expect(onsetFrom('now', night)).toEqual({ date: '2026-12-02', time: '01:30' });
    expect(onsetText({ date: '2026-12-02', time: '01:30' }, night)).toBe('seit heute 01:30');
    expect(onsetText({ date: '2026-11-30' }, night)).toBe('seit gestern');
  });
  it('Ende des Tagebuch-Tags: nächster Tag 03:59:59.999 – auch bei Zeitumstellung in Ortszeit', () => {
    const end = diaryDayEnd('2026-03-28');
    expect([end.getDate(), end.getHours(), end.getMinutes()]).toEqual([29, 3, 59]);
    const end2 = diaryDayEnd('2026-12-31');
    expect([end2.getFullYear(), end2.getMonth(), end2.getDate(), end2.getHours()]).toEqual([2027, 0, 1, 3]);
  });
  it('„wie zuletzt“ ignoriert Angaben, deren Eintrag später auf „keine“ geändert wurde', () => {
    const changed: Entry = { id: 'x', trackerId: 't', timestamp: new Date(2026, 10, 30, 12).toISOString(), values: { kopf: 0 }, symptomDetails: { kopf: { onset: { date: '2026-11-29' } } } };
    expect(lastSymptomOnset([changed], 'kopf', ref)).toBeUndefined();
  });
});
