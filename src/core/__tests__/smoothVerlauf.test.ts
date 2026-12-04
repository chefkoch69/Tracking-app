import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { observationsOf } from '../body/observations';
import { featureColor, groupOf, groupsWithData, kindFillsOf, matchesKind, regionKindDays, strengthAlpha } from '../body/kindGroups';
import type { BodyObservation, Entry, FieldValue } from '../model/types';

// Smooth Verlauf – nur synthetische Testdaten. Zeiten in Ortszeit, der Tagebuch-Tag beginnt um 4 Uhr.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
let n = 0;
const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
const entry = (ts: string, body?: BodyObservation[], vals: Record<string, FieldValue> = {}): Entry => ({
  id: `sv${n++}`,
  trackerId: t.id,
  timestamp: ts,
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [id(l), v])),
  ...(body ? { body } : {}),
});

describe('Am Körper: Arten getrennt (Beschwerden · Kälte · Haut/Verletzung)', () => {
  it('ordnet Merkmale Gruppen zu; eigene Merkmale sind Beschwerden', () => {
    expect(groupOf('schmerz')).toBe('beschwerden');
    expect(groupOf('verspannung')).toBe('beschwerden');
    expect(groupOf('kaelte')).toBe('kaelte');
    expect(groupOf('haut')).toBe('haut');
    expect(groupOf('verletzung')).toBe('haut');
    expect(groupOf('eigen-knacken')).toBe('beschwerden');
    expect(matchesKind('kaelte', 'beschwerden')).toBe(false);
    expect(matchesKind('schwellung', 'beschwerden')).toBe(true);
    expect(matchesKind('schmerz', 'schmerz')).toBe(true);
    expect(matchesKind('kaelte', 'schmerz')).toBe(false);
    expect(matchesKind('kaelte', undefined)).toBe(true);
    expect(matchesKind('kaelte', 'alle')).toBe(true);
  });

  it('eine Stelle mit Schmerz und Kälte gibt zwei Zeilen; Tage, nicht Einträge', () => {
    const obs = observationsOf([t], [
      entry(at(1, 9), [{ region: 'hand-l', feature: 'kaelte', level: 1 }]),
      entry(at(1, 18), [{ region: 'hand-l', feature: 'kaelte', level: 2 }]),
      entry(at(2, 9), [{ region: 'hand-l', feature: 'kaelte', level: 1 }, { region: 'hand-l', feature: 'schmerz', level: 3 }]),
      entry(at(3, 9), [{ region: 'nacken', feature: 'verspannung', level: 2 }]),
      entry(at(3, 10), [{ region: 'arm-r', feature: 'haut' }]),
    ]);
    const rows = regionKindDays(obs, '2026-12-01', '2026-12-03');
    expect(rows.map((r) => [r.region, r.feature, r.group, r.days, r.max])).toEqual([
      ['hand-l', 'kaelte', 'kaelte', 2, 2],
      ['hand-l', 'schmerz', 'beschwerden', 1, 3],
      ['nacken', 'verspannung', 'beschwerden', 1, 2],
      ['arm-r', 'haut', 'haut', 1, 1],
    ]);
    expect(groupsWithData(rows)).toEqual(['beschwerden', 'kaelte', 'haut']);
    // nur Kälte
    expect(regionKindDays(obs, '2026-12-01', '2026-12-03', 'kaelte').map((r) => r.feature)).toEqual(['kaelte']);
    // nur Beschwerden: Kälte und Haut fehlen
    expect(regionKindDays(obs, '2026-12-01', '2026-12-03', 'beschwerden').map((r) => `${r.region}|${r.feature}`)).toEqual(['hand-l|schmerz', 'nacken|verspannung']);
  });

  it('Kälte aus dem Tagebuch („Wo kalt?“) zählt zur Kälte und ist als abgeleitet markiert', () => {
    const obs = observationsOf([t], [entry(at(2, 8), undefined, { Kälteempfinden: 2, 'Wo kalt?': ['Füße'] })]);
    const rows = regionKindDays(obs, '2026-12-01', '2026-12-03');
    expect(rows.map((r) => [r.region, r.feature, r.onlyDerived])).toEqual([
      ['fuss-l', 'kaelte', true],
      ['fuss-r', 'kaelte', true],
    ]);
  });

  it('Farbe = Art (Kälte türkis, nie die Schmerzfarbe), Stärke nur als Deckkraft', () => {
    const obs = observationsOf([t], [
      entry(at(1, 9), [{ region: 'hand-l', feature: 'kaelte', level: 3 }]),
      entry(at(1, 10), [{ region: 'ruecken-unten-l', feature: 'schmerz', level: 3 }]),
      entry(at(2, 10), [{ region: 'ruecken-unten-l', feature: 'kaelte', level: 1 }]),
      entry(at(3, 10), [{ region: 'ruecken-unten-l', feature: 'schmerz', level: 1 }]),
    ]);
    const fills = kindFillsOf(regionKindDays(obs, '2026-12-01', '2026-12-03'));
    expect(fills['hand-l'][0].color).toBe(featureColor('kaelte'));
    expect(fills['hand-l'][0].color).not.toBe(featureColor('schmerz'));
    // je Art ein Fleck, häufigste zuerst; die stärkste Stufe der Art bestimmt die Deckkraft
    expect(fills['ruecken-unten-l']).toEqual([
      { color: featureColor('schmerz'), opacity: strengthAlpha(3) },
      { color: featureColor('kaelte'), opacity: strengthAlpha(1) },
    ]);
    expect(strengthAlpha(0.5)).toBeLessThan(strengthAlpha(3));
  });
});
