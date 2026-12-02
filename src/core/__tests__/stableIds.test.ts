import { describe, expect, it } from 'vitest';
import { REGIONS } from '../body/regions';
import { FEATURES } from '../body/features';
import { ANCHORS } from '../body/anchors3d';
import { BODY_MAPS } from '../fields/bodyMaps';
import { HISTORY_SOURCES, HISTORY_STATUS, HISTORY_TYPES } from '../body/history';
import { DOC_KINDS } from '../docs/documents';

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

/**
 * V-27: weitere gespeicherte Werte. Körperkarten-Regionen stehen in Feldwerten (Feldtyp bodymap);
 * Vorgeschichte-Typen/-Status/-Quellen und Dokumentarten prüft cleanHistory/cleanDocs beim Laden –
 * unbekannte Werte werden dort VERWORFEN. Eine Umbenennung würde also Einträge löschen.
 */
const BODY_MAP_IDS_V1: Record<string, string[]> = {
  abdomen: ['1', '2', '3', '4', '5', '6'],
  body: [
    'head', 'neck', 'shoulder-r', 'shoulder-l', 'chest', 'belly', 'pelvis', 'arm-r', 'arm-l', 'hand-r', 'hand-l',
    'thigh-r', 'thigh-l', 'knee-r', 'knee-l', 'leg-r', 'leg-l', 'foot-r', 'foot-l',
  ],
  head: [
    'stirn-r', 'stirn-m', 'stirn-l', 'schlaefe-r', 'schlaefe-l', 'auge-r', 'nasenwurzel', 'auge-l', 'wange-r', 'wange-l',
    'kiefer-r', 'kiefer-l', 'ohr-r', 'ohr-l', 'top-vr', 'top-vm', 'top-vl', 'top-r', 'scheitel', 'top-l', 'top-hr', 'top-hm',
    'top-hl', 'hinterkopf-ol', 'hinterkopf-or', 'hinterkopf-l', 'hinterkopf-r', 'nacken-l', 'nacken-r', 'seite-r', 'seite-l',
    'ganz', 'stirn', 'augen', 'kiefer', 'hinterkopf', 'nacken',
  ],
};
const HISTORY_TYPE_IDS_V1 = ['injury', 'surgery', 'illness', 'exam', 'treatment'];
const HISTORY_STATUS_IDS_V1 = ['healed', 'active', 'chronic', 'unknown'];
const HISTORY_SOURCE_IDS_V1 = ['patient', 'doctor', 'document'];
const DOC_KIND_IDS_V1 = ['letter', 'report', 'imaging', 'photo', 'other'];

const missing = (v1: string[], now: { id: string }[]) => v1.filter((id) => !now.some((x) => x.id === id));
const unique = (now: { id: string }[]) => new Set(now.map((x) => x.id)).size === now.length;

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

  it('Körperkarten (Bauch, Körper, Kopf): alle bisherigen Regionen bleiben erhalten und sind je Karte eindeutig', () => {
    for (const [kind, ids] of Object.entries(BODY_MAP_IDS_V1)) {
      const regions = BODY_MAPS[kind as keyof typeof BODY_MAPS]?.regions ?? [];
      expect({ kind, missing: missing(ids, regions) }).toEqual({ kind, missing: [] });
      expect({ kind, unique: unique(regions) }).toEqual({ kind, unique: true });
    }
  });
  it('Vorgeschichte: Typen, Status und Quellen bleiben erhalten und sind eindeutig', () => {
    expect(missing(HISTORY_TYPE_IDS_V1, HISTORY_TYPES)).toEqual([]);
    expect(missing(HISTORY_STATUS_IDS_V1, HISTORY_STATUS)).toEqual([]);
    expect(missing(HISTORY_SOURCE_IDS_V1, HISTORY_SOURCES)).toEqual([]);
    expect([HISTORY_TYPES, HISTORY_STATUS, HISTORY_SOURCES].every(unique)).toBe(true);
  });
  it('Dokumentarten bleiben erhalten und sind eindeutig', () => {
    expect(missing(DOC_KIND_IDS_V1, DOC_KINDS)).toEqual([]);
    expect(unique(DOC_KINDS)).toBe(true);
  });
  it('Körpermerkmale sind eindeutig', () => {
    expect(unique(FEATURES)).toBe(true);
  });
});
