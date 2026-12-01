import { describe, expect, it } from 'vitest';
import { REGIONS } from '../body/regions';
import { FEATURES } from '../body/features';
import { ANCHORS } from '../body/anchors3d';

/**
 * Stabile IDs (ARCHITECTURE.md, DECISIONS.md D-003): gespeicherte Beobachtungen verweisen auf diese IDs.
 * Eine ID darf nie umbenannt oder entfernt werden – neue Regionen bekommen neue IDs.
 * Schlägt dieser Test fehl, muss vorher eine Datenmigration für bestehende Einträge her.
 */
const REGION_IDS_V1 = [
  'kopf', 'hals', 'nacken', 'schulter-r', 'schulter-l', 'brust-r', 'brust-l', 'oberbauch', 'unterbauch',
  'bauchseite-r', 'bauchseite-l', 'ruecken-oben-r', 'ruecken-oben-l', 'ruecken-mitte-r', 'ruecken-mitte-l',
  'ruecken-unten-r', 'ruecken-unten-l', 'kreuzbein', 'oberarm-r', 'oberarm-l', 'ellenbogen-r', 'ellenbogen-l',
  'unterarm-r', 'unterarm-l', 'handgelenk-r', 'handgelenk-l', 'hand-r', 'hand-l', 'finger-r', 'finger-l',
  'huefte-r', 'huefte-l', 'leiste-r', 'leiste-l', 'gesaess-r', 'gesaess-l', 'oberschenkel-r', 'oberschenkel-l',
  'knie-r', 'knie-l', 'kniekehle-r', 'kniekehle-l', 'schienbein-r', 'schienbein-l', 'wade-r', 'wade-l',
  'knoechel-r', 'knoechel-l', 'fuss-r', 'fuss-l', 'zehen-r', 'zehen-l', 'ferse-r', 'ferse-l', 'fusssohle-r', 'fusssohle-l',
];
const FEATURE_IDS_V1 = ['schmerz', 'kaelte', 'kribbeln', 'verspannung', 'schwellung', 'jucken', 'verletzung', 'haut'];

describe('Stabile IDs', () => {
  it('alle bisherigen Körperregionen bleiben erhalten', () => {
    const ids = new Set(REGIONS.map((r) => r.id));
    expect(REGION_IDS_V1.filter((id) => !ids.has(id))).toEqual([]);
  });
  it('Regions-IDs sind eindeutig', () => {
    const ids = REGIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('alle bisherigen Körpermerkmale bleiben erhalten', () => {
    const ids = new Set(FEATURES.map((f) => f.id));
    expect(FEATURE_IDS_V1.filter((id) => !ids.has(id))).toEqual([]);
  });
  it('jede Region ist auf dem 3D-Körper antippbar', () => {
    expect(REGIONS.map((r) => r.id).filter((id) => !ANCHORS[id])).toEqual([]);
  });
});
