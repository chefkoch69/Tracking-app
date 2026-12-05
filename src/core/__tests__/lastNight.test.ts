import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { dayFieldValue } from '../diary/feedback';
import { alarmFor, dailyOf, sleepTarget, sleepValue, writeSleepValue, type EntryChanges } from '../diary/lastNight';
import { entryDay } from '../model/dates';
import type { Entry, FieldValue } from '../model/types';

// D-039 (6), F5 und N2 – „Schlaf (letzte Nacht)“ und Wecker. Nur synthetische Werte.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const f = (l: string) => t.fields.find((x) => x.label === l)!;
let n = 0;
const newId = () => `n${n++}`;
const entry = (id: string, ts: string, vals: Record<string, FieldValue>, daily = false): Entry => ({
  id,
  trackerId: t.id,
  timestamp: new Date(ts).toISOString(),
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [f(l).id, v])),
  ...(daily ? { daily: true } : {}),
});
const apply = (list: Entry[], c: EntryChanges): Entry[] => {
  const out = list.filter((e) => !c.remove.includes(e.id)).map((e) => c.save.find((s) => s.id === e.id) ?? e);
  return out.concat(c.save.filter((s) => !list.some((e) => e.id === s.id)));
};
const PHONE = 'Handy weggelegt um';
const ALARM = 'Wecker gestellt auf';
const EVENT = 'Was ist passiert?';
const dayValue = (list: Entry[], day: string, label: string) =>
  dayFieldValue(f(label), list.filter((e) => entryDay(e.timestamp) === day), dailyOf(t, list, day));

describe('F5: „Schlaf (letzte Nacht)“ schreibt Handy weggelegt zum Vorabend', () => {
  it('ohne Abend-Eintrag vom Vortag: der Wert landet beim Vortag, nicht heute (der Fehler aus W6)', () => {
    // Freitag 04.12. morgens: Schlaf-Karte „letzte Nacht“ – Handy um 23:10 weggelegt (Donnerstag Abend)
    let list: Entry[] = [];
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-04', list, '23:10', new Date('2026-12-04T08:00:00+01:00'), newId));
    // Freitag abends: Abend-Eintrag mit der Handy-Zeit dieser Nacht
    list.push(entry('abend', '2026-12-04T22:30:00+01:00', { [PHONE]: '22:45', [EVENT]: ['schlafen gegangen'] }));
    // Tageswert von heute: nie die Zeit von gestern Nacht (vorher: '23:10' aus dem Tageseintrag von heute)
    expect(dayValue(list, '2026-12-04', PHONE)).not.toBe('23:10');
    expect(dailyOf(t, list, '2026-12-04')).toBeUndefined();
    expect(dayValue(list, '2026-12-03', PHONE)).toBe('23:10');
    // die Schlaf-Karte für Freitag zeigt weiter die Nacht auf Freitag, die für Samstag die Nacht auf Samstag
    expect(sleepValue(t, f(PHONE), '2026-12-04', list)).toBe('23:10');
    expect(sleepValue(t, f(PHONE), '2026-12-05', list)).toBe('22:45');
  });

  it('mit Abend-Eintrag vom Vortag: der Abend-Eintrag wird geändert, kein zweiter Wert', () => {
    const evening = entry('ev', '2026-12-03T22:00:00+01:00', { [PHONE]: '23:00', [EVENT]: ['schlafen gegangen'] });
    const target = sleepTarget(t, f(PHONE), '2026-12-04', [evening]);
    expect(target).toEqual({ kind: 'entry', entry: evening });
    const list = apply([evening], writeSleepValue(t, f(PHONE), '2026-12-04', [evening], '23:20', new Date('2026-12-04T08:00:00+01:00'), newId));
    expect(list).toHaveLength(1);
    expect(list[0].values[f(PHONE).id]).toBe('23:20');
  });

  it('alter Wert aus früheren Fassungen im Tageseintrag von heute bleibt lesbar und wird beim Ändern entfernt', () => {
    const legacy = entry('d4', '2026-12-04T09:00:00+01:00', { [PHONE]: '23:40' }, true);
    expect(sleepValue(t, f(PHONE), '2026-12-04', [legacy])).toBe('23:40');
    const list = apply([legacy], writeSleepValue(t, f(PHONE), '2026-12-04', [legacy], '23:15', new Date('2026-12-04T08:00:00+01:00'), newId));
    // der leere Tageseintrag von heute verschwindet, der Wert steht beim Vortag
    expect(list.find((e) => e.id === 'd4')).toBeUndefined();
    expect(dayValue(list, '2026-12-03', PHONE)).toBe('23:15');
    expect(dayValue(list, '2026-12-04', PHONE)).toBeUndefined();
  });

  it('leeren entfernt den Wert, ohne leere Tageseinträge zu hinterlassen', () => {
    let list: Entry[] = [];
    const now = new Date('2026-12-04T08:00:00+01:00');
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-04', list, '23:10', now, newId));
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-04', list, undefined, now, newId));
    expect(list).toEqual([]);
  });

  it('Wecker: im Morgen-Eintrag, wenn er dort steht; sonst beim Abend davor; ohne beide im Tageseintrag des Morgens', () => {
    const morning = entry('mo', '2026-12-04T08:00:00+01:00', { [EVENT]: ['aufgestanden'] });
    const evening = entry('ev', '2026-12-03T22:00:00+01:00', { [ALARM]: '06:30', [EVENT]: ['schlafen gegangen'] });
    expect(sleepTarget(t, f(ALARM), '2026-12-04', [morning, evening])).toEqual({ kind: 'entry', entry: evening });
    expect(sleepTarget(t, f(ALARM), '2026-12-04', [morning])).toEqual({ kind: 'entry', entry: morning });
    expect(sleepTarget(t, f(ALARM), '2026-12-04', [])).toEqual({ kind: 'daily', day: '2026-12-04' });
  });
});

describe('N2: alarmFor – ein Wecker je Morgen, eine Funktion für alle Ansichten', () => {
  it('am Abend 06:30 eingetragen, am Morgen nichts → 06:30 vom Abend', () => {
    const evening = entry('ev', '2026-12-03T22:00:00+01:00', { [ALARM]: '06:30', [EVENT]: ['schlafen gegangen'] });
    const morning = entry('mo', '2026-12-04T07:00:00+01:00', { [EVENT]: ['aufgestanden'] });
    expect(alarmFor(t, '2026-12-04', [evening, morning])).toEqual({ value: '06:30', source: 'evening', entry: evening });
  });
  it('am Morgen 07:00 eingetragen → 07:00 vom Morgen (geht vor)', () => {
    const evening = entry('ev', '2026-12-03T22:00:00+01:00', { [ALARM]: '06:30', [EVENT]: ['schlafen gegangen'] });
    const morning = entry('mo', '2026-12-04T07:30:00+01:00', { [ALARM]: '07:00', [EVENT]: ['aufgestanden'] });
    expect(alarmFor(t, '2026-12-04', [evening, morning])?.value).toBe('07:00');
    expect(alarmFor(t, '2026-12-04', [evening, morning])?.source).toBe('morning');
  });
  it('der Wecker vom Abend gehört zum nächsten Morgen, nicht zum selben Tag', () => {
    const evening = entry('ev', '2026-12-03T22:00:00+01:00', { [ALARM]: '06:30', [EVENT]: ['schlafen gegangen'] });
    expect(alarmFor(t, '2026-12-03', [evening])).toBeUndefined();
    expect(alarmFor(t, '2026-12-04', [evening])?.value).toBe('06:30');
  });
  it('Tageseintrag (Schlaf-Karte ohne Check-in) zählt zuletzt', () => {
    const daily = entry('d', '2026-12-04T12:00:00+01:00', { [ALARM]: '07:15' }, true);
    expect(alarmFor(t, '2026-12-04', [daily])).toEqual({ value: '07:15', source: 'daily', entry: daily });
    expect(alarmFor(t, '2026-12-05', [daily])).toBeUndefined();
  });
});
