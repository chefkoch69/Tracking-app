import { complaintLevel, observationText } from '../body/complaints';
import { featureLabel } from '../body/features';
import { observationsOf } from '../body/observations';
import { regionName } from '../body/regions';
import { symptomWord } from '../diary/feedback';
import { isActivityOnly } from '../diary/activities';
import type { NoteTarget } from '../diary/complaintNotes';
import { mainTracker } from '../diary/mainTracker';
import { moodFromScore } from '../diary/mood';
import { polarityOf } from '../fields/fieldTypes';
import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import { uid } from '../model/id';
import type { AppData, DayNote, Entry, FieldDef, Tracker } from '../model/types';
import { typicalValue } from './curveSummary';

/**
 * D-028 Schritt 3: Rechenteil für den neuen Verlauf – Kalender nach Befinden, Beschwerden als
 * Streifen (je Tag die stärkste Stufe), Vergleich mit dem Zeitraum davor, letzte Tage und die
 * Einzelheiten einer Beschwerde. Nur gezählt, keine Ursachen (D-009).
 *
 * Eine Beschwerde ist entweder ein Tagebuch-Feld (bewertete Skala, nach Bezeichnung über alle
 * Tagebücher zusammengefasst – wie die bisherigen Kurven) oder eine Stelle am Körper
 * (Region × Merkmal, z. B. „Fuß links · Kälte“ und „Fuß links · Schmerz“ getrennt).
 */

/** Zeiträume oben im Verlauf. */
export const VERLAUF_RANGES = { '4w': 28, '3m': 91 } as const;
export type VerlaufRange = keyof typeof VERLAUF_RANGES;

/** Erst ab so vielen Tagen Unterschied gilt etwas als „mehr“ oder „weniger“ als davor. */
export const CHANGE_THRESHOLD = 3;

export interface ComplaintInfo {
  /** stabil: `f:<Bezeichnung>` für Tagebuch-Felder, `b:<Region>|<Merkmal>` für Stellen am Körper */
  key: string;
  /** „Kopfschmerz“ bzw. „Knie rechts“ */
  label: string;
  /** nur am Körper: das Merkmal, z. B. „Schmerz“ oder „Kälte“ */
  tag?: string;
  region?: string;
  feature?: string;
}

/** Was ein Tag für den Verlauf ausmacht. */
export interface VerlaufDay {
  /** irgendein Eintrag oder Tageswert (Stimmung, Energie, Notiz) */
  tracked: boolean;
  /** Befinden 1–5 */
  mood?: number;
  /** stärkste Stufe (0,5–3) je Beschwerde an diesem Tag */
  levels: Map<string, number>;
}

export interface VerlaufIndex {
  /** erster und letzter Tagebuch-Tag (einschließlich) */
  from: string;
  to: string;
  days: Map<string, VerlaufDay>;
  complaints: Map<string, ComplaintInfo>;
}

const fieldKey = (label: string) => `f:${label}`;
const bodyKey = (region: string, feature: string) => `b:${region}|${feature}`;

/** Tagebücher, die im Verlauf zählen – wie bei den bisherigen Kurven: ohne Archiv und Beispiele. */
export function verlaufTrackers(trackers: Tracker[]): Tracker[] {
  return trackers.filter((t) => !t.archived && !t.demo);
}

/** Bewertete Beschwerde-Felder eines Tagebuchs (Skala, „höher = schlechter“, nicht ausgeblendet). */
const complaintFields = (t: Tracker): FieldDef[] => t.fields.filter((f) => f.type === 'scale' && !f.hidden && polarityOf(f) === 'higher-worse');

/** Befinden 1–5 eines Tages; ältere Tage haben nur 1–5, neuere zusätzlich 1–10. */
export function moodOfDay(d?: DayNote): number | undefined {
  if (!d) return undefined;
  if (typeof d.mood === 'number') return d.mood;
  if (typeof d.moodScore === 'number') return moodFromScore(d.moodScore);
  return undefined;
}

const dayHasValues = (d: DayNote) => d.mood !== undefined || d.moodScore !== undefined || d.energy !== undefined || !!d.note?.trim();

export function dayKeysBack(end: string, length: number): string[] {
  const e = parseDayKey(end);
  return Array.from({ length }, (_, i) => dayKey(addDays(e, i - length + 1)));
}

/**
 * Ein Durchgang über alle Einträge: je Tag Befinden und die stärkste Stufe jeder Beschwerde,
 * von `from` bis `to` (Tagebuch-Tage, einschließlich). Schnell genug für ein Jahr Daten.
 */
export function verlaufIndex(data: AppData, from: string, to: string): VerlaufIndex {
  const trackers = verlaufTrackers(data.trackers);
  const byId = new Map(trackers.map((t) => [t.id, t]));
  const fields = new Map(trackers.map((t) => [t.id, complaintFields(t)]));
  const days = new Map<string, VerlaufDay>();
  const complaints = new Map<string, ComplaintInfo>();
  const dayOf = (k: string) => {
    let d = days.get(k);
    if (!d) days.set(k, (d = { tracked: false, levels: new Map() }));
    return d;
  };
  const looseFrom = dayKey(addDays(parseDayKey(from), -2));
  const looseTo = dayKey(addDays(parseDayKey(to), 2));
  const raise = (d: VerlaufDay, key: string, v: number) => {
    if (v > (d.levels.get(key) ?? 0)) d.levels.set(key, v);
  };
  for (const e of data.entries) {
    const t = byId.get(e.trackerId);
    if (!t) continue;
    // Zeitstempel sind ISO (UTC) – grob vorfiltern, bevor der Tagebuch-Tag berechnet wird
    const rough = e.timestamp.slice(0, 10);
    if (rough < looseFrom || rough > looseTo) continue;
    const k = entryDay(e.timestamp);
    if (k < from || k > to) continue;
    // D-030: nur eine Aktivität macht keinen Tag „eingetragen ohne Beschwerden“
    if (isActivityOnly(e)) continue;
    const d = dayOf(k);
    d.tracked = true;
    for (const f of fields.get(t.id) ?? []) {
      const v = e.values[f.id];
      if (typeof v !== 'number' || v <= (f.config.min ?? 0)) continue;
      const key = fieldKey(f.label);
      if (!complaints.has(key)) complaints.set(key, { key, label: f.label });
      raise(d, key, v);
    }
    if (e.body?.length) {
      for (const o of e.body) {
        const level = complaintLevel(o);
        if (level === undefined) continue;
        const key = bodyKey(o.region, o.feature);
        if (!complaints.has(key)) complaints.set(key, { key, label: regionName(o.region), tag: featureLabel(o.feature, data.bodyFeatures), region: o.region, feature: o.feature });
        raise(d, key, level);
      }
    }
  }
  for (const [k, n] of Object.entries(data.days ?? {})) {
    if (k < from || k > to) continue;
    const mood = moodOfDay(n);
    if (mood === undefined && !dayHasValues(n)) continue;
    const d = dayOf(k);
    d.tracked = true;
    if (mood !== undefined) d.mood = mood;
  }
  return { from, to, days, complaints };
}

// ---------------------------------------------------------------------------
// Kalender

export interface CalendarCell {
  date: string;
  /** Tag im gewählten Zeitraum (davor: nur Platzhalter, damit die Woche voll ist) */
  inRange: boolean;
  /** nach heute */
  future: boolean;
  mood?: number;
  tracked: boolean;
  /** Erster Tag eines Monats – bekommt den Monatsnamen */
  monthStart: boolean;
}

/**
 * Kalender Mo–So über die letzten `length` Tage bis `end`: volle Wochen, die Tage vor dem
 * Zeitraum und nach heute sind Platzhalter. Farbe = Befinden; ohne Befinden bleibt der Tag leer.
 */
export function calendarWeeks(index: VerlaufIndex, end: string, length: number): CalendarCell[][] {
  const first = parseDayKey(dayKeysBack(end, length)[0]);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  const last = parseDayKey(end);
  const stop = addDays(last, 6 - ((last.getDay() + 6) % 7));
  const firstKey = dayKey(first);
  const weeks: CalendarCell[][] = [];
  for (let d = start; d <= stop; d = addDays(d, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const k = dayKey(addDays(d, i));
        const info = index.days.get(k);
        const inRange = k >= firstKey && k <= end;
        return { date: k, inRange, future: k > end, mood: inRange ? info?.mood : undefined, tracked: inRange && !!info?.tracked, monthStart: k.endsWith('-01') };
      }),
    );
  }
  return weeks;
}

/** „9 gute, 13 mittlere, 2 schwere Tage · 4 nicht eingetragen“ – nur Zahlen, für die Beschriftung. */
export function moodCounts(index: VerlaufIndex, end: string, length: number): { good: number; okay: number; bad: number; none: number } {
  const out = { good: 0, okay: 0, bad: 0, none: 0 };
  for (const k of dayKeysBack(end, length)) {
    const m = index.days.get(k)?.mood;
    if (m === undefined) out.none++;
    else if (m >= 4) out.good++;
    else if (m === 3) out.okay++;
    else out.bad++;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Beschwerden als Streifen

export type Change = 'more' | 'less' | 'same';

/**
 * Mehr oder weniger Tage als im Zeitraum davor – erst ab `CHANGE_THRESHOLD` Tagen Unterschied,
 * damit kein falscher Alarm entsteht. Ohne einen einzigen eingetragenen Tag davor: kein Vergleich.
 */
export function changeOf(days: number, prevDays: number, prevTracked: number, threshold = CHANGE_THRESHOLD): Change | undefined {
  if (prevTracked === 0) return undefined;
  const diff = days - prevDays;
  if (diff >= threshold) return 'more';
  if (-diff >= threshold) return 'less';
  return 'same';
}

export interface ComplaintStrip extends ComplaintInfo {
  /** je Tag: null = nichts eingetragen, 0 = eingetragen, aber ohne diese Beschwerde, sonst die Stufe */
  cells: (number | null)[];
  /** Tage mit der Beschwerde im Zeitraum */
  days: number;
  /** Tage mit der Beschwerde im Zeitraum davor (gleich lang) */
  prevDays: number;
  change?: Change;
}

/** Tage mit irgendeinem Eintrag in den Tagen `keys`. */
const trackedIn = (index: VerlaufIndex, keys: string[]) => keys.filter((k) => index.days.get(k)?.tracked).length;

/**
 * Je Beschwerde ein Streifen über den Zeitraum, häufigste zuerst. Der Index muss den Zeitraum
 * davor mit abdecken (2 × `length` Tage), sonst fehlt der Vergleich.
 */
export function complaintStrips(index: VerlaufIndex, end: string, length: number): ComplaintStrip[] {
  const keys = dayKeysBack(end, length);
  const prevKeys = dayKeysBack(dayKey(addDays(parseDayKey(end), -length)), length);
  const prevTracked = trackedIn(index, prevKeys);
  const count = (key: string, ks: string[]) => ks.filter((k) => (index.days.get(k)?.levels.get(key) ?? 0) > 0).length;
  const out: ComplaintStrip[] = [];
  for (const c of index.complaints.values()) {
    const days = count(c.key, keys);
    if (!days) continue;
    const prevDays = count(c.key, prevKeys);
    const cells = keys.map((k) => {
      const d = index.days.get(k);
      return d?.levels.get(c.key) ?? (d?.tracked ? 0 : null);
    });
    out.push({ ...c, cells, days, prevDays, change: changeOf(days, prevDays, prevTracked) });
  }
  return out.sort((a, b) => b.days - a.days || a.label.localeCompare(b.label, 'de') || (a.tag ?? '').localeCompare(b.tag ?? '', 'de'));
}

// ---------------------------------------------------------------------------
// Letzte Tage

/** Einträge je Tagebuch-Tag – einmal für alle Tage statt je Tag über alle Einträge (Alle Tage, Tagesansicht). */
export function entriesByDay(entries: Entry[]): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>();
  for (const e of entries) {
    const k = entryDay(e.timestamp);
    const list = out.get(k);
    if (list) list.push(e);
    else out.set(k, [e]);
  }
  return out;
}

/** Die letzten `n` Tage mit Einträgen oder Tageswerten bis `end`, neueste zuerst. */
export function recentDays(data: AppData, end: string, n?: number): string[] {
  const ids = new Set(data.trackers.filter((t) => !t.archived).map((t) => t.id));
  const keys = new Set<string>();
  for (const e of data.entries) if (ids.has(e.trackerId)) keys.add(entryDay(e.timestamp));
  for (const [k, d] of Object.entries(data.days ?? {})) if (moodOfDay(d) !== undefined || dayHasValues(d) || d.feelings?.length || d.feelingsMidday?.length || d.feelingsEvening?.length) keys.add(k);
  const sorted = [...keys].filter((k) => k <= end).sort().reverse();
  return n === undefined ? sorted : sorted.slice(0, n);
}

// ---------------------------------------------------------------------------
// Einzelheiten einer Beschwerde

export interface ComplaintMoment {
  entryId: string;
  day: string;
  timestamp: string;
  level: number;
  /** „mittel“ bzw. „stark · 7/10 · stechend“ */
  text: string;
  note?: string;
  /** D-031: wo die Notiz steht (Feld bzw. Stelle im Eintrag) – zum späteren Ergänzen */
  target?: NoteTarget;
}

export interface ComplaintDetail {
  info: ComplaintInfo;
  /** erster Tag überhaupt mit dieser Beschwerde */
  firstDay?: string;
  lastDay?: string;
  /** Tage mit der Beschwerde / Tage mit Einträgen im Zeitraum */
  days: number;
  tracked: number;
  length: number;
  /** häufigste Stufe dieser Tage */
  typical?: number;
  change?: Change;
  prevDays: number;
  /** am häufigsten genannt (höchstens 3 je Liste) */
  qualities: string[];
  worse: string[];
  better: string[];
  /** alle Einträge mit dieser Beschwerde, neueste zuerst */
  moments: ComplaintMoment[];
}

/** Die häufigsten Nennungen (bei Gleichstand die zuletzt genannte zuerst). */
function topMentions(lists: (string[] | undefined)[], n = 3): string[] {
  const count = new Map<string, { n: number; at: number }>();
  lists.forEach((l, i) => {
    for (const raw of l ?? []) {
      const x = raw.trim();
      if (!x) continue;
      const c = count.get(x) ?? { n: 0, at: i };
      count.set(x, { n: c.n + 1, at: Math.min(c.at, i) });
    }
  });
  return [...count.entries()].sort((a, b) => b[1].n - a[1].n || a[1].at - b[1].at).slice(0, n).map(([x]) => x);
}

export function parseComplaintKey(key: string): { field?: string; region?: string; feature?: string } {
  if (key.startsWith('f:')) return { field: key.slice(2) };
  if (key.startsWith('b:')) {
    const [region, feature] = key.slice(2).split('|');
    return { region, feature };
  }
  return {};
}

/**
 * Seit wann, an wie vielen Tagen, meist wie stark, mehr oder weniger als davor, was es schlimmer
 * oder besser macht und alle Einträge – für eine Beschwerde aus dem Streifen.
 */
export function complaintDetail(data: AppData, key: string, end: string, length: number, index?: VerlaufIndex): ComplaintDetail | undefined {
  const trackers = verlaufTrackers(data.trackers);
  const ids = new Set(trackers.map((t) => t.id));
  const { field, region, feature } = parseComplaintKey(key);
  const moments: ComplaintMoment[] = [];
  const qualities: (string[] | undefined)[] = [];
  const worse: (string[] | undefined)[] = [];
  const better: (string[] | undefined)[] = [];
  let info: ComplaintInfo | undefined;
  if (field !== undefined) {
    const byId = new Map(trackers.map((t) => [t.id, complaintFields(t).filter((f) => f.label === field)]));
    for (const e of data.entries) {
      for (const f of byId.get(e.trackerId) ?? []) {
        const v = e.values[f.id];
        if (typeof v !== 'number' || v <= (f.config.min ?? 0)) continue;
        info ??= { key, label: f.label };
        const det = e.symptomDetails?.[f.id];
        // D-031: eigene Worte zur Beschwerde, wie bei Stellen am Körper
        const note = det?.note?.trim();
        moments.push({ entryId: e.id, day: entryDay(e.timestamp), timestamp: e.timestamp, level: v, text: symptomWord(f, v), ...(note ? { note } : {}), target: { entryId: e.id, kind: 'field', fieldId: f.id } });
        worse.push(det?.worse);
        better.push(det?.better);
      }
    }
  } else if (region !== undefined && feature !== undefined) {
    for (const o of observationsOf(trackers, data.entries.filter((e) => ids.has(e.trackerId) && e.body?.length))) {
      if (o.derived || o.region !== region || o.feature !== feature) continue;
      const level = complaintLevel(o);
      if (level === undefined) continue;
      info ??= { key, label: regionName(region), tag: featureLabel(feature, data.bodyFeatures), region, feature };
      const { note, ...rest } = o;
      const { index: at, ...shown } = rest;
      moments.push({
        entryId: o.entryId, day: entryDay(o.timestamp), timestamp: o.timestamp, level, text: observationText(shown), ...(note?.trim() ? { note: note.trim() } : {}),
        ...(at !== undefined ? { target: { entryId: o.entryId, kind: 'body' as const, index: at } } : {}),
      });
      qualities.push(o.quality);
      worse.push(o.worse);
      better.push(o.better);
    }
  }
  if (!info) return undefined;
  // neueste zuerst; die Nennungen in derselben Reihenfolge, damit Gleichstände die neueren bevorzugen
  const order = moments.map((_, i) => i).sort((a, b) => moments[b].timestamp.localeCompare(moments[a].timestamp));
  const sorted = order.map((i) => moments[i]);
  const pick = (l: (string[] | undefined)[]) => topMentions(order.map((i) => l[i]));
  const idx = index ?? verlaufIndex(data, dayKey(addDays(parseDayKey(end), -2 * length + 1)), end);
  const keys = dayKeysBack(end, length);
  const levels = keys.map((k) => idx.days.get(k)?.levels.get(key) ?? 0).filter((v) => v > 0);
  const prevKeys = dayKeysBack(dayKey(addDays(parseDayKey(end), -length)), length);
  const prevDays = prevKeys.filter((k) => (idx.days.get(k)?.levels.get(key) ?? 0) > 0).length;
  const days = sorted.map((m) => m.day).filter((d) => d <= end);
  return {
    info,
    firstDay: days.length ? days[days.length - 1] : undefined,
    lastDay: days[0],
    days: levels.length,
    tracked: trackedIn(idx, keys),
    length,
    typical: typicalValue(levels) ?? undefined,
    change: changeOf(levels.length, prevDays, trackedIn(idx, prevKeys)),
    prevDays,
    qualities: field === undefined ? pick(qualities) : [],
    worse: pick(worse),
    better: pick(better),
    moments: sorted,
  };
}

// ---------------------------------------------------------------------------
// „Heute wieder“: dieselbe Beschwerde mit der letzten Stärke für heute eintragen

/**
 * Neuer Eintrag „jetzt“ mit derselben Beschwerde und Stärke wie beim letzten Mal – Tagebuch-Feld
 * als Wert, Stelle am Körper als Beobachtung (Region, Merkmal, Stufe und ggf. Schieberwert).
 * Kein neues Datenformat: genau so, wie „Heute“ und die Körper-Eingabe speichern.
 */
export function againEntry(data: AppData, detail: ComplaintDetail, now: Date): Entry | undefined {
  const last = detail.moments[0];
  if (!last) return undefined;
  const trackers = verlaufTrackers(data.trackers);
  const lastEntry = data.entries.find((e) => e.id === last.entryId);
  const main = mainTracker(trackers);
  const base = { id: uid(), timestamp: now.toISOString() };
  const { field, region, feature } = parseComplaintKey(detail.info.key);
  if (field !== undefined) {
    const has = (t?: Tracker) => t && complaintFields(t).find((f) => f.label === field);
    const t = [main, trackers.find((x) => x.id === lastEntry?.trackerId)].find(has);
    const f = has(t);
    if (!t || !f) return undefined;
    return { ...base, trackerId: t.id, values: { [f.id]: last.level } };
  }
  if (region === undefined || feature === undefined) return undefined;
  const t = main ?? trackers.find((x) => x.id === lastEntry?.trackerId);
  if (!t) return undefined;
  const prev = lastEntry?.body?.find((o) => o.region === region && o.feature === feature);
  const o = { region, feature, level: last.level, ...(typeof prev?.score === 'number' ? { score: prev.score } : {}) };
  return { ...base, trackerId: t.id, values: {}, body: [o] };
}

/** Ist die Beschwerde heute schon eingetragen? Dann gibt es kein „Heute wieder“. */
export const hasToday = (detail: ComplaintDetail, today: string) => detail.moments.some((m) => m.day === today);

/**
 * AUSKLAPPEN-10: Einträge einer Beschwerde nach Tag gruppiert (Reihenfolge bleibt: neueste zuerst),
 * höchstens `maxDays` Tage – `moreDays` sagt, wie viele Tage danach noch kommen („Ältere zeigen“).
 */
export function momentsByDay(moments: ComplaintMoment[], maxDays = Infinity): { days: [string, ComplaintMoment[]][]; moreDays: number } {
  const days: [string, ComplaintMoment[]][] = [];
  for (const m of moments) {
    const last = days[days.length - 1];
    if (last && last[0] === m.day) last[1].push(m);
    else days.push([m.day, [m]]);
  }
  return { days: days.slice(0, Math.max(0, maxDays)), moreDays: Math.max(0, days.length - Math.max(0, maxDays)) };
}
