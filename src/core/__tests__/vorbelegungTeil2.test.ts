import { describe, expect, it } from 'vitest';
import { atStart, defaultWhen, isFuture, mealSlot, momentClock, needsClock, savedAtText, whenDate, whenSaveDate } from '../diary/when';
import { WAKE_PRESET, clearedWake, lastWakeBefore } from '../diary/wake';
import { firstOpenMoment } from '../diary/moments';
import { PRESETS, nowAllowed, startFor } from '../fields/presets';
import { mergeHealth } from '../diary/health';
import type { HealthDay } from '../model/types';

// D-039 Teil 2 (F2, F3, N4, N7). Nur synthetische Werte. Freitag, 04.12.2026.
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const TODAY = '2026-12-04';
const PAST = '2026-12-03';

describe('F2: needsClock – beim Nachtragen eines Ereignisses muss die Uhrzeit gewählt werden', () => {
  it('heute nie', () => {
    for (const k of ['morning', 'midday', 'evening', 'symptom', 'meal', 'med', 'help', 'toilet', 'measure']) expect(needsClock(k, true)).toBe(false);
  });
  it('früherer Tag: Beschwerde, Essen, Medizin, Was hilft, Toilette, Messen ja – Morgen, Mittag, Abend nein', () => {
    for (const k of ['symptom', 'meal', 'med', 'help', 'toilet', 'measure', undefined]) expect(needsClock(k, false)).toBe(true);
    for (const k of ['morning', 'midday', 'evening']) expect(needsClock(k, false)).toBe(false);
  });
});

describe('F2: defaultWhen und whenDate – keine erfundenen Uhrzeiten', () => {
  const now = at(4, 19, 0);
  it('heute: „Jetzt“, „vor 30 Min“, „um 12:30“', () => {
    expect(defaultWhen('meal', true)).toEqual({ key: 'now' });
    expect(whenDate(TODAY, { key: 'now' }, now)).toEqual(now);
    expect(whenDate(TODAY, { key: '30' }, now)).toEqual(at(4, 18, 30));
    expect(whenDate(TODAY, { key: 'at', clock: '12:30' }, now)).toEqual(at(4, 12, 30));
  });
  it('früherer Tag: Morgen/Mittag/Abend sichtbar zur üblichen Zeit, Ereignisse ohne Uhrzeit = noch nicht speicherbar', () => {
    expect(defaultWhen('evening', false)).toEqual({ key: 'at', clock: '21:00' });
    expect(defaultWhen('morning', false)).toEqual({ key: 'at', clock: '08:00' });
    expect(defaultWhen('midday', false)).toEqual({ key: 'at', clock: '13:00' });
    expect(defaultWhen('symptom', false)).toEqual({ key: 'at', clock: undefined });
    expect(whenDate(PAST, defaultWhen('symptom', false), now)).toBeNull();
    // früher: 12:00 erfunden – jetzt erst nach einer Wahl, genau diese Uhrzeit an diesem Tag
    expect(whenDate(PAST, { key: 'at', clock: '14:00' }, now)).toEqual(at(3, 14, 0));
    // nach Mitternacht gehört zum Tagebuch-Tag: 02:00 → nächster Kalendertag
    expect(whenDate(PAST, { key: 'at', clock: '02:00' }, now)).toEqual(at(4, 2, 0));
    // „vor … Min“ gibt es an einem früheren Tag nicht
    expect(whenDate(PAST, { key: '30' }, now)).toBeNull();
  });
  it('feste Uhrzeit aus der Tagesansicht geht vor', () => {
    expect(whenDate(PAST, { key: 'now' }, now, '07:15')).toEqual(at(3, 7, 15));
  });
  it('Zukunft: nach jetzt gesperrt, dieselbe Minute nicht', () => {
    expect(isFuture(at(4, 19, 5), now)).toBe(true);
    expect(isFuture(new Date(now.getTime() + 30000), now)).toBe(false);
    expect(isFuture(at(4, 18, 59), now)).toBe(false);
  });
  it('momentClock nur für Morgen, Mittag, Abend', () => {
    expect(momentClock('evening')).toBe('21:00');
    expect(momentClock('meal')).toBeUndefined();
  });
});

describe('F2: atStart – wo das Rad von „um …“ beginnt', () => {
  const meals = [at(1, 12, 45), at(2, 13, 10), at(2, 19, 5), at(3, 7, 40)];
  it('Essen heute um 19 Uhr: die letzte übliche Essenszeit vor jetzt (Abend), mit der Zeit vom letzten Abendessen', () => {
    expect(atStart('meal', { isToday: true, now: at(4, 19, 0), meals })).toBe('19:05');
    expect(atStart('meal', { isToday: true, now: at(4, 19, 0), meals: [] })).toBe('18:30');
  });
  it('Essen heute um 14 Uhr: Mittag – letztes Mittagessen, sonst 12:30', () => {
    expect(atStart('meal', { isToday: true, now: at(4, 14, 0), meals })).toBe('13:10');
    expect(atStart('meal', { isToday: true, now: at(4, 14, 0) })).toBe('12:30');
  });
  it('Essen heute vor 08:00: jetzt', () => {
    expect(atStart('meal', { isToday: true, now: at(4, 6, 40), meals })).toBe('06:40');
  });
  it('Essen beim Nachtragen: Mittag; spätere Mahlzeiten zählen nicht', () => {
    expect(atStart('meal', { isToday: false, now: at(2, 23, 0), meals })).toBe('13:10');
    expect(atStart('meal', { isToday: false, now: at(1, 12, 0), meals })).toBe('12:30');
  });
  it('sonst heute jetzt, beim Nachtragen die übliche Zeit des Moments bzw. 12:00', () => {
    expect(atStart('symptom', { isToday: true, now: at(4, 16, 7) })).toBe('16:07');
    expect(atStart('evening', { isToday: false, now: at(4, 16, 7) })).toBe('21:00');
    expect(atStart('symptom', { isToday: false, now: at(4, 16, 7) })).toBe('12:00');
  });
  it('mealSlot: Frühstück bis 10:30, Mittag bis 16 Uhr, danach Abend', () => {
    expect([mealSlot('07:00'), mealSlot('10:29'), mealSlot('10:30'), mealSlot('15:59'), mealSlot('16:00'), mealSlot('01:00')]).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('F2: Rückmeldung nennt an früheren Tagen das Datum', () => {
  it('heute nur die Uhrzeit, sonst „14:00 am 03.12.“', () => {
    expect(savedAtText(at(4, 14, 5), at(4, 19, 0))).toBe('14:05');
    expect(savedAtText(at(3, 14, 0), at(4, 19, 0))).toBe('14:00 am 03.12.');
    // nach Mitternacht zählt der Tagebuch-Tag (bis 4 Uhr der Vortag)
    expect(savedAtText(at(5, 1, 0), at(5, 1, 30))).toBe('01:00');
  });
});

describe('F3: Aufwachzeit – Startwert und ✕, keine Schätzung', () => {
  const ctx = (o: { alarm?: string; last?: string; isToday?: boolean; now?: Date }) => ({
    isToday: o.isToday ?? false,
    now: o.now ?? at(4, 11, 30),
    recent: o.last ? [o.last] : [],
    alarm: o.alarm,
  });
  it('Reihenfolge: Wecker vom Vorabend vor letzter Aufwachzeit vor 07:00', () => {
    expect(startFor(WAKE_PRESET, ctx({ alarm: '06:30', last: '06:50' }))).toBe('06:30');
    expect(startFor(WAKE_PRESET, ctx({ last: '06:50' }))).toBe('06:50');
    expect(startFor(WAKE_PRESET, ctx({}))).toBe('07:00');
  });
  it('„jetzt“ nur heute vor 10 Uhr', () => {
    expect(nowAllowed(WAKE_PRESET, { isToday: true, hour: 7 })).toBe(true);
    expect(nowAllowed(WAKE_PRESET, { isToday: true, hour: 11 })).toBe(false);
    expect(nowAllowed(WAKE_PRESET, { isToday: false, hour: 7 })).toBe(false);
  });
  it('lastWakeBefore: die letzte Aufwachzeit vor dem Tag', () => {
    const health: Record<string, HealthDay> = {
      '2026-12-01': { date: '2026-12-01', wake: '06:40', source: 'manual' },
      '2026-12-02': { date: '2026-12-02', wake: '07:05', source: 'health' },
      '2026-12-04': { date: '2026-12-04', wake: '09:00', source: 'manual' },
    };
    expect(lastWakeBefore(health, '2026-12-04')).toBe('07:05');
    expect(lastWakeBefore(health, '2026-12-02')).toBe('06:40');
    expect(lastWakeBefore(health, '2026-12-01')).toBeUndefined();
    expect(lastWakeBefore(undefined, '2026-12-01')).toBeUndefined();
  });
  it('✕ entfernt die selbst eingetragene Zeit; ein Wert vom Armband bleibt', () => {
    const manual: HealthDay = { date: TODAY, wake: '07:10', sleepHours: 7, source: 'manual' };
    const merged = mergeHealth({ [TODAY]: manual }, [clearedWake(manual)!]);
    expect(merged[TODAY].wake).toBeUndefined();
    expect(merged[TODAY].sleepHours).toBe(7);
    expect(JSON.parse(JSON.stringify(merged))[TODAY]).not.toHaveProperty('wake');
    expect(clearedWake({ date: TODAY, wake: '06:55', source: 'health' })).toBeNull();
    expect(clearedWake({ date: TODAY, source: 'manual' })).toBeNull();
    expect(clearedWake(undefined)).toBeNull();
  });
});

describe('N4: Aufgestanden um – Startwert', () => {
  const up = PRESETS['aufgestanden um'];
  it('mit Aufwachzeit 06:50 → 07:00', () => {
    expect(startFor(up, { isToday: true, now: at(4, 8, 0), recent: [], wake: '06:50' })).toBe('07:00');
    expect(startFor(up, { isToday: false, now: at(4, 8, 0), recent: [], wake: '06:50' })).toBe('07:00');
  });
  it('ohne Aufwachzeit heute vor 10 Uhr jetzt, um 11 Uhr der letzte Wert bzw. 07:30', () => {
    expect(startFor(up, { isToday: true, now: at(4, 8, 12), recent: [] })).toBe('08:12');
    expect(startFor(up, { isToday: true, now: at(4, 11, 0), recent: ['07:42'] })).toBe('07:40');
    expect(startFor(up, { isToday: true, now: at(4, 11, 0), recent: [] })).toBe('07:30');
  });
  it('früherer Tag: nie jetzt', () => {
    expect(startFor(up, { isToday: false, now: at(4, 8, 12), recent: [] })).toBe('07:30');
  });
});

describe('N7: firstOpenMoment – beim Nachtragen der erste offene Moment', () => {
  it('Morgen, dann Mittag, dann Abend; alles erledigt → Morgen', () => {
    expect(firstOpenMoment({})).toBe('morning');
    expect(firstOpenMoment({ morning: {} })).toBe('midday');
    expect(firstOpenMoment({ morning: {}, midday: {} })).toBe('evening');
    expect(firstOpenMoment({ midday: {} })).toBe('morning');
    expect(firstOpenMoment({ morning: {}, midday: {}, evening: {} })).toBe('morning');
  });
});

describe('Review: whenSaveDate – „Jetzt“ und „vor … Min“ gelten beim Speichern', () => {
  it('über 04:00: der Tag beim letzten Neuzeichnen (04.12.) zählt nicht, gespeichert wird jetzt', () => {
    const now = new Date(2026, 11, 5, 4, 0, 5);
    expect(whenSaveDate(TODAY, { key: 'now' }, now)).toEqual(now);
    expect(whenSaveDate(TODAY, { key: '15' }, now)).toEqual(new Date(2026, 11, 5, 3, 45, 5));
  });
  it('„um …“ und feste Uhrzeit bleiben am gewählten Tag, fehlende Uhrzeit bleibt null', () => {
    const now = at(5, 4, 1);
    expect(whenSaveDate(PAST, { key: 'at', clock: '14:00' }, now)).toEqual(at(3, 14));
    expect(whenSaveDate(PAST, { key: 'at' }, now)).toBeNull();
    expect(whenSaveDate(PAST, { key: 'now' }, now, '09:15')).toEqual(at(3, 9, 15));
  });
});
