import { describe, expect, it } from 'vitest';
import { legacyMoment, momentFeelings, momentFeelingsPatch, momentMoodPatch, moodMomentAt, moodSummary } from '../diary/mood';
import { isEmptyDayNote } from '../model/dayNote';
import { emptyData, exportJson, normalize } from '../model/storage';
import { applyConflictVersion, baseOf, mergeData } from '../model/syncMerge';
import type { AppData, DayNote } from '../model/types';

/**
 * D-038 – Gefühle je Moment (Rückmeldung 04.12.: „am Abend sind noch die Gefühle vom Mittag ausgewählt“).
 * Nur synthetische Daten.
 */

/** wie `day/update` im Store: Patch über den alten Stand legen */
const apply = (note: DayNote | undefined, patch: Partial<DayNote>): DayNote => ({ ...(note ?? {}), ...patch });
/** gespeicherte Form: undefined-Felder fallen weg (wie nach JSON) */
const clean = (note: DayNote): DayNote => JSON.parse(JSON.stringify(note));

describe('Gefühle je Moment (D-038)', () => {
  it('Fehler vom 04.12.: der Abend zeigt nicht die Gefühle vom Mittag und überschreibt sie nicht', () => {
    let day = apply(undefined, momentMoodPatch(undefined, 'midday', 4));
    day = apply(day, momentFeelingsPatch(day, 'midday', ['ruhig']));
    expect(momentFeelings(day, 'midday')).toEqual(['ruhig']);
    // Abend: nichts vorausgewählt (#76 §1)
    expect(momentFeelings(day, 'evening')).toEqual([]);
    day = apply(day, momentMoodPatch(day, 'evening', 3));
    expect(momentFeelings(day, 'evening')).toEqual([]);
    day = apply(day, momentFeelingsPatch(day, 'evening', ['gereizt']));
    expect(momentFeelings(day, 'evening')).toEqual(['gereizt']);
    expect(momentFeelings(day, 'midday')).toEqual(['ruhig']);
    expect(clean(day)).toEqual({ moodMidday: 4, moodEvening: 3, mood: 3, moodScore: 6, feelingsMidday: ['ruhig'], feelingsEvening: ['gereizt'] });
  });

  it('alte Tagesliste gehört zum Moment der damaligen Stimmung: sonst Mittag, nur Abend → Abend', () => {
    const old: DayNote = { mood: 4, moodScore: 8, feelings: ['müde'] };
    expect(legacyMoment(old)).toBe('midday');
    expect(momentFeelings(old, 'midday')).toEqual(['müde']);
    expect(momentFeelings(old, 'evening')).toEqual([]);
    const eveningOnly: DayNote = { moodEvening: 3, mood: 3, feelings: ['x'] };
    expect(legacyMoment(eveningOnly)).toBe('evening');
    expect(momentFeelings(eveningOnly, 'evening')).toEqual(['x']);
    expect(momentFeelings(eveningOnly, 'midday')).toEqual([]);
    // beide Stimmungen (02.12.–04.12.): die gemeinsame Liste zeigt der Mittag
    expect(momentFeelings({ moodMidday: 4, moodEvening: 2, feelings: ['y'] }, 'midday')).toEqual(['y']);
    expect(momentFeelings(undefined, 'midday')).toEqual([]);
  });

  it('Umzug beim ersten Ändern: alte Liste wird ihrem Moment zugeordnet – nichts verloren, nichts doppelt', () => {
    const old: DayNote = { mood: 4, feelings: ['müde', 'ruhig'] };
    const patch = momentFeelingsPatch(old, 'evening', ['gereizt']);
    expect(patch).toEqual({ feelings: undefined, feelingsMidday: ['müde', 'ruhig'], feelingsEvening: ['gereizt'] });
    const day = clean(apply(old, patch));
    expect(day).toEqual({ mood: 4, feelingsMidday: ['müde', 'ruhig'], feelingsEvening: ['gereizt'] });
    const all = [...(day.feelingsMidday ?? []), ...(day.feelingsEvening ?? [])];
    for (const f of old.feelings!) expect(all.filter((x) => x === f)).toHaveLength(1);
    // Ändern am eigenen Moment der alten Liste: genau eine Liste, keine Reste
    expect(clean(apply(old, momentFeelingsPatch(old, 'midday', ['müde'])))).toEqual({ mood: 4, feelingsMidday: ['müde'] });
  });

  it('Stimmung antippen zieht die alte Liste nicht in den anderen Moment', () => {
    const eveningOnly: DayNote = { moodEvening: 3, mood: 3, moodScore: 6, feelings: ['müde'] };
    const day = clean(apply(eveningOnly, momentMoodPatch(eveningOnly, 'midday', 4)));
    expect(day).toMatchObject({ moodMidday: 4, moodEvening: 3, feelingsEvening: ['müde'] });
    expect(day.feelings).toBeUndefined();
    expect(momentFeelings(day, 'midday')).toEqual([]);
    expect(momentFeelings(day, 'evening')).toEqual(['müde']);
    // ohne alte Liste ändert die Stimmungs-Taste an den Gefühlen nichts
    expect(momentMoodPatch({ moodMidday: 4, feelingsMidday: ['ruhig'] }, 'evening', 2)).not.toHaveProperty('feelingsMidday');
  });

  it('eine noch alte App-Version schreibt weiter „feelings“: nichts verschwindet, nichts steht doppelt', () => {
    const mixed: DayNote = { moodMidday: 4, feelingsMidday: ['a'], feelings: ['a', 'b'] };
    expect(momentFeelings(mixed, 'midday')).toEqual(['a', 'b']);
    expect(clean(apply(mixed, momentFeelingsPatch(mixed, 'midday', ['a', 'b', 'c'])))).toEqual({ moodMidday: 4, feelingsMidday: ['a', 'b', 'c'] });
  });

  it('Abwählen bis leer entfernt das Feld; ein Tag nur mit leeren Feldern gilt als leer', () => {
    const day: DayNote = { feelingsEvening: ['gereizt'] };
    const patch = momentFeelingsPatch(day, 'evening', []);
    expect(patch).toEqual({ feelingsEvening: undefined });
    expect(isEmptyDayNote(apply(day, patch))).toBe(true);
    expect(isEmptyDayNote({ feelingsMidday: undefined, feelingsEvening: [] })).toBe(true);
    expect(isEmptyDayNote({ feelingsMidday: ['ruhig'] })).toBe(false);
    // doppeltes Antippen speichert nichts doppelt
    expect(momentFeelingsPatch(undefined, 'midday', ['ruhig', 'ruhig'])).toEqual({ feelingsMidday: ['ruhig'] });
  });

  it('Karte „Stimmung“: je Moment mit seinen Gefühlen, sonst Wort und Gefühle', () => {
    expect(moodSummary({ moodMidday: 4, moodEvening: 3, mood: 3, feelingsMidday: ['ruhig'], feelingsEvening: ['gereizt'] })).toEqual(['Mittag gut (ruhig)', 'Abend okay (gereizt)']);
    expect(moodSummary({ moodMidday: 4, moodEvening: 3, mood: 3 })).toEqual(['Mittag gut', 'Abend okay']);
    expect(moodSummary({ moodMidday: 4, mood: 4, moodScore: 8, feelingsMidday: ['ruhig'] })).toEqual(['gut', 'ruhig']);
    expect(moodSummary({ mood: 4, feelings: ['müde'] })).toEqual(['gut', 'müde']);
    expect(moodSummary({ feelingsMidday: ['ruhig'] })).toEqual([]);
    expect(moodSummary(undefined)).toEqual([]);
  });

  it('Migration: alte Sicherung mit Tagesliste bleibt beim Laden unverändert lesbar', () => {
    const legacy = { ...emptyData(), days: { '2026-11-30': { mood: 4, moodScore: 8, feelings: ['müde'], note: 'synthetisch' } } };
    const loaded = normalize(JSON.parse(exportJson(legacy as AppData)));
    expect(loaded.days?.['2026-11-30']).toEqual({ mood: 4, moodScore: 8, feelings: ['müde'], note: 'synthetisch' });
    expect(momentFeelings(loaded.days?.['2026-11-30'], 'midday')).toEqual(['müde']);
    expect(momentFeelings(loaded.days?.['2026-11-30'], 'evening')).toEqual([]);
    // neue Felder überstehen Sicherung und Laden
    const fresh = { ...emptyData(), days: { '2026-12-01': { moodMidday: 4, feelingsMidday: ['ruhig'], feelingsEvening: ['gereizt'] } } };
    expect(normalize(JSON.parse(exportJson(fresh as AppData))).days).toEqual(fresh.days);
  });
});

describe('Abgleich (syncMerge) mit Gefühlen je Moment', () => {
  const D = '2026-12-01';
  const data = (days: Record<string, DayNote>): AppData => ({ ...emptyData(), days });

  it('nur lokal geändert (Abend-Gefühle): der lokale Stand wird übernommen', () => {
    const base = data({ [D]: { moodMidday: 4, feelingsMidday: ['ruhig'] } });
    const local = data({ [D]: { moodMidday: 4, moodEvening: 3, feelingsMidday: ['ruhig'], feelingsEvening: ['gereizt'] } });
    const { merged, conflicts } = mergeData(local, base, baseOf(base));
    expect(conflicts).toEqual([]);
    expect(merged.days?.[D]).toEqual(local.days?.[D]);
  });

  it('beide Geräte ändern denselben Tag: eine Fassung gilt, die andere bleibt als Konflikt erreichbar', () => {
    const base = data({ [D]: { moodMidday: 4 } });
    const local = data({ [D]: { moodMidday: 4, moodEvening: 3, feelingsEvening: ['gereizt'] } });
    const remote = data({ [D]: { moodMidday: 4, feelingsMidday: ['ruhig'] } });
    const { merged, conflicts } = mergeData(local, remote, baseOf(base));
    expect(merged.days?.[D]).toEqual(local.days?.[D]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: 'meta', key: `days.${D}`, kept: 'local' });
    expect(applyConflictVersion(merged, conflicts[0]).days?.[D]).toEqual({ moodMidday: 4, feelingsMidday: ['ruhig'] });
  });
});

describe('Stimmung zu einer Beschwerde: Moment aus der Uhrzeit (T1, Rückmeldung 04.12.)', () => {
  /** Uhrzeit am 02.12.2026, Ortszeit; Stunde ≥ 24 = nach Mitternacht (gleicher Tagebuch-Tag) */
  const at = (h: number, m = 0) => new Date(2026, 11, 2 + Math.floor(h / 24), h % 24, m);

  it('vormittags und mittags: Mittag', () => {
    expect(moodMomentAt(at(9))).toBe('midday');
    expect(moodMomentAt(at(13))).toBe('midday');
    expect(moodMomentAt(at(17, 59))).toBe('midday');
  });

  it('abends und nach Mitternacht: Abend – die Mittag-Stimmung wird nicht gezeigt und nicht geändert', () => {
    expect(moodMomentAt(at(18))).toBe('evening');
    expect(moodMomentAt(at(21, 15))).toBe('evening');
    expect(moodMomentAt(at(25, 30))).toBe('evening');
  });

  it('nach dem Abend-Eintrag des Tages gehört eine Beschwerde zum Abend, auch vor 18 Uhr', () => {
    expect(moodMomentAt(at(17), at(16, 30).toISOString())).toBe('evening');
    expect(moodMomentAt(at(17), at(17, 30).toISOString())).toBe('midday');
    expect(moodMomentAt(at(13), undefined)).toBe('midday');
  });
});
