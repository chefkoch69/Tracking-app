import { isFuzzy } from '../body/history';
import type { ClinicalOrigin, ClinicalProfile, NoneKnown } from '../model/types';

/**
 * Eingelesene oder synchronisierte Angaben der Arztansicht prüfen (D-007).
 * Unvollständiges wird verworfen, nichts wird ergänzt oder erfunden. Fehlt etwas,
 * bleibt es „nicht erfasst“ – es wird nie zu „keine“.
 */

const SOURCES = new Set(['patient', 'document', 'doctor', 'device']);
const DAY = /^\d{4}-\d{2}-\d{2}/;
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const optFuzzy = (x: unknown) => x === undefined || isFuzzy(x);

export const isOrigin = (x: unknown): x is ClinicalOrigin => obj(x) && SOURCES.has(x.source as string);
const isNone = (x: unknown): x is NoneKnown => obj(x) && typeof x.at === 'string' && DAY.test(x.at) && isOrigin(x.origin);

function list<T>(raw: unknown, ok: (x: Record<string, unknown>) => boolean): T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((x) => obj(x) && str(x.id) && isOrigin(x.origin) && ok(x)) as T[];
}

export function cleanClinical(raw: unknown): ClinicalProfile | undefined {
  if (!obj(raw)) return undefined;
  const out: ClinicalProfile = {};
  const set = <K extends keyof ClinicalProfile>(k: K, v: ClinicalProfile[K] | undefined) => {
    if (v !== undefined) out[k] = v;
  };
  set('allergies', list(raw.allergies, (x) => str(x.substance) && optFuzzy(x.since)));
  set('implants', list(raw.implants, (x) => str(x.title) && optFuzzy(x.since)));
  set('medications', list(raw.medications, (x) => str(x.name) && (x.use === 'regular' || x.use === 'as-needed') && optFuzzy(x.start) && optFuzzy(x.end)));
  set('directives', list(raw.directives, (x) => ['living-will', 'power-of-attorney', 'emergency-contact'].includes(x.kind as string) && (x.status === 'present' || x.status === 'none') && typeof x.at === 'string'));
  set('documents', list(raw.documents, (x) => str(x.title) && isFuzzy(x.date)));
  set('therapies', list(raw.therapies, (x) => str(x.title) && isFuzzy(x.start) && optFuzzy(x.end)));
  set('encounters', list(raw.encounters, (x) => ['visit', 'inpatient', 'rehab'].includes(x.kind as string) && isFuzzy(x.start) && optFuzzy(x.end)));
  set('careTeam', list(raw.careTeam, (x) => str(x.role) && str(x.name)));
  set('vitals', list(raw.vitals, (x) => typeof x.value === 'number' && Number.isFinite(x.value) && typeof x.date === 'string' && DAY.test(x.date) && str(x.unit)));
  set('family', list(raw.family, (x) => str(x.relation) && str(x.condition)));
  for (const k of ['allergiesNone', 'implantsNone', 'medicationsNone', 'anticoagulantsNone', 'familyNone'] as const) if (isNone(raw[k])) out[k] = raw[k] as NoneKnown;
  if (obj(raw.pregnancy) && (raw.pregnancy.status === 'pregnant' || raw.pregnancy.status === 'not-pregnant') && isOrigin(raw.pregnancy.origin) && typeof raw.pregnancy.at === 'string') out.pregnancy = raw.pregnancy as unknown as ClinicalProfile['pregnancy'];
  if (obj(raw.social) && isOrigin(raw.social.origin) && typeof raw.social.at === 'string') out.social = raw.social as unknown as ClinicalProfile['social'];
  if (str(raw.visitReason)) out.visitReason = raw.visitReason;
  return out;
}
