/**
 * Körperregionen der Körperkarte. Jede Region hat eine Seite (rechts/links/Mitte), eine Ansicht
 * (vorne/hinten) und eine Gruppe. Neue Regionen werden nur hier ergänzt – Einträge speichern die id.
 */

export type Side = 'r' | 'l' | 'm';
export type BodyView = 'front' | 'back' | 'right' | 'left';

export interface Region {
  id: string;
  label: string;
  group: 'Kopf & Hals' | 'Oberkörper' | 'Rücken' | 'Arme & Hände' | 'Becken & Beine' | 'Füße';
  side: Side;
  views: BodyView[];
}

const both = (base: string, label: string, group: Region['group'], views: BodyView[]): Region[] => [
  { id: `${base}-r`, label: `${label} rechts`, group, side: 'r', views },
  { id: `${base}-l`, label: `${label} links`, group, side: 'l', views },
];

/** Feinregionen sind zusätzliche IDs. Die bisherigen Fußregionen bleiben erhalten. */
export const FOOT_DETAILS = [
  ['achillessehne', 'Achillessehne', 'knoechel', ['back']],
  ['innenknoechel', 'Innenknöchel', 'knoechel', ['front', 'back']],
  ['aussenknoechel', 'Außenknöchel', 'knoechel', ['front', 'back']],
  ['fussballen', 'Fußballen', 'fusssohle', ['front']],
  ['zeh-1', 'Großer Zeh', 'zehen', ['front']],
  ['zeh-2', 'Zweiter Zeh', 'zehen', ['front']],
  ['zeh-3', 'Mittlerer Zeh', 'zehen', ['front']],
  ['zeh-4', 'Vierter Zeh', 'zehen', ['front']],
  ['zeh-5', 'Kleiner Zeh', 'zehen', ['front']],
] as const satisfies readonly (readonly [string, string, string, readonly BodyView[]])[];
const footDetailIds = new Set<string>(FOOT_DETAILS.map(([id]) => id));
export const isFootDetail = (id: string) => footDetailIds.has(id.slice(0, -2));

export const REGIONS: Region[] = [
  { id: 'kopf', label: 'Kopf', group: 'Kopf & Hals', side: 'm', views: ['front', 'back'] },
  { id: 'hals', label: 'Hals', group: 'Kopf & Hals', side: 'm', views: ['front'] },
  { id: 'nacken', label: 'Nacken', group: 'Kopf & Hals', side: 'm', views: ['back'] },
  ...both('schulter', 'Schulter', 'Oberkörper', ['front', 'back']),
  ...both('brust', 'Brust', 'Oberkörper', ['front']),
  { id: 'oberbauch', label: 'Oberbauch', group: 'Oberkörper', side: 'm', views: ['front'] },
  { id: 'unterbauch', label: 'Unterbauch', group: 'Oberkörper', side: 'm', views: ['front'] },
  ...both('bauchseite', 'Bauchseite', 'Oberkörper', ['front']),
  ...both('ruecken-oben', 'oberer Rücken', 'Rücken', ['back']),
  ...both('ruecken-mitte', 'mittlerer Rücken', 'Rücken', ['back']),
  ...both('ruecken-unten', 'unterer Rücken', 'Rücken', ['back']),
  { id: 'kreuzbein', label: 'Kreuzbein / Steiß', group: 'Rücken', side: 'm', views: ['back'] },
  ...both('oberarm', 'Oberarm', 'Arme & Hände', ['front', 'back']),
  ...both('ellenbogen', 'Ellenbogen', 'Arme & Hände', ['front', 'back']),
  ...both('unterarm', 'Unterarm', 'Arme & Hände', ['front', 'back']),
  ...both('handgelenk', 'Handgelenk', 'Arme & Hände', ['front', 'back']),
  ...both('hand', 'Hand', 'Arme & Hände', ['front', 'back']),
  ...both('finger', 'Finger', 'Arme & Hände', ['front', 'back']),
  ...both('huefte', 'Hüfte', 'Becken & Beine', ['front', 'back']),
  ...both('leiste', 'Leiste', 'Becken & Beine', ['front']),
  ...both('gesaess', 'Gesäß', 'Becken & Beine', ['back']),
  ...both('oberschenkel', 'Oberschenkel', 'Becken & Beine', ['front', 'back']),
  ...both('knie', 'Knie', 'Becken & Beine', ['front']),
  ...both('kniekehle', 'Kniekehle', 'Becken & Beine', ['back']),
  ...both('schienbein', 'Schienbein', 'Becken & Beine', ['front']),
  ...both('wade', 'Wade', 'Becken & Beine', ['back']),
  ...both('knoechel', 'Knöchel', 'Füße', ['front', 'back']),
  ...both('fuss', 'Fuß', 'Füße', ['front']),
  ...both('zehen', 'Zehen', 'Füße', ['front']),
  ...both('ferse', 'Ferse', 'Füße', ['back']),
  ...both('fusssohle', 'Fußsohle', 'Füße', ['back']),
  ...FOOT_DETAILS.flatMap(([id, label, , views]) => both(id, label, 'Füße', [...views])),
];

export const regionById = (id: string) => REGIONS.find((r) => r.id === id);
export const regionName = (id: string) => regionById(id)?.label ?? id;
/** Name ohne Seite („Großer Zeh links“ → „Großer Zeh“) – z. B. unter der Überschrift „Linker Fuß“. */
export const regionBaseName = (id: string) => regionName(id).replace(/ (rechts|links)$/, '');
/** Gegenstück auf der anderen Seite (Knie rechts ↔ Knie links). */
export const mirrorRegion = (id: string) => (id.endsWith('-r') ? `${id.slice(0, -2)}-l` : id.endsWith('-l') ? `${id.slice(0, -2)}-r` : id);

/** Regionen, die in der Seitenansicht (rechts/links) antippbar sind. */
const SIDE_BASES = ['schulter', 'brust', 'bauchseite', 'ruecken-oben', 'ruecken-mitte', 'ruecken-unten', 'oberarm', 'ellenbogen', 'unterarm', 'handgelenk', 'hand', 'finger', 'huefte', 'gesaess', 'oberschenkel', 'knie', 'kniekehle', 'schienbein', 'wade', 'knoechel', 'fuss', 'ferse', 'zehen'];
/** In welchen Ansichten ist die Region zu sehen? (inkl. Seitenansichten) */
export function viewsOf(id: string): BodyView[] {
  const r = regionById(id);
  if (!r) return ['front'];
  const v: BodyView[] = [...r.views];
  const base = id.replace(/-(r|l)$/, '');
  if (id === 'kopf' || id === 'hals' || id === 'nacken') v.push('right', 'left');
  else if (SIDE_BASES.includes(base) || footDetailIds.has(base)) v.push(r.side === 'r' ? 'right' : 'left');
  return v;
}
/** Wandelt eine Stärke 0–10 in die vier Stufen um (0 = keine Stufe). */
export function levelFromScore(n: number): number | undefined {
  if (n <= 0) return undefined;
  return n <= 2 ? 0.5 : n <= 4 ? 1 : n <= 6 ? 2 : 3;
}

/** Bauch-Regionen der Körperkarte: dort fragt die App nach dem Lokalisationsschema 1–6. */
export const BELLY_REGIONS = ['oberbauch', 'unterbauch', 'bauchseite-r', 'bauchseite-l'];
export const isBelly = (region: string) => BELLY_REGIONS.includes(region);
