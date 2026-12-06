import { detailParts, observationDetails } from '../body/anamnesis';
import { formatValue, isEmptyValue, polarityOf, severity, shownInSummary } from '../fields/fieldTypes';
import type { Entry, FieldDef, Tracker } from '../model/types';
import { levelText, symptomWord } from './feedback';
import { valueWord } from './whenText';
import { FEATURES, levelName } from '../body/features';
import { regionName } from '../body/regions';
import { fieldByLabel, normLabel } from '../fields/labels';
import { UP_LABEL, lieMinutes, lieText } from './getUp';
import { activityIcon, activityText } from './activities';

/** Erzählung liest auch ausgeblendete Felder – alte Einträge können dort Werte haben. */
const byLabel = (t: Tracker, l: string) => fieldByLabel(t, l, { includeHidden: true });

/**
 * Ein Eintrag als lesbare Zeile statt einer Liste von Feldwerten:
 * „🍽 Gegessen: Apfel, Joghurt“ · Beschwerden mit Stärke und Details · übrige Angaben kurz.
 */

export interface StorySymptom {
  label: string;
  value: number;
  /** 0 … 1 für die Farbe */
  level: number;
  text: string;
  /** Stärke als Wort, z. B. „stark“ – wie auf den Tasten */
  word: string;
  details: string[];
}

export interface EntryStory {
  icon: string;
  title: string;
  symptoms: StorySymptom[];
  /** Beschwerden, die ausdrücklich mit 0 („keine“) angegeben wurden. */
  none: string[];
  /** Weitere Angaben, z. B. „Schlaf: 4 · gut“, „Wecker 07:00 Uhr“. */
  facts: string[];
  note?: string;
  /** Körperstellen, z. B. „Knie links: Schmerz mittel · nach Sport“ */
  body: string[];
}


const EVENTS: [string, string, string, string?][] = [
  // Ereignis, Symbol, Titel, Feld mit den Details
  // Check-ins heißen wie die Knöpfe beim Eintragen: Morgen · Mittag · Abend
  ['aufgestanden', '☀️', 'Morgen'],
  ['Mittags-Check', '🙂', 'Mittag'],
  ['schlafen gegangen', '🌙', 'Abend'],
  ['Medikament genommen', '💊', 'Medikament', 'Medikamente'],
  ['gegessen', '🍽', 'Gegessen', 'Was gegessen?'],
  ['getrunken', '🥤', 'Getrunken', 'Was getrunken?'],
  ['Bewegung', '🚶', 'Bewegung'],
  ['Pause / hingelegt', '🛋', 'Hingelegt'],
  ['geschlafen', '😴', 'Geschlafen'],
  ['Toilette', '🚻', 'Toilette'],
  ['Stress', '⚡', 'Stress'],
];

const SHORT: Record<string, string> = {
  Schlafqualität: 'Schlaf',
  'Befinden beim Aufstehen': 'Morgens',
  'Gefühle beim Aufstehen': 'Gefühle',
  'Wecker gestellt auf': 'Wecker',
  'Handy weggelegt um': 'Handy weg',
  'Gleich aufgestanden?': 'Aufgestanden',
  'Aufgestanden um': 'Aufgestanden um',
  'Als Erstes gemacht': 'Als Erstes',
  'Art des Tages': 'Tag',
  'Draußen / Tageslicht': 'Draußen',
  'Wasser (Gläser)': 'Wasser',
  'Bezug zu Mahlzeiten': 'Bezug',
  'Was getrunken?': 'Getrunken',
  'Was gegessen?': 'Gegessen',
  'Nachts aufs Klo': 'Klo nachts',
  'Nachts aufgewacht': 'Nachts wach',
  'Blut im Rachen / Nasenbluten': 'Blut',
  'Nase – welche Seite?': 'Nase',
};

/**
 * `wake`: Aufwachzeit des Tages (Health oder selbst) – mit „Aufgestanden um“ steht dann auch die
 * Liegedauer da („30 Min liegen geblieben“, D-026). Sie wird berechnet, nicht gespeichert.
 */
export function entryStory(tracker: Tracker, entry: Entry, ctx: { wake?: string; noNotes?: boolean; now?: Date } = {}): EntryStory {
  const v = entry.values;
  const used = new Set<string>();
  const evField = byLabel(tracker, 'Was ist passiert?');
  const events = evField && Array.isArray(v[evField.id]) ? (v[evField.id] as string[]) : [];
  if (evField) used.add(evField.id);

  // Titel: das wichtigste Ereignis, mit seinen Details („Gegessen: Apfel, Joghurt“).
  let icon = '📝';
  let title = '';
  const titles: string[] = [];
  for (const [ev, ic, label, detail] of EVENTS) {
    const df = detail ? byLabel(tracker, detail) : undefined;
    const dv = df ? v[df.id] : undefined;
    const has = events.some((e) => normLabel(e) === normLabel(ev)) || (df && typeof dv === 'string' && dv.trim());
    if (!has) continue;
    if (!title) icon = ic;
    if (df && typeof dv === 'string' && dv.trim()) {
      titles.push(`${label}: ${dv.trim()}`);
      used.add(df.id);
    } else titles.push(label);
    if (!title) title = titles[0];
  }
  // Getränk zusätzlich zum Essen, auch ohne eigenes Ereignis.
  const drink = byLabel(tracker, 'Was getrunken?');
  if (drink && !used.has(drink.id) && typeof v[drink.id] === 'string' && (v[drink.id] as string).trim()) {
    titles.push(`Getrunken: ${(v[drink.id] as string).trim()}`);
    used.add(drink.id);
    if (!title) icon = '🥤';
  }
  // „Was hilft“ (Maßnahmen) wie der Knopf beim Eintragen
  const help = byLabel(tracker, 'Maßnahmen');
  if (help && !used.has(help.id) && typeof v[help.id] === 'string' && (v[help.id] as string).trim()) {
    if (!titles.length) icon = 'sprout';
    titles.push(`Was hilft: ${(v[help.id] as string).trim()}`);
    used.add(help.id);
  }
  for (const e of events) if (!EVENTS.some(([ev]) => normLabel(ev) === normLabel(e))) titles.push(e);

  // Beschwerden mit Details (Felder, die nur bei dieser Beschwerde erscheinen).
  const symptoms: StorySymptom[] = [];
  const none: string[] = [];
  for (const f of tracker.fields) {
    if (f.type !== 'scale' || polarityOf(f) !== 'higher-worse') continue;
    const x = v[f.id];
    if (typeof x !== 'number') continue;
    used.add(f.id);
    if (x === 0) {
      none.push(f.label);
      continue;
    }
    const details = tracker.fields
      .filter((d) => d.showIf?.fieldId === f.id && !isEmptyValue(v[d.id]))
      .map((d) => {
        used.add(d.id);
        return formatValue(d, v[d.id]);
      });
    const sd = entry.symptomDetails?.[f.id];
    // EINTRAG-10: wo die Notizen gleich darunter stehen (Fenster der Tagesansicht), nicht doppelt zeigen
    // K2 (Review): mit `now` beim Nachtragen „seit Do 03.12.“ statt „seit gestern“
    details.push(...detailParts(ctx.noNotes && sd ? { ...sd, note: undefined } : sd, new Date(entry.timestamp), ctx.now));
    symptoms.push({ label: f.label, value: x, level: severity(f, x) ?? 0, text: levelText(f, x), word: symptomWord(f, x), details });
  }
  symptoms.sort((a, b) => b.value - a.value);
  const body = (entry.body ?? []).map((o) => {
    const lvl = o.score !== undefined ? ` ${o.score}/10` : o.level !== undefined ? ` ${levelName(o.level)}` : '';
    const feat = FEATURES.find((f) => f.id === o.feature)?.label ?? o.feature.replace(/^eigen-/, '').replace(/-/g, ' ');
    return [`${regionName(o.region)}: ${feat}${lvl}`, ...observationDetails(o, new Date(entry.timestamp), ctx.now)].join(' · ');
  });
  if (!titles.length && body.length) {
    icon = '🚶';
    titles.push('Körper');
  }
  // nur Messwerte: „Messen“ wie der Knopf beim Eintragen
  if (!titles.length && !symptoms.length && tracker.fields.some((f) => f.type === 'measurement' && !used.has(f.id) && typeof v[f.id] === 'number')) {
    icon = '❤️';
    titles.push('Messen');
  }
  if (!titles.length) {
    icon = symptoms.length ? '🤕' : none.length ? '😊' : '📝';
    titles.push(symptoms.length ? 'Beschwerden' : none.length ? 'Keine Beschwerden' : 'Eintrag');
  }

  // D-030: eine Aktivität steht als Titel vorne („Skifahren · 3 Std · anstrengend · draußen“);
  // „Bewegung“ aus „Was ist passiert?“ ist darin schon enthalten
  if (entry.activity?.name) {
    const at = activityText(entry.activity, { start: new Date(entry.timestamp) });
    const rest = titles.filter((x) => !(normLabel(x) === normLabel('Bewegung')) && x !== 'Eintrag' && x !== 'Keine Beschwerden' && x !== 'Beschwerden');
    titles.splice(0, titles.length, at, ...rest);
    icon = activityIcon(entry.activity.name);
  }
  if (entry.flare) titles.unshift('⚠ Schub');
  const note = tracker.fields.find((f) => f.type === 'text' && f.config.multiline);
  let noteText: string | undefined;
  if (note && typeof v[note.id] === 'string' && (v[note.id] as string).trim()) {
    noteText = (v[note.id] as string).trim();
    used.add(note.id);
  }

  const up = byLabel(tracker, UP_LABEL);
  const lie = up && typeof v[up.id] === 'string' ? lieMinutes(ctx.wake, v[up.id] as string) : null;
  const facts = tracker.fields
    // K4 (Review): false steht wie bisher nicht im Satz – alte false-Werte sind meist ungefragt (shownInSummary)
    .filter((f: FieldDef) => !used.has(f.id) && shownInSummary(v[f.id]))
    .flatMap((f) => {
      // Skalen als Wort wie auf den Tasten („Schlaf: gut“) – nicht „4 (gut)“
      const x = v[f.id];
      const shown = f.type === 'scale' && typeof x === 'number' ? valueWord(f, x) : formatValue(f, x);
      const fact = `${SHORT[f.label] ?? f.label.replace(/\?$/, '')}: ${shown}`;
      return f === up && lie !== null ? [fact, lieText(lie)] : [fact];
    });

  // D-030: die Notiz zur Aktivität steht wie die Tagesnotiz unter dem Eintrag
  const actNote = entry.activity?.note?.trim();
  if (actNote) noteText = noteText ? `${noteText} · ${actNote}` : actNote;
  return { icon, title: titles.join(' · '), symptoms, none, facts, note: noteText, body };
}
