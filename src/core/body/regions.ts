/**
 * Körperregionen der Körperkarte. Jede Region hat eine Seite (rechts/links/Mitte), eine Ansicht
 * (vorne/hinten) und eine Gruppe. Neue Regionen werden nur hier ergänzt – Einträge speichern die id.
 */

export type Side = 'r' | 'l' | 'm';
export type BodyView = 'front' | 'back';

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
];

export const regionById = (id: string) => REGIONS.find((r) => r.id === id);
export const regionName = (id: string) => regionById(id)?.label ?? id;
/** Gegenstück auf der anderen Seite (Knie rechts ↔ Knie links). */
export const mirrorRegion = (id: string) => (id.endsWith('-r') ? `${id.slice(0, -2)}-l` : id.endsWith('-l') ? `${id.slice(0, -2)}-r` : id);
