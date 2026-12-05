import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { dayFieldValue } from '../diary/feedback';
import { alarmFor, dailyOf, eveningValue, sleepTarget, sleepValue, writeSleepValue, type EntryChanges } from '../diary/lastNight';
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
  it('ohne Abend-Eintrag vom Vortag: der Wert zählt zum Vortag, nicht als heutiger Tageswert (der Fehler aus W6)', () => {
    // Freitag 04.12. morgens: Schlaf-Karte „letzte Nacht“ – Handy um 23:10 weggelegt (Donnerstag Abend)
    let list: Entry[] = [];
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-04', list, '23:10', new Date('2026-12-04T08:00:00+01:00'), newId));
    // Freitag abends: Abend-Eintrag mit der Handy-Zeit dieser Nacht
    list.push(entry('abend', '2026-12-04T22:30:00+01:00', { [PHONE]: '22:45', [EVENT]: ['schlafen gegangen'] }));
    // Tageswert von heute: nie die Zeit von gestern Nacht (vorher: '23:10' aus dem Tageseintrag von heute)
    expect(dayValue(list, '2026-12-04', PHONE)).not.toBe('23:10');
    // der Abend des Vortags hat die 23:10, der Abend von heute die 22:45
    expect(eveningValue(t, f(PHONE), '2026-12-03', list)).toBe('23:10');
    expect(eveningValue(t, f(PHONE), '2026-12-04', list)).toBe('22:45');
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

  it('Wert im Tageseintrag von heute (dieselbe Nacht, vor dem Abend-Eintrag gespeichert) wird beim Ändern im Abend-Eintrag entfernt', () => {
    const legacy = entry('d4', '2026-12-04T09:00:00+01:00', { [PHONE]: '23:40' }, true);
    const evening = entry('ev', '2026-12-03T22:00:00+01:00', { [EVENT]: ['schlafen gegangen'] });
    expect(sleepValue(t, f(PHONE), '2026-12-04', [legacy, evening])).toBe('23:40');
    const list = apply([legacy, evening], writeSleepValue(t, f(PHONE), '2026-12-04', [legacy, evening], '23:15', new Date('2026-12-04T08:00:00+01:00'), newId));
    // der leere Tageseintrag von heute verschwindet, der Wert steht im Abend-Eintrag des Vortags
    expect(list.find((e) => e.id === 'd4')).toBeUndefined();
    expect(list.find((e) => e.id === 'ev')!.values[f(PHONE).id]).toBe('23:15');
    expect(eveningValue(t, f(PHONE), '2026-12-03', list)).toBe('23:15');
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

describe('Review F5: ein Tageseintrag meint nie zwei Nächte (alte und neue Werte zusammen)', () => {
  const at8 = (d: string) => new Date(`${d}T08:00:00+01:00`);
  it('neuer Wert der Nacht Fr→Sa erscheint nicht an der Nacht Do→Fr und wird dort nicht gelöscht', () => {
    let list: Entry[] = [];
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-05', list, '23:30', at8('2026-12-05'), newId));
    expect(sleepValue(t, f(PHONE), '2026-12-05', list)).toBe('23:30');
    // die Karte vom 04. (Nacht Do→Fr) kennt keinen Wert
    expect(sleepValue(t, f(PHONE), '2026-12-04', list)).toBeUndefined();
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-04', list, '22:00', at8('2026-12-04'), newId));
    expect(sleepValue(t, f(PHONE), '2026-12-04', list)).toBe('22:00');
    expect(sleepValue(t, f(PHONE), '2026-12-05', list)).toBe('23:30');
  });

  it('gleiches mit Abend-Eintrag am 03.: der Wert vom 05. bleibt', () => {
    let list: Entry[] = [entry('ev3', '2026-12-03T22:00:00+01:00', { [EVENT]: ['schlafen gegangen'] })];
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-05', list, '23:30', at8('2026-12-05'), newId));
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-04', list, '22:00', at8('2026-12-04'), newId));
    expect(list.find((e) => e.id === 'ev3')!.values[f(PHONE).id]).toBe('22:00');
    expect(sleepValue(t, f(PHONE), '2026-12-05', list)).toBe('23:30');
  });

  it('schon gespeicherter Wert (Nacht 03→04 im Tageseintrag vom 04.) erscheint nicht als Nacht 04→05 und wird nicht überschrieben', () => {
    let list: Entry[] = [entry('d4', '2026-12-04T09:00:00+01:00', { [PHONE]: '23:40' }, true)];
    expect(sleepValue(t, f(PHONE), '2026-12-05', list)).toBeUndefined();
    list = apply(list, writeSleepValue(t, f(PHONE), '2026-12-05', list, '22:15', at8('2026-12-05'), newId));
    expect(sleepValue(t, f(PHONE), '2026-12-04', list)).toBe('23:40');
    expect(sleepValue(t, f(PHONE), '2026-12-05', list)).toBe('22:15');
  });
});
