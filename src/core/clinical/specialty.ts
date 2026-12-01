import { REGIONS } from '../body/regions';
import type { ClinicalItem, ItemKind } from './items';

/**
 * Fachansicht: dieselben Daten, gefiltert nach Körperregion und Ereignistyp.
 * Die Filter sind Konfiguration (Daten), nicht im Code verdrahtet – eigene lassen sich ergänzen.
 */

export interface SpecialtyConfig {
  id: string;
  label: string;
  /** Region-IDs; leer = alle Stellen */
  regions: string[];
  /** Ereignistypen, die mit Körperstelle passen müssen */
  kinds: ItemKind[];
  /** Typen, die auch ohne Körperstelle gezeigt werden (z. B. Medikamente, Labor) */
  unlocalizedKinds: ItemKind[];
}

const MSK_BASES = [
  'nacken', 'schulter', 'ruecken-oben', 'ruecken-mitte', 'ruecken-unten', 'kreuzbein', 'oberarm', 'ellenbogen', 'unterarm', 'handgelenk', 'hand', 'finger',
  'huefte', 'leiste', 'gesaess', 'oberschenkel', 'knie', 'kniekehle', 'schienbein', 'wade', 'knoechel', 'fuss', 'ferse', 'fusssohle', 'zehen',
  'achillessehne', 'innenknoechel', 'aussenknoechel', 'fussballen', 'zeh-1', 'zeh-2', 'zeh-3', 'zeh-4', 'zeh-5',
];
const base = (id: string) => id.replace(/-(r|l)$/, '');
export const regionsOfBases = (bases: string[]) => REGIONS.filter((r) => bases.includes(base(r.id))).map((r) => r.id);

/** Voreinstellungen – Orthopädie/Physio zuerst (erster Anwendungsfall). */
export const SPECIALTIES: SpecialtyConfig[] = [
  {
    id: 'ortho',
    label: 'Orthopädie / Physiotherapie',
    regions: regionsOfBases(MSK_BASES),
    kinds: ['complaint', 'injury', 'surgery', 'implant', 'therapy', 'document', 'exam', 'treatment', 'condition', 'stay'],
    unlocalizedKinds: ['medication'],
  },
  {
    id: 'innere',
    label: 'Innere Medizin',
    regions: regionsOfBases(['brust', 'oberbauch', 'unterbauch', 'bauchseite', 'hals']),
    kinds: ['complaint', 'condition', 'surgery', 'implant', 'document', 'exam', 'treatment', 'stay'],
    unlocalizedKinds: ['condition', 'medication', 'lab', 'vital', 'stay', 'document', 'allergy'],
  },
  {
    id: 'neuro',
    label: 'Neurologie',
    regions: regionsOfBases(['kopf', 'nacken', 'ruecken-oben', 'ruecken-mitte', 'ruecken-unten', 'kreuzbein', 'hand', 'finger', 'fuss', 'zehen', 'fusssohle']),
    kinds: ['complaint', 'condition', 'injury', 'surgery', 'document', 'exam', 'implant'],
    unlocalizedKinds: ['condition', 'medication', 'document'],
  },
];

export function filterBySpecialty<T extends Pick<ClinicalItem, 'kind' | 'regions'>>(items: T[], config: SpecialtyConfig): T[] {
  return items.filter((i) => {
    if (!i.regions.length) return config.unlocalizedKinds.includes(i.kind);
    if (!config.kinds.includes(i.kind)) return false;
    return !config.regions.length || i.regions.some((r) => config.regions.includes(r));
  });
}
