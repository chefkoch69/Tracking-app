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

  it('D-036: ein Bedarfsmittel nur an Bauchtagen erscheint nie als Faktor, Maßnahmen auch nicht', () => {
    const meds = t.fields.find((f) => f.label === 'Medikamente')!;
    const help = t.fields.find((f) => f.label === 'Maßnahmen')!;
    const events = t.fields.find((f) => f.label === 'Was ist passiert?')!;
    const es: Entry[] = [];
    for (let d = 1; d <= 14; d++) {
      const bad = d % 2 === 0;
      es.push({
        id: `m${d}`,
        trackerId: t.id,
        timestamp: new Date(2026, 10, d, 12).toISOString(),
        values: bad
          ? { [belly.id]: 3, [meds.id]: 'Mittel X', [help.id]: 'Wärmflasche', [events.id]: ['Medikament genommen'] }
          : { [belly.id]: 0, [food.id]: 'Brot' },
      });
    }
    const factors = factorsOf([t], es);
    const labels = factors.map((f) => f.label);
    expect(labels).not.toContain('Mittel X');
    expect(labels).not.toContain('Wärmflasche');
    expect(labels.some((l) => /medik/i.test(l))).toBe(false);
    expect(factors.some((f) => f.group === 'Medikamente')).toBe(false);
    const outcome = outcomesOf([t], es).find((o) => o.label === 'Bauchschmerz')!;
    expect(impacts(factors, outcome, 0).map((i) => i.factor.label)).not.toContain('Mittel X');
  });

  it('D-036: Toilette und Stuhl zählen bei Bauch-Zielen nicht, bei anderen Zielen schon', () => {
    const bristol = t.fields.find((f) => f.label === 'Stuhl – Form (Bristol)')!;
    const events = t.fields.find((f) => f.label === 'Was ist passiert?')!;
    const head = t.fields.find((f) => f.label === 'Kopfschmerz')!;
    const es: Entry[] = [];
    for (let d = 1; d <= 14; d++) {
      const bad = d % 2 === 0;
      es.push({
        id: `w${d}`,
        trackerId: t.id,
        timestamp: new Date(2026, 10, d, 12).toISOString(),
        values: bad ? { [belly.id]: 3, [head.id]: 2, [bristol.id]: '6 – breiig', [events.id]: ['Toilette'] } : { [belly.id]: 0, [head.id]: 0 },
      });
    }
    const factors = factorsOf([t], es);
    expect(factors.filter((f) => f.bowel).length).toBeGreaterThanOrEqual(2);
    const bellyO = outcomesOf([t], es).find((o) => o.label === 'Bauchschmerz')!;
    expect(bellyO.belly).toBe(true);
    expect(impacts(factors, bellyO, 0).filter((i) => i.factor.bowel)).toEqual([]);
    const headO = outcomesOf([t], es).find((o) => o.label === 'Kopfschmerz')!;
    expect(headO.belly).toBeUndefined();
    expect(impacts(factors, headO, 0).some((i) => i.factor.bowel)).toBe(true);
  });

  it('D-036: „Blut im Rachen / Nasenbluten“ beschreibt die Beschwerde selbst – kein Einfluss (L2)', () => {
    const nose = t.fields.find((f) => f.label === 'Nasenbluten')!;
    const blood = t.fields.find((f) => f.label === 'Blut im Rachen / Nasenbluten')!;
    const plaster = t.fields.find((f) => f.label === 'Nasenpflaster')!;
    const woke = t.fields.find((f) => f.label === 'Nachts aufgewacht')!;
    const loo = t.fields.find((f) => f.label === 'Nachts aufs Klo')!;
    const es: Entry[] = [];
    for (let d = 1; d <= 14; d++) {
      const bad = d % 2 === 0;
      es.push({
        id: `n${d}`,
        trackerId: t.id,
        timestamp: new Date(2026, 10, d, 8).toISOString(),
        values: {
          [nose.id]: bad ? 2 : 0,
          [blood.id]: bad ? 'Nasenbluten' : 'nein',
          [plaster.id]: bad ? 'nein' : 'ja, noch drauf',
          [woke.id]: bad ? '2×' : 'durchgeschlafen',
          [loo.id]: bad ? '1×' : 'nein',
        },
      });
    }
    const factors = factorsOf([t], es);
    const labels = factors.map((f) => f.label);
    expect(labels.some((l) => l.startsWith('Blut im Rachen / Nasenbluten'))).toBe(false);
    // die übrigen Auswahlfelder der Gruppe bleiben Faktoren
    expect(labels).toContain('Nasenpflaster: nein');
    expect(labels).toContain('Nachts aufgewacht: 2×');
    expect(labels).toContain('Nachts aufs Klo: 1×');
    const outcome = outcomesOf([t], es).find((o) => o.label === 'Nasenbluten')!;
    expect(impacts(factors, outcome, 0)[0].factor.label).not.toMatch(/Blut im Rachen/);
  });

  it('D-036: „Art des Tages: krank zu Hause“ ist eine Folge, kein Einfluss; andere Arten bleiben (L3)', () => {
    const kind = t.fields.find((f) => f.label === 'Art des Tages')!;
    const es: Entry[] = [];
    for (let d = 1; d <= 14; d++) {
      const bad = d % 2 === 0;
      es.push({
        id: `k${d}`,
        trackerId: t.id,
        timestamp: new Date(2026, 10, d, 20).toISOString(),
        values: { [belly.id]: bad ? 3 : 0, [kind.id]: bad ? 'krank zu Hause' : 'außer Haus gearbeitet' },
      });
    }
    const factors = factorsOf([t], es);
    const labels = factors.map((f) => f.label);
    expect(labels.some((l) => /krank zu hause/i.test(l))).toBe(false);
    expect(labels).toContain('Art des Tages: außer Haus gearbeitet');
    const outcome = outcomesOf([t], es).find((o) => o.label === 'Bauchschmerz')!;
    expect(impacts(factors, outcome, 0).map((i) => i.factor.label)).not.toContain('Art des Tages: krank zu Hause');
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
