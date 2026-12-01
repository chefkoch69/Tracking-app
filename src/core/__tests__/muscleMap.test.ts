import { describe, expect, it } from 'vitest';
import { HOTSPOTS, regionOfMuscle } from '../body/muscleMap';
import { REGIONS, regionById } from '../body/regions';
import { MUSCLE_PATHS } from '../../components/bodymap/paths';

describe('K2: 2D-Körperkarte → stabile Regionen', () => {
  it('jede Fläche der Karte gehört zu einer bestehenden Region (außer der Wirbelsäule)', () => {
    const unmapped = MUSCLE_PATHS.filter(([id]) => regionOfMuscle(id) === null).map(([id]) => id);
    expect(unmapped).toEqual(['spine']);
    const bad = MUSCLE_PATHS.map(([id]) => regionOfMuscle(id)).filter((r): r is string => !!r && !regionById(r));
    expect(bad).toEqual([]);
  });
  it('Seiten stimmen: vorne links im Bild = rechte Körperseite, hinten links im Bild = linke', () => {
    expect(regionOfMuscle('quads-right')).toBe('oberschenkel-r');
    expect(regionOfMuscle('gluteus-maximus-left')).toBe('gesaess-l');
    expect(regionOfMuscle('abs-lower-left')).toBe('unterbauch');
    expect(regionOfMuscle('nape')).toBe('nacken');
    // Koordinaten: rechter Oberschenkel vorne liegt links der Mitte (x < 17,5)
    const quadsRight = MUSCLE_PATHS.find(([id]) => id === 'quads-right')!;
    expect(Number(quadsRight[2].split(/[ ,]+/)[1])).toBeLessThan(17.5);
  });
  it('Tipp-Punkte zeigen auf bestehende Regionen', () => {
    expect(HOTSPOTS.filter((h) => !regionById(h.region))).toEqual([]);
  });
  it('fast alle Grund-Regionen sind in 2D erreichbar', () => {
    const reachable = new Set([...MUSCLE_PATHS.map(([id]) => regionOfMuscle(id)), ...HOTSPOTS.map((h) => h.region)]);
    const base = REGIONS.filter((r) => !/^(achillessehne|innenknoechel|aussenknoechel|fussballen|zeh-\d)-/.test(r.id)).map((r) => r.id);
    expect(base.filter((id) => !reachable.has(id))).toEqual([]);
  });
});
