import { describe, expect, it } from 'vitest';
import { activityEntry } from '../diary/activities';
import { symptomSummary } from '../analysis/report';
import { factorsOf, outcomesOf } from '../analysis/impacts';
import { symptomTrend } from '../analysis/analytics';
import { dailyCurves } from '../analysis/curves';
import { experimentEffect } from '../diary/experiments';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { AppData, Entry, Experiment } from '../model/types';

/**
 * REVIEW C1-P1 / D-030: Ein Tag nur mit einer Aktivität ist kein „eingetragener Tag ohne Beschwerden“.
 * Berichte, Kurven, Wirkungen und Ausprobieren dürfen dort keine erfundene 0 einsetzen. Nur synthetische Daten.
 */
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const head = t.fields.find((f) => f.label === 'Kopfschmerz')!;
const food = t.fields.find((f) => f.label === 'Was gegessen?')!;
const at = (d: number, h = 12) => new Date(2026, 10, d, h).toISOString();

const base = (): Entry[] => [1, 2, 3].map((d) => ({ id: `k${d}`, trackerId: t.id, timestamp: at(d), values: { [head.id]: 3 } }));
const ski = (d: number) => activityEntry(t, { timestamp: at(d, 10), activity: { name: 'Skifahren', minutes: 180 } })!;

describe('D-030: reine Aktivitäts-Tage in Auswertungen', () => {
  it('Bericht: kein erfundener Nullwert (Ø 3, 3 Tage)', () => {
    const es = [...base(), ski(4)];
    const row = symptomSummary([t], es, '2026-11-01', '2026-11-04').find((r) => r.field.id === head.id)!;
    expect(row.avg).toBe(3);
    expect(row.daysTracked).toBe(3);
  });

  it('Wirkungen: Tag fehlt im Ergebnis, Bewegung bleibt Faktor', () => {
    const es = [...base(), ski(4)];
    const o = outcomesOf([t], es).find((x) => x.label === 'Kopfschmerz')!;
    expect(o.byDay.has('2026-11-04')).toBe(false);
    const move = factorsOf([t], es).find((f) => f.label === 'Bewegung')!;
    expect(move.days.has('2026-11-04')).toBe(true);
  });

  it('Beschwerden-Verlauf: Lücke statt 0', () => {
    const es = [...base(), ski(4)];
    const s = symptomTrend(t, es, 4, new Date(2026, 10, 4, 18)).series.find((x) => x.field.id === head.id)!;
    expect(s.values).toEqual([3, 3, 3, null]);
    expect(s.avg).toBe(3);
  });

  it('Kurven: Lücke statt 0, Tag zählt nicht als eingetragen', () => {
    const data = { trackers: [t], entries: [...base(), ski(4)], days: {}, health: {} } as unknown as AppData;
    const c = dailyCurves(data, '2026-11-04', 4);
    expect(c.symptoms).toEqual([3, 3, 3, null]);
    expect(c.tracked).toBe(3);
  });

  it('mit weiterem Eintrag oder Befinden am selben Tag gilt weiter 0 (keine Beschwerde)', () => {
    const withFood = [...base(), ski(4), { id: 'f4', trackerId: t.id, timestamp: at(4, 13), values: { [food.id]: 'Brot' } }];
    expect(outcomesOf([t], withFood).find((x) => x.label === 'Kopfschmerz')!.byDay.get('2026-11-04')).toBe(0);
    const withMood = [...base(), ski(4)];
    const days = { '2026-11-04': { date: '2026-11-04', mood: 4 } };
    expect(outcomesOf([t], withMood, days).find((x) => x.label === 'Kopfschmerz')!.byDay.get('2026-11-04')).toBe(0);
    const c = dailyCurves({ trackers: [t], entries: withMood, days, health: {} } as unknown as AppData, '2026-11-04', 4);
    expect(c.symptoms[3]).toBe(0);
  });

  it('alter Eintrag nur mit „Bewegung“ (ohne Aktivität) zählt wie bisher als eingetragen', () => {
    const legacy = ski(4);
    delete (legacy as Partial<Entry>).activity;
    const o = outcomesOf([t], [...base(), legacy]).find((x) => x.label === 'Kopfschmerz')!;
    expect(o.byDay.get('2026-11-04')).toBe(0);
  });

  it('Ausprobieren: reine Aktivitäts-Tage zählen nicht mit', () => {
    const es: Entry[] = [];
    // vorher: 3 Tage Kopfschmerz 3; während: 3 Tage Kopfschmerz 3 und 3 Tage nur Skifahren
    for (const d of [1, 2, 3, 11, 12, 13]) es.push({ id: `h${d}`, trackerId: t.id, timestamp: at(d), values: { [head.id]: 3 } });
    for (const d of [14, 15, 16]) es.push(ski(d));
    const exp: Experiment = { id: 'x', title: 'Versuch', status: 'running', startedAt: '2026-11-10', createdAt: at(1) };
    const eff = experimentEffect(exp, t, es, new Date(2026, 10, 16, 18)).find((x) => x.field.id === head.id)!;
    expect(eff.daysDuring).toBe(3);
    expect(eff.during).toBe(3);
    expect(eff.direction).toBe('same');
  });
});
