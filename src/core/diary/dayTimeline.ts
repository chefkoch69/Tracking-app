import { complaintWord } from '../analysis/curveSummary';
import { fmtLevel } from '../fields/fieldTypes';
import { fieldByLabel, normLabel } from '../fields/labels';
import { addDays, dayKey, diaryDay, entryDay, parseDayKey, DAY_START_HOUR } from '../model/dates';
import type { DayNote, Entry, HealthDay, Profile, Tracker, WeatherDay } from '../model/types';
import { activityEnd, activityIcon, activityText, ACTIVITY_COLOR, noBreakDuration } from './activities';
import { complaintsInEntry } from './complaintNotes';
import { MOODS } from './feedback';
import { UP_LABEL, lieMinutes, minutesText } from './getUp';
import { momentFeelings, momentMood } from './mood';
import { CHECKINS } from './moments';
import { entryStory } from './story';

/**
 * D-032 24-Stunden-Ansicht: ein Tagebuch-Tag (04:00 bis 04:00, nach oben bis zum Einschlafen
 * verlängert) wie ein Kalender-Tag – rein berechnet, ohne React und ohne Browser.
 * Jeder Eintrag steht als eine Karte zu seiner Uhrzeit (wie in „Mein Tag“), Aktivitäten als Block
 * über ihre Dauer, Schlaf und Liegenbleiben als Bänder dahinter, Tageswerte als Leiste oben.
 * Überschneidungen teilen sich die Breite wie bei Google Calendar (höchstens 3 Spalten, sonst „+N“).
 * Zusammenhänge werden nicht gedeutet (D-009): es steht nur da, was wann eingetragen wurde.
 */

/** Pixel je Stunde. */
export const HOUR_PX = 64;
/** Sichtbare Höhe einer Karte ohne Dauer (Tippfläche). */
export const POINT_PX = 44;
/** Spalten nebeneinander auf dem Handy; mehr wird zu „+N“. */
export const MAX_LANES = 3;
/**
 * Karten ohne Dauer nebeneinander (T2): höchstens zwei – dann sind sie breit genug für den Namen.
 * Was nicht passt, steht als „+N“ im freien Rand rechts; Beschwerden kommen zuerst auf die Karten.
 */
export const MAX_POINT_LANES = 2;
/** Breite eines langen Blocks, wenn Karten darüber liegen (schmaler Streifen links, wie bei Google Calendar) – Tippfläche 44 px (DESIGN §2). */
export const STRIP_PX = 44;
/** Freier Rand rechts in jeder Spalte: dort antippen trägt immer etwas ein (T3); „+N“ steht dort, 44 px breit. */
export const FREE_PX = 44;
const HOUR = 3600e3;
/** Eine Karte ohne Dauer belegt für Überschneidungen so viel Zeit, wie sie hoch ist (≈ 41 Min). */
export const POINT_MS = (POINT_PX / HOUR_PX) * HOUR;
/**
 * VERBESSERN TAG-2: Karten, die sich nur um wenige Minuten berühren (14:20 und 15:00), stehen untereinander
 * statt halb so breit nebeneinander – sie überlappen sich um höchstens ~3 px.
 */
const LANE_MS = POINT_MS - 3 * 60e3;
/** Ein Block wird erst ab dieser Dauer zum schmalen Streifen (kürzere bekommen eine eigene Spalte, TAG-2). */
export const STRIP_MIN_MS = 90 * 60e3;
/** So weit muss eine Karte in einen Block hineinragen, damit er zum Streifen wird (sonst beginnt sie darin). */
const STRIP_OVERLAP_MS = 15 * 60e3;
/** Höhe eines Band-Schildchens bzw. einer Marken-Beschriftung in Zeit (für „liegt unter einer Karte?“). */
const LABEL_MS = (40 / HOUR_PX) * HOUR;
/** Frühestens ab 20 Uhr am Vorabend (sehr frühes Einschlafen wird oben abgeschnitten). */
const EARLIEST_HOUR = 20;

export type TimelineKind =
  | 'morning'
  | 'midday'
  | 'evening'
  | 'activity'
  | 'complaint'
  | 'meal'
  | 'med'
  | 'help'
  | 'toilet'
  | 'measure'
  | 'talk'
  | 'body'
  | 'note'
  | 'other';

/** Farben wie die Knöpfe beim Eintragen auf „Heute“ (Morgen, Mittag, Abend, Zwischendurch). */
export const KIND_COLOR: Record<TimelineKind, string> = {
  morning: '#F0B43C',
  midday: '#4FAF92',
  evening: '#8C9BE0',
  activity: ACTIVITY_COLOR,
  complaint: '#E06A78',
  meal: '#E8835F',
  med: '#5E9FD8',
  help: '#4FAF92',
  toilet: '#B98D6A',
  measure: '#C95A66',
  talk: '#A584D6',
  body: '#E06A78',
  note: '#A584D6',
  other: '#8A8FA8',
};

export interface TimelineComplaint {
  label: string;
  /** Stärke als Wort, wie auf den Tasten („mittel“) */
  word: string;
  /** 0 … 1 für die Farbe (D-021) */
  strength: number;
  note?: string;
}

export interface TimelineItem {
  /** = Eintrags-ID */
  id: string;
  trackerId: string;
  kind: TimelineKind;
  icon: string;
  color: string;
  /** Beginn wie eingetragen (ms) */
  at: number;
  /** sichtbar von … bis … (ms, auf die Achse begrenzt) */
  start: number;
  end: number;
  /** Aktivität mit Dauer: ein Block über die Zeit */
  long: boolean;
  headline: string;
  /** TAG-9: kurzer Titel für schmale Karten (Beschwerde: nur der Name, Essen/Medizin: nur das Was – Symbol und Punkt sagen den Rest) */
  short?: string;
  /** Beschwerden, die stärkste zuerst (TAG-8: Karte, Fenster und Vorlesen in derselben Reihenfolge) */
  complaints: TimelineComplaint[];
  /** weitere Angaben kurz („Gegessen: Apfel“, „Schlaf: gut“ …) */
  facts: string[];
  note?: string;
  /** größte Stärke 0 … 1 (Punkt am Rand) */
  strength?: number;
  /** Befinden 1–5 (Mittag, Abend) */
  mood?: number;
  ongoing?: boolean;
  capped?: boolean;
  /** begann vor der Achse (z. B. gestern) – „↑ seit gestern“ */
  fromBefore?: boolean;
  /** endet nach der Achse – „↓ geht weiter“ */
  continues?: boolean;
  aria: string;
}

export interface PlacedItem extends TimelineItem {
  lane: number;
  lanes: number;
  top: number;
  height: number;
  /** Karte ohne Dauer neben langen Blöcken: so viele Streifen links freilassen */
  inset?: number;
  /** langer Block mit Karten darüber: nur ein schmaler Streifen links ist antippbar (Hintergrund bleibt frei) */
  strip?: boolean;
}

export interface TimelineOverflow {
  key: string;
  lane: number;
  lanes: number;
  start: number;
  end: number;
  top: number;
  height: number;
  items: TimelineItem[];
}

export interface TimelineBand {
  key: 'sleep' | 'nextSleep' | 'lieIn';
  /** Tagebuch-Tag, unter dem die Nacht gespeichert ist (Schlaf: `day`, nächste Nacht: Folgetag) */
  day?: string;
  start: number;
  end: number;
  top: number;
  height: number;
  label: string;
  /** TAG-7: Schildchen oben oder unten im Band – dort, wo keine Karte darüber liegt */
  labelAt?: 'top' | 'bottom';
  approx?: boolean;
  fromBefore?: boolean;
  continues?: boolean;
}

export interface TimelineMark {
  key: 'wake' | 'up' | 'phone';
  at: number;
  top: number;
  label: string;
  /** TAG-7: eine Karte liegt auf der Beschriftung – nur die gepunktete Linie zeigen (die Karte sagt es schon) */
  quiet?: boolean;
}

export interface TimelineChip {
  key: 'sleep' | 'steps' | 'mood' | 'energy' | 'weather' | 'appointment' | 'daily' | 'closed';
  icon: string;
  text: string;
  /** antippbar: Schlaf öffnet die Schlaf-Angaben, Tageswerte den Tag auf „Heute“ */
  action?: 'sleep' | 'daily';
}

export interface TimelineHour {
  at: number;
  top: number;
  label: string;
}

export interface DayTimeline {
  day: string;
  from: number;
  to: number;
  /** Höhe der Achse in Pixeln (von `from` bis `to`) */
  height: number;
  hours: TimelineHour[];
  allDay: TimelineChip[];
  bands: TimelineBand[];
  marks: TimelineMark[];
  items: PlacedItem[];
  overflow: TimelineOverflow[];
  /** früheste Karte oder frühestes Band (für den ersten Blick) */
  firstAt?: number;
  /**
   * TAG-1: Beginn des wachen Tages – Aufwachen (Ende des Schlafs), sonst die erste Karte ab 04:00.
   * Schlaf-Bänder, die Nacht davor und Karten vor dem Aufwachen zählen nicht. Dorthin öffnet ein vergangener Tag.
   */
  dayAt?: number;
  /** nur heute: jetzt */
  nowAt?: number;
  empty: boolean;
}

export interface DayTimelineInput {
  trackers: Tracker[];
  /** Einträge dieses und des vorigen Tagebuch-Tags (andere werden übergangen; vom Vortag nur, was auf die Achse reicht) */
  entries: Entry[];
  health?: Record<string, HealthDay | undefined>;
  days?: Record<string, DayNote | undefined>;
  weather?: Record<string, WeatherDay | undefined>;
  profile?: Profile;
  bodyFeatures?: { id: string; label: string }[];
}

const pad = (n: number) => String(n).padStart(2, '0');
/** „06:40“ – unabhängig von der Spracheinstellung */
export const clockText = (t: number | Date) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const minutesOf = (clock: string | undefined): number | null => {
  const m = clock ? CLOCK.exec(clock) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
/** Kalendertag + Uhrzeit (lokal) */
const at = (calendarDay: Date, minutes: number) => {
  const d = new Date(calendarDay);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.getTime();
};
const hoursText = (h: number) => `${fmtLevel(Math.round(h * 10) / 10)} h`;
/** „8 432“ – Tausender mit schmalem Leerzeichen */
export const stepsText = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Beginn und Ende des Tagebuch-Tags (04:00 bis 04:00 am nächsten Kalendertag). */
export function diaryDayRange(day: string): { start: number; end: number } {
  const d = parseDayKey(day);
  return { start: at(d, DAY_START_HOUR * 60), end: at(addDays(d, 1), DAY_START_HOUR * 60) };
}

export interface SleepRange {
  start?: number;
  end: number;
  hours?: number;
  approx: boolean;
  label: string;
}

/**
 * Die Nacht vor dem Tag `day`, in dieser Reihenfolge:
 * 1. Armband (Einschlafen und Aufwachen): Einschlafen am Vorabend, wenn später als das Aufwachen, sonst am Tag selbst;
 * 2. nur Aufwachen und Stunden (Armband oder von Hand): ungefähr, „ca.“;
 * 3. nur Aufwachen: kein Band (nur „aufgewacht“);
 * 4. nichts: undefined.
 */
export function sleepRange(health: HealthDay | undefined, note: DayNote | undefined, day: string): SleepRange | undefined {
  const wake = minutesOf(health?.wake);
  if (wake === null) return undefined;
  const d = parseDayKey(day);
  const end = at(d, wake);
  const hours = typeof health?.sleepHours === 'number' ? health.sleepHours : typeof note?.sleepHours === 'number' ? note.sleepHours : undefined;
  const sleep = minutesOf(health?.sleepStart);
  if (sleep !== null) {
    const start = at(sleep > wake ? addDays(d, -1) : d, sleep);
    const h = hours ?? (end - start) / HOUR;
    return { start, end, hours: h, approx: false, label: `Schlaf ${clockText(start)}–${clockText(end)} · ${hoursText(h)}` };
  }
  if (hours !== undefined && hours > 0 && hours < 24) {
    const start = end - hours * HOUR;
    return { start, end, hours, approx: true, label: `Schlaf ca. ${clockText(start)}–${clockText(end)} · ${hoursText(hours)}` };
  }
  return { end, approx: false, label: `aufgewacht ${clockText(end)}` };
}

/** Anfang und Ende der Achse: Tagebuch-Tag, nach oben bis zum Einschlafen (frühestens 20 Uhr am Vorabend). */
export function axisRange(day: string, sleepStart?: number): { from: number; to: number } {
  const { start, end } = diaryDayRange(day);
  if (sleepStart === undefined || sleepStart >= start) return { from: start, to: end };
  const floor = new Date(sleepStart);
  floor.setMinutes(0, 0, 0);
  const earliest = at(addDays(parseDayKey(day), -1), EARLIEST_HOUR * 60);
  return { from: Math.max(earliest, floor.getTime()), to: end };
}

/** Volle Stunden der Achse – echte Stunden, an Umstellungstagen also 23 oder 25. */
export function axisHours(from: number, to: number): TimelineHour[] {
  const out: TimelineHour[] = [];
  for (let t = from; t <= to; t += HOUR) out.push({ at: t, top: ((t - from) / HOUR) * HOUR_PX, label: clockText(t) });
  return out;
}

const hasEvent = (values: Entry['values'], event: string) =>
  Object.values(values).some((v) => Array.isArray(v) && v.some((x) => typeof x === 'string' && normLabel(x) === normLabel(event)));

/** Art eines Eintrags: Morgen/Mittag/Abend, Aktivität, dann wie „Mein Tag“ ihn zeigt. */
function kindOf(entry: Entry, story: ReturnType<typeof entryStory>, complaints: number): TimelineKind {
  for (const c of CHECKINS) if (hasEvent(entry.values, c.event)) return c.key;
  if (entry.activity?.name?.trim()) return 'activity';
  switch (story.icon) {
    case '🍽':
    case '🥤':
      return 'meal';
    case '💊':
      return 'med';
    case 'sprout':
      return 'help';
    case '🚻':
      return 'toilet';
    case '❤️':
      return 'measure';
  }
  if (complaints) return story.title === 'Körper' ? 'body' : 'complaint';
  if (story.title === 'Körper') return 'body';
  if (story.note && (story.title === 'Eintrag' || story.title === 'Keine Beschwerden')) return 'talk';
  if (story.symptoms.length || story.none.length) return 'complaint';
  return story.note ? 'note' : 'other';
}

const CHECKIN_ICON: Partial<Record<TimelineKind, string>> = { morning: 'sun', midday: 'face4', evening: 'moon' };

/** Ein Eintrag als Karte – Texte wie in „Mein Tag“ (entryStory), Notizen je Beschwerde wörtlich (D-031). */
export function itemOfEntry(
  tracker: Tracker,
  entry: Entry,
  ctx: { trackers: Tracker[]; wake?: string; day?: DayNote; bodyFeatures?: { id: string; label: string }[]; now: Date },
): Omit<TimelineItem, 'start' | 'end' | 'fromBefore' | 'continues'> & { realEnd: number } {
  const story = entryStory(tracker, entry, { wake: ctx.wake, now: ctx.now });
  const found = complaintsInEntry(ctx.trackers, entry, ctx.bodyFeatures);
  // TAG-8: die stärkste zuerst (stabil) – Überschrift, schmaler Titel, Notizen, Vorlesen und Fenster folgen dieser Reihenfolge
  const complaints: TimelineComplaint[] = found
    .map((c) => ({
      label: c.label,
      word: c.target.kind === 'field' ? story.symptoms.find((s) => s.label === c.label)?.word ?? complaintWord(c.level) : complaintWord(c.level),
      strength: c.strength,
      ...(c.note ? { note: c.note } : {}),
    }))
    .sort((a, b) => b.strength - a.strength);
  const kind = kindOf(entry, story, complaints.length);
  const t = new Date(entry.timestamp).getTime();
  let realEnd = t;
  let ongoing: boolean | undefined;
  let capped: boolean | undefined;
  let headline = story.title;
  if (kind === 'activity' && entry.activity) {
    const e = activityEnd(entry, ctx.now);
    realEnd = e.end.getTime();
    ongoing = e.ongoing || undefined;
    capped = e.capped || undefined;
    headline = activityText(entry.activity, { start: new Date(t) });
  } else if ((kind === 'complaint' || kind === 'body') && complaints.length) {
    headline = complaints.map((c) => `${c.label} ${c.word}`).join(', ');
  }
  const mood = kind === 'midday' || kind === 'evening' ? momentMood(ctx.day, kind) : undefined;
  // D-038: die Gefühle des eigenen Moments (Mittag bzw. Abend), nicht die des ganzen Tages
  const feelings = kind === 'midday' || kind === 'evening' ? momentFeelings(ctx.day, kind).join(', ') : '';
  const icon = kind === 'activity' ? activityIcon(entry.activity?.name) : CHECKIN_ICON[kind] ?? story.icon;
  const strength = complaints.length ? Math.max(...complaints.map((c) => c.strength)) : undefined;
  // Fakten ohne Beschwerden (die stehen als Punkte da); Körper-Zeilen nur, wenn sie nicht schon Beschwerden sind
  const facts = [...(complaints.length ? [] : story.body), ...story.facts, ...(feelings ? [feelings] : [])];
  const notes = complaints.filter((c) => c.note).map((c) => `${c.label}: „${c.note}“`);
  // TAG-9: schmale Karte – Beschwerde nur mit Namen (Stärke zeigt der Punkt), Essen/Medizin nur das Was
  let short: string | undefined;
  if ((kind === 'complaint' || kind === 'body') && complaints.length) short = `${complaints[0].label}${complaints.length > 1 ? ` +${complaints.length - 1}` : ''}`;
  else if ((kind === 'meal' || kind === 'med') && /^[^:·]+: /.test(headline)) short = headline.replace(/^[^:·]+: /, '');
  // R2-3: schmale Aktivität – die Dauer bricht nicht um („Spazieren · 30“ / „Min“)
  else if (kind === 'activity') short = noBreakDuration(headline);
  const aria = [
    `${clockText(t)} ${kind === 'complaint' || kind === 'body' ? headline : `${headline}${complaints.length ? ` · ${complaints.map((c) => `${c.label} ${c.word}`).join(', ')}` : ''}`}`,
    mood ? `Befinden ${MOODS[mood - 1]?.label}` : '',
    feelings ? `Gefühle ${feelings}` : '',
    ongoing ? 'läuft noch' : '',
    notes.length ? `Notiz: ${notes.join('; ')}` : '',
    story.note ? `„${story.note}“` : '',
  ]
    .filter(Boolean)
    .join(', ');
  return {
    id: entry.id,
    trackerId: tracker.id,
    kind,
    icon,
    color: KIND_COLOR[kind],
    at: t,
    realEnd,
    long: kind === 'activity' && realEnd > t,
    headline,
    ...(short && short !== headline ? { short } : {}),
    complaints,
    facts,
    ...(story.note ? { note: story.note } : {}),
    ...(strength !== undefined ? { strength } : {}),
    ...(mood ? { mood } : {}),
    ...(ongoing ? { ongoing } : {}),
    ...(capped ? { capped } : {}),
    aria,
  };
}

// ---------------------------------------------------------------------------
// Spalten wie bei Google Calendar

export interface LaneInput {
  start: number;
  end: number;
  /** lange Blöcke (Aktivitäten) bekommen zuerst eine Spalte – sie bleiben links */
  long?: boolean;
}

export interface LaneResult<T> {
  /** `group`: Nummer der Gruppe sich überschneidender Karten */
  placed: (T & { lane: number; lanes: number; group: number })[];
  overflow: { lane: number; lanes: number; start: number; end: number; items: T[] }[];
}

export interface LaneOptions<T> {
  maxLanes?: number;
  /** Wichtigkeit (kleiner = wichtiger): wer bei zu vielen Spalten auf eine Karte kommt */
  rank?: (x: T) => number;
  /** „+N“ steht außerhalb (im freien Rand): alle `maxLanes` Spalten bleiben für Karten */
  outside?: boolean;
}

/**
 * Spalten verteilen: Was sich (auch über andere) überschneidet, bildet eine Gruppe; jede Karte bekommt
 * die erste freie Spalte (lange Blöcke zuerst), die Gruppe teilt sich die Breite. Braucht eine Gruppe
 * mehr als `maxLanes` Spalten, werden die Karten ab der vorletzten erlaubten Spalte zu „+N“.
 * `minSpanMs`: so lange belegt eine Karte ohne Dauer Platz (ihre sichtbare Höhe).
 */
export function layoutLanes<T extends LaneInput>(items: T[], minSpanMs: number, opts: number | LaneOptions<T> = {}): LaneResult<T> {
  const { maxLanes = MAX_LANES, rank, outside = false } = typeof opts === 'number' ? { maxLanes: opts } : opts;
  const span = (x: T) => ({ s: x.start, e: Math.max(x.end, x.start + minSpanMs) });
  const sorted = [...items].sort((a, b) => a.start - b.start || span(b).e - span(a).e);
  const clusters: T[][] = [];
  let cur: T[] = [];
  let curEnd = -Infinity;
  for (const x of sorted) {
    const { s, e } = span(x);
    if (cur.length && s >= curEnd) {
      clusters.push(cur);
      cur = [];
      curEnd = -Infinity;
    }
    cur.push(x);
    curEnd = Math.max(curEnd, e);
  }
  if (cur.length) clusters.push(cur);

  const placed: LaneResult<T>['placed'] = [];
  const overflow: LaneResult<T>['overflow'] = [];
  for (const [group, cluster] of clusters.entries()) {
    const order = [...cluster.filter((x) => x.long), ...cluster.filter((x) => !x.long)];
    const lanes: { s: number; e: number }[][] = [];
    const laneOf = new Map<T, number>();
    for (const x of order) {
      const sp = span(x);
      let lane = lanes.findIndex((l) => l.every((o) => sp.e <= o.s || sp.s >= o.e));
      if (lane < 0) lane = lanes.push([]) - 1;
      lanes[lane].push(sp);
      laneOf.set(x, lane);
    }
    const n = lanes.length;
    if (n <= maxLanes) {
      for (const x of cluster) placed.push({ ...x, lane: laneOf.get(x)!, lanes: n, group });
      continue;
    }
    const keep = outside ? maxLanes : maxLanes - 1;
    const rest: T[] = [];
    if (rank) {
      // die wichtigsten zuerst auf die Karten (lange Blöcke vorne), dann der Reihe nach
      const byRank = [...order].sort((a, b) => Number(!a.long) - Number(!b.long) || rank(a) - rank(b) || a.start - b.start);
      const kept: { s: number; e: number }[][] = Array.from({ length: keep }, () => []);
      const lane2 = new Map<T, number>();
      for (const x of byRank) {
        const sp = span(x);
        const lane = kept.findIndex((l) => l.every((o) => sp.e <= o.s || sp.s >= o.e));
        if (lane < 0) rest.push(x);
        else {
          kept[lane].push(sp);
          lane2.set(x, lane);
        }
      }
      const used = Math.max(1, kept.filter((l) => l.length).length);
      for (const x of cluster) if (lane2.has(x)) placed.push({ ...x, lane: lane2.get(x)!, lanes: outside ? used : maxLanes, group });
    } else {
      for (const x of cluster) {
        if (laneOf.get(x)! < keep) placed.push({ ...x, lane: laneOf.get(x)!, lanes: outside ? keep : maxLanes, group });
        else rest.push(x);
      }
    }
    // „+N“ je zusammenhängendem Stück der übrigen Karten
    rest.sort((a, b) => a.start - b.start);
    let bunch: T[] = [];
    let gs = 0;
    let ge = -Infinity;
    const flush = () => {
      if (bunch.length) overflow.push({ lane: keep, lanes: maxLanes, start: gs, end: ge, items: bunch });
      bunch = [];
    };
    for (const x of rest) {
      const sp = span(x);
      if (bunch.length && sp.s >= ge) flush();
      if (!bunch.length) {
        gs = sp.s;
        ge = sp.e;
      }
      bunch.push(x);
      ge = Math.max(ge, sp.e);
    }
    flush();
  }
  return { placed, overflow };
}

/** Wer bei zu vielen gleichzeitigen Karten sichtbar bleibt: Beschwerden zuerst, Toilette zuletzt. */
const RANK: Record<TimelineKind, number> = {
  complaint: 0,
  body: 0,
  morning: 1,
  midday: 1,
  evening: 1,
  activity: 1,
  talk: 2,
  note: 2,
  measure: 2,
  meal: 3,
  med: 3,
  help: 3,
  toilet: 4,
  other: 4,
};
const rankOf = (x: { kind: TimelineKind }) => RANK[x.kind] ?? 4;

// ---------------------------------------------------------------------------
// Der ganze Tag

const fieldText = (t: Tracker, e: Entry, label: string): string | undefined => {
  const f = fieldByLabel(t, label, { includeHidden: true });
  const v = f ? e.values[f.id] : undefined;
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
};

/**
 * Alles für einen Tagebuch-Tag `day`: Achse, Tageswerte oben, Bänder (Schlaf, liegen geblieben),
 * Marken (aufgewacht, aufgestanden, Handy weggelegt) und die Karten mit Spalten.
 * `now`: für laufende Aktivitäten und die Jetzt-Linie (nur heute).
 */
export function buildDayTimeline(input: DayTimelineInput, day: string, now: Date): DayTimeline {
  const health = input.health ?? {};
  const days = input.days ?? {};
  const note = days[day];
  const prevDay = dayKey(addDays(parseDayKey(day), -1));
  const nextDay = dayKey(addDays(parseDayKey(day), 1));
  const sleep = sleepRange(health[day], note, day);
  const { from, to } = axisRange(day, sleep?.start);
  const y = (t: number) => ((t - from) / HOUR) * HOUR_PX;
  const clip = (s: number, e: number) => ({ s: Math.max(s, from), e: Math.min(e, to), fromBefore: s < from, continues: e > to });

  // --- Bänder und Marken
  const bands: TimelineBand[] = [];
  const marks: TimelineMark[] = [];
  const band = (key: TimelineBand['key'], s: number, e: number, label: string, approx?: boolean, of?: string) => {
    if (e <= from || s >= to || e <= s) return;
    const c = clip(s, e);
    bands.push({ key, ...(of ? { day: of } : {}), start: c.s, end: c.e, top: y(c.s), height: y(c.e) - y(c.s), label, ...(approx ? { approx } : {}), ...(c.fromBefore ? { fromBefore: true } : {}), ...(c.continues ? { continues: true } : {}) });
  };
  const mark = (key: TimelineMark['key'], t: number, label: string) => {
    if (t >= from && t <= to) marks.push({ key, at: t, top: y(t), label });
  };
  if (sleep?.start !== undefined) band('sleep', sleep.start, sleep.end, sleep.label, sleep.approx, day);
  else if (sleep) mark('wake', sleep.end, sleep.label);
  const next = sleepRange(health[nextDay], days[nextDay], nextDay);
  if (next?.start !== undefined && next.start < to) band('nextSleep', next.start, next.end, `${next.approx ? 'Schlaf ca. ab' : 'Schlaf ab'} ${clockText(next.start)}`, next.approx, nextDay);

  // Morgen: aufgestanden (D-026) und abends das Handy weggelegt – aus den Check-ins des Tages
  const own = input.entries.filter((e) => entryDay(e.timestamp) === day && !e.daily);
  const trackerOf = (e: Entry) => input.trackers.find((t) => t.id === e.trackerId);
  const morning = [...own].reverse().find((e) => hasEvent(e.values, 'aufgestanden'));
  const wakeClock = health[day]?.wake;
  if (morning && wakeClock && sleep) {
    const t = trackerOf(morning);
    const up = t ? fieldText(t, morning, UP_LABEL) : undefined;
    const lie = lieMinutes(wakeClock, up);
    if (lie !== null && up) {
      const upAt = sleep.end + lie * 60000;
      if (lie > 0) band('lieIn', sleep.end, upAt, `${minutesText(lie)} liegen geblieben`);
      mark('up', upAt, `aufgestanden ${up}`);
    }
  }
  const evening = [...own].reverse().find((e) => hasEvent(e.values, 'schlafen gegangen'));
  if (evening) {
    const t = trackerOf(evening);
    const phone = t ? fieldText(t, evening, 'Handy weggelegt um') : undefined;
    const m = minutesOf(phone);
    if (m !== null) {
      // nach Mitternacht (vor 12 Uhr): am nächsten Kalendertag („overnight“)
      const base = parseDayKey(day);
      mark('phone', at(m < 12 * 60 ? addDays(base, 1) : base, m), `Handy weggelegt ${phone}`);
    }
  }

  // --- Karten: Einträge des Tages und Aktivitäten von gestern, die noch hineinreichen
  // Befinden und Aufwachzeit immer vom eigenen Tagebuch-Tag des Eintrags (der Abend davor zeigt den Vortag)
  const ctx = { trackers: input.trackers, wake: wakeClock, day: note, bodyFeatures: input.bodyFeatures, now };
  const ctxPrev = { ...ctx, wake: health[prevDay]?.wake, day: days[prevDay] };
  const raw: TimelineItem[] = [];
  for (const e of input.entries) {
    if (e.daily) continue;
    const k = entryDay(e.timestamp);
    // vom Vortag: was auf dem oberen Teil der Achse liegt (der Abend davor) und Aktivitäten, die hineinreichen
    if (k !== day && k !== prevDay) continue;
    const t = trackerOf(e);
    if (!t) continue;
    if (k !== day && !e.activity && new Date(e.timestamp).getTime() < from) continue;
    const it = itemOfEntry(t, e, k === day ? ctx : ctxPrev);
    if (k !== day && it.realEnd <= from && it.at < from) continue;
    const c = clip(it.at, it.long ? it.realEnd : it.at);
    const { realEnd: _r, ...rest } = it;
    raw.push({ ...rest, start: c.s, end: c.e, ...(c.fromBefore ? { fromBefore: true } : {}), ...(it.long && c.continues ? { continues: true } : {}) });
  }
  raw.sort((a, b) => a.start - b.start);
  // T2: lange Blöcke und Karten getrennt verteilen. Liegen Karten über einem Block, wird der Block ein
  // schmaler Streifen links (sein Hintergrund bleibt sichtbar), die Karten bekommen die übrige Breite.
  // TAG-2: Blöcke unter 90 Min (und laufende, die erst kurz laufen) bekommen wie Karten eine eigene Spalte –
  // ein Streifen von 44 px Höhe hätte keinen Platz für den Namen.
  const isBlock = (x: TimelineItem) => x.long && x.end - x.start >= STRIP_MIN_MS;
  const longs = layoutLanes(raw.filter(isBlock), POINT_MS, { outside: true });
  const points = layoutLanes(raw.filter((x) => !isBlock(x)), LANE_MS, { maxLanes: MAX_POINT_LANES, rank: rankOf, outside: true });
  const pSpan = (x: { start: number; end: number }) => ({ s: x.start, e: Math.max(x.end, x.start + LANE_MS) });
  const lSpan = (x: { start: number; end: number }) => ({ s: x.start, e: Math.max(x.end, x.start + POINT_MS) });
  /** Liegt die Karte wirklich auf dem Block? Beginnt darin oder ragt mindestens 15 Min hinein – nicht nur 1 Min (TAG-2). */
  const covers = (l: { s: number; e: number }, p: { s: number; e: number }) =>
    (p.s >= l.s && p.s < l.e) || Math.min(l.e, p.e) - Math.max(l.s, p.s) >= STRIP_OVERLAP_MS;
  const coveredGroups = new Set(
    longs.placed
      .filter((l) => points.placed.some((p) => covers(lSpan(l), pSpan(p))) || points.overflow.some((o) => covers(lSpan(l), { s: o.start, e: o.end })))
      .map((l) => l.group),
  );
  const strips = longs.placed.filter((l) => coveredGroups.has(l.group));
  const placedAll = [
    ...longs.placed.map((x) => ({ ...x, ...(coveredGroups.has(x.group) ? { strip: true } : {}) })),
    ...points.placed.map((x) => {
      const inset = Math.max(0, ...strips.filter((l) => covers(lSpan(l), pSpan(x))).map((l) => l.lanes));
      return { ...x, ...(inset ? { inset } : {}) };
    }),
  ];
  const items: PlacedItem[] = placedAll
    .map(({ group: _g, ...x }) => {
      const top = y(x.start);
      const h = x.long ? Math.max(POINT_PX, y(x.end) - top) : POINT_PX;
      return { ...x, top, height: h };
    })
    .sort((a, b) => a.start - b.start || a.lane - b.lane);
  const overflow: TimelineOverflow[] = [...longs.overflow, ...points.overflow].map((o, i) => ({
    key: `of-${i}-${o.start}`,
    lane: o.lane,
    lanes: o.lanes,
    start: o.start,
    end: o.end,
    top: y(o.start),
    height: Math.max(POINT_PX, y(o.end) - y(o.start)),
    items: o.items,
  }));

  // TAG-7: Beschriftungen nicht unter Karten verstecken. Band-Schildchen oben – liegt dort eine Karte, unten;
  // Marken-Text weglassen, wenn eine Karte darauf liegt (die gepunktete Linie bleibt).
  const cardSpans = [...items.filter((x) => !x.long || !x.strip).map((x) => ({ s: x.start, e: x.long ? x.end : x.start + POINT_MS })), ...overflow.map((o) => ({ s: o.start, e: o.end }))];
  const hit = (s: number, e: number) => cardSpans.some((c) => c.s < e && s < c.e);
  for (const b of bands) {
    if (b.key === 'lieIn') continue;
    const top = hit(b.start, b.start + LABEL_MS);
    if (top && b.end - b.start >= 2 * LABEL_MS && !hit(b.end - LABEL_MS, b.end)) b.labelAt = 'bottom';
  }
  for (const m of marks) if (hit(m.at - 5 * 60e3, m.at + LABEL_MS / 2)) m.quiet = true;

  // --- Tageswerte oben (ganztägig)
  const allDay: TimelineChip[] = [];
  const hours = typeof health[day]?.sleepHours === 'number' ? health[day]!.sleepHours : note?.sleepHours;
  if (typeof hours === 'number') allDay.push({ key: 'sleep', icon: 'moon', text: `☾ ${hoursText(hours)}`, action: 'sleep' });
  const steps = health[day]?.steps;
  if (typeof steps === 'number' && steps > 0) allDay.push({ key: 'steps', icon: 'steps', text: `${stepsText(steps)} Schritte` });
  const mood = note ? (typeof note.mood === 'number' ? note.mood : typeof note.moodScore === 'number' ? Math.min(5, Math.max(1, Math.ceil(note.moodScore / 2))) : undefined) : undefined;
  if (mood) allDay.push({ key: 'mood', icon: `face${mood}`, text: MOODS[mood - 1]?.label ?? '' });
  if (typeof note?.energy === 'number') allDay.push({ key: 'energy', icon: 'battery', text: `Energie ${fmtLevel(note.energy)}/5` });
  const w = input.weather?.[day];
  if (w && (typeof w.tmax === 'number' || typeof w.tmin === 'number')) {
    const temp = [w.tmax, w.tmin].filter((x): x is number => typeof x === 'number').map((x) => `${Math.round(x)}°`.replace('-', '−')).join(' / ');
    const p = typeof w.pressureDelta === 'number' && Math.abs(w.pressureDelta) >= 6 ? ` · Luftdruck ${w.pressureDelta > 0 ? '↑' : '↓'}` : '';
    allDay.push({ key: 'weather', icon: 'cloud', text: `${temp}${p}` });
  }
  if (input.profile?.appointment === day) allDay.push({ key: 'appointment', icon: 'stethoscope', text: `Arzttermin${input.profile.appointmentWith?.trim() ? ` · ${input.profile.appointmentWith.trim()}` : ''}` });
  if (input.entries.some((e) => e.daily && entryDay(e.timestamp) === day && input.trackers.some((t) => t.id === e.trackerId))) allDay.push({ key: 'daily', icon: 'calendar', text: 'Tageswerte', action: 'daily' });
  if (note?.closed) allDay.push({ key: 'closed', icon: 'check', text: 'Tag abgeschlossen ✓' });

  const starts = [...items.map((x) => x.start), ...bands.map((b) => b.start), ...marks.map((m) => m.at)];
  // TAG-1: der wache Tag beginnt mit dem Aufwachen; ohne Schlaf mit der ersten Karte ab 04:00
  const dayStart = diaryDayRange(day).start;
  const firstCard = items.filter((x) => !x.fromBefore && x.start >= (sleep?.end ?? dayStart)).map((x) => x.start);
  const dayAt = sleep && sleep.end > from && sleep.end < to ? sleep.end : firstCard.length ? Math.min(...firstCard) : undefined;
  const nowMs = now.getTime();
  const isToday = diaryDay(now) === day;
  return {
    day,
    from,
    to,
    height: y(to),
    hours: axisHours(from, to),
    allDay,
    bands,
    marks,
    items,
    overflow,
    ...(starts.length ? { firstAt: Math.min(...starts) } : {}),
    ...(dayAt !== undefined ? { dayAt } : {}),
    ...(isToday && nowMs >= from && nowMs <= to ? { nowAt: nowMs } : {}),
    empty: !items.length && !overflow.length && !bands.length && !marks.length,
  };
}

/** Pixel-Lage eines Zeitpunkts auf der Achse. */
export const timelineY = (tl: Pick<DayTimeline, 'from'>, t: number) => ((t - tl.from) / HOUR) * HOUR_PX;

/**
 * Antippen einer freien Stelle: Pixel → Uhrzeit, auf 15 Minuten abgerundet, mit dem Tagebuch-Tag dazu
 * (über der 4-Uhr-Linie ist das der Vortag). Liefert „HH:MM“.
 */
export function slotAt(tl: Pick<DayTimeline, 'from' | 'to'>, yPx: number): { at: number; clock: string; day: string } {
  const raw = tl.from + (Math.max(0, yPx) / HOUR_PX) * HOUR;
  const d = new Date(Math.min(raw, tl.to - 15 * 60000));
  d.setMinutes(Math.floor(d.getMinutes() / 15) * 15, 0, 0);
  // oberhalb von 4 Uhr (die Nacht davor) gehört die Zeit noch zum Vortag
  return { at: d.getTime(), clock: clockText(d), day: diaryDay(d) };
}
