import type { BodyObservation, Entry, FieldValue, Tracker } from '../model/types';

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
}

const byLabel = (t: Tracker, l: string) => t.fields.find((f) => f.label.trim().toLowerCase() === l.toLowerCase());
const num = (v: FieldValue | undefined) => (typeof v === 'number' ? v : undefined);
const list = (v: FieldValue | undefined) => (Array.isArray(v) ? (v as string[]) : []);

const COLD_PARTS: Record<string, string> = { Hände: 'hand', Finger: 'finger', Füße: 'fuss', Zehen: 'zehen' };
const BELLY: Record<string, string> = { '1': 'oberbauch', '2': 'bauchseite-r', '3': 'bauchseite-l', '4': 'unterbauch', '5': 'unterbauch', '6': 'oberbauch' };

export function derivedObservations(t: Tracker, e: Entry): BodyObservation[] {
  const out: BodyObservation[] = [];
  const v = e.values;
  const f = (l: string) => byLabel(t, l);
  // Kälte: Stärke + Körperteile + Seite
  const cold = f('Kälteempfinden');
  const coldLevel = cold ? num(v[cold.id]) : undefined;
  if (coldLevel && coldLevel > 0) {
    const where = f('Wo kalt?');
    const side = f('Kälte – welche Seite?');
    const s = side && typeof v[side.id] === 'string' ? (v[side.id] as string) : '';
    const sides = /rechts/.test(s) ? ['r'] : /links/.test(s) ? ['l'] : ['r', 'l'];
    for (const p of where ? list(v[where.id]) : []) {
      const base = COLD_PARTS[p];
      if (base) for (const sd of sides) out.push({ region: `${base}-${sd}`, feature: 'kaelte', level: coldLevel });
    }
  }
  // Kopfschmerz
  const head = f('Kopfschmerz');
  const headLevel = head ? num(v[head.id]) : undefined;
  if (headLevel && headLevel > 0) out.push({ region: 'kopf', feature: 'schmerz', level: headLevel });
  // Bauchschmerz mit Lokalisation
  const belly = f('Bauchschmerz');
  const bellyLevel = belly ? num(v[belly.id]) : undefined;
  if (bellyLevel && bellyLevel > 0) {
    const loc = f('Lokalisation');
    const regions = [...new Set((loc ? list(v[loc.id]) : []).map((x) => BELLY[x]).filter(Boolean))];
    for (const r of regions.length ? regions : ['oberbauch']) out.push({ region: r, feature: 'schmerz', level: bellyLevel });
  }
  return out;
}

export function observationsOf(trackers: Tracker[], entries: Entry[]): Observation[] {
  const byId = new Map(trackers.map((t) => [t.id, t]));
  const out: Observation[] = [];
  for (const e of entries) {
    const t = byId.get(e.trackerId);
    if (!t || t.archived) continue;
    const base = { entryId: e.id, trackerId: e.trackerId, timestamp: e.timestamp };
    for (const o of e.body ?? []) out.push({ ...o, ...base });
    for (const o of derivedObservations(t, e)) out.push({ ...o, ...base, derived: true });
  }
  return out.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export interface RegionStat {
  count: number;
  /** stärkste Stufe (0,5 … 3); 1 für Beobachtungen ohne Stufe */
  max: number;
  last: string;
  features: string[];
}

/** Je Region: wie oft, wie stark, wann zuletzt – optional nach Merkmal und Zeitraum gefiltert. */
export function regionStats(obs: Observation[], opts: { feature?: string; since?: Date; until?: Date } = {}): Record<string, RegionStat> {
  const out: Record<string, RegionStat> = {};
  for (const o of obs) {
    if (opts.feature && o.feature !== opts.feature) continue;
    if (opts.since && new Date(o.timestamp) < opts.since) continue;
    if (opts.until && new Date(o.timestamp) >= opts.until) continue;
    const s = (out[o.region] ??= { count: 0, max: 0, last: o.timestamp, features: [] });
    s.count++;
    s.max = Math.max(s.max, o.level ?? 1);
    if (o.timestamp > s.last) s.last = o.timestamp;
    if (!s.features.includes(o.feature)) s.features.push(o.feature);
  }
  return out;
}
