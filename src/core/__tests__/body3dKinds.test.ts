import { describe, expect, it } from 'vitest';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';
import { kindFills, kindSummary, observationsOf, regionKinds, strengthOpacity, wholeBodyCold, wholeBodyColdDays } from '../body/observations';
import { KIND_GLOW, OTHER_GLOW, kindColor } from '../body/features';
import { atlasStructureName, structureLabel } from '../body/atlasNames';
import { regionBaseName, viewsOf } from '../body/regions';
import { CAMERA_3D, fitCamera } from '../body/anchors3d';
import type { BodyObservation, Entry, FieldValue } from '../model/types';

// Nur synthetische Testdaten. Zeiten in Ortszeit – der Tagebuch-Tag beginnt um 4 Uhr.
const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
const id = (l: string) => t.fields.find((f) => f.label === l)!.id;
let n = 0;
const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
const entry = (ts: string, vals: Record<string, FieldValue> = {}, body?: BodyObservation[]): Entry => ({
  id: `k${n++}`,
  trackerId: t.id,
  timestamp: ts,
  values: Object.fromEntries(Object.entries(vals).map(([l, v]) => [id(l), v])),
  ...(body ? { body } : {}),
});
const cold = (where: string[], level = 2) => ({ Kälteempfinden: level, 'Wo kalt?': where, 'Kälte – welche Seite?': 'beide gleich' });

const entries = [
  entry(at(1, 9), cold(['Hände'])),
  entry(at(2, 9), cold(['ganzer Körper'])),
  entry(at(2, 20), cold(['ganzer Körper'])),
  entry(at(3, 9), cold(['ganzer Körper', 'Füße'])),
  entry(at(1, 10), {}, [{ region: 'knie-r', feature: 'schmerz', score: 7, level: 3 }]),
  entry(at(1, 18), {}, [{ region: 'knie-r', feature: 'schmerz', score: 3, level: 1 }]),
  entry(at(2, 10), {}, [{ region: 'knie-r', feature: 'verspannung', level: 1 }, { region: 'nacken', feature: 'verspannung', level: 2 }]),
  entry(at(3, 10), {}, [{ region: 'knie-l', feature: 'schmerz', score: 0 }]),
  entry(at(3, 11), {}, [{ region: 'hand-r', feature: 'jucken', level: 1 }]),
  // außerhalb des Zeitraums
  entry(at(20, 10), {}, [{ region: 'knie-r', feature: 'kribbeln', level: 2 }]),
];
const obs = observationsOf([t], entries);
const range = { from: '2026-12-01', to: '2026-12-07' };

describe('3D-Ansicht: Unterteilung nach Art (Beschwerden, Kälte …)', () => {
  it('kindSummary zählt Tage je Art, „ganzer Körper kalt“ zählt zur Kälte', () => {
    const coldDays = wholeBodyColdDays([t], entries, range);
    expect(coldDays).toEqual(['2026-12-02', '2026-12-02', '2026-12-03']);
    expect(wholeBodyCold([t], entries, range)).toBe(3);
    const sum = kindSummary(obs, range, coldDays);
    // Kälte: Hände am 1., ganzer Körper am 2. und 3., Füße am 3. → 3 Tage
    expect(sum.map((k) => [k.feature, k.days, k.wholeBody])).toEqual([
      ['kaelte', 3, 3],
      ['schmerz', 1, 0],
      ['verspannung', 1, 0],
      ['jucken', 1, 0],
    ]);
    expect(sum[0].regions).toEqual(['fuss-l', 'fuss-r', 'hand-l', 'hand-r']);
    // Stärke 0 („keine“) zählt nicht: das linke Knie taucht nicht auf
    expect(sum.find((k) => k.feature === 'schmerz')!.regions).toEqual(['knie-r']);
    // ohne Daten im Zeitraum keine Art (z. B. Kribbeln am 20.)
    expect(sum.some((k) => k.feature === 'kribbeln')).toBe(false);
  });

  it('kindSummary: nur „ganzer Körper“ ergibt trotzdem die Art Kälte', () => {
    const sum = kindSummary([], range, ['2026-12-04']);
    expect(sum).toEqual([{ feature: 'kaelte', days: 1, regions: [], wholeBody: 1 }]);
    expect(kindSummary([], range, ['2026-11-01'])).toEqual([]);
  });

  it('regionKinds trennt die Arten je Stelle, stärkste zuerst; Filter auf Arten', () => {
    const kinds = regionKinds(obs, range);
    expect(kinds['knie-r']).toEqual([
      { feature: 'schmerz', max: 3, days: 1 },
      { feature: 'verspannung', max: 1, days: 1 },
    ]);
    expect(kinds['knie-l']).toBeUndefined();
    expect(Object.keys(regionKinds(obs, range, ['kaelte'])).sort()).toEqual(['fuss-l', 'fuss-r', 'hand-l', 'hand-r']);
  });

  it('kindFills: Farbe = Art, Deckkraft = Stärke – nie die Stärke-Farben (D-021)', () => {
    const fills = kindFills(regionKinds(obs, range));
    expect(fills['knie-r']).toEqual([
      { color: KIND_GLOW.schmerz, opacity: strengthOpacity(3) },
      { color: KIND_GLOW.verspannung, opacity: strengthOpacity(1) },
    ]);
    expect(fills['hand-r'].map((f) => f.color)).toEqual([KIND_GLOW.kaelte, OTHER_GLOW]);
    // Stufen-Farben aus fieldInputs.severityColor (D-021)
    const strength = ['#81b29a', '#e9b44c', '#d9644a'];
    for (const c of [...Object.values(KIND_GLOW), OTHER_GLOW]) expect(strength).not.toContain(c.toLowerCase());
    expect(strengthOpacity(0.5)).toBeLessThan(strengthOpacity(3));
    expect(kindColor('eigen-knacken')).toBe(OTHER_GLOW);
  });
});

describe('3D-Ansicht: Namen von Knochen und Muskeln', () => {
  it('übersetzt Atlas-Namen ins Deutsche, Seite egal', () => {
    expect(atlasStructureName('Body of sternum')).toBe('Brustbein');
    expect(atlasStructureName('sartorius')).toBe('Schneidermuskel');
    expect(atlasStructureName('Clavicular part of left pectoralis major')).toBe('Großer Brustmuskel');
    expect(atlasStructureName('Long head of right biceps femoris')).toBe('Zweiköpfiger Oberschenkelmuskel');
    expect(atlasStructureName('Seventh thoracic vertebra')).toBe('7. Brustwirbel');
    expect(atlasStructureName('Intervertebral disk of fifth lumbar vertebra')).toBe('Bandscheibe');
    expect(atlasStructureName('eighth rib')).toBe('8. Rippe');
    expect(atlasStructureName('Proximal phalanx of left big toe')).toBe('Zehenknochen');
    expect(atlasStructureName('flexor digitorum longus')).toBe('Unterschenkelmuskel');
    expect(atlasStructureName('flexor digitorum profundus')).toBe('Unterarmmuskel');
    expect(atlasStructureName('extensor carpi ulnaris (2)')).toBe('Unterarmmuskel');
    expect(atlasStructureName('First lumbrical of right foot')).toBe('Fußmuskel');
    expect(atlasStructureName('patella')).toBe('Kniescheibe');
    expect(atlasStructureName('Unbekannte Struktur')).toBeUndefined();
    expect(atlasStructureName(undefined)).toBeUndefined();
  });

  it('Namensschild: „Struktur · Stelle“, sonst nur die Stelle', () => {
    expect(structureLabel('Brustbein', 'Brust links')).toBe('Brustbein · Brust links');
    expect(structureLabel(undefined, 'Knie rechts')).toBe('Knie rechts');
  });
});

describe('3D-Ansicht: Stellen', () => {
  it('Finger und Zehen sind in der Seitenansicht zu sehen – die Figur dreht nicht zurück', () => {
    expect(viewsOf('finger-r')).toContain('right');
    expect(viewsOf('finger-l')).toContain('left');
    expect(viewsOf('zeh-1-r')).toContain('right');
    expect(viewsOf('zehen-l')).toContain('left');
  });

  it('Name ohne Seite für die Fuß-Stellen unter „Linker Fuß“', () => {
    expect(regionBaseName('zeh-2-l')).toBe('Zweiter Zeh');
    expect(regionBaseName('achillessehne-r')).toBe('Achillessehne');
    expect(regionBaseName('kopf')).toBe('Kopf');
  });
});

describe('3D-Ansicht: Kamera passt die Figur zwischen die Knöpfe', () => {
  const tan = Math.tan((CAMERA_3D.fov / 2) * Math.PI / 180);
  /** Bildzeile (Pixel von oben) eines Punkts in Höhe y bei Blick von vorne */
  const row = (y: number, h: number, fit: { far: number; centerY: number }) => h / 2 - ((y - fit.centerY) / (2 * fit.far * tan)) * h;

  it('ohne Knöpfe (Vorschau) gilt der kleinste Abstand', () => {
    expect(fitCamera(280).far).toBe(CAMERA_3D.far);
  });

  it('Kopf unter der Ansicht-Leiste, Füße über der Ebenen-Leiste – auch im kleinen Fenster (375 × 667)', () => {
    for (const [h, top, bottom] of [[456, 60, 60], [360, 60, 60], [320, 60, 60], [267, 56, 56]]) {
      const fit = fitCamera(h, top, bottom);
      expect(row(CAMERA_3D.figTop, h, fit)).toBeGreaterThanOrEqual(top - 0.5);
      expect(row(CAMERA_3D.figBottom, h, fit)).toBeLessThanOrEqual(h - bottom + 0.5);
      expect(fit.far).toBeGreaterThanOrEqual(CAMERA_3D.far);
    }
  });

  it('ungleiche Ränder verschieben die Figur in die Mitte des freien Bereichs', () => {
    const fit = fitCamera(400, 100, 20);
    const mid = (row(CAMERA_3D.figTop, 400, fit) + row(CAMERA_3D.figBottom, 400, fit)) / 2;
    expect(mid).toBeCloseTo((100 + 400 - 20) / 2, 0);
  });
});
