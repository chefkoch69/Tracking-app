import { describe, expect, it } from 'vitest';
import { factorsOf, impacts, outcomesOf } from '../analysis/impacts';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import type { Entry } from '../model/types';

describe('Wirkungen', () => {
  const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
  const belly = t.fields.find((f) => f.label === 'Bauchschmerz')!;
  const food = t.fields.find((f) => f.label === 'Was gegessen?')!;
  const entries: Entry[] = [];
  // 6 Tage mit Milch (Bauch 2), 6 Tage ohne (Bauch 0.5)
  for (let d = 1; d <= 12; d++) {
    const milk = d % 2 === 0;
    entries.push({
      id: `e${d}`,
      trackerId: t.id,
      timestamp: new Date(2026, 10, d, 12).toISOString(),
      values: { [belly.id]: milk ? 2 : 0.5, [food.id]: milk ? 'Milch, Brot' : 'Brot' },
    });
  }

  it('Milch geht mit mehr Bauchweh einher (selber Tag), Brot nicht vergleichbar', () => {
    const outcome = outcomesOf([t], entries).find((o) => o.label === 'Bauchschmerz')!;
    const list = impacts(factorsOf([t], entries), outcome, 0);
    const milk = list.find((i) => /milch/i.test(i.factor.label))!;
    expect(milk.pct).toBeLessThan(-40);
    expect(milk.withDays).toBe(6);
    expect(milk.solid).toBe(true);
    // Brot gab es jeden Tag → kein Vergleich möglich
    expect(list.find((i) => i.factor.label === 'Brot')).toBeUndefined();
  });

  it('Tage mit Eintrag, aber ohne Bauchschmerz zählen als 0; Tage ganz ohne Eintrag bleiben Lücken', () => {
    const es: Entry[] = [1, 2, 3].map((d) => ({ id: `b${d}`, trackerId: t.id, timestamp: new Date(2026, 10, d, 12).toISOString(), values: { [belly.id]: 2 } }));
    // 4.11.: nur Essen eingetragen → Bauch 0; 5.11.: nichts eingetragen → unbekannt
    es.push({ id: 'f4', trackerId: t.id, timestamp: new Date(2026, 10, 4, 12).toISOString(), values: { [food.id]: 'Brot' } });
    const o = outcomesOf([t], es).find((x) => x.label === 'Bauchschmerz')!;
    expect(o.byDay.get('2026-11-04')).toBe(0);
    expect(o.byDay.has('2026-11-05')).toBe(false);
    // Tageswerte (z. B. nur Stimmung) machen einen Tag ebenfalls zu einem eingetragenen Tag
    const o2 = outcomesOf([t], es, { '2026-11-06': { mood: 4 } as never }).find((x) => x.label === 'Bauchschmerz')!;
    expect(o2.byDay.get('2026-11-06')).toBe(0);
  });

  it('Wetter- und Schlaf-Faktoren werden erkannt', () => {
    const f = factorsOf([t], [], { '2026-11-02': { date: '2026-11-02', sleepHours: 5, source: 'health' } }, { '2026-11-02': { pressureDelta: -6 } });
    expect(f.map((x) => x.id).sort()).toEqual(['h:sleep<6', 'w:pdrop']);
  });
});

import { HELPER_LIBRARY, SYMPTOM_LIBRARY, searchLibrary } from '../diary/library';
describe('Suchen oder anlegen', () => {
  it('findet über Anfang und Suchwörter', () => {
    expect(searchLibrary('schwin', SYMPTOM_LIBRARY)[0].label).toBe('Schwindel');
    expect(searchLibrary('reflux', SYMPTOM_LIBRARY)[0].label).toBe('Sodbrennen');
    expect(searchLibrary('wärm', HELPER_LIBRARY)[0].label).toBe('Wärmflasche');
  });
  it('eigene Begriffe zuerst', () => {
    expect(searchLibrary('', HELPER_LIBRARY, ['Ingwerwasser'])[0].label).toBe('Ingwerwasser');
  });
});
