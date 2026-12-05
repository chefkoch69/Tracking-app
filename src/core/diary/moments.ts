import { entriesOf } from '../analysis/analytics';
import { entryDay, diaryDay } from '../model/dates';
import { isEmptyValue, itemName, listItems, polarityOf } from '../fields/fieldTypes';
import { isFoodField } from '../analysis/foodGroups';
import type { Entry, FieldDef, FieldValue, Tracker } from '../model/types';
import { fieldByLabel, normLabel } from '../fields/labels';

/**
 * Momente des Körper-Tagebuchs: Statt eines großen Formulars fragt jeder Moment nur, was
 * dazu gehört. Felder werden über ihre Bezeichnung gefunden (fehlende einfach ausgelassen) –
 * so funktioniert es mit jeder Version von „Mein Befinden“ und mit eigenen Anpassungen.
 */

export type MomentKey = 'morning' | 'midday' | 'meal' | 'symptom' | 'med' | 'evening' | 'all';

export interface MomentField {
  label: string;
  /** Andere Frage im Formular, z. B. „Vor dem Schlafen noch was getrunken?“ */
  ask?: string;
  /** Nur unter „Mehr Angaben“ – hält den Moment kurz (Funktionsinventar A1). */
  extra?: boolean;
  /** Teil der Aufsteh-Fragen direkt unter der Aufwachzeit (D-026) – eigene Darstellung. */
  getUp?: boolean;
}

export interface Moment {
  key: MomentKey;
  icon: string;
  label: string;
  hint: string;
  fields: MomentField[];
  /** Beschwerden-Check: Hauptbeschwerden, alle, nur auf Wunsch oder keiner. */
  symptoms: 'main' | 'all' | 'optional' | 'none';
  /** Wird in „Was ist passiert?“ vermerkt. */
  event?: string;
  /** Aufwachzeit (aus Health oder selbst) anbieten. */
  wake?: boolean;
}

/** Die Beschwerden, die im Kurz-Check immer oben stehen. */
export const MAIN_SYMPTOMS = ['Bauchschmerz', 'Übelkeit', 'Nase zu', 'Nasenbluten', 'Kopfschmerz', 'Tinnitus', 'Müdigkeit', 'Erschöpfung', 'Kälteempfinden'];

/**
 * Wie ein Feld beim Eintragen gefragt wird: eine kurze, natürliche Frage statt der
 * Feldbezeichnung, darunter höchstens ein kurzes Beispiel. Gilt für alle Eingaben.
 */
export const QUESTIONS: Record<string, { ask: string; hint?: string }> = {
  'Was ist passiert?': { ask: 'Was ist passiert?' },
  'Was gegessen?': { ask: 'Was hast du gegessen?', hint: 'Mit Komma trennen, z. B. 2 Brote, Käse, Apfel' },
  'Was getrunken?': { ask: 'Was hast du getrunken?', hint: 'z. B. Kaffee, 0,5 l Wasser' },
  Medikamente: { ask: 'Welches Medikament?', hint: 'Name und Dosis, z. B. Buscopan 10 mg' },
  Maßnahmen: { ask: 'Was hast du sonst dagegen gemacht?', hint: 'z. B. Wärmflasche, hingelegt, Spaziergang' },
  'Gleich aufgestanden?': { ask: 'Bist du gleich aufgestanden?' },
  'Aufgestanden um': { ask: 'Wann bist du aufgestanden?' },
  'Als Erstes gemacht': { ask: 'Was hast du als Erstes gemacht?', hint: 'mehrere möglich' },
  'Art des Tages': { ask: 'Was für ein Tag war heute?' },
  'Draußen / Tageslicht': { ask: 'Wie lange warst du draußen, bei Tageslicht?' },
  'Wasser (Gläser)': { ask: 'Wie viele Gläser Wasser hast du getrunken?' },
  'Wecker gestellt auf': { ask: 'Worauf war der Wecker gestellt?' },
  Schlafqualität: { ask: 'Wie hast du geschlafen?' },
  'Befinden beim Aufstehen': { ask: 'Wie fühlst du dich nach dem Aufstehen?' },
  'Gefühle beim Aufstehen': { ask: 'Welche Gefühle? (mehrere möglich)' },
  'Handy weggelegt um': { ask: 'Wann hast du das Handy weggelegt?' },
  Nasenpflaster: { ask: 'Mit Nasenpflaster geschlafen?' },
  'Nase zu': { ask: 'Wie zu war die Nase beim Aufwachen?' },
  'Nase – welche Seite?': { ask: 'Welche Seite war zu?' },
  'Mund trocken': { ask: 'Wie trocken war der Mund?' },
  Halskratzen: { ask: 'Hals kratzig oder wund?' },
  'Blut im Rachen / Nasenbluten': { ask: 'Blut im Rachen oder Nasenbluten?' },
  'Nachts aufgewacht': { ask: 'Bist du nachts aufgewacht?' },
  'Nachts aufs Klo': { ask: 'Musstest du nachts aufs Klo?' },
  'Nasenbluten – Seite': { ask: 'Welche Seite?' },
  'Nasenbluten – Dauer': { ask: 'Wie lange hat es geblutet?' },
  'Nasenbluten – was getan?': { ask: 'Was hast du gemacht?' },
  'Nasenbluten – Auslöser': { ask: 'Wodurch kam es?' },
  'Finger in der Nase – warum?': { ask: 'Warum warst du mit dem Finger in der Nase?' },
  'Art der Bauchschmerzen': { ask: 'Wie fühlt sich der Bauch an?' },
  Lokalisation: { ask: 'Wo genau?' },
  'Uhrzeit von–bis': { ask: 'Seit wann – bis wann?' },
  'Bezug zu Mahlzeiten': { ask: 'Hat es mit dem Essen zu tun?' },
  Stuhlgang: { ask: 'Stuhlgang', hint: '0 kein · 1 hart · 2 geformt · 3 weich · 4 flüssig' },
  'Kopf – wo?': { ask: 'Wo am Kopf?' },
  'Art der Kopfschmerzen': { ask: 'Wie fühlt sich der Kopfschmerz an?' },
  'Kopfschmerz von–bis': { ask: 'Seit wann – bis wann?' },
  'Tinnitus – Ohr': { ask: 'Welches Ohr?' },
  'Tinnitus im Kopf – Seite': { ask: 'Im Kopf – welche Seite?' },
  'Tinnitus – Klang': { ask: 'Wie klingt es?' },
  'Tinnitus – Verlauf': { ask: 'Wie verläuft es?' },
  'Art der Erschöpfung': { ask: 'Wie zeigt sich die Erschöpfung?' },
  'Wo kalt?': { ask: 'Wo ist dir kalt?' },
  'Kälte – welche Seite?': { ask: 'Welche Seite ist kälter?' },
  'Kälte – seit wann?': { ask: 'Seit wann ist dir kalt?' },
  'Was machst du gerade?': { ask: 'Was machst du gerade?' },
  'Was hast du an?': { ask: 'Was hast du an?' },
  Raumtemperatur: { ask: 'Wie warm ist es im Raum?' },
  Notiz: { ask: 'Sonst noch etwas?', hint: 'Alles, was dir wichtig ist' },
};

/** Frage und Beispiel zu einem Feld – eigene Felder behalten ihre Bezeichnung. */
export function questionFor(label: string, description?: string): { ask: string; hint?: string } {
  const q = QUESTIONS[label.trim()];
  return q ? { ask: q.ask, hint: q.hint } : { ask: label, hint: description };
}

export const MOMENTS: Moment[] = [
  {
    key: 'morning',
    icon: '☀️',
    // E1b: dieselben Begriffe wie auf „Heute“
    label: 'Morgen',
    hint: 'Aufgestanden: wie hast du geschlafen?',
    fields: [
      // D-026 (Rückmeldung 04.12.): gleich nach der Aufwachzeit – direkt, nicht mehr unter „Mehr Angaben“
      { label: 'Gleich aufgestanden?', getUp: true },
      { label: 'Aufgestanden um', getUp: true },
      { label: 'Als Erstes gemacht', getUp: true },
      { label: 'Schlafqualität' },
      { label: 'Befinden beim Aufstehen' },
      { label: 'Gefühle beim Aufstehen' },
      { label: 'Nase zu' },
      { label: 'Mund trocken' },
      { label: 'Blut im Rachen / Nasenbluten' },
      { label: 'Nase – welche Seite?', extra: true },
      { label: 'Halskratzen', extra: true },
      { label: 'Nachts aufgewacht', extra: true },
      { label: 'Nachts aufs Klo', extra: true },
      { label: 'Nasenpflaster', extra: true },
      { label: 'Wecker gestellt auf', extra: true },
    ],
    // Rückmeldung 02.12.: morgens Kopfweh & Co. wieder direkt anwählbar (E1 hatte sie versteckt)
    symptoms: 'main',
    event: 'aufgestanden',
    wake: true,
  },
  {
    key: 'midday',
    icon: '🙂',
    label: 'Mittag',
    hint: 'Wie geht’s dir untertags?',
    fields: [],
    symptoms: 'main',
    event: 'Mittags-Check',
  },
  {
    key: 'meal',
    icon: '🍽',
    label: 'Essen & Trinken',
    hint: 'Was und wann',
    fields: [{ label: 'Was gegessen?' }, { label: 'Was getrunken?' }],
    symptoms: 'optional',
    event: 'gegessen',
  },
  {
    key: 'symptom',
    icon: '🤕',
    label: 'Beschwerde',
    hint: 'Bauch, Kopf, Tinnitus, …',
    fields: [],
    symptoms: 'all',
  },
  {
    key: 'med',
    icon: '💊',
    label: 'Medikament & Maßnahme',
    hint: 'Tablette, Wärmflasche, hinlegen …',
    fields: [{ label: 'Medikamente' }, { label: 'Maßnahmen', extra: true }],
    symptoms: 'optional',
    event: 'Medikament genommen',
  },
  {
    key: 'evening',
    icon: '🌙',
    label: 'Abend',
    hint: 'Schlafen gehen: Handy, wie war der Tag?',
    fields: [
      { label: 'Handy weggelegt um' },
      { label: 'Was getrunken?', ask: 'Vor dem Schlafen noch etwas getrunken?' },
      // D-039 (V-01): abends direkt sichtbar, nicht unter „Mehr Angaben“
      { label: 'Wecker gestellt auf', ask: 'Worauf stellst du den Wecker?' },
    ],
    // D-025 (Rückmeldung 02.12.): Beschwerden bei jedem festen Eintrag direkt anwählbar – auch abends
    symptoms: 'main',
    event: 'schlafen gegangen',
  },
  {
    key: 'all',
    icon: '✏️',
    label: 'Alles',
    hint: 'alle Felder, auch Stuhlgang & Notiz',
    fields: [],
    symptoms: 'none',
  },
];

export const momentByKey = (k: string | undefined) => MOMENTS.find((m) => m.key === k);

/** Sichtbares Feld über seinen Namen (gemeinsame Regel in fields/labels.ts). */
export { fieldByLabel };

/** Beschwerden (Skalen, höher = schlechter) eines Trackers – Hauptbeschwerden zuerst. */
export function symptomFields(t: Tracker): { main: FieldDef[]; more: FieldDef[] } {
  const all = t.fields.filter((f) => !f.hidden && f.type === 'scale' && polarityOf(f) === 'higher-worse');
  const main = MAIN_SYMPTOMS.map((l) => all.find((f) => normLabel(f.label) === normLabel(l))).filter((f): f is FieldDef => !!f);
  return { main: main.length ? main : all, more: main.length ? all.filter((f) => !main.includes(f)) : [] };
}

/** Details, die zu einer Beschwerde gehören (Bedingung zeigt auf sie) – aus ihrem Abschnitt zuerst –,
 *  samt Unterfragen, deren Bedingung auf ein solches Detail zeigt (z. B. „Warum Finger in der Nase?“). */
export const detailsOf = (t: Tracker, symptom: FieldDef) => {
  const list = t.fields.filter((f) => !f.hidden && f.showIf?.fieldId === symptom.id);
  const direct = [...list.filter((f) => f.group === symptom.group), ...list.filter((f) => f.group !== symptom.group)];
  const out: FieldDef[] = [];
  for (const d of direct) {
    out.push(d);
    out.push(...t.fields.filter((f) => !f.hidden && f.showIf?.fieldId === d.id));
  }
  return out;
};

/** Ereignis passend zum Moment eintragen (z. B. „gegessen“ – oder „getrunken“, wenn nur getrunken wurde). */
export function withEvent(t: Tracker, m: Moment, values: Record<string, FieldValue>): Record<string, FieldValue> {
  const evField = t.fields.find((f) => f.type === 'multiselect' && normLabel(f.label) === normLabel('Was ist passiert?'));
  if (!evField || !m.event) return values;
  let ev = m.event;
  if (m.key === 'meal') {
    const ate = fieldByLabel(t, 'Was gegessen?');
    const drank = fieldByLabel(t, 'Was getrunken?');
    if (ate && isEmptyValue(values[ate.id]) && drank && !isEmptyValue(values[drank.id])) ev = 'getrunken';
  }
  if (m.key === 'med') {
    const meds = fieldByLabel(t, 'Medikamente');
    if (!meds || isEmptyValue(values[meds.id])) return values;
  }
  const opt = (evField.config.options ?? []).find((o) => normLabel(o) === normLabel(ev));
  if (!opt) return values;
  const cur = Array.isArray(values[evField.id]) ? (values[evField.id] as string[]) : [];
  return cur.includes(opt) ? values : { ...values, [evField.id]: [...cur, opt] };
}

/** Vorschlag je nach Tageszeit: morgens „Aufgestanden“, abends „Schlafen gehen“. */
export function suggestedMoment(t: Tracker, entries: Entry[], now: Date): MomentKey | null {
  const h = now.getHours();
  const today = entriesOf(t, entries).filter((e) => entryDay(e.timestamp) === diaryDay(now));
  const has = (ev: string) => today.some((e) => Object.values(e.values).some((v) => Array.isArray(v) && v.includes(ev)));
  if (h >= 4 && h < 12 && !has('aufgestanden')) return 'morning';
  if ((h >= 21 || h < 3) && !has('schlafen gegangen')) return 'evening';
  return null;
}

// ---------------------------------------------------------------------------
// Nachfragen nach dem Essen

export interface FollowUp {
  meal: Entry;
  minutesAgo: number;
  /** Was gegessen/getrunken wurde, kurz. */
  what: string;
}

/**
 * Nach einer Mahlzeit (vor 30 Minuten bis 4 Stunden) ohne spätere Angabe zu Beschwerden:
 * nachfragen, wie es einem jetzt geht – genau diese Angaben braucht die Auswertung.
 */
export function pendingFollowUp(t: Tracker, entries: Entry[], now: Date, dismissed: string[] = []): FollowUp | null {
  const es = entriesOf(t, entries);
  const food = t.fields.filter((f) => isFoodField(f));
  const scales = t.fields.filter((f) => f.type === 'scale' && polarityOf(f) === 'higher-worse');
  for (let i = es.length - 1; i >= 0; i--) {
    const e = es[i];
    const ago = (now.getTime() - new Date(e.timestamp).getTime()) / 60000;
    if (ago > 240) break;
    if (ago < 30) continue;
    const items = food.flatMap((f) => (typeof e.values[f.id] === 'string' ? listItems(e.values[f.id] as string) : []));
    if (!items.length || dismissed.includes(e.id)) continue;
    const later = es.slice(i + 1).some((x) => scales.some((f) => typeof x.values[f.id] === 'number'));
    if (later) return null;
    return { meal: e, minutesAgo: Math.round(ago), what: items.map(itemName).join(', ') };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Die drei festen Einträge des Tages

export const CHECKINS = [
  { key: 'morning' as const, label: 'Morgen', event: 'aufgestanden' },
  { key: 'midday' as const, label: 'Mittag', event: 'Mittags-Check' },
  { key: 'evening' as const, label: 'Abend', event: 'schlafen gegangen' },
];
export type CheckinKey = (typeof CHECKINS)[number]['key'];

/** Der jeweils letzte Morgen-, Mittag- und Abend-Eintrag eines Tages (falls vorhanden). */
export function dayCheckins(t: Tracker, entries: Entry[], day: string): Partial<Record<CheckinKey, Entry>> {
  const es = entriesOf(t, entries).filter((e) => entryDay(e.timestamp) === day);
  const out: Partial<Record<CheckinKey, Entry>> = {};
  for (const c of CHECKINS)
    for (const e of es) if (Object.values(e.values).some((v) => Array.isArray(v) && v.some((x) => normLabel(x) === normLabel(c.event)))) out[c.key] = e;
  return out;
}

/** Welcher feste Eintrag gerade dran ist: vor 11 Uhr Morgen, bis 18 Uhr Mittag, danach Abend. */
export const checkinForHour = (h: number): CheckinKey => (h >= 4 && h < 11 ? 'morning' : h >= 4 && h < 18 ? 'midday' : 'evening');

/**
 * Welcher Eintrag beim Öffnen von „Heute“ offen ist (Rückmeldung 02.12.): Solange der Morgen noch fehlt,
 * kommt bis 15 Uhr zuerst der Morgen (Schlaf, Befinden, Energie) – auch wenn man spät aufsteht.
 */
export const defaultCheckin = (h: number, done: Partial<Record<CheckinKey, unknown>>): CheckinKey =>
  !done.morning && h >= 4 && h < 15 ? 'morning' : checkinForHour(h);

/**
 * N7 – Nachtragen eines früheren Tags: der erste noch offene Moment (Morgen, dann Mittag, dann Abend).
 * Ist alles erledigt, der Morgen.
 */
export const firstOpenMoment = (done: Partial<Record<CheckinKey, unknown>>): CheckinKey => CHECKINS.find((c) => !done[c.key])?.key ?? 'morning';
