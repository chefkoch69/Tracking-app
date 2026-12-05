import { isAnswered } from '../fields/fieldTypes';
import type { FieldDef, FieldValue, Tracker } from '../model/types';
import { fieldByLabel, normLabel } from '../fields/labels';
import { momentByKey, symptomFields, withEvent, type Moment } from './moments';
import { DAY_LABELS } from './getUp';

/**
 * „Dazu eintragen“ (D-025): In Morgen, Mittag und Abend lassen sich Beschwerden, Essen & Trinken,
 * Medizin & was hilft, Toilette und Messwerte gleich mit eintragen – ein Eintrag, ein Zeitpunkt.
 * Die Blöcke nutzen dieselben Felder wie „Zwischendurch“; dazu passende Ereignisse
 * („gegessen“, „Medikament genommen“, „Toilette“) kommen in „Was ist passiert?“.
 */

export type ExtraKey = 'day' | 'symptom' | 'meal' | 'med' | 'toilet' | 'measure';

/** Alle Blöcke in Morgen und Abend; Mittag hat die Beschwerden schon als Kacheln. */
export const CHECKIN_EXTRAS: ExtraKey[] = ['symptom', 'meal', 'med', 'toilet', 'measure'];
/** Abends zusätzlich „Dein Tag“ (D-026): Art des Tages, draußen, Bewegung, Wasser – zu, bis man es öffnet. */
export const EVENING_EXTRAS: ExtraKey[] = ['day', ...CHECKIN_EXTRAS];
export const MIDDAY_EXTRAS: ExtraKey[] = ['meal', 'med', 'toilet', 'measure'];

/** Felder von „Toilette“ und „Messen“ (dieselben wie unter „Zwischendurch“). */
export const TOILET_LABELS = ['Stuhl – Form (Bristol)', 'Stuhl – Auffälligkeiten'];
export const MEASURE_LABELS = ['Blutdruck oben', 'Blutdruck unten', 'Puls', 'Körpertemperatur', 'Gewicht', 'Sauerstoff'];
export const TOILET_HINT = 'Bristol: 1–2 hart · 3–4 normal · 5–7 weich bis flüssig. Leer lassen geht auch – dann zählt nur „war auf der Toilette“.';
export const MEASURE_HINT = 'Nur ausfüllen, was du gerade gemessen hast.';
export const TOILET_EVENT = 'Toilette';

/** „Was hilft“: die Maßnahmen und ob sie geholfen haben – „Hat es geholfen?“ gibt es nur zu einer Maßnahme. */
export const HELP_LABEL = 'Maßnahmen';
export const HELPED_LABEL = 'Hat es geholfen?';

const MEAL = momentByKey('meal')!;
const MED = momentByKey('med')!;

const LABELS: Record<Exclude<ExtraKey, 'symptom'>, string[]> = {
  meal: MEAL.fields.map((f) => f.label),
  med: [...MED.fields.map((f) => f.label), HELPED_LABEL],
  toilet: TOILET_LABELS,
  measure: MEASURE_LABELS,
  day: DAY_LABELS,
};

/** Ereignisse, die nur aus einem Zusatz-Block kommen – beim Ändern werden sie neu bestimmt. */
const BLOCK_EVENTS = ['gegessen', 'getrunken', MED.event!, TOILET_EVENT];

/** K4: ein ausdrückliches „nein“ zählt als Angabe */
const filled = (v: FieldValue | undefined) => isAnswered(v);
const same = (a: string, b: string) => normLabel(a) === normLabel(b);
const eventField = (t: Tracker) => t.fields.find((f) => f.type === 'multiselect' && same(f.label, 'Was ist passiert?'));

/**
 * Felder eines Zusatz-Blocks – ohne die, die der Moment schon selbst fragt
 * (abends steht „Was getrunken?“ schon im Abend, dort zeigt „Essen & Trinken“ nur das Essen).
 * Beschwerden haben keine festen Felder (siehe {@link extraSymptoms}).
 */
export function extraFields(t: Tracker, key: ExtraKey, moment?: Moment): FieldDef[] {
  if (key === 'symptom') return [];
  const own = new Set((moment?.fields ?? []).map((f) => normLabel(f.label)));
  return LABELS[key].filter((l) => !own.has(normLabel(l))).flatMap((l) => {
    const f = fieldByLabel(t, l);
    return f ? [f] : [];
  });
}

/** Beschwerden im Block „Beschwerde“: alle außer den Hauptbeschwerden und denen, die der Moment selbst fragt. */
export function extraSymptoms(t: Tracker, moment?: Moment): FieldDef[] {
  const own = new Set((moment?.fields ?? []).map((f) => normLabel(f.label)));
  return symptomFields(t).more.filter((f) => !own.has(normLabel(f.label)));
}

/** „Hat es geholfen?“ ohne Maßnahme – zählt nicht als Angabe (siehe {@link withoutOrphanHelped}). */
const orphanHelped = (t: Tracker, f: FieldDef, values: Record<string, FieldValue>) => {
  if (!same(f.label, HELPED_LABEL)) return false;
  const help = fieldByLabel(t, HELP_LABEL);
  return !help || !filled(values[help.id]);
};

/** Hat der Block Angaben? (Beschwerde: eine weitere Beschwerde mit Stärke) */
export function extraFilled(t: Tracker, key: ExtraKey, values: Record<string, FieldValue>, moment?: Moment): boolean {
  if (key === 'symptom') return extraSymptoms(t, moment).some((f) => typeof values[f.id] === 'number');
  return extraFields(t, key, moment).some((f) => filled(values[f.id]) && !orphanHelped(t, f, values));
}

/**
 * „Hat es geholfen?“ gehört zu einer Maßnahme (wie in „Zwischendurch“): ohne Maßnahme fällt die Antwort weg,
 * sonst stünde sie verwaist in Verlauf, Arzt und „Was hilft“. Ein alter Eintrag, der schon so gespeichert war
 * (`before` mit derselben Antwort ohne Maßnahme), bleibt beim Ändern unverändert.
 */
export function withoutOrphanHelped(t: Tracker, values: Record<string, FieldValue>, before?: Record<string, FieldValue>): Record<string, FieldValue> {
  const helped = fieldByLabel(t, HELPED_LABEL);
  if (!helped || !filled(values[helped.id]) || !orphanHelped(t, helped, values)) return values;
  if (before && before[helped.id] === values[helped.id] && orphanHelped(t, helped, before)) return values;
  const { [helped.id]: _drop, ...rest } = values;
  return rest;
}

const hasEvent = (t: Tracker, values: Record<string, FieldValue>, ev: string) => {
  const f = eventField(t);
  const v = f ? values[f.id] : undefined;
  return Array.isArray(v) && v.some((x) => same(x, ev));
};

/** Welche Blöcke beim Öffnen gleich offen sind – die mit Angaben (z. B. beim Ändern). */
export function openExtras(t: Tracker, values: Record<string, FieldValue>, keys: ExtraKey[], moment?: Moment): ExtraKey[] {
  return keys.filter((k) => extraFilled(t, k, values, moment) || (k === 'toilet' && hasEvent(t, values, TOILET_EVENT)));
}

/** „War auf der Toilette“ gilt, wenn der Eintrag das Ereignis schon hat (beim Ändern). */
export const wasToilet = (t: Tracker, values: Record<string, FieldValue>) => hasEvent(t, values, TOILET_EVENT);

/**
 * Die Werte der Zusatz-Blöcke in einen Eintrag übernehmen: Ausgefülltes wird gesetzt,
 * Geleertes entfernt; alle anderen Angaben bleiben, wie sie sind.
 */
export function withExtraValues(base: Record<string, FieldValue>, fields: FieldDef[], extra: Record<string, FieldValue>): Record<string, FieldValue> {
  const out = { ...base };
  for (const f of fields) {
    if (filled(extra[f.id])) out[f.id] = extra[f.id];
    else delete out[f.id];
  }
  return out;
}

/**
 * Ereignisse der Zusatz-Blöcke ergänzen – über dieselbe Regel wie „Zwischendurch“ ({@link withEvent}):
 * „gegessen“ (oder „getrunken“, wenn nur getrunken wurde), „Medikament genommen“ nur mit Medikament,
 * „Toilette“ mit Angaben oder wenn „Toilette“ gewählt ist (`toilet`).
 * Beim Ändern (`before` = bisherige Werte) fallen Ereignisse eines geleerten Blocks wieder weg;
 * das Ereignis des Moments selbst (z. B. „Mittags-Check“) und andere bleiben.
 */
export function mergeExtras(
  t: Tracker,
  values: Record<string, FieldValue>,
  opts: { moment?: Moment; toilet?: boolean; before?: Record<string, FieldValue> } = {},
): Record<string, FieldValue> {
  values = withoutOrphanHelped(t, values, opts.before);
  const ev = eventField(t);
  if (!ev) return values;
  let probe: Record<string, FieldValue> = { ...values, [ev.id]: [] };
  if (extraFilled(t, 'meal', values, opts.moment)) probe = withEvent(t, MEAL, probe);
  if (extraFilled(t, 'med', values, opts.moment)) probe = withEvent(t, MED, probe);
  if (opts.toilet || extraFilled(t, 'toilet', values, opts.moment)) {
    const opt = (ev.config.options ?? []).find((o) => same(o, TOILET_EVENT));
    if (opt) probe = { ...probe, [ev.id]: [...(probe[ev.id] as string[]), opt] };
  }
  const want = probe[ev.id] as string[];
  const cur = Array.isArray(values[ev.id]) ? (values[ev.id] as string[]) : [];
  const kept = opts.before ? cur.filter((e) => !BLOCK_EVENTS.some((b) => same(b, e)) || want.some((w) => same(w, e))) : cur;
  const next = [...kept, ...want.filter((w) => !kept.some((k) => same(k, w)))];
  if (next.length === cur.length && next.every((x, i) => x === cur[i])) return values;
  if (!next.length) {
    const { [ev.id]: _drop, ...rest } = values;
    return rest;
  }
  return { ...values, [ev.id]: next };
}

/** Maßnahmen aus einem Text („Wärmflasche, hingelegt“) – so steht „Was hilft“ im Eintrag. */
export const helperItems = (v: FieldValue | undefined): string[] => (typeof v === 'string' ? v.split(/[,;]+/).map((x) => x.trim()).filter(Boolean) : []);
