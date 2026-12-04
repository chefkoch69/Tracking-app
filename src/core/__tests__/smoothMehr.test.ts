import { describe, expect, it } from 'vitest';
import { flaggedLabs, onePage, onePageText } from '../analysis/onePage';
import { factorsOf } from '../analysis/impacts';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { AppData, Entry, LabValue } from '../model/types';

// Nur synthetische Testdaten.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;

describe('MEHR-1: auffällige Laborwerte nur, wenn sie noch aktuell sind', () => {
  let n = 0;
  const lab = (date: string, name: string, value: number, low: number, high: number): LabValue => ({ id: `l${n++}`, date, lab: 'Testlabor', name, value, low, high, unit: 'x' });
  const befund = (date: string, crp: number, fer: number, vitd: number) => [lab(date, 'CRP', crp, 0, 5), lab(date, 'Ferritin', fer, 30, 400), lab(date, 'Vitamin D', vitd, 30, 100)];
  const labs = [...befund('2026-03-10', 2, 50, 40), ...befund('2026-07-02', 7, 25, 22), ...befund('2026-11-20', 1, 41, 35)];
  const data = { version: 1, trackers: [t], entries: [], days: {}, labs } as unknown as AppData;

  it('ein späterer normaler Befund im Zeitraum verdrängt den alten auffälligen (30 und 90 Tage)', () => {
    expect(onePage(data, [t], '2026-11-05', '2026-12-04').labs).toEqual([]);
    expect(onePage(data, [t], '2026-09-06', '2026-12-04').labs).toEqual([]);
    expect(onePageText(data, [t], '2026-09-06', '2026-12-04')).not.toContain('AUFFÄLLIGE LABORWERTE');
  });

  it('ohne Befund im Zeitraum: die letzten Messungen davor – aber nur, wenn sie noch auffällig sind', () => {
    // Zeitraum vor dem 20.11.: der Juli-Befund ist der letzte → auffällig
    expect(onePage(data, [t], '2026-10-01', '2026-10-30').labs.map((l) => l.name)).toEqual(['CRP', 'Ferritin', 'Vitamin D']);
    // Zeitraum nach dem 20.11. ohne eigenen Befund: neueste Messung ist normal → nichts
    expect(onePage(data, [t], '2026-11-25', '2026-12-04').labs).toEqual([]);
  });

  it('ein neuerer Befund mit nur einem Wert: andere, nicht neu gemessene auffällige Werte bleiben', () => {
    const partial = [...befund('2026-07-02', 7, 25, 22), lab('2026-08-01', 'CRP', 1, 0, 5)];
    const r = flaggedLabs(partial, '2026-10-01', '2026-10-30');
    expect(r.map((l) => [l.date, l.name])).toEqual([
      ['2026-07-02', 'Ferritin'],
      ['2026-07-02', 'Vitamin D'],
    ]);
  });

  it('auffällig im Zeitraum, danach (nach dem Zeitraum) normal: zählt für diesen Zeitraum', () => {
    expect(flaggedLabs(labs, '2026-06-20', '2026-07-10').map((l) => l.name)).toEqual(['CRP', 'Ferritin', 'Vitamin D']);
  });
});

describe('MEHR-8: keine doppelte Zeile „Kaffee“ und „Kaffee & Koffein“', () => {
  const drink = id('Was getrunken?');
  const mk = (d: number, v: string): Entry => ({ id: `d${d}`, trackerId: t.id, timestamp: new Date(2026, 10, d, 9).toISOString(), values: { [drink]: v } });

  it('Gruppe mit denselben Tagen wie ein Lebensmittel darin fällt weg', () => {
    const es = [1, 2, 3, 4].map((d) => mk(d, d % 2 ? 'Kaffee, Wasser' : 'Wasser'));
    const labels = factorsOf([t], es).map((f) => f.label);
    expect(labels).toContain('Kaffee');
    expect(labels).not.toContain('Kaffee & Koffein');
  });

  it('Gruppe bleibt, wenn sie mehr Tage umfasst als jedes einzelne Lebensmittel', () => {
    const es = [mk(1, 'Kaffee'), mk(2, 'Espresso'), mk(3, 'Kaffee'), mk(4, 'Wasser')];
    const f = factorsOf([t], es);
    expect(f.find((x) => x.label === 'Kaffee & Koffein')?.days.size).toBe(3);
  });
});
