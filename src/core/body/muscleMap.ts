/**
 * K2 – Zuordnung der 2D-Körperkarte (Muskelgruppen aus „body-muscles“, Apache-2.0) zu unseren
 * stabilen Region-IDs (D-003). Gespeichert wird immer die Region – nie die Muskel-ID.
 * Vorne: links im Bild = rechte Körperseite. Hinten: links im Bild = linke Körperseite.
 */

/** Grund-Region je Muskelgruppe; Seite kommt aus „-left“/„-right“. `null` = nur Zeichnung (Wirbelsäule). */
const BASE: Record<string, string | null> = {
  // vorne
  head: 'kopf',
  face: 'kopf',
  neck: 'hals',
  'shoulder-front': 'schulter',
  'shoulder-side': 'schulter',
  biceps: 'oberarm',
  elbow: 'ellenbogen',
  forearm: 'unterarm',
  hand: 'hand',
  'chest-upper': 'brust',
  'chest-lower': 'brust',
  'serratus-anterior': 'oberbauch',
  obliques: 'oberbauch',
  'abs-upper': 'bauchseite',
  'abs-lower': 'unterbauch',
  'hip-flexor': 'leiste',
  quads: 'oberschenkel',
  adductors: 'oberschenkel',
  knee: 'knie',
  'tibialis-anterior': 'schienbein',
  foot: 'fuss',
  // hinten
  'head-back': 'kopf',
  nape: 'nacken',
  'traps-upper': 'nacken',
  'traps-mid': 'ruecken-oben',
  'lats-upper': 'ruecken-oben',
  'traps-lower': 'ruecken-mitte',
  'lats-mid': 'ruecken-mitte',
  'lats-lower': 'ruecken-unten',
  'lower-back-erectors': 'ruecken-unten',
  'lower-back-ql': 'ruecken-unten',
  'deltoid-rear': 'schulter',
  'triceps-long': 'oberarm',
  'triceps-lateral': 'oberarm',
  'forearm-flexors': 'unterarm',
  'forearm-extensors': 'unterarm',
  'hand-back': 'hand',
  spine: null,
  'gluteus-medius': 'huefte',
  'gluteus-maximus': 'gesaess',
  'hamstrings-medial': 'oberschenkel',
  'hamstrings-lateral': 'oberschenkel',
  'knee-back': 'kniekehle',
  'calves-gastroc-medial': 'wade',
  'calves-gastroc-lateral': 'wade',
  'calves-soleus': 'wade',
  'foot-back': 'ferse',
};

/** Regionen ohne Seite (Mitte des Körpers). */
const MIDLINE = new Set(['kopf', 'hals', 'nacken', 'oberbauch', 'unterbauch', 'kreuzbein']);

/** Region-ID zu einer Muskelgruppe der Karte, z. B. „quads-right“ → „oberschenkel-r“. */
export function regionOfMuscle(muscleId: string): string | null {
  const side = muscleId.endsWith('-left') ? 'l' : muscleId.endsWith('-right') ? 'r' : null;
  const base = BASE[muscleId.replace(/-(left|right)$/, '')];
  if (!base) return null;
  return MIDLINE.has(base) || !side ? base : `${base}-${side}`;
}

/**
 * Kleine Stellen, die die Muskelkarte nicht als eigene Fläche hat: Tipp-Punkte (Mittelpunkt, Radius)
 * in denselben Koordinaten. Vorne x 0–35, hinten x 37–72.
 */
export const HOTSPOTS: { region: string; side: 'front' | 'back'; x: number; y: number; r: number }[] = [
  { region: 'ellenbogen-r', side: 'front', x: 2.7, y: 30, r: 1.5 },
  { region: 'ellenbogen-l', side: 'front', x: 28.8, y: 30, r: 1.5 },
  { region: 'handgelenk-r', side: 'front', x: 4.2, y: 43.3, r: 1.4 },
  { region: 'handgelenk-l', side: 'front', x: 27.3, y: 43.3, r: 1.4 },
  { region: 'finger-r', side: 'front', x: 2.6, y: 48.8, r: 1.4 },
  { region: 'finger-l', side: 'front', x: 28.9, y: 48.8, r: 1.4 },
  { region: 'knoechel-r', side: 'front', x: 12.3, y: 86.6, r: 1.3 },
  { region: 'knoechel-l', side: 'front', x: 19.3, y: 86.6, r: 1.3 },
  { region: 'zehen-r', side: 'front', x: 11.6, y: 91.4, r: 1.3 },
  { region: 'zehen-l', side: 'front', x: 19.9, y: 91.4, r: 1.3 },
  { region: 'kreuzbein', side: 'back', x: 52.5, y: 44, r: 1.6 },
  { region: 'ellenbogen-l', side: 'back', x: 40.9, y: 29.6, r: 1.5 },
  { region: 'ellenbogen-r', side: 'back', x: 64.1, y: 29.6, r: 1.5 },
  { region: 'handgelenk-l', side: 'back', x: 40.4, y: 42.4, r: 1.4 },
  { region: 'handgelenk-r', side: 'back', x: 64.7, y: 42.4, r: 1.4 },
  { region: 'knoechel-l', side: 'back', x: 50.1, y: 85.8, r: 1.3 },
  { region: 'knoechel-r', side: 'back', x: 54.9, y: 85.8, r: 1.3 },
  { region: 'fusssohle-l', side: 'back', x: 50.1, y: 91.6, r: 1.3 },
  { region: 'fusssohle-r', side: 'back', x: 54.9, y: 91.6, r: 1.3 },
];
