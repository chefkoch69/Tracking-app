import { polarityOf, severity } from '../fields/fieldTypes';
import { scaleWord } from '../fields/scaleWord';
import { entryDay } from '../model/dates';
import { isEmptyDayNote } from '../model/dayNote';
import type { DayNote, Entry, FieldDef, HealthDay, Tracker } from '../model/types';
import { durationText } from './activities';
import { bodyComplaintsOf } from '../body/complaints';
import { levelName } from '../body/features';

/**
 * D-037: Ein Satz je Tag für den Verlauf – höchstens 3 Teilsätze in fester Reihenfolge:
 *  1. Schlaf („Gut geschlafen (7½ h)“, „Kurz geschlafen (5 h)“) aus Health, sonst aus der Tageskarte,
 *     das Wort aus der Schlafqualität, wenn sie eingetragen ist,
 *  2. die stärkste Beschwerde mit Tageszeit („Bauchschmerz nachmittags leicht“, „Müdigkeit den ganzen Tag mittel“),
 *  3. Verlauf oder Besonderes („abends besser“, „2 Std Skifahren“).
 * Ohne Einträge: „Keine Einträge“. Nur Beschreibung aus gespeicherten Feldern – keine Deutung, keine Ursache (D-009).
 * Rein (ohne React und Browser): „heute“ kommt vom Aufrufer.
 */

export interface DaySentenceInput {
  trackers: Tracker[];
  entries: Entry[];
  health?: Record<string, HealthDay>;
  days?: Record<string, DayNote>;
  /** eigene Merkmale der Körperkarte (für die Namen) */
  bodyFeatures?: { id: string; label: string }[];
}

export interface DaySentence {
  /** Der fertige Satz mit Punkt am Ende. */
  text: string;
  /** Kein Eintrag an dem Tag (der Satz ist dann „Keine Einträge“). */
  empty: boolean;
  /** Die Teilsätze einzeln (für Tests und spätere Ansichten). */
  parts: string[];
}

export const NO_ENTRIES = 'Keine Einträge';
/** Klein, weil es nie am Satzanfang steht – groß wird nur der erste Buchstabe des ganzen Satzes. */
export const ONLY_MORNING = 'nur Morgen eingetragen';

/** Tageszeiten nach Uhrzeit (Stunde 0–23). Der Tagebuch-Tag beginnt um 4 Uhr (DAY_START_HOUR). */
type Part = 'morgens' | 'mittags' | 'nachmittags' | 'abends' | 'nachts';
const PART_ORDER: Part[] = ['morgens', 'mittags', 'nachmittags', 'abends', 'nachts'];
export function partOfDay(hour: number): Part {
  if (hour >= 4 && hour < 11) return 'morgens';
  if (hour >= 11 && hour < 14) return 'mittags';
  if (hour >= 14 && hour < 18) return 'nachmittags';
  if (hour >= 18 && hour < 23) return 'abends';
  return 'nachts';
}

/** 7,5 → „7½“, 5 → „5“, 6,3 → „6½“ (auf halbe Stunden gerundet). */
export function hoursText(h: number): string {
  const r = Math.round(h * 2) / 2;
  const whole = Math.floor(r);
  return r - whole ? `${whole}½` : String(whole);
}

const isSymptom = (f: FieldDef) => f.type === 'scale' && !f.hidden && polarityOf(f) === 'higher-worse';
const isSleepQuality = (f: FieldDef) => f.type === 'scale' && polarityOf(f) === 'higher-better' && /schlafqualit|erholt/i.test(f.label);

function sleepPart(hours: number | undefined, quality: number | null): string {
  // Qualität 0 … 1 (1 = sehr gut) geht vor der Dauer – sie ist die eigene Angabe
  const word =
    quality !== null
      ? quality >= 0.75 ? 'Gut geschlafen' : quality <= 0.25 ? 'Schlecht geschlafen' : 'Mittelmäßig geschlafen'
      : hours === undefined
        ? ''
        : hours < 6 ? 'Kurz geschlafen' : hours >= 7 ? 'Gut geschlafen' : 'Geschlafen';
  if (!word) return '';
  return hours === undefined ? word : `${word} (${hoursText(hours)} h)`;
}

/** Tageszeit einer Beschwerde: eine Zeit, zwei Zeiten („mittags und abends“) oder „den ganzen Tag“. */
function whenText(parts: Set<Part>): string {
  const list = PART_ORDER.filter((p) => parts.has(p));
  if (!list.length) return '';
  if (list.length >= 3) return 'den ganzen Tag';
  return list.join(' und ');
}

export function daySentence(input: DaySentenceInput, date: string, today?: string): DaySentence {
  const trackers = input.trackers.filter((t) => !t.archived);
  const ids = new Set(trackers.map((t) => t.id));
  const es = input.entries.filter((e) => ids.has(e.trackerId) && entryDay(e.timestamp) === date).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const note = input.days?.[date];
  // Alles, was am Tag gespeichert ist, zählt – auch Stimmung je Moment und Gefühle (D-023, D-038); nur „Tag abgeschlossen“ allein nicht
  const hasDayValues = !!note && !isEmptyDayNote({ ...note, closed: undefined });
  const healthSleep = input.health?.[date]?.sleepHours;
  const hours = typeof healthSleep === 'number' ? healthSleep : typeof note?.sleepHours === 'number' ? note.sleepHours : undefined;

  if (!es.length && !hasDayValues && hours === undefined) return { text: `${NO_ENTRIES}.`, empty: true, parts: [] };

  const fieldOf = (e: Entry) => trackers.find((t) => t.id === e.trackerId)?.fields ?? [];

  // 1. Schlaf
  let quality: number | null = null;
  for (const e of es)
    for (const f of fieldOf(e)) {
      // severity: 0 = gut … 1 = schlecht – hier umgekehrt als „wie gut“
      const bad = isSleepQuality(f) ? severity(f, e.values[f.id]) : null;
      if (bad !== null) quality = 1 - bad;
    }
  const parts: string[] = [];
  const sleep = sleepPart(hours, quality);
  if (sleep) parts.push(sleep);

  // 2. stärkste Beschwerde mit Tageszeit (Tagebuch-Skalen und Körperkarte, wie in der Tageszeile)
  // `times`: nur die Tageszeiten, in denen der Höchstwert vorkam – die Tageszeit gehört zur Stufe (sonst stünde
  // „mittags und abends mittel“, obwohl es abends nur leicht war)
  interface Seen { label: string; word: (v: number) => string; max: number; level: number; times: Set<Part>; first: number; values: { t: string; v: number; daily: boolean }[] }
  const seen = new Map<string, Seen>();
  let anyZero = false;
  const track = (label: string, word: Seen['word'], v: number, level: number, zero: boolean, e: Entry, i: number) => {
    const key = label.trim().toLocaleLowerCase('de-DE');
    const s = seen.get(key) ?? { label: label.trim(), word, max: -Infinity, level: 0, times: new Set<Part>(), first: i, values: [] };
    s.values.push({ t: e.timestamp, v, daily: !!e.daily });
    if (!zero) {
      if (v > s.max) {
        s.max = v;
        s.word = word;
        s.level = level;
        s.times = new Set<Part>();
      }
      // Tageswerte (Tageskarte) haben keine echte Uhrzeit
      if (v === s.max && !e.daily) s.times.add(partOfDay(new Date(e.timestamp).getHours()));
    } else anyZero = true;
    seen.set(key, s);
  };
  for (const [i, e] of es.entries()) {
    for (const f of fieldOf(e)) {
      if (!isSymptom(f)) continue;
      const v = e.values[f.id];
      if (typeof v !== 'number') continue;
      track(f.label, (x) => scaleWord(f, x), v, severity(f, v) ?? 0, v <= (f.config.min ?? 0), e, i);
    }
    // Körperkarte: Stufe 0,5–3 wie die Tagebuch-Skalen („Knie links · Schmerz“)
    for (const b of bodyComplaintsOf(trackers, [e], input.bodyFeatures)) track(b.label, (x) => levelName(x) ?? String(x), b.level, b.level / 3, b.level <= 0, e, i);
  }
  const ranked = [...seen.values()].filter((s) => s.max > -Infinity).sort((a, b) => b.level - a.level || b.times.size - a.times.size || a.first - b.first);
  const strongest = ranked[0];
  let course = '';
  if (strongest) {
    const when = whenText(strongest.times);
    const more = ranked.length > 1 ? ` (+${ranked.length - 1} weitere)` : '';
    parts.push(`${[strongest.label, when, strongest.word(strongest.max)].filter(Boolean).join(' ')}${more}`);
    // 3a. Verlauf: der letzte Wert mit Uhrzeit liegt unter dem Höchstwert → „abends besser“
    const timed = strongest.values.filter((x) => !x.daily);
    const last = timed[timed.length - 1];
    const peakAt = timed.findIndex((x) => x.v === strongest.max);
    if (last && peakAt >= 0 && peakAt < timed.length - 1 && last.v < strongest.max) {
      const p = partOfDay(new Date(last.t).getHours());
      const peakPart = partOfDay(new Date(timed[peakAt].t).getHours());
      course = p === peakPart ? 'später besser' : `${p} besser`;
    }
  } else if (anyZero) parts.push('ohne Beschwerden');

  // 3b. Besonderes: Aktivitäten mit Dauer („2 Std Skifahren“)
  const acts = es
    .filter((e) => e.activity?.name?.trim())
    .map((e) => (e.activity!.minutes ? `${durationText(e.activity!.minutes)} ${e.activity!.name.trim()}` : e.activity!.name.trim()));
  const special = course || (acts.length ? acts.slice(0, 2).join(' und ') : '');

  // Lücken: an einem vergangenen Tag nur bis 11 Uhr eingetragen und kein Abend
  const timedEntries = es.filter((e) => !e.daily);
  const onlyMorning =
    date !== today &&
    timedEntries.length > 0 &&
    timedEntries.every((e) => partOfDay(new Date(e.timestamp).getHours()) === 'morgens') &&
    note?.moodEvening === undefined &&
    note?.moodMidday === undefined;

  // Das Besondere bleibt; der Lücken-Hinweis kommt dazu, solange höchstens 3 Teilsätze entstehen
  if (special) parts.push(special);
  if (onlyMorning && parts.length < 3) parts.push(ONLY_MORNING);
  if (!parts.length) parts.push(!es.length ? 'Nur Tageswerte eingetragen' : es.length === 1 ? '1 Eintrag' : `${es.length} Einträge`);

  const shown = parts.slice(0, 3);
  const text = shown.join(', ');
  return { text: `${text.charAt(0).toLocaleUpperCase('de-DE')}${text.slice(1)}.`, empty: false, parts: shown };
}
