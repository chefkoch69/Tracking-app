import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  HOUR_PX,
  MAX_LANES,
  POINT_MS,
  POINT_PX,
  axisHours,
  axisRange,
  buildDayTimeline,
  layoutLanes,
  sleepRange,
  slotAt,
  stepsText,
  type DayTimelineInput,
} from '../diary/dayTimeline';
import { entriesByDay } from '../analysis/verlauf';
import { noBreakDuration } from '../diary/activities';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { fieldByLabel } from '../fields/labels';
import { addDays, dayKey } from '../model/dates';
import type { Entry } from '../model/types';

/**
 * D-032 24-Stunden-Ansicht – reine Berechnung, nur synthetische Daten.
 * Die Datei rechnet in der Zeitzone des Eigentümers (Sommerzeit-Tage), wie dates.test.ts.
 */
const prevTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Berlin';
});
afterAll(() => {
  if (prevTz === undefined) delete process.env.TZ;
  else process.env.TZ = prevTz;
});

const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (label: string) => fieldByLabel(t, label, { includeHidden: true })!.id;
const ts = (d: number, h: number, m = 0, mo = 12) => new Date(2026, mo - 1, d, h, m).toISOString();
const ms = (d: number, h: number, m = 0, mo = 12) => new Date(2026, mo - 1, d, h, m).getTime();
const entry = (eid: string, timestamp: string, values: Record<string, unknown>, extra: Partial<Entry> = {}): Entry => ({
  id: eid,
  trackerId: t.id,
  timestamp,
  values: Object.fromEntries(Object.entries(values).map(([l, v]) => [id(l), v])) as Entry['values'],
  ...extra,
});
const DAY = '2026-12-01';
/** „jetzt“ = 04.12., 15 Uhr (erst nach dem Umstellen der Zeitzone gerechnet); am 01.12. keine Jetzt-Linie */
let NOW: Date;
beforeAll(() => {
  NOW = new Date(2026, 11, 4, 15, 0);
});
const input = (entries: Entry[], more: Partial<DayTimelineInput> = {}): DayTimelineInput => ({ trackers: [t], entries, ...more });

describe('Schlaf (Armband, ungefähr, nur Aufwachen)', () => {
  it('Armband: Einschlafen nach dem Aufwachen = Vorabend; Achse beginnt zur vollen Stunde davor', () => {
    const s = sleepRange({ date: DAY, wake: '06:40', sleepStart: '23:10', sleepHours: 7.2, source: 'health' }, undefined, DAY)!;
    expect(s.start).toBe(ms(30, 23, 10, 11));
    expect(s.end).toBe(ms(1, 6, 40));
    expect(s.label).toBe('Schlaf 23:10–06:40 · 7,2 h');
    expect(axisRange(DAY, s.start)).toEqual({ from: ms(30, 23, 0, 11), to: ms(2, 4) });
  });
  it('Einschlafen 00:30 liegt am Tag selbst (nach Mitternacht)', () => {
    const s = sleepRange({ date: DAY, wake: '07:00', sleepStart: '00:30', source: 'health' }, undefined, DAY)!;
    expect(s.start).toBe(ms(1, 0, 30));
    expect(s.hours).toBeCloseTo(6.5);
    expect(axisRange(DAY, s.start).from).toBe(ms(1, 0));
  });
  it('sehr frühes Einschlafen: Achse frühestens ab 20 Uhr am Vorabend', () => {
    const s = sleepRange({ date: DAY, wake: '06:00', sleepStart: '18:30', source: 'health' }, undefined, DAY)!;
    expect(axisRange(DAY, s.start).from).toBe(ms(30, 20, 0, 11));
    const tl = buildDayTimeline(input([], { health: { [DAY]: { date: DAY, wake: '06:00', sleepStart: '18:30', source: 'health' } } }), DAY, NOW);
    expect(tl.bands[0]).toMatchObject({ key: 'sleep', fromBefore: true, top: 0 });
  });
  it('ohne Einschlafzeit: Aufwachen minus Stunden („ca.“) – auch mit der von Hand eingetragenen Schlafdauer', () => {
    const s = sleepRange({ date: DAY, wake: '06:40', source: 'health' }, { sleepHours: 7 }, DAY)!;
    expect(s).toMatchObject({ approx: true, start: ms(30, 23, 40, 11), label: 'Schlaf ca. 23:40–06:40 · 7 h' });
  });
  it('nur Aufwachen: kein Band, eine Marke; nichts: nichts', () => {
    const tl = buildDayTimeline(input([], { health: { [DAY]: { date: DAY, wake: '06:40', source: 'health' } } }), DAY, NOW);
    expect(tl.bands).toEqual([]);
    expect(tl.marks).toEqual([expect.objectContaining({ key: 'wake', label: 'aufgewacht 06:40' })]);
    expect(sleepRange(undefined, { sleepHours: 7 }, DAY)).toBeUndefined();
  });
  it('Schichtarbeit (08:00–15:00) wird als Band am Tag gezeichnet', () => {
    const tl = buildDayTimeline(input([], { health: { [DAY]: { date: DAY, wake: '15:00', sleepStart: '08:00', source: 'health' } } }), DAY, NOW);
    expect(tl.from).toBe(ms(1, 4));
    expect(tl.bands[0]).toMatchObject({ key: 'sleep', day: DAY, start: ms(1, 8), end: ms(1, 15), top: 4 * HOUR_PX, height: 7 * HOUR_PX });
  });
  it('die nächste Nacht beginnt am Abend und endet an der 4-Uhr-Linie („geht weiter“)', () => {
    const next = dayKey(addDays(new Date(2026, 11, 1), 1));
    const tl = buildDayTimeline(input([], { health: { [next]: { date: next, wake: '07:00', sleepStart: '23:30', source: 'health' } } }), DAY, NOW);
    expect(tl.bands).toEqual([expect.objectContaining({ key: 'nextSleep', day: next, start: ms(1, 23, 30), end: ms(2, 4), continues: true, label: 'Schlaf ab 23:30' })]);
  });
  it('liegen geblieben: vom Aufwachen bis „Aufgestanden um“ (Morgen-Eintrag), Marke „aufgestanden“', () => {
    const morning = entry('m', ts(1, 7, 40), { 'Was ist passiert?': ['aufgestanden'], 'Aufgestanden um': '07:10' });
    const tl = buildDayTimeline(input([morning], { health: { [DAY]: { date: DAY, wake: '06:40', sleepStart: '23:10', source: 'health' } } }), DAY, NOW);
    expect(tl.bands.find((b) => b.key === 'lieIn')).toMatchObject({ start: ms(1, 6, 40), end: ms(1, 7, 10), label: '30 Min liegen geblieben' });
    expect(tl.marks.find((m) => m.key === 'up')).toMatchObject({ at: ms(1, 7, 10), label: 'aufgestanden 07:10' });
  });
  it('Handy weggelegt nach Mitternacht gehört zur Nacht nach dem Tag', () => {
    const evening = entry('a', ts(1, 23, 50), { 'Was ist passiert?': ['schlafen gegangen'], 'Handy weggelegt um': '00:20' });
    const tl = buildDayTimeline(input([evening]), DAY, NOW);
    expect(tl.marks).toEqual([expect.objectContaining({ key: 'phone', at: ms(2, 0, 20), label: 'Handy weggelegt 00:20' })]);
  });
});

describe('Karten: Art, Text, Aktivitäten', () => {
  it('Morgen, Mittag, Abend, Essen, Medizin, Was hilft, Toilette, Messen, Körper, Erzählen', () => {
    const es = [
      entry('m', ts(1, 7, 40), { 'Was ist passiert?': ['aufgestanden'], Schlafqualität: 4 }),
      entry('mi', ts(1, 13), { 'Was ist passiert?': ['Mittags-Check'] }),
      entry('ab', ts(1, 22), { 'Was ist passiert?': ['schlafen gegangen'] }),
      entry('es', ts(1, 12, 30), { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Apfel' }),
      entry('md', ts(1, 9), { 'Was ist passiert?': ['Medikament genommen'], Medikamente: 'Tee' }),
      entry('hi', ts(1, 15), { Maßnahmen: 'Wärmflasche' }),
      entry('to', ts(1, 16), { 'Was ist passiert?': ['Toilette'] }),
      entry('pu', ts(1, 17), { Puls: 64 }),
      entry('kö', ts(1, 18), {}, { body: [{ region: 'knie-l', feature: 'schmerz', level: 2 }] }),
      entry('er', ts(1, 19), { [fieldByLabel(t, 'Notiz')?.label ?? 'Notiz']: 'Heute war ein ruhiger Tag' }),
    ];
    const tl = buildDayTimeline(input(es, { days: { [DAY]: { moodMidday: 4 } } }), DAY, NOW);
    const kind = (eid: string) => [...tl.items, ...tl.overflow.flatMap((o) => o.items)].find((x) => x.id === eid)?.kind;
    expect(['m', 'mi', 'ab', 'es', 'md', 'hi', 'to', 'pu', 'kö', 'er'].map(kind)).toEqual([
      'morning',
      'midday',
      'evening',
      'meal',
      'med',
      'help',
      'toilet',
      'measure',
      'body',
      'talk',
    ]);
    expect(tl.items.find((x) => x.id === 'mi')!.mood).toBe(4);
    expect(tl.items.find((x) => x.id === 'es')!.headline).toBe('Gegessen: Apfel');
  });
  it('Beschwerde mit Notiz: Überschrift mit Stärke, Notiz wörtlich, Beschriftung zum Vorlesen', () => {
    const e = entry('k', ts(1, 14, 5), { Kopfschmerz: 2 }, { symptomDetails: { [id('Kopfschmerz')]: { note: 'beim Bücken schlimmer' } } });
    const [it] = buildDayTimeline(input([e]), DAY, NOW).items;
    expect(it).toMatchObject({ kind: 'complaint', headline: 'Kopfschmerz mittel', top: (14 + 5 / 60 - 4) * HOUR_PX, height: POINT_PX });
    expect(it.complaints).toEqual([expect.objectContaining({ label: 'Kopfschmerz', word: 'mittel', note: 'beim Bücken schlimmer' })]);
    expect(it.strength).toBeCloseTo(2 / 3, 1);
    expect(it.aria).toBe('14:05 Kopfschmerz mittel, Notiz: Kopfschmerz: „beim Bücken schlimmer“');
  });
  it('Aktivität: Block über die Dauer (3 Std = 3 × 64 px)', () => {
    const e = entry('s', ts(1, 10), { 'Was ist passiert?': ['Bewegung'] }, { activity: { name: 'Skifahren', minutes: 180, effort: 'hard' } });
    const [it] = buildDayTimeline(input([e]), DAY, NOW).items;
    expect(it).toMatchObject({ kind: 'activity', long: true, icon: 'ski', headline: 'Skifahren · 3 Std · anstrengend', top: 6 * HOUR_PX, height: 3 * HOUR_PX, lane: 0, lanes: 1 });
  });
  it('laufende Aktivität endet jetzt, höchstens 16 Std', () => {
    const today = '2026-12-04';
    const e = entry('l', ts(4, 13), {}, { activity: { name: 'Spazieren', ongoing: true } });
    const tl = buildDayTimeline(input([e]), today, NOW);
    expect(tl.items[0]).toMatchObject({ ongoing: true, start: ms(4, 13), end: ms(4, 15), height: 2 * HOUR_PX });
    expect(tl.nowAt).toBe(NOW.getTime());
    const late = buildDayTimeline(input([e]), today, new Date(2026, 11, 5, 3, 30));
    expect(late.items[0]).toMatchObject({ end: ms(5, 3, 30) });
    expect(late.items[0].capped).toBeUndefined();
    const capped = buildDayTimeline(input([entry('l2', ts(4, 5), {}, { activity: { name: 'Arbeit', ongoing: true } })]), today, new Date(2026, 11, 5, 3, 0));
    expect(capped.items[0]).toMatchObject({ capped: true, end: ms(4, 21) });
  });
  it('Aktivität von gestern ragt herein („seit gestern“), eine zu lange wird an der 4-Uhr-Linie abgeschnitten', () => {
    const yesterday = entry('g', ts(30, 22, 0, 11), {}, { activity: { name: 'Treffen/Freunde', minutes: 420 } });
    const late = entry('n', ts(2, 2), {}, { activity: { name: 'Autofahren', minutes: 180 } });
    const tl = buildDayTimeline(input([yesterday, late]), DAY, NOW);
    expect(tl.items.find((x) => x.id === 'g')).toMatchObject({ fromBefore: true, start: ms(1, 4), end: ms(1, 5), top: 0 });
    expect(tl.items.find((x) => x.id === 'n')).toMatchObject({ continues: true, end: ms(2, 4) });
    // ein Eintrag vom Vortag oben auf der verlängerten Achse (der Abend davor) steht dort; früher am Vortag nicht
    const health = { [DAY]: { date: DAY, wake: '06:40', sleepStart: '22:10', source: 'health' as const } };
    const evening = entry('v', ts(30, 22, 0, 11), { 'Was ist passiert?': ['schlafen gegangen'] });
    const noon = entry('w', ts(30, 12, 0, 11), { Kopfschmerz: 1 });
    expect(buildDayTimeline(input([evening, noon], { health }), DAY, NOW).items.map((x) => [x.id, x.top])).toEqual([['v', 0]]);
    // vorgestern endet vor der Achse: nicht dabei
    const old = entry('o', ts(30, 10, 0, 11), {}, { activity: { name: 'Arbeit', minutes: 60 } });
    expect(buildDayTimeline(input([old]), DAY, NOW).items).toEqual([]);
  });
  it('Abend-Check-in vom Vortag oben auf der Achse zeigt das Befinden des Vortags (B3)', () => {
    const D2 = '2026-12-02';
    const evening = entry('ev', ts(1, 22, 10), { 'Was ist passiert?': ['schlafen gegangen'] });
    const health = { [D2]: { date: D2, wake: '06:40', sleepStart: '22:40', source: 'health' as const } };
    const days = { [DAY]: { moodEvening: 5 }, [D2]: { moodEvening: 1 } };
    const it = buildDayTimeline(input([evening], { health, days }), D2, NOW).items.find((x) => x.id === 'ev')!;
    expect(it).toMatchObject({ kind: 'evening', mood: 5 });
    expect(it.aria).toContain('Befinden sehr gut');
    // ohne Vortag in den Daten: kein Gesicht (nicht das Befinden des angesehenen Tages)
    const bare = buildDayTimeline(input([evening], { health, days: { [D2]: { moodEvening: 1 } } }), D2, NOW).items.find((x) => x.id === 'ev')!;
    expect(bare.mood).toBeUndefined();
  });
  it('D-038: Mittag und Abend zeigen die Gefühle ihres eigenen Moments', () => {
    const midday = entry('mi', ts(1, 13), { 'Was ist passiert?': ['Mittags-Check'] });
    const evening = entry('ab', ts(1, 21), { 'Was ist passiert?': ['schlafen gegangen'] });
    const days = { [DAY]: { moodMidday: 4, moodEvening: 3, mood: 3, feelingsMidday: ['ruhig'], feelingsEvening: ['gereizt', 'müde'] } };
    const items = buildDayTimeline(input([midday, evening], { days }), DAY, NOW).items;
    const mi = items.find((x) => x.id === 'mi')!;
    const ab = items.find((x) => x.id === 'ab')!;
    expect(mi).toMatchObject({ kind: 'midday', mood: 4 });
    expect(mi.facts).toContain('ruhig');
    expect(mi.facts.join(' ')).not.toContain('gereizt');
    expect(mi.aria).toContain('Gefühle ruhig');
    expect(ab).toMatchObject({ kind: 'evening', mood: 3 });
    expect(ab.facts).toContain('gereizt, müde');
    expect(ab.facts.join(' ')).not.toContain('ruhig');
    // alte Tagesliste: beim Mittag
    const old = buildDayTimeline(input([midday, evening], { days: { [DAY]: { mood: 4, feelings: ['müde'] } } }), DAY, NOW).items;
    expect(old.find((x) => x.id === 'mi')!.facts).toContain('müde');
    expect(old.find((x) => x.id === 'ab')!.facts).not.toContain('müde');
  });
  it('Tageswerte-Einträge stehen nicht auf der Achse, nur als Leiste oben', () => {
    const daily = entry('d', ts(1, 12), { Kopfschmerz: 1 }, { daily: true });
    const tl = buildDayTimeline(input([daily]), DAY, NOW);
    expect(tl.items).toEqual([]);
    expect(tl.allDay.map((c) => c.key)).toEqual(['daily']);
  });
});

describe('Tageswerte oben', () => {
  it('Schlaf, Schritte, Befinden, Energie, Wetter mit Luftdruck, Arzttermin, abgeschlossen', () => {
    const tl = buildDayTimeline(
      input([], {
        health: { [DAY]: { date: DAY, wake: '06:40', sleepStart: '23:10', sleepHours: 7.2, steps: 8432, source: 'health' } },
        days: { [DAY]: { mood: 4, energy: 3, closed: true } },
        weather: { [DAY]: { date: DAY, tmax: 4.4, tmin: -2.2, pressureDelta: -7 } },
        profile: { appointment: DAY, appointmentWith: 'Hausarzt' },
      }),
      DAY,
      NOW,
    );
    expect(tl.allDay.map((c) => c.text)).toEqual(['☾ 7,2 h', '8 432 Schritte', 'gut', 'Energie 3/5', '4° / −2° · Luftdruck ↓', 'Arzttermin · Hausarzt', 'Tag abgeschlossen ✓']);
    expect(tl.allDay[0].action).toBe('sleep');
    expect(stepsText(12345678)).toBe('12 345 678');
  });
  it('leerer Tag: Achse 04:00–04:00 mit 25 Linien, nichts darauf', () => {
    const tl = buildDayTimeline(input([]), DAY, NOW);
    expect(tl).toMatchObject({ empty: true, allDay: [], items: [], from: ms(1, 4), to: ms(2, 4), height: 24 * HOUR_PX });
    expect(tl.hours).toHaveLength(25);
    expect(tl.hours[0].label).toBe('04:00');
    expect(tl.firstAt).toBeUndefined();
    expect(tl.nowAt).toBeUndefined();
  });
});

describe('Sommerzeit: echte Stunden auf der Achse', () => {
  it('Tag vor der Umstellung im März hat 23 Stunden (02:00 fehlt)', () => {
    const { from, to } = axisRange('2026-03-28');
    const hours = axisHours(from, to);
    expect(hours).toHaveLength(24);
    expect(hours.map((h) => h.label)).not.toContain('02:00');
    expect(hours.at(-1)!.top).toBe(23 * HOUR_PX);
  });
  it('Tag vor der Umstellung im Oktober hat 25 Stunden (02:00 zweimal)', () => {
    const { from, to } = axisRange('2026-10-24');
    const hours = axisHours(from, to);
    expect(hours).toHaveLength(26);
    expect(hours.filter((h) => h.label === '02:00')).toHaveLength(2);
  });
  it('29.03. mit Einschlafen am Vorabend: die Nacht über die Umstellung ist eine Stunde kürzer', () => {
    const day = '2026-03-29';
    const tl = buildDayTimeline(input([], { health: { [day]: { date: day, wake: '07:00', sleepStart: '23:00', source: 'health' } } }), day, NOW);
    expect(tl.bands[0].height).toBe(7 * HOUR_PX);
    expect(tl.bands[0].label).toBe('Schlaf 23:00–07:00 · 7 h');
    const tl2 = buildDayTimeline(input([], { health: { '2026-10-25': { date: '2026-10-25', wake: '07:00', sleepStart: '23:00', source: 'health' } } }), '2026-10-25', NOW);
    expect(tl2.bands[0].height).toBe(9 * HOUR_PX);
  });
});

describe('Spalten wie bei Google Calendar (layoutLanes)', () => {
  const p = (start: number, long = false, end = start) => ({ start, end, long });
  const h = 3600e3;
  it('ohne Überschneidung: eine Spalte', () => {
    const r = layoutLanes([p(0), p(2 * h), p(4 * h)], POINT_MS);
    expect(r.placed.map((x) => [x.lane, x.lanes])).toEqual([[0, 1], [0, 1], [0, 1]]);
    expect(r.overflow).toEqual([]);
  });
  it('drei gleichzeitige Karten: drei Spalten', () => {
    const r = layoutLanes([p(0), p(0), p(10 * 60e3)], POINT_MS);
    expect(r.placed.map((x) => x.lane).sort()).toEqual([0, 1, 2]);
    expect(r.placed.every((x) => x.lanes === 3)).toBe(true);
  });
  it('fünf gleichzeitige: zwei Spalten und „+3“', () => {
    const r = layoutLanes([p(0), p(0), p(0), p(0), p(0)], POINT_MS, MAX_LANES);
    expect(r.placed).toHaveLength(2);
    expect(r.placed.map((x) => x.lane).sort()).toEqual([0, 1]);
    expect(r.overflow).toHaveLength(1);
    expect(r.overflow[0]).toMatchObject({ lane: 2, lanes: 3 });
    expect(r.overflow[0].items).toHaveLength(3);
  });
  it('ein langer Block bleibt links, Karten daneben', () => {
    const r = layoutLanes([p(-10 * 60e3), p(0, true, 3 * h), p(h)], POINT_MS);
    const block = r.placed.find((x) => x.long)!;
    expect(block.lane).toBe(0);
    expect(r.placed.filter((x) => !x.long).every((x) => x.lane === 1 && x.lanes === 2)).toBe(true);
  });
  it('Karten im Abstand von mehr als ihrer Höhe teilen sich keine Breite', () => {
    const r = layoutLanes([p(0), p(POINT_MS)], POINT_MS);
    expect(r.placed.every((x) => x.lanes === 1)).toBe(true);
  });
  it('Skifahren mit Karten darüber: Block wird Streifen links, Karten volle Breite daneben; Beschwerden vor Toilette und Tee (T2)', () => {
    const es = [
      entry('ski', ts(1, 10), { 'Was ist passiert?': ['Bewegung'] }, { activity: { name: 'Skifahren', minutes: 180 } }),
      entry('to', ts(1, 11, 5), { 'Was ist passiert?': ['Toilette'] }),
      entry('tee', ts(1, 11, 10), { 'Was ist passiert?': ['Medikament genommen'], Medikamente: 'Tee' }),
      entry('kopf', ts(1, 11, 15), { Kopfschmerz: 3 }, { symptomDetails: { [id('Kopfschmerz')]: { note: 'stechend links' } } }),
      entry('es', ts(1, 16), { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Suppe' }),
    ];
    const tl = buildDayTimeline(input(es), DAY, NOW);
    const by = (x: string) => tl.items.find((i) => i.id === x);
    expect(by('ski')).toMatchObject({ long: true, strip: true, lane: 0, height: 3 * HOUR_PX });
    // zwei Karten nebeneinander, beide neben dem Streifen; die Beschwerde mit Notiz ist eine davon
    expect(by('kopf')).toMatchObject({ inset: 1, lanes: 2 });
    expect([by('to'), by('tee')].filter(Boolean)).toHaveLength(1);
    expect(tl.overflow).toHaveLength(1);
    expect(tl.overflow[0].items.map((x) => x.kind)).toEqual([expect.stringMatching(/toilet|med/)]);
    // später, ohne Block: keine Einrückung, volle Breite
    expect(by('es')).toMatchObject({ lane: 0, lanes: 1 });
    expect(by('es')!.inset).toBeUndefined();
  });
  it('Block ohne Karten darüber bleibt ein breiter Block', () => {
    const tl = buildDayTimeline(input([entry('ski', ts(1, 10), {}, { activity: { name: 'Skifahren', minutes: 60 } }), entry('es', ts(1, 12), { 'Was ist passiert?': ['gegessen'] })]), DAY, NOW);
    expect(tl.items.find((i) => i.id === 'ski')!.strip).toBeUndefined();
  });
  it('in der Ansicht: sechs Einträge um 14 Uhr ergeben „+4“', () => {
    const es = Array.from({ length: 6 }, (_, i) => entry(`x${i}`, ts(1, 14, i), { Kopfschmerz: 1 }));
    const tl = buildDayTimeline(input(es), DAY, NOW);
    expect(tl.items).toHaveLength(2);
    expect(tl.overflow[0].items).toHaveLength(4);
    expect(tl.overflow[0].top).toBeCloseTo((10 + 2 / 60) * HOUR_PX);
  });
});

describe('VERBESSERN: erster Blick, Streifen, Reihenfolge, Beschriftungen', () => {
  it('TAG-1: Armband-Schlaf 23:20–07:10 – der Tag öffnet beim Aufwachen, nicht in der Nacht', () => {
    const es = [
      entry('klo', ts(1, 0, 40), { 'Was ist passiert?': ['Toilette'] }),
      entry('m', ts(1, 7, 25), { 'Was ist passiert?': ['aufgestanden'] }),
      entry('es', ts(1, 12, 30), { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Suppe' }),
    ];
    const tl = buildDayTimeline(input(es, { health: { [DAY]: { date: DAY, wake: '07:10', sleepStart: '23:20', source: 'health' } } }), DAY, NOW);
    expect(tl.firstAt).toBe(ms(30, 23, 20, 11));
    expect(tl.dayAt).toBe(ms(1, 7, 10));
    expect(tl.dayAt).toBeLessThanOrEqual(ms(1, 7, 25));
    // ohne Schlaf: die erste Karte ab 04:00; leerer Tag: nichts
    expect(buildDayTimeline(input(es.slice(1)), DAY, NOW).dayAt).toBe(ms(1, 7, 25));
    expect(buildDayTimeline(input([]), DAY, NOW).dayAt).toBeUndefined();
  });
  it('TAG-2: Karte 14:20 und laufende Sauna ab 15:00 – kein Streifen, beide volle Breite untereinander', () => {
    const today = '2026-12-04';
    const now = new Date(2026, 11, 4, 15, 30);
    const es = [entry('er', ts(4, 14, 20), { Erschöpfung: 3 }), entry('sa', ts(4, 15), {}, { activity: { name: 'Sauna', ongoing: true } })];
    const tl = buildDayTimeline(input(es), today, now);
    const sa = tl.items.find((i) => i.id === 'sa')!;
    expect(sa.strip).toBeUndefined();
    expect(sa).toMatchObject({ ongoing: true, lanes: 1 });
    expect(tl.items.find((i) => i.id === 'er')).toMatchObject({ lanes: 1 });
    expect(tl.items.find((i) => i.id === 'er')!.inset).toBeUndefined();
  });
  it('TAG-2: kurzer Block (60 Min) mit Karte darin bekommt eine eigene Spalte statt eines Streifens', () => {
    const es = [entry('sp', ts(1, 15), {}, { activity: { name: 'Spazieren', minutes: 60 } }), entry('es', ts(1, 15, 20), { 'Was ist passiert?': ['gegessen'] })];
    const tl = buildDayTimeline(input(es), DAY, NOW);
    expect(tl.items.find((i) => i.id === 'sp')).toMatchObject({ long: true, lanes: 2, lane: 0 });
    expect(tl.items.find((i) => i.id === 'sp')!.strip).toBeUndefined();
    expect(tl.items.find((i) => i.id === 'es')).toMatchObject({ lanes: 2, lane: 1 });
  });
  it('TAG-2: Karte, die nur 1 Min in einen langen Block ragt, macht ihn nicht zum Streifen', () => {
    const es = [entry('k', ts(1, 9, 20), { Kopfschmerz: 1 }), entry('ar', ts(1, 10), {}, { activity: { name: 'Arbeit', minutes: 480 } })];
    const tl = buildDayTimeline(input(es), DAY, NOW);
    expect(tl.items.find((i) => i.id === 'ar')!.strip).toBeUndefined();
    expect(tl.items.find((i) => i.id === 'k')!.inset).toBeUndefined();
  });
  it('TAG-8: mehrere Beschwerden – die stärkste zuerst, überall gleich; TAG-9: kurzer Titel für schmale Karten', () => {
    const e = entry('k', ts(1, 11, 15), { Halskratzen: 1, Kopfschmerz: 2 }, { symptomDetails: { [id('Kopfschmerz')]: { note: 'stechend' }, [id('Halskratzen')]: { note: 'kalte Luft' } } });
    const meal = entry('es', ts(1, 12, 30), { 'Was ist passiert?': ['gegessen'], 'Was gegessen?': 'Kaiserschmarrn' });
    const tl = buildDayTimeline(input([e, meal]), DAY, NOW);
    const it = tl.items.find((x) => x.id === 'k')!;
    expect(it.complaints.map((c) => c.label)).toEqual(['Kopfschmerz', 'Halskratzen']);
    expect(it.headline).toBe('Kopfschmerz mittel, Halskratzen leicht');
    expect(it.short).toBe('Kopfschmerz +1');
    expect(it.aria).toContain('Notiz: Kopfschmerz: „stechend“; Halskratzen: „kalte Luft“');
    expect(tl.items.find((x) => x.id === 'es')!.short).toBe('Kaiserschmarrn');
  });
  it('R2-3: schmale Aktivität – die Dauer bricht nicht um (feste Leerzeichen nur im kurzen Titel)', () => {
    const walk = entry('sp', ts(1, 15), { 'Was ist passiert?': ['Bewegung'] }, { activity: { name: 'Spazieren', minutes: 30 } });
    const ski = entry('sk', ts(1, 9), { 'Was ist passiert?': ['Bewegung'] }, { activity: { name: 'Skifahren', minutes: 90 } });
    const tl = buildDayTimeline(input([walk, ski]), DAY, NOW);
    const w = tl.items.find((x) => x.id === 'sp')!;
    expect(w.headline).toBe('Spazieren · 30 Min');
    expect(w.short).toBe('Spazieren · 30\u00a0Min');
    expect(tl.items.find((x) => x.id === 'sk')!.short).toBe('Skifahren · 1½\u00a0Std');
    expect(noBreakDuration('Arbeit · 1 Std 20 Min · anstrengend')).toBe('Arbeit · 1\u00a0Std\u00a020\u00a0Min · anstrengend');
  });
  it('TAG-7: Schlaf-Schildchen rutscht nach unten, wenn nachts eine Karte oben liegt; Marke unter einer Karte ohne Text', () => {
    const es = [
      entry('klo', ts(1, 0, 40), { 'Was ist passiert?': ['Toilette'] }),
      entry('m', ts(1, 7, 30), { 'Was ist passiert?': ['aufgestanden'], 'Aufgestanden um': '07:30' }),
    ];
    const tl = buildDayTimeline(input(es, { health: { [DAY]: { date: DAY, wake: '06:40', sleepStart: '00:20', source: 'health' } } }), DAY, NOW);
    expect(tl.bands.find((b) => b.key === 'sleep')).toMatchObject({ labelAt: 'bottom' });
    expect(tl.marks.find((m) => m.key === 'up')).toMatchObject({ quiet: true });
    // ohne Karten in der Nacht bleibt das Schildchen oben
    const calm = buildDayTimeline(input([], { health: { [DAY]: { date: DAY, wake: '06:40', sleepStart: '00:20', source: 'health' } } }), DAY, NOW);
    expect(calm.bands[0].labelAt).toBeUndefined();
  });
});

describe('Antippen einer freien Stelle', () => {
  it('rundet auf 15 Minuten ab und kennt den Tagebuch-Tag', () => {
    const tl = { from: ms(30, 23, 0, 11), to: ms(2, 4) };
    expect(slotAt(tl, 17 * HOUR_PX + 10)).toEqual({ at: ms(1, 16, 0), clock: '16:00', day: DAY });
    expect(slotAt(tl, 17 * HOUR_PX + 50)).toMatchObject({ clock: '16:45' });
    // über der 4-Uhr-Linie: noch der Vortag
    expect(slotAt(tl, HOUR_PX / 2)).toMatchObject({ clock: '23:30', day: '2026-11-30' });
    // unten: nicht über das Ende hinaus
    expect(slotAt(tl, 10000)).toMatchObject({ clock: '03:45', day: DAY });
  });
});

describe('schnell genug', () => {
  it('365 Tage × 12 Einträge: Tages-Index und ein Tag unter 50 ms', () => {
    const es: Entry[] = [];
    const kopf = id('Kopfschmerz');
    for (let d = 0; d < 365; d++)
      for (let i = 0; i < 12; i++)
        es.push({ id: `p${d}-${i}`, trackerId: t.id, timestamp: new Date(2025, 11, 1 + d, 6 + i, 15).toISOString(), values: { [kopf]: (i % 3) + 1 } });
    const t0 = performance.now();
    const byDay = entriesByDay(es);
    const tl = buildDayTimeline(input([...(byDay.get('2026-06-01') ?? []), ...(byDay.get('2026-05-31') ?? [])]), '2026-06-01', NOW);
    const took = performance.now() - t0;
    expect(tl.items.length + tl.overflow.reduce((n, o) => n + o.items.length, 0)).toBe(12);
    expect(took).toBeLessThan(50);
  });
});
