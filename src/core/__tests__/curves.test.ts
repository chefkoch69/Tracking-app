import { describe, expect, it } from 'vitest';
import { CURVE_MIN_DAYS, curveAverage, dailyCurves } from '../analysis/curves';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { AppData, Entry } from '../model/types';

const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const belly = t.fields.find((f) => f.label === 'Bauchschmerz')!;
const food = t.fields.find((f) => f.label === 'Was gegessen?')!;
const at = (d: number) => new Date(2026, 10, d, 12).toISOString();

describe('E2: drei feste Kurven', () => {
  const entries: Entry[] = [
    { id: 'a', trackerId: t.id, timestamp: at(1), values: { [belly.id]: 2 } },
    { id: 'b', trackerId: t.id, timestamp: at(1), values: { [belly.id]: 1 } },
    { id: 'c', trackerId: t.id, timestamp: at(2), values: { [food.id]: 'Brot' } },
  ];
  const data = {
    trackers: [t],
    entries,
    days: { '2026-11-03': { date: '2026-11-03', mood: 4 }, '2026-11-01': { date: '2026-11-01', mood: 2, sleepHours: 6.5 } },
    health: { '2026-11-02': { date: '2026-11-02', sleepHours: 7, source: 'health' } },
  } as unknown as AppData;
  const c = dailyCurves(data, '2026-11-04', 4);

  it('Tage, Befinden und Schlaf (Health, sonst von Hand)', () => {
    expect(c.days).toEqual(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04']);
    expect(c.mood).toEqual([2, null, 4, null]);
    expect(c.sleep).toEqual([6.5, 7, null, null]);
  });

  it('Beschwerden: Tageshöchstwert; eingetragener Tag ohne Beschwerde = 0; Tag ohne Eintrag = Lücke', () => {
    expect(c.symptoms).toEqual([2, 0, 0, null]);
    expect(c.tracked).toBe(3);
  });

  it('V2: Energie, Schritte und einzelne Beschwerden', () => {
    const d2 = { ...data, days: { ...data.days, '2026-11-02': { date: '2026-11-02', energy: 3 } }, health: { '2026-11-02': { date: '2026-11-02', sleepHours: 7, steps: 8400, source: 'health' } } } as unknown as AppData;
    const c2 = dailyCurves(d2, '2026-11-04', 4);
    expect(c2.energy).toEqual([null, 3, null, null]);
    expect(c2.steps).toEqual([null, 8400, null, null]);
    expect(c2.complaints).toEqual([{ label: 'Bauchschmerz', values: [2, 0, 0, null], daysWith: 1 }]);
  });

  it('Mittelwert ignoriert Lücken; Mindestzahl Tage ist festgelegt', () => {
    expect(curveAverage([2, null, 4])).toBe(3);
    expect(curveAverage([null])).toBeNull();
    expect(CURVE_MIN_DAYS).toBe(7);
  });
});

describe('Kurven: Stimmung nur als 1–10 gespeichert', () => {
  it('rechnet moodScore in die 1–5-Kurve um', async () => {
    const { dailyCurves } = await import('../analysis/curves');
    const c = dailyCurves({ trackers: [], entries: [], days: { '2026-11-30': { moodScore: 7 } } } as never, '2026-11-30', 3);
    expect(c.mood[2]).toBe(4);
  });
});
