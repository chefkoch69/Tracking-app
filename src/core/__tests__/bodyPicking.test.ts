import { describe, expect, it } from 'vitest';
import { ANCHORS, meshAnchors } from '../body/anchors3d';
import { REGIONS } from '../body/regions';
import { isBodyRegionVisible, pickBodyRegion } from '../body/pickRegion';

const anchors: Parameters<typeof pickBodyRegion>[0] = {
  'knie-r': [-0.1, 0.47, 0.065],
  'knie-l': [0.1, 0.47, 0.065],
  'kniekehle-r': [-0.1, 0.47, -0.06],
  'kniekehle-l': [0.1, 0.47, -0.06],
  'handgelenk-r': [-0.3, 0.85, 0],
  'handgelenk-l': [0.3, 0.85, 0],
};

describe('Angetippte Körperregion in der 3D-Ansicht', () => {
  it('unterscheidet rechte und linke Körperhälfte von vorne', () => {
    expect(pickBodyRegion(anchors, [-0.1, 0.47, 0.06], [0, 0, 1])).toBe('knie-r');
    expect(pickBodyRegion(anchors, [0.1, 0.47, 0.06], [0, 0, 1])).toBe('knie-l');
  });
  it('wählt an der Rückseite die Kniekehle und blendet den vorderen Marker aus', () => {
    expect(pickBodyRegion(anchors, [0.1, 0.47, -0.01], [0, 0, -1])).toBe('kniekehle-l');
    expect(isBodyRegionVisible('knie-l', [0, 0, -1])).toBe(false);
  });
  it('ordnet ein noch sichtbares gegenüberliegendes Bein in der Schrägansicht korrekt zu', () => {
    expect(pickBodyRegion(anchors, [-0.1, 0.47, 0.065], [0.87, 0, 0.5])).toBe('knie-r');
  });
  it('zeigt im Profil nur die Marker der sichtbaren Körperseite', () => {
    expect(pickBodyRegion(anchors, [-0.33, 0.85, 0], [-1, 0, 0])).toBe('handgelenk-r');
    expect(isBodyRegionVisible('handgelenk-l', [-1, 0, 0])).toBe(false);
  });
});

it('ordnet allen bestehenden Regionen einen Anker auf dem Mesh und der Ersatzfigur zu', () => {
  const regions = REGIONS.map(({ id }) => id).sort();
  expect(Object.keys(ANCHORS).sort()).toEqual(regions);
  expect(Object.keys(meshAnchors).sort()).toEqual(regions);
});
