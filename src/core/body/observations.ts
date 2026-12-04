import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { BodyObservation, Entry, FieldValue, Tracker } from '../model/types';
import { KIND_ORDER, LEVELS, kindColor } from './features';
import { levelFromScore } from './regions';

/**
 * Alle Beobachtungen an Körperstellen – aus der Körperkarte (entry.body) UND aus den bisherigen
 * Tagebuch-Feldern (Kälte + „Wo kalt?“, Kopfschmerz, Bauchschmerz + Lokalisation). So bleibt es
 * ein System: Was man im Tagebuch einträgt, erscheint auch auf der Körperkarte.
 */

export interface Observation extends BodyObservation {
  entryId: string;
  trackerId: string;
  timestamp: string;
  /** aus einem Tagebuch-Feld abgeleitet (nicht direkt auf der Karte eingetragen) */
  derived?: boolean;
  /** Stelle in entry.body (nur bei direkt eingetragenen Beobachtungen) – zum gezielten Löschen */
  index?: number;
}

const byLabel = (t: Tracker, l: string) => t.fields.find((f) => f.label.trim().toLowerCase() === l.toLowerCase());
const num = (v: FieldValue | undefined) => (typeof v === 'number' ? v : undefined);
const list = (v: FieldValue | undefined) => (Array.isArray(v) ? (v as string[]) : []);

const COLD_PARTS: Record<string, string> = { Hände: 'hand', Finger: 'finger', Füße: 'fuss', Zehen: 'zehen' };
const BELLY: Record<string, string> = { '1': 'oberbauch', '2': 'bauchseite-r', '3': 'bauchseite-l', '4': 'unterbauch', '5': 'unterbauch', '6': 'oberbauch' };
/** eine Stufe schwächer (0,5 bleibt 0,5) – für die weniger kalte Seite bei „rechts/links kälter“ */
const weaker = (l: number) => [...LEVELS].reverse().find((x) => x.value < l)?.value ?? l;

export function derivedObservations(t: Tracker, e: Entry): BodyObservation[] {
  const out: BodyObservation[] = [];
  const v = e.values;
  const f = (l: string) => byLabel(t, l);
  // Kälte: Stärke + Körperteile + Seite. „rechts kälter“ heißt: beide Seiten kalt, rechts mehr.
  const cold = f('Kälteempfinden');
  const coldLevel = cold ? num(v[cold.id]) : undefined;
  if (coldLevel && coldLevel > 0) {
    const where = f('Wo kalt?');
    const side = f('Kälte – welche Seite?');
    const s = side && typeof v[side.id] === 'string' ? (v[side.id] as string) : '';
    const colder = /rechts/.test(s) ? 'r' : /links/.test(s) ? 'l' : undefined;
    const levelOf = (sd: string) => (!colder || sd === colder ? coldLevel : weaker(coldLevel));
    for (const p of where ? list(v[where.id]) : []) {
      const base = COLD_PARTS[p];
      if (base) for (const sd of ['r', 'l']) out.push({ region: `${base}-${sd}`, feature: 'kaelte', level: levelOf(sd) });
    }
  }
  // Kopfschmerz
  const head = f('Kopfschmerz');
  const headLevel = head ? num(v[head.id]) : undefined;
  if (headLevel && headLevel > 0) out.push({ region: 'kopf', feature: 'schmerz', level: headLevel });
  // Bauchschmerz – nur mit Lokalisation; ohne Angabe wird keine Stelle erfunden
  const belly = f('Bauchschmerz');
  const bellyLevel = belly ? num(v[belly.id]) : undefined;
  if (bellyLevel && bellyLevel > 0) {
    const loc = f('Lokalisation');
    const regions = [...new Set((loc ? list(v[loc.id]) : []).map((x) => BELLY[x]).filter(Boolean))];
    for (const r of regions) out.push({ region: r, feature: 'schmerz', level: bellyLevel });
  }
  return out;
}

/**
 * Tracker, deren Einträge auf der Körperkarte erscheinen: Beispiel-Tracker (Demo) nur,
 * solange es keine eigenen gibt – wie auf den anderen Seiten.
 */
export function ownTrackers(trackers: Tracker[]): Tracker[] {
  const own = trackers.filter((t) => !t.demo && !t.archived);
  return own.length ? own : trackers;
}

export function observationsOf(trackers: Tracker[], entries: Entry[]): Observation[] {
  const byId = new Map(trackers.map((t) => [t.id, t]));
  const out: Observation[] = [];
  for (const e of entries) {
    const t = byId.get(e.trackerId);
    if (!t || t.archived) continue;
    const base = { entryId: e.id, trackerId: e.trackerId, timestamp: e.timestamp };
    (e.body ?? []).forEach((o, index) => out.push({ ...o, ...base, index }));
    for (const o of derivedObservations(t, e)) out.push({ ...o, ...base, derived: true });
  }
  return out.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

/**
 * „Wo kalt?“ = „ganzer Körper“ hat keine einzelne Stelle auf der Figur. Zählt die Einträge damit
 * (Tagebuch-Tage `from`/`to` einschließlich) – für einen Hinweis unter der Figur.
 */
export function wholeBodyCold(trackers: Tracker[], entries: Entry[], opts: { from?: string; to?: string } = {}): number {
  return wholeBodyColdDays(trackers, entries, opts).length;
}

/** Wie {@link wholeBodyCold}, aber der Tagebuch-Tag je Eintrag (ein Tag kann mehrfach vorkommen). */
export function wholeBodyColdDays(trackers: Tracker[], entries: Entry[], opts: { from?: string; to?: string } = {}): string[] {
  const byId = new Map(trackers.map((t) => [t.id, t]));
  const out: string[] = [];
  for (const e of entries) {
    const t = byId.get(e.trackerId);
    if (!t || t.archived) continue;
    const cold = byLabel(t, 'Kälteempfinden');
    const where = byLabel(t, 'Wo kalt?');
    const level = cold ? num(e.values[cold.id]) : undefined;
    if (!level || level <= 0 || !where || !list(e.values[where.id]).includes('ganzer Körper')) continue;
    const day = entryDay(e.timestamp);
    if ((opts.from && day < opts.from) || (opts.to && day > opts.to)) continue;
    out.push(day);
  }
  return out;
}

/**
 * Stufe einer Beobachtung (0,5 … 3). `undefined` = „keine“ (Stärke 0) – zählt nicht als Beschwerde.
 * Beobachtungen ganz ohne Stärke (nur „ja“) zählen wie „leicht“.
 */
export function observationLevel(o: BodyObservation): number | undefined {
  if (o.level !== undefined) return o.level > 0 ? o.level : undefined;
  if (o.score !== undefined) return levelFromScore(o.score);
  return 1;
}

/** Erster Tagebuch-Tag eines Zeitraums von `days` Tagen bis einschließlich `today` (0 und 1 = nur heute). */
export function periodFrom(today: string, days: number): string {
  return dayKey(addDays(parseDayKey(today), -Math.max(0, days - 1)));
}

/** Zeitraffer: Woche `i` von `weeks` (0 = älteste); die letzte endet mit `today`. */
export function weekWindow(today: string, i: number, weeks: number): { from: string; to: string } {
  const to = dayKey(addDays(parseDayKey(today), -7 * (weeks - 1 - i)));
  return { from: periodFrom(to, 7), to };
}

export interface RegionStat {
  count: number;
  /** stärkste Stufe (0,5 … 3); 1 für Beobachtungen ohne Stufe */
  max: number;
  last: string;
  features: string[];
}

/**
 * Je Region: wie oft, wie stark, wann zuletzt – optional nach Merkmal und Zeitraum gefiltert.
 * `from`/`to` sind Tagebuch-Tage (YYYY-MM-DD, einschließlich; der Tag beginnt um 4 Uhr).
 * Stärke 0 („keine“) zählt nicht.
 */
export function regionStats(obs: Observation[], opts: { feature?: string; from?: string; to?: string } = {}): Record<string, RegionStat> {
  const out: Record<string, RegionStat> = {};
  for (const o of obs) {
    if (opts.feature && o.feature !== opts.feature) continue;
    const day = opts.from || opts.to ? entryDay(o.timestamp) : '';
    if (opts.from && day < opts.from) continue;
    if (opts.to && day > opts.to) continue;
    const level = observationLevel(o);
    if (level === undefined) continue;
    const s = (out[o.region] ??= { count: 0, max: 0, last: o.timestamp, features: [] });
    s.count++;
    s.max = Math.max(s.max, level);
    if (o.timestamp > s.last) s.last = o.timestamp;
    if (!s.features.includes(o.feature)) s.features.push(o.feature);
  }
  return out;
}

/** Reihenfolge für „Häufigste Stellen“: wie oft, dann wie stark, dann wie kürzlich. */
export function topRegions(stats: Record<string, RegionStat>): [string, RegionStat][] {
  return Object.entries(stats).sort((a, b) => b[1].count - a[1].count || b[1].max - a[1].max || b[1].last.localeCompare(a[1].last));
}

export interface RegionDays {
  region: string;
  /** verschiedene Tagebuch-Tage mit einer Beschwerde an dieser Stelle */
  days: number;
  /** stärkste Stufe (0,5 … 3) im Zeitraum */
  max: number;
  /** Merkmale (z. B. „schmerz“, „kaelte“), häufigstes zuerst */
  features: string[];
  /** alles aus Tagebuch-Feldern abgeleitet (z. B. Kopf aus „Kopfschmerz“), nichts direkt am Körper */
  onlyDerived: boolean;
}

/**
 * D-028 Schritt 4 – „Am Körper“ im Verlauf: je Stelle die Zahl der Tage mit einer Beschwerde
 * (nicht der Einträge), die stärkste Stufe und die Merkmale. Tagebuch-Tage `from`/`to`
 * einschließlich. Stärke 0 („keine“) zählt nicht. Meiste Tage zuerst, dann stärker, dann Name.
 * Nur gezählt – keine Ursachen (D-009).
 */
export function regionDays(obs: Observation[], from: string, to: string): RegionDays[] {
  const acc = new Map<string, { days: Set<string>; max: number; features: Map<string, Set<string>>; direct: boolean }>();
  for (const o of obs) {
    const level = observationLevel(o);
    if (level === undefined) continue;
    const day = entryDay(o.timestamp);
    if (day < from || day > to) continue;
    let a = acc.get(o.region);
    if (!a) acc.set(o.region, (a = { days: new Set(), max: 0, features: new Map(), direct: false }));
    a.days.add(day);
    a.max = Math.max(a.max, level);
    if (!o.derived) a.direct = true;
    let f = a.features.get(o.feature);
    if (!f) a.features.set(o.feature, (f = new Set()));
    f.add(day);
  }
  return [...acc.entries()]
    .map(([region, a]) => ({
      region,
      days: a.days.size,
      max: a.max,
      features: [...a.features.entries()].sort((x, y) => y[1].size - x[1].size || x[0].localeCompare(y[0])).map(([id]) => id),
      onlyDerived: !a.direct,
    }))
    .sort((a, b) => b.days - a.days || b.max - a.max || a.region.localeCompare(b.region));
}

export interface KindSummary {
  /** Merkmal, z. B. „schmerz“, „kaelte“ */
  feature: string;
  /** verschiedene Tagebuch-Tage mit dieser Art im Zeitraum (bei Kälte mit „ganzer Körper“) */
  days: number;
  /** Stellen mit dieser Art, meiste Tage zuerst */
  regions: string[];
  /** Einträge „Wo kalt? → ganzer Körper“ (nur bei Kälte, sonst 0) */
  wholeBody: number;
}

const kindRank = (feature: string) => {
  const i = KIND_ORDER.indexOf(feature);
  return i < 0 ? KIND_ORDER.length : i;
};

/**
 * Smooth (3D-Ansicht, Wunsch „unterteile zwischen Beschwerden, Kälte …“): je Art die Zahl der Tage
 * und die Stellen im Zeitraum (Tagebuch-Tage `from`/`to` einschließlich). „Ganzer Körper kalt“
 * (`wholeBodyColdDays`, siehe {@link wholeBodyColdDays}) zählt zur Kälte. Stärke 0 zählt nicht.
 * Reihenfolge: meiste Tage, dann die feste Reihenfolge Schmerz · Kälte · Kribbeln …
 */
export function kindSummary(obs: Observation[], range: { from: string; to: string }, wholeBodyColdDays: string[] = []): KindSummary[] {
  const acc = new Map<string, { days: Set<string>; regions: Map<string, Set<string>>; wholeBody: number }>();
  const get = (feature: string) => {
    let a = acc.get(feature);
    if (!a) acc.set(feature, (a = { days: new Set(), regions: new Map(), wholeBody: 0 }));
    return a;
  };
  for (const o of obs) {
    if (observationLevel(o) === undefined) continue;
    const day = entryDay(o.timestamp);
    if (day < range.from || day > range.to) continue;
    const a = get(o.feature);
    a.days.add(day);
    let r = a.regions.get(o.region);
    if (!r) a.regions.set(o.region, (r = new Set()));
    r.add(day);
  }
  for (const day of wholeBodyColdDays) {
    if (day < range.from || day > range.to) continue;
    const a = get('kaelte');
    a.days.add(day);
    a.wholeBody++;
  }
  return [...acc.entries()]
    .map(([feature, a]) => ({
      feature,
      days: a.days.size,
      regions: [...a.regions.entries()].sort((x, y) => y[1].size - x[1].size || x[0].localeCompare(y[0])).map(([id]) => id),
      wholeBody: a.wholeBody,
    }))
    .sort((a, b) => b.days - a.days || kindRank(a.feature) - kindRank(b.feature) || a.feature.localeCompare(b.feature));
}

export interface RegionKind {
  feature: string;
  /** stärkste Stufe (0,5 … 3) dieser Art an dieser Stelle */
  max: number;
  days: number;
}

/**
 * Je Stelle die Arten mit stärkster Stufe und Tagen im Zeitraum – nur die gewählten Arten
 * (`kinds` leer oder fehlend = alle). Stärkste Art zuerst.
 */
export function regionKinds(obs: Observation[], range: { from: string; to: string }, kinds?: string[]): Record<string, RegionKind[]> {
  const acc = new Map<string, Map<string, { max: number; days: Set<string> }>>();
  for (const o of obs) {
    if (kinds?.length && !kinds.includes(o.feature)) continue;
    const level = observationLevel(o);
    if (level === undefined) continue;
    const day = entryDay(o.timestamp);
    if (day < range.from || day > range.to) continue;
    let r = acc.get(o.region);
    if (!r) acc.set(o.region, (r = new Map()));
    let k = r.get(o.feature);
    if (!k) r.set(o.feature, (k = { max: 0, days: new Set() }));
    k.max = Math.max(k.max, level);
    k.days.add(day);
  }
  return Object.fromEntries(
    [...acc.entries()].map(([region, r]) => [
      region,
      [...r.entries()]
        .map(([feature, k]) => ({ feature, max: k.max, days: k.days.size }))
        .sort((a, b) => b.max - a.max || kindRank(a.feature) - kindRank(b.feature)),
    ]),
  );
}

/** Leuchtfleck einer Art: Farbe = Art, Deckkraft/Größe (0,35 … 0,95) = stärkste Stufe. */
export interface KindFill {
  color: string;
  opacity: number;
}

export const strengthOpacity = (max: number) => 0.35 + 0.6 * Math.min(1, max / 3);

/** Füllungen für die Figur: je Stelle ein Fleck je Art in der Farbe der Art (D-029). */
export function kindFills(kinds: Record<string, RegionKind[]>): Record<string, KindFill[]> {
  return Object.fromEntries(Object.entries(kinds).map(([region, list]) => [region, list.map((k) => ({ color: kindColor(k.feature), opacity: strengthOpacity(k.max) }))]));
}
