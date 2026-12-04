import { BODY_MAPS } from '../fields/bodyMaps';
import { addDays, DAY_START_HOUR, dayKey, diaryDay, parseDayKey } from '../model/dates';
import type { BodyObservation, Entry, Onset, SymptomDetail } from '../model/types';
import { regionName } from './regions';

/**
 * B2 – Beschwerde genau beschreiben (angelehnt an das ärztliche Schema SOCRATES:
 * Stelle, Beginn, Charakter, Ausstrahlung, Begleitbeschwerden, Zeitverlauf, was verstärkt/lindert, Stärke).
 * Nur Beschreibung – keine Deutung (D-009).
 */

/** Wodurch es vermutlich angefangen hat (wird wie bisher als `context` gespeichert). */
export const CAUSES = ['ohne erkennbaren Anlass', 'nach dem Aufwachen', 'verdreht / verrissen', 'Sturz / Stoß', 'nach Sport', 'nach langem Sitzen', 'nach schwerem Heben', 'Stress', 'Essen', 'wenig Schlaf', 'Wetter', 'Medikament'];
export const WORSE = ['Bewegung', 'Belastung', 'Sitzen', 'Stehen', 'Liegen', 'Gehen', 'Treppen', 'Bücken', 'Heben', 'Husten / Niesen', 'tief Einatmen', 'Druck', 'Essen', 'Kälte', 'Wärme', 'Stress', 'nachts'];
export const BETTER = ['Ruhe', 'Bewegung', 'Wärme', 'Kälte', 'Dehnen', 'Hochlegen', 'Liegen', 'Massage', 'Schmerzmittel', 'Schlaf', 'nichts hilft'];
export const DAYTIMES = ['morgens', 'tagsüber', 'abends', 'nachts'];
export const PATTERNS: { id: NonNullable<BodyObservation['pattern']>; label: string }[] = [
  { id: 'constant', label: 'dauerhaft da' },
  { id: 'episodes', label: 'kommt und geht' },
  { id: 'load', label: 'nur bei Belastung' },
  { id: 'rest', label: 'nur in Ruhe' },
];
export const EPISODES: { id: NonNullable<BodyObservation['episode']>; label: string }[] = [
  { id: 'seconds', label: 'Sekunden' },
  { id: 'minutes', label: 'Minuten' },
  { id: 'hours', label: 'Stunden' },
  { id: 'day', label: 'den ganzen Tag' },
];

export type OnsetChoice = 'now' | 'today' | 'yesterday' | 'date';

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const validTime = (t?: string) => (t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : undefined);

/** Beginn aus der Auswahl bilden. `ref` = Zeitpunkt des Eintrags (meist jetzt). */
export function onsetFrom(choice: OnsetChoice, ref: Date, opts: { date?: string; time?: string; approx?: boolean; mode?: Onset['mode'] } = {}): Onset | undefined {
  let date: string | undefined;
  let time = validTime(opts.time);
  if (choice === 'now') {
    date = dayKey(ref);
    time = hhmm(ref);
    // „heute“/„gestern“ meinen den Tagebuch-Tag (bis 4 Uhr zählt noch der Vortag)
  } else if (choice === 'today') date = diaryDay(ref);
  else if (choice === 'yesterday') date = dayKey(addDays(parseDayKey(diaryDay(ref)), -1));
  else date = opts.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date : undefined;
  if (!date || date > dayKey(ref)) return undefined;
  return { date, ...(time ? { time } : {}), ...(opts.approx && choice === 'date' ? { approx: true } : {}), ...(opts.mode ? { mode: opts.mode } : {}) };
}

/** Ganze Tage zwischen Beginn und Bezugstag (Tagebuch-Tag: bis 4 Uhr zählt noch der Vortag). */
export function onsetDays(o: Onset, ref: Date): number {
  return Math.round((parseDayKey(diaryDay(ref)).getTime() - parseDayKey(o.date).getTime()) / 86400000);
}

/** „seit heute 14:20“ · „seit gestern“ · „seit 28.11. (4 Tage)“ · „seit ca. 3.10. (8 Wochen)“ */
export function onsetText(o: Onset, ref: Date): string {
  const n = onsetDays(o, ref);
  const at = o.time ? ` ${o.time}` : '';
  const ca = o.approx ? 'ca. ' : '';
  let s: string;
  if (n <= 0) s = `seit heute${at}`;
  else if (n === 1) s = `seit gestern${at}`;
  else {
    const d = parseDayKey(o.date);
    const sameYear = d.getFullYear() === ref.getFullYear();
    const date = d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
    const span = n < 14 ? `${n} Tage` : n < 63 ? `${Math.round(n / 7)} Wochen` : n < 730 ? `${Math.floor(n / 30.4)} Monate` : `${Math.floor(n / 365)} Jahre`;
    s = `seit ${ca}${date}${at} (${span})`;
  }
  return o.mode ? `${s}, ${o.mode === 'sudden' ? 'plötzlich' : 'allmählich'}` : s;
}

/**
 * Beginn der letzten Angabe zur selben Stelle und Art (Eintrag höchstens 60 Tage alt) –
 * damit man bei täglichen Einträgen „seit …“ nicht jedes Mal neu angeben muss.
 */
export function lastOnset(obs: { region: string; feature: string; timestamp: string; onset?: Onset }[], region: string, feature: string, ref: Date): Onset | undefined {
  const hit = obs
    .filter((o) => o.region === region && o.feature === feature && o.onset && o.timestamp <= ref.toISOString())
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
  if (!hit?.onset) return undefined;
  const age = (ref.getTime() - new Date(hit.timestamp).getTime()) / 86400000;
  return age <= 60 ? hit.onset : undefined;
}

/** Alle Angaben einer Beobachtung als kurze Teile in fester Reihenfolge (für Körper, Tag, Arztbericht). */
export function observationDetails(o: BodyObservation, ref: Date): string[] {
  const out: string[] = [];
  // Bauch: gewählte Felder im Schema 1–6 („Wo im Bauch?“)
  if (o.zones?.length) out.push(o.zones.map((z) => BODY_MAPS.abdomen.regions.find((r) => r.id === z)?.label ?? z).join(', '));
  if (o.quality?.length) out.push(o.quality.join(', '));
  if (o.onset) out.push(onsetText(o.onset, ref));
  if (o.context?.length) out.push(o.context.join(', '));
  if (o.pattern) {
    const p = PATTERNS.find((x) => x.id === o.pattern)!.label;
    const e = o.pattern === 'episodes' && o.episode ? ` (je ${EPISODES.find((x) => x.id === o.episode)!.label})` : '';
    out.push(`${p}${e}`);
  }
  if (o.daytime?.length) out.push(o.daytime.join(' und '));
  if (o.worse?.length) out.push(`schlimmer bei ${o.worse.join(', ')}`);
  if (o.better?.length) out.push(o.better.includes('nichts hilft') && o.better.length === 1 ? 'nichts hilft' : `besser durch ${o.better.filter((b) => b !== 'nichts hilft').join(', ')}`);
  if (o.radiates?.length) out.push(`strahlt aus in ${o.radiates.map(regionName).join(', ')}`);
  if (o.with?.length) out.push(`dazu: ${o.with.join(', ')}`);
  if (o.note) out.push(`„${o.note}“`);
  return out;
}

/** B3: Angaben zu einer Beschwerde ohne Körperstelle – gleiche Reihenfolge wie bei Körperstellen. */
export function detailParts(d: SymptomDetail | undefined, ref: Date): string[] {
  return d ? observationDetails({ region: '', feature: '', ...d }, ref) : [];
}

/** Ist mindestens eine Angabe gemacht? Eine Notiz allein zählt auch (D-031). */
export function hasDetail(d: SymptomDetail | undefined): boolean {
  return !!d && (!!d.onset || !!d.pattern || !!d.daytime?.length || !!d.worse?.length || !!d.better?.length || !!d.with?.length || !!d.context?.length || !!d.note?.trim());
}

/** D-031: höchstens so viele Zeichen je Notiz. */
export const NOTE_MAX = 1000;

/** Notiz säubern: ohne Leerraum am Rand, höchstens NOTE_MAX Zeichen; leer = undefined. */
export function cleanNote(note: string | undefined): string | undefined {
  const t = note?.trim().slice(0, NOTE_MAX).trim();
  return t ? t : undefined;
}

/**
 * Beginn der letzten Angabe zu diesem Beschwerde-Feld – nur solange die Beschwerde anhält:
 * nicht mehr, wenn danach „keine“ (0) eingetragen wurde oder sie seit mehr als 3 Tagen nicht mehr
 * eingetragen ist (dann ist es vermutlich eine neue Episode). Höchstens 60 Tage alt.
 */
export function lastSymptomOnset(entries: Entry[], fieldId: string, ref: Date): Onset | undefined {
  const iso = ref.toISOString();
  const mine = entries.filter((e) => e.timestamp <= iso);
  const positive = (e: Entry) => typeof e.values?.[fieldId] === 'number' && (e.values[fieldId] as number) > 0;
  // nur Angaben, bei denen die Beschwerde in diesem Eintrag (noch) eingetragen ist – nach dem Bearbeiten auf „keine“ zählt sie nicht
  const hit = mine.filter((e) => e.symptomDetails?.[fieldId]?.onset && positive(e)).sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
  if (!hit) return undefined;
  if ((ref.getTime() - new Date(hit.timestamp).getTime()) / 86400000 > 60) return undefined;
  const later = mine.filter((e) => e.timestamp > hit.timestamp);
  if (later.some((e) => e.values?.[fieldId] === 0)) return undefined;
  const lastSeen = [hit, ...later.filter(positive)].map((e) => e.timestamp).sort().pop()!;
  if ((ref.getTime() - new Date(lastSeen).getTime()) / 86400000 > 3) return undefined;
  return hit.symptomDetails![fieldId].onset;
}

/** Leere Angaben entfernen (nichts Leeres speichern). */
export function cleanDetail(d: SymptomDetail): SymptomDetail | undefined {
  const out: SymptomDetail = {};
  if (d.onset) out.onset = d.onset;
  if (d.pattern) out.pattern = d.pattern;
  if (d.pattern === 'episodes' && d.episode) out.episode = d.episode;
  for (const k of ['daytime', 'worse', 'better', 'with', 'context'] as const) if (d[k]?.length) out[k] = d[k];
  const note = cleanNote(d.note);
  if (note) out.note = note;
  return hasDetail(out) ? out : undefined;
}

/** Ende eines Tagebuch-Tags (nächster Kalendertag 4 Uhr, minus 1 ms) – in Ortszeit, auch bei Zeitumstellung richtig. */
export function diaryDayEnd(day: string): Date {
  const d = addDays(parseDayKey(day), 1);
  d.setHours(DAY_START_HOUR, 0, 0, 0);
  return new Date(d.getTime() - 1);
}
