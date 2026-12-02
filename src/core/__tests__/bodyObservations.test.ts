import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { observationLevel, observationsOf, ownTrackers, periodFrom, regionStats, topRegions, weekWindow, wholeBodyCold } from '../body/observations';
import type { BodyObservation, Entry, FieldValue, Tracker } from '../model/types';

// Nur synthetische Testdaten. Zeiten in Ortszeit – der Tagebuch-Tag beginnt um 4 Uhr.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
let n = 0;
/** Dezember 2026 (Monat 11 = Dezember), Ortszeit */
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const entry = (ts: string, vals: Record<string, FieldValue> = {}, body?: BodyObservation[], tracker: Tracker = t): Entry => ({
  id: `b${n++}`,
  trackerId: tracker.id,
  timestamp: ts,
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [id(l), v])),
  ...(body ? { body } : {}),
});
const regions = (obs: ReturnType<typeof observationsOf>) => obs.map((o) => `${o.region}:${o.level}`).sort();

describe('Körper: Zeiträume zählen Tagebuch-Tage (Durchsicht 02.12.)', () => {
  it('„Heute“ beginnt um 4 Uhr: ein Eintrag um 2:30 gehört zu gestern', () => {
    const obs = observationsOf([t], [
      entry(at(2, 2, 30), { Kälteempfinden: 1, 'Wo kalt?': ['Füße'], 'Kälte – welche Seite?': 'beide gleich' }),
      entry(at(2, 9, 15), {}, [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2 }]),
    ]);
    expect(Object.keys(regionStats(obs, { from: periodFrom('2026-12-02', 0) }))).toEqual(['knie-r']);
    expect(Object.keys(regionStats(obs, { from: '2026-12-01', to: '2026-12-01' })).sort()).toEqual(['fuss-l', 'fuss-r']);
  });

  it('„7 T“ = heute und die 6 Tage davor (wie im Verlauf), „30 T“ = 30 Tage', () => {
    expect(periodFrom('2026-12-02', 0)).toBe('2026-12-02');
    expect(periodFrom('2026-12-02', 7)).toBe('2026-11-26');
    expect(periodFrom('2026-12-02', 30)).toBe('2026-11-03');
    // genau 7 Kalendertage alt (25.11. 12 Uhr) → nicht mehr in „7 T“
    const old = observationsOf([t], [entry(new Date(2026, 10, 25, 12).toISOString(), {}, [{ region: 'nacken', feature: 'schmerz', level: 1 }])]);
    expect(regionStats(old, { from: periodFrom('2026-12-02', 7) })).toEqual({});
    expect(Object.keys(regionStats(old, { from: periodFrom('2026-12-02', 8) }))).toEqual(['nacken']);
  });

  it('Zeitraffer: 12 Wochen, die letzte endet heute', () => {
    expect(weekWindow('2026-12-02', 11, 12)).toEqual({ from: '2026-11-26', to: '2026-12-02' });
    expect(weekWindow('2026-12-02', 10, 12)).toEqual({ from: '2026-11-19', to: '2026-11-25' });
    expect(weekWindow('2026-12-02', 0, 12).from).toBe('2026-09-10');
    const obs = observationsOf([t], [entry(at(2, 9), {}, [{ region: 'knie-r', feature: 'schmerz', level: 2 }])]);
    expect(Object.keys(regionStats(obs, weekWindow('2026-12-02', 11, 12)))).toEqual(['knie-r']);
  });
});

describe('Körper: was leuchtet', () => {
  it('Stärke 0 („keine“) leuchtet nicht und zählt nicht', () => {
    const obs = observationsOf([t], [
      entry(at(2, 9), {}, [{ region: 'wade-l', feature: 'schmerz', score: 0 }]),
      entry(at(2, 10), {}, [{ region: 'knie-r', feature: 'schmerz', score: 7, level: 3 }]),
      entry(at(2, 11), {}, [{ region: 'hand-r', feature: 'verletzung' }]),
    ]);
    const s = regionStats(obs);
    expect(Object.keys(s).sort()).toEqual(['hand-r', 'knie-r']);
    expect(observationLevel({ region: 'a', feature: 'schmerz', score: 0 })).toBeUndefined();
    expect(observationLevel({ region: 'a', feature: 'schmerz', score: 5 })).toBe(2);
    expect(observationLevel({ region: 'a', feature: 'schmerz', level: 0 })).toBeUndefined();
    // ohne Stärke (nur „ja“) wie bisher als „leicht“
    expect(s['hand-r'].max).toBe(1);
  });

  it('Bauchschmerz ohne „Wo genau?“ erfindet keine Stelle', () => {
    expect(observationsOf([t], [entry(at(2, 12), { Bauchschmerz: 0.5 })])).toEqual([]);
    expect(observationsOf([t], [entry(at(2, 12), { Bauchschmerz: 1, Lokalisation: ['4'] })]).map((o) => o.region)).toEqual(['unterbauch']);
  });

  it('„rechts kälter“: beide Seiten, rechts stärker; „beide gleich“ gleich stark', () => {
    expect(regions(observationsOf([t], [entry(at(2, 9), { Kälteempfinden: 2, 'Wo kalt?': ['Zehen'], 'Kälte – welche Seite?': 'rechts kälter' })]))).toEqual(['zehen-l:1', 'zehen-r:2']);
    expect(regions(observationsOf([t], [entry(at(2, 9), { Kälteempfinden: 3, 'Wo kalt?': ['Hände'], 'Kälte – welche Seite?': 'links kälter' })]))).toEqual(['hand-l:3', 'hand-r:2']);
    expect(regions(observationsOf([t], [entry(at(2, 9), { Kälteempfinden: 0.5, 'Wo kalt?': ['Füße'], 'Kälte – welche Seite?': 'rechts kälter' })]))).toEqual(['fuss-l:0.5', 'fuss-r:0.5']);
    expect(regions(observationsOf([t], [entry(at(2, 9), { Kälteempfinden: 1, 'Wo kalt?': ['Finger'], 'Kälte – welche Seite?': 'beide gleich' })]))).toEqual(['finger-l:1', 'finger-r:1']);
  });

  it('„ganzer Körper“ kalt: keine Stelle auf der Figur, aber gezählt (im Zeitraum)', () => {
    const entries = [
      entry(at(2, 9), { Kälteempfinden: 2, 'Wo kalt?': ['ganzer Körper', 'Füße'] }),
      entry(at(1, 20), { Kälteempfinden: 1, 'Wo kalt?': ['ganzer Körper'] }),
      entry(at(2, 10), { Kälteempfinden: 0, 'Wo kalt?': ['ganzer Körper'] }),
    ];
    expect(regions(observationsOf([t], entries))).toEqual(['fuss-l:2', 'fuss-r:2']);
    expect(wholeBodyCold([t], entries)).toBe(2);
    expect(wholeBodyCold([t], entries, { from: '2026-12-02' })).toBe(1);
    expect(wholeBodyCold([t], entries, weekWindow('2026-12-02', 10, 12))).toBe(0);
  });

  it('Beispiel-Tracker (Demo) nur, solange es keine eigenen gibt', () => {
    const demo: Tracker = { ...trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!), id: 'demo', demo: true };
    const cold = entry(at(2, 9), {}, [{ region: 'fuss-r', feature: 'kaelte', level: 2 }], demo);
    expect(observationsOf(ownTrackers([t, demo]), [cold])).toEqual([]);
    expect(observationsOf(ownTrackers([demo]), [cold])).toHaveLength(1);
  });

  it('Häufigste Stellen: bei gleicher Zahl zuerst die stärkere, dann die neuere', () => {
    const obs = observationsOf([t], [
      entry(at(1, 9), {}, [{ region: 'knie-r', feature: 'schmerz', score: 5, level: 2 }]),
      entry(at(1, 10), {}, [{ region: 'fuss-r', feature: 'kaelte', level: 1 }]),
      entry(at(2, 10), {}, [{ region: 'zehen-r', feature: 'kaelte', level: 1 }]),
      entry(at(1, 8), {}, [{ region: 'schulter-r', feature: 'schmerz', score: 8, level: 3 }]),
      entry(at(2, 11), {}, [{ region: 'nacken', feature: 'schmerz', level: 1 }]),
      entry(at(2, 12), {}, [{ region: 'nacken', feature: 'schmerz', level: 1 }]),
    ]);
    expect(topRegions(regionStats(obs)).map(([r]) => r)).toEqual(['nacken', 'schulter-r', 'knie-r', 'zehen-r', 'fuss-r']);
  });

  it('merkt sich die Stelle im Eintrag (zum gezielten Löschen)', () => {
    const obs = observationsOf([t], [entry(at(2, 9), {}, [{ region: 'knie-r', feature: 'schmerz' }, { region: 'knie-l', feature: 'schmerz' }])]);
    expect(obs.map((o) => [o.region, o.index]).sort()).toEqual([['knie-l', 1], ['knie-r', 0]]);
  });
});
