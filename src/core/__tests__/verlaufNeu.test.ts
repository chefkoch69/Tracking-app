import { describe, expect, it } from 'vitest';
import {
  againEntry,
  calendarWeeks,
  changeOf,
  complaintDetail,
  complaintStrips,
  hasToday,
  moodCounts,
  moodOfDay,
  recentDays,
  verlaufIndex,
} from '../analysis/verlauf';
import { fieldByLabel } from '../diary/moments';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { addDays, dayKey, parseDayKey } from '../model/dates';
import type { AppData, BodyObservation, DayNote, Entry, FieldValue, Tracker } from '../model/types';

/** D-028 Schritt 3: Rechenteil des neuen Verlaufs – nur synthetische Testdaten, Ortszeit. */

const tpl = (): Tracker => ({ ...trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!), quick: true });
let n = 0;
const entry = (t: Tracker, day: string, values: Record<string, FieldValue>, body?: BodyObservation[], hour = 12): Entry => ({
  id: `e${n++}`,
  trackerId: t.id,
  timestamp: new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).toISOString(),
  values,
  ...(body ? { body } : {}),
});
const back = (end: string, o: number) => dayKey(addDays(parseDayKey(end), -o));
const data = (t: Tracker, entries: Entry[], days: Record<string, DayNote> = {}): AppData => ({ trackers: [t], entries, days }) as unknown as AppData;
const END = '2026-12-04'; // Freitag

describe('Befinden eines Tages', () => {
  it('nimmt 1–5, sonst die 1–10-Stimmung umgerechnet', () => {
    expect(moodOfDay({ mood: 4 } as DayNote)).toBe(4);
    expect(moodOfDay({ moodScore: 7 } as DayNote)).toBe(4);
    expect(moodOfDay({ moodScore: 2 } as DayNote)).toBe(1);
    expect(moodOfDay({ note: 'x' } as DayNote)).toBeUndefined();
    expect(moodOfDay(undefined)).toBeUndefined();
  });
});

describe('Kalender (4 Wochen / 3 Monate)', () => {
  it('volle Wochen Mo–So, Tage vor dem Zeitraum und nach heute sind Platzhalter, Farbe = Befinden', () => {
    const t = tpl();
    const d = data(t, [entry(t, back(END, 2), {})], { [END]: { date: END, mood: 2 } as DayNote, [back(END, 1)]: { date: back(END, 1), moodScore: 9 } as DayNote });
    const idx = verlaufIndex(d, back(END, 27), END);
    const weeks = calendarWeeks(idx, END, 28);
    // 7.11. (Sa) bis 4.12. (Fr): Mo 2.11. … So 6.12. = 5 Wochen
    expect(weeks).toHaveLength(5);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0].date).toBe('2026-11-02');
    expect(weeks[0][4]).toMatchObject({ date: '2026-11-06', inRange: false });
    expect(weeks[0][5]).toMatchObject({ date: '2026-11-07', inRange: true });
    const cells = weeks.flat();
    expect(cells.find((c) => c.date === END)).toMatchObject({ mood: 2, future: false, tracked: true });
    expect(cells.find((c) => c.date === back(END, 1))!.mood).toBe(5);
    // eingetragen, aber ohne Befinden: kein Farbwert (gestreift), aber „eingetragen“
    expect(cells.find((c) => c.date === back(END, 2))).toMatchObject({ mood: undefined, tracked: true });
    expect(cells.filter((c) => c.future).map((c) => c.date)).toEqual(['2026-12-05', '2026-12-06']);
    expect(cells.find((c) => c.date === '2026-12-01')!.monthStart).toBe(true);
    expect(cells.filter((c) => c.inRange)).toHaveLength(28);
  });

  it('3 Monate = 91 Tage in 14 Wochen; zählt gute, mittlere, schwere und leere Tage', () => {
    const t = tpl();
    const days: Record<string, DayNote> = {};
    for (let o = 0; o < 10; o++) days[back(END, o)] = { date: back(END, o), mood: o < 5 ? 4 : o < 8 ? 3 : 1 } as DayNote;
    const idx = verlaufIndex(data(t, [], days), back(END, 90), END);
    const weeks = calendarWeeks(idx, END, 91);
    expect(weeks.flat().filter((c) => c.inRange)).toHaveLength(91);
    expect(weeks).toHaveLength(14);
    expect(moodCounts(idx, END, 28)).toEqual({ good: 5, okay: 3, bad: 2, none: 18 });
  });
});

describe('Beschwerden als Streifen', () => {
  it('Pfeil erst ab 3 Tagen Unterschied, ohne Daten davor kein Vergleich', () => {
    expect(changeOf(11, 7, 20)).toBe('more');
    expect(changeOf(9, 7, 20)).toBe('same');
    expect(changeOf(8, 12, 20)).toBe('less');
    expect(changeOf(6, 8, 20)).toBe('same');
    expect(changeOf(5, 0, 0)).toBeUndefined();
    expect(changeOf(5, 0, 3)).toBe('more');
  });

  it('je Tag die stärkste Stufe; Lücken (null) und eingetragene Tage ohne Beschwerde (0) getrennt', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const entries = [
      entry(t, END, { [kopf]: 1 }, undefined, 9),
      entry(t, END, { [kopf]: 3 }, undefined, 18),
      entry(t, back(END, 1), { [kopf]: 0 }),
      entry(t, back(END, 3), { [kopf]: 0.5 }),
    ];
    const idx = verlaufIndex(data(t, entries), back(END, 55), END);
    const [s] = complaintStrips(idx, END, 28);
    expect(s).toMatchObject({ key: 'f:Kopfschmerz', label: 'Kopfschmerz', days: 2, prevDays: 0, change: undefined });
    expect(s.cells).toHaveLength(28);
    expect(s.cells.slice(-4)).toEqual([0.5, null, 0, 3]);
  });

  it('Körper-Stellen nach Region und Merkmal: Kälte und Schmerz am selben Fuß getrennt', () => {
    const t = tpl();
    const entries = [
      entry(t, END, {}, [
        { region: 'fuss-l', feature: 'kaelte', level: 1 },
        { region: 'fuss-l', feature: 'schmerz', score: 7, level: 3 },
      ]),
      entry(t, back(END, 1), {}, [{ region: 'fuss-l', feature: 'kaelte', level: 2 }]),
      // Schieber 0 = keine Beschwerde
      entry(t, back(END, 2), {}, [{ region: 'fuss-l', feature: 'schmerz', score: 0 }]),
    ];
    const strips = complaintStrips(verlaufIndex(data(t, entries), back(END, 55), END), END, 28);
    expect(strips.map((s) => [s.key, s.label, s.tag, s.days])).toEqual([
      ['b:fuss-l|kaelte', 'Fuß links', 'Kälte', 2],
      ['b:fuss-l|schmerz', 'Fuß links', 'Schmerz', 1],
    ]);
    // der Tag mit nur Kälte zählt als eingetragen (0), nicht als Lücke
    expect(strips[1].cells.slice(-3)).toEqual([0, 0, 3]);
    expect(strips[1].cells[0]).toBeNull();
  });

  it('aus Tagebuch-Feldern abgeleitete Stellen (Kopf aus „Kopfschmerz“) zählen nicht doppelt', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const strips = complaintStrips(verlaufIndex(data(t, [entry(t, END, { [kopf]: 2 })]), back(END, 55), END), END, 28);
    expect(strips.map((s) => s.key)).toEqual(['f:Kopfschmerz']);
  });

  it('mehr oder weniger als in den 4 Wochen davor, häufigste zuerst', () => {
    const t = tpl();
    const kopf = fieldByLabel(t, 'Kopfschmerz')!.id;
    const bauch = fieldByLabel(t, 'Bauchschmerz')!.id;
    const entries: Entry[] = [];
    // jetzt: Bauch an 11 Tagen, Kopf an 8; davor: Bauch an 7, Kopf an 12
    for (let o = 0; o < 28; o++) entries.push(entry(t, back(END, o), { [bauch]: o < 11 ? 2 : 0, [kopf]: o < 8 ? 1 : 0 }));
    for (let o = 28; o < 56; o++) entries.push(entry(t, back(END, o), { [bauch]: o < 35 ? 1 : 0, [kopf]: o < 40 ? 1 : 0 }));
    const strips = complaintStrips(verlaufIndex(data(t, entries), back(END, 55), END), END, 28);
    expect(strips.map((s) => [s.label, s.days, s.prevDays, s.change])).toEqual([
      ['Bauchschmerz', 11, 7, 'more'],
      ['Kopfschmerz', 8, 12, 'less'],
    ]);
  });

  it('ein Jahr Daten: Index und Streifen bleiben schnell', () => {
    const t = tpl();
    const ids = ['Kopfschmerz', 'Bauchschmerz', 'Müdigkeit', 'Übelkeit'].map((l) => fieldByLabel(t, l)!.id);
    const entries: Entry[] = [];
    const days: Record<string, DayNote> = {};
    for (let o = 0; o < 365; o++) {
      const k = back(END, o);
      days[k] = { date: k, mood: 1 + (o % 5) } as DayNote;
      for (let h = 8; h < 20; h += 3) entries.push(entry(t, k, Object.fromEntries(ids.map((id, i) => [id, (o + i + h) % 4])), o % 3 ? undefined : [{ region: 'knie-r', feature: 'schmerz', level: 2 }], h));
    }
    const d = data(t, entries, days);
    const t0 = performance.now();
    const idx = verlaufIndex(d, back(END, 181), END);
    const strips = complaintStrips(idx, END, 91);
    calendarWeeks(idx, END, 91);
    complaintDetail(d, 'b:knie-r|schmerz', END, 91, idx);
    expect(performance.now() - t0).toBeLessThan(400);
    expect(strips).toHaveLength(5);
  });
});

describe('Letzte Tage', () => {
  it('Tage mit Einträgen oder Tageswerten bis heute, neueste zuerst', () => {
    const t = tpl();
    const d = data(t, [entry(t, back(END, 5), {}), entry(t, back(END, 1), {})], { [back(END, 3)]: { date: back(END, 3), note: 'Spaziergang' } as DayNote, [back(END, 2)]: { date: back(END, 2) } as DayNote });
    expect(recentDays(d, END, 3)).toEqual([back(END, 1), back(END, 3), back(END, 5)]);
    expect(recentDays(d, END)).toHaveLength(3);
  });
});

describe('Einzelheiten einer Beschwerde', () => {
  it('Stelle am Körper: seit wann, an X von Y Tagen, meist, schlimmer/besser, letzte Einträge', () => {
    const t = tpl();
    const knie = (o: Partial<BodyObservation>): BodyObservation[] => [{ region: 'knie-r', feature: 'schmerz', ...o }];
    const entries = [
      entry(t, back(END, 40), {}, knie({ score: 5, level: 2, worse: ['Treppe'] })),
      entry(t, back(END, 9), {}, knie({ score: 4, level: 2, quality: ['stechend'], worse: ['Treppe', 'langem Sitzen'], better: ['Bewegung'] })),
      entry(t, back(END, 2), {}, knie({ score: 6, level: 2, quality: ['stechend'], note: ' nach Joggen ' })),
      entry(t, back(END, 1), {}, knie({ score: 8, level: 3, quality: ['dumpf'] })),
      entry(t, END, {}),
    ];
    const d = data(t, entries);
    const det = complaintDetail(d, 'b:knie-r|schmerz', END, 28)!;
    expect(det.info).toMatchObject({ label: 'Knie rechts', tag: 'Schmerz' });
    expect(det.firstDay).toBe(back(END, 40));
    expect(det.lastDay).toBe(back(END, 1));
    expect([det.days, det.tracked, det.length]).toEqual([3, 4, 28]);
    expect(det.typical).toBe(2);
    expect(det.qualities).toEqual(['stechend', 'dumpf']);
    expect(det.worse).toEqual(['Treppe', 'langem Sitzen']);
    expect(det.better).toEqual(['Bewegung']);
    expect(det.moments.map((m) => m.text)).toEqual(['stark · 8/10 · dumpf', 'mittel · 6/10 · stechend', 'mittel · 4/10 · stechend', 'mittel · 5/10']);
    expect(det.moments[1].note).toBe('nach Joggen');
  });

  it('Tagebuch-Feld: Stufe als Wort, schlimmer/besser aus den genauen Angaben', () => {
    const t = tpl();
    const bauch = fieldByLabel(t, 'Bauchschmerz')!.id;
    const e1 = { ...entry(t, back(END, 3), { [bauch]: 1 }), symptomDetails: { [bauch]: { worse: ['Essen'], better: ['Wärme'] } } };
    const e2 = entry(t, back(END, 1), { [bauch]: 2 });
    const det = complaintDetail(data(t, [e1, e2]), 'f:Bauchschmerz', END, 28)!;
    expect(det.moments.map((m) => m.text)).toEqual(['mittel', 'leicht']);
    expect([det.worse, det.better, det.qualities]).toEqual([['Essen'], ['Wärme'], []]);
    expect(complaintDetail(data(t, [e1]), 'f:Gibt es nicht', END, 28)).toBeUndefined();
  });

  it('„Heute wieder“ legt einen neuen Eintrag mit der letzten Stärke an – im gewohnten Format', () => {
    const t = tpl();
    const bauch = fieldByLabel(t, 'Bauchschmerz')!.id;
    const now = new Date(`${END}T15:00:00`);
    const d = data(t, [entry(t, back(END, 1), { [bauch]: 2 }), entry(t, back(END, 2), {}, [{ region: 'knie-r', feature: 'schmerz', score: 6, level: 2, quality: ['stechend'] }])]);
    const field = againEntry(d, complaintDetail(d, 'f:Bauchschmerz', END, 28)!, now)!;
    expect(field).toMatchObject({ trackerId: t.id, timestamp: now.toISOString(), values: { [bauch]: 2 } });
    expect(field.body).toBeUndefined();
    const det = complaintDetail(d, 'b:knie-r|schmerz', END, 28)!;
    const body = againEntry(d, det, now)!;
    expect(body).toMatchObject({ trackerId: t.id, values: {}, body: [{ region: 'knie-r', feature: 'schmerz', level: 2, score: 6 }] });
    expect(hasToday(det, END)).toBe(false);
    const after = data(t, [...d.entries, body]);
    expect(hasToday(complaintDetail(after, 'b:knie-r|schmerz', END, 28)!, END)).toBe(true);
  });
});
