import { afterEach, describe, expect, it } from 'vitest';
import { currentStreak, fieldStats, symptomTrend } from '../analysis/analytics';
import { trendInsights } from '../analysis/insights';
import { daysUntil, insightReadiness } from '../diary/feedback';
import { slotsForDay } from '../diary/schedule';
import { TEMPLATES, makeField, trackerFromTemplate } from '../fields/templates';
import type { Entry, FieldValue, Tracker } from '../model/types';

/** „Heute“ ist in den Auswertungen der Tagebuch-Tag: um 01:30 zählt noch der Vortag (wie auf dem Bildschirm). */
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const night = at(24, 1, 30); // 24.11., 01:30 → Tagebuch-Tag 23.11.
let n = 0;
const entry = (t: Tracker, when: Date, values: Record<string, FieldValue> = {}): Entry => ({ id: `e${++n}`, trackerId: t.id, timestamp: when.toISOString(), values });

describe('Auswertungen um 01:30 rechnen mit dem Tagebuch-Tag', () => {
  const pushups = trackerFromTemplate(TEMPLATES.find((t) => t.key === 'pushups')!);
  const count = pushups.fields[0];

  it('currentStreak: der laufende Tagebuch-Tag zählt mit', () => {
    const es = [21, 22, 23].map((d) => entry(pushups, at(d, 20), { [count.id]: 10 }));
    expect(currentStreak(es, night)).toBe(3);
  });

  it('fieldStats: die letzten 7 Tage enden am Tagebuch-Tag', () => {
    // 17.11. gehört zu den letzten 7 Tagebuch-Tagen (17.–23.11.), nach Kalendertag (18.–24.11.) nicht.
    const es = [entry(pushups, at(17, 20), { [count.id]: 100 }), entry(pushups, at(23, 20), { [count.id]: 10 })];
    expect(fieldStats(count, es, night).trend).toEqual({ recent: 55, previous: null });
  });

  it('symptomTrend: letzter Tag ist der Tagebuch-Tag', () => {
    const pain = makeField('scale', 'Kopfschmerz', { min: 0, max: 3, polarity: 'higher-worse' });
    const t: Tracker = { ...trackerFromTemplate(TEMPLATES.find((x) => x.key === 'pushups')!), id: 'sym', fields: [pain] };
    const trend = symptomTrend(t, [entry(t, at(23, 21), { [pain.id]: 2 })], 7, night);
    expect(trend.days[trend.days.length - 1]).toBe('2026-11-23');
  });

  it('trendInsights: Fenster enden am Tagebuch-Tag', () => {
    const mood = makeField('scale', 'Kopfschmerz', { min: 0, max: 3, polarity: 'higher-worse' });
    const t: Tracker = { ...pushups, id: 'ti', fields: [mood] };
    // 14 Tage zuvor (27.10.–09.11.) wenig, die letzten 14 Tagebuch-Tage (10.11.–23.11.) viel.
    const es: Entry[] = [];
    for (let i = 0; i < 28; i++) {
      const d = new Date(2026, 9, 27 + i, 20);
      es.push(entry(t, d, { [mood.id]: i < 14 ? 0 : 3 }));
    }
    const atNight = trendInsights(t, es, night);
    const atEvening = trendInsights(t, es, at(23, 22));
    expect(atNight.map((i) => i.title)).toEqual(atEvening.map((i) => i.title));
    expect(atNight.length).toBeGreaterThan(0);
  });

  it('insightReadiness und daysUntil', () => {
    const t = { ...pushups, id: 'ir' };
    // 27.10. liegt 27 Tagebuch-Tage vor dem 23.11. und zählt noch mit.
    expect(insightReadiness([t], [entry(t, at(23, 20)), entry(t, new Date(2026, 9, 27, 12))], night).days).toBe(2);
    expect(daysUntil('2026-11-23', night)).toBe(0);
    expect(daysUntil('2026-11-24', night)).toBe(1);
  });
});

// Node erlaubt das Umstellen der Zeitzone zur Laufzeit über process.env.TZ.
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;

describe('Erinnerungs-Slots in der Nacht der Zeitumstellung', () => {
  const before = env.TZ;
  afterEach(() => {
    if (before === undefined) delete env.TZ;
    else env.TZ = before;
  });

  it('liefert keinen Zeitpunkt doppelt (02:30 gibt es Ende März nicht)', () => {
    env.TZ = 'Europe/Berlin';
    const schedule = { ...trackerFromTemplate(TEMPLATES.find((x) => x.key === 'pushups')!).schedule, mode: 'interval' as const, intervalMinutes: 60, intervalStart: '01:30', intervalEnd: '04:30', weekdays: [0, 1, 2, 3, 4, 5, 6] };
    const slots = slotsForDay(schedule, new Date(2026, 2, 29));
    const times = slots.map((s) => s.getTime());
    expect(new Set(times).size).toBe(times.length);
    expect(slots.map((s) => `${s.getHours()}:${s.getMinutes()}`)).toEqual(['1:30', '3:30', '4:30']);
  });
});
