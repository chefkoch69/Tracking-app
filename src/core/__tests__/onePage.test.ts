import { describe, expect, it } from 'vitest';
import { onePage } from '../analysis/onePage';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { AppData, Entry } from '../model/types';

// Nur synthetische Testdaten.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
const at = (d: number) => new Date(2026, 10, d, 12).toISOString();
let n = 0;
const e = (d: number, values: Entry['values'], body?: Entry['body']): Entry => ({ id: `x${n++}`, trackerId: t.id, timestamp: at(d), values, body });

describe('C1: Arztbericht auf einer Seite', () => {
  const data = {
    version: 1,
    trackers: [t],
    entries: [
      e(10, { [id('Kopfschmerz')]: 2, [id('Medikamente')]: 'Ibuprofen 400 mg, Pfefferminztee' }),
      e(11, { [id('Kopfschmerz')]: 1, [id('Bauchschmerz')]: 3 }, [{ region: 'knie-r', feature: 'schmerz', level: 2 }]),
      e(12, { [id('Kopfschmerz')]: 0, [id('Medikamente')]: 'ibuprofen 400 mg' }, [{ region: 'knie-r', feature: 'schmerz', level: 1 }]),
      e(1, { [id('Kopfschmerz')]: 3 }),
    ],
    days: { '2026-11-12': { moodScore: 7 } },
    labs: [
      { id: 'l1', date: '2026-11-11', name: 'Ferritin', value: 12, low: 30, high: 400, unit: 'µg/l' },
      { id: 'l2', date: '2026-11-11', name: 'CRP', value: 2, low: 0, high: 5, unit: 'mg/l' },
    ],
  } as unknown as AppData;
  const p = onePage(data, [t], '2026-11-10', '2026-11-16');

  it('zählt Zeitraum und Tage mit Einträgen', () => {
    expect(p.days).toBe(7);
    expect(p.tracked).toBe(3);
    expect(p.curves.days).toHaveLength(7);
  });

  it('häufigste Beschwerden zuerst, typische Stärke nur an Tagen mit Beschwerde', () => {
    expect(p.complaints.map((c) => [c.label, c.daysWith, c.daysTracked, c.typical, c.max])).toEqual([
      ['Kopfschmerz', 2, 3, 1.5, 2],
      ['Bauchschmerz', 1, 1, 3, 3],
    ]);
  });

  it('Körperstellen mit Tagen und Höchstwert', () => {
    const knee = p.spots.find((s) => s.region === 'knie-r')!;
    expect(knee).toMatchObject({ feature: 'schmerz', days: 2, max: 2 });
  });

  it('Medikamente je Name zusammengefasst', () => {
    expect(p.meds).toEqual([
      { name: 'Ibuprofen 400 mg', days: 2 },
      { name: 'Pfefferminztee', days: 1 },
    ]);
  });

  it('nur auffällige Laborwerte (Referenz des Labors)', () => {
    expect(p.labs.map((l) => l.name)).toEqual(['Ferritin']);
    const later = onePage(data, [t], '2026-11-20', '2026-11-26');
    expect(later.labs.map((l) => l.name)).toEqual(['Ferritin']);
  });
});
