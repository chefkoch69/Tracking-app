import { describe, expect, it } from 'vitest';
import { regionById } from '../body/regions';
import { skeletonRegion } from '../body/skeletonRegions';

describe('Regionszuordnung der Knochenebene', () => {
  it.each([
    ['left-patella', false, false, 'knie-l'],
    ['right-talus', true, false, 'knoechel-r'],
    ['left-little-toe-distal-phalanx', false, false, 'zeh-5-l'],
    ['seventh-thoracic-vertebra-t7', true, true, 'ruecken-mitte-r'],
    ['right-seventh-rib', false, true, 'ruecken-mitte-r'],
    ['right-seventh-rib', false, false, 'brust-r'],
    ['sacrum', false, true, 'kreuzbein'],
  ] as const)('ordnet %s einer bekannten Region zu', (bone, right, back, expected) => {
    const id = skeletonRegion(bone, right, back);
    expect(id).toBe(expected);
    expect(regionById(id!)).toBeDefined();
  });
});
