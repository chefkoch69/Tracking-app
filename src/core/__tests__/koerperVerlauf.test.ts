import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { observationsOf, regionDays } from '../body/observations';
import { draftObservations, extraCount, firstStep, mainSteps } from '../body/draft';
import type { BodyObservation, Entry, FieldValue } from '../model/types';

// D-028 Schritt 4 – nur synthetische Testdaten. Zeiten in Ortszeit, der Tagebuch-Tag beginnt um 4 Uhr.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
let n = 0;
const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
const entry = (ts: string, body?: BodyObservation[], vals: Record<string, FieldValue> = {}): Entry => ({
  id: `kv${n++}`,
  trackerId: t.id,
  timestamp: ts,
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [id(l), v])),
  ...(body ? { body } : {}),
});

describe('Am Körper: Tage je Stelle', () => {
  it('zählt Tage, nicht Einträge; stärkste Stufe; häufigstes Merkmal zuerst', () => {
    const obs = observationsOf([t], [
      entry(at(1, 9), [{ region: 'knie-r', feature: 'schmerz', score: 4, level: 1 }]),
      entry(at(1, 18), [{ region: 'knie-r', feature: 'schmerz', score: 8, level: 3 }]),
      entry(at(2, 9), [{ region: 'knie-r', feature: 'schmerz', score: 2, level: 1 }]),
      entry(at(3, 9), [{ region: 'knie-r', feature: 'kaelte', level: 1 }]),
      entry(at(3, 10), [{ region: 'nacken', feature: 'verspannung', level: 2 }]),
    ]);
    const r = regionDays(obs, '2026-12-01', '2026-12-03');
    expect(r.map((x) => [x.region, x.days, x.max])).toEqual([
      ['knie-r', 3, 3],
      ['nacken', 1, 2],
    ]);
    expect(r[0].features).toEqual(['schmerz', 'kaelte']);
    expect(r[0].onlyDerived).toBe(false);
  });

  it('Zeitraum nach Tagebuch-Tag (2:30 Uhr zählt zu gestern), Stärke 0 zählt nicht', () => {
    const obs = observationsOf([t], [
      entry(at(4, 2), [{ region: 'fuss-l', feature: 'schmerz', level: 1 }]),
      entry(at(4, 9), [{ region: 'fuss-r', feature: 'schmerz', score: 0, level: 0 }]),
    ]);
    expect(regionDays(obs, '2026-12-04', '2026-12-04')).toEqual([]);
    expect(regionDays(obs, '2026-12-03', '2026-12-03').map((x) => x.region)).toEqual(['fuss-l']);
  });

  it('Stellen aus dem Tagebuch (Kopf aus „Kopfschmerz“) zählen mit und sind als solche erkennbar', () => {
    const obs = observationsOf([t], [entry(at(2, 9), undefined, { Kopfschmerz: 2 }), entry(at(3, 9), undefined, { Kopfschmerz: 1 })]);
    const r = regionDays(obs, '2026-12-01', '2026-12-03');
    expect(r).toEqual([{ region: 'kopf', days: 2, max: 2, features: ['schmerz'], onlyDerived: true }]);
  });

  it('gleich viele Tage: stärker zuerst, dann nach Name', () => {
    const obs = observationsOf([t], [
      entry(at(2, 9), [{ region: 'nacken', feature: 'schmerz', level: 1 }, { region: 'knie-l', feature: 'schmerz', level: 3 }, { region: 'ellenbogen-r', feature: 'schmerz', level: 1 }]),
    ]);
    expect(regionDays(obs, '2026-12-02', '2026-12-02').map((x) => x.region)).toEqual(['knie-l', 'ellenbogen-r', 'nacken']);
  });
});

describe('Eintragen in 3 Schritten: Wo · Was · Wie stark', () => {
  it('Hauptschritte und Beginn je nach Vorwahl', () => {
    expect(mainSteps(true)).toEqual(['where', 'what', 'strength']);
    expect(mainSteps(undefined)).toEqual(['where', 'what', 'strength']);
    expect(mainSteps(false)).toEqual(['where', 'what']);
    expect(firstStep(false, false, undefined)).toBe('where');
    expect(firstStep(true, false, undefined)).toBe('what');
    expect(firstStep(true, true, true)).toBe('strength');
    // ohne Stufen bleibt man bei „Was“ – dort steht dann „Speichern“
    expect(firstStep(true, true, false)).toBe('what');
  });

  it('nur Wo · Was · Wie stark: Stufe wird aus der Stärke abgeleitet, sonst nichts gespeichert', () => {
    expect(draftObservations(['knie-r'], 'schmerz', true, { score: 7 })).toEqual([{ region: 'knie-r', feature: 'schmerz', score: 7, level: 3 }]);
    expect(draftObservations(['knie-r'], 'schmerz', true, { score: 0 })).toEqual([{ region: 'knie-r', feature: 'schmerz', score: 0 }]);
    expect(draftObservations(['knie-r'], 'knacken', false, { score: 5 })).toEqual([{ region: 'knie-r', feature: 'knacken' }]);
  });

  it('„Mehr Angaben“ speichert dieselben Felder wie der frühere Ablauf', () => {
    const onset = { date: '2026-11-10', approx: true, mode: 'sudden' as const };
    const [o] = draftObservations(['knie-r'], 'schmerz', true, {
      score: 5,
      quality: ['stechend'],
      context: ['nach dem Joggen'],
      onset,
      pattern: 'episodes',
      episode: 'minutes',
      daytime: ['morgens'],
      worse: ['Treppe'],
      better: ['Bewegung'],
      radiates: ['knie-r', 'oberschenkel-r'],
      with: ['müde'],
      note: '  beim Treppensteigen  ',
      zones: ['2'],
    });
    expect(o).toEqual({
      region: 'knie-r',
      feature: 'schmerz',
      score: 5,
      level: 2,
      quality: ['stechend'],
      context: ['nach dem Joggen'],
      onset,
      pattern: 'episodes',
      episode: 'minutes',
      daytime: ['morgens'],
      worse: ['Treppe'],
      better: ['Bewegung'],
      radiates: ['oberschenkel-r'],
      with: ['müde'],
      note: 'beim Treppensteigen',
    });
  });

  it('Dauer nur bei „kommt und geht“, Bauchfelder nur am Bauch, mehrere Stellen je eine Beobachtung', () => {
    const r = draftObservations(['oberbauch', 'nacken'], 'schmerz', true, { pattern: 'constant', episode: 'hours', zones: ['6', '1'] });
    expect(r).toEqual([
      { region: 'oberbauch', feature: 'schmerz', pattern: 'constant', zones: ['1', '6'] },
      { region: 'nacken', feature: 'schmerz', pattern: 'constant' },
    ]);
  });

  it('zählt gemachte Zusatzangaben', () => {
    expect(extraCount({})).toBe(0);
    expect(extraCount({ score: 5, quality: [], note: ' ' })).toBe(0);
    expect(extraCount({ quality: ['dumpf'], onset: { date: '2026-12-01' }, note: 'x' }, true)).toBe(4);
  });
});
