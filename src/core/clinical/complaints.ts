import { featureLabel, LEVELS } from '../body/features';
import { levelFromScore, regionName } from '../body/regions';
import { observationsOf, type Observation } from '../body/observations';
import { isMedField } from '../diary/favorites';
import { itemName, listItems } from '../fields/fieldTypes';
import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { AppData } from '../model/types';
import { dayText } from './items';

/**
 * Jetzige Beschwerden aus dem Tagebuch: je Körperstelle und Merkmal Häufigkeit, Stärke und Verlauf.
 * Nur zählen und zeigen – keine Bewertung. Tage ganz ohne Eintrag sind Lücken (null), nicht 0.
 */

/**
 * Angaben aus B2 (#57: Beginn, Muster, schlimmer/besser, Ausstrahlung). Solange #57 nicht gemergt ist,
 * werden sie hier tolerant gelesen; danach entfällt diese Hilfsform zugunsten von `BodyObservation`.
 */
export interface ObservationAnamnesis {
  onset?: { date: string; time?: string; approx?: boolean; mode?: 'sudden' | 'gradual' };
  pattern?: 'constant' | 'episodes' | 'load' | 'rest';
  daytime?: string[];
  worse?: string[];
  better?: string[];
  radiates?: string[];
}
const extras = (o: Observation) => o as Observation & ObservationAnamnesis;

const PATTERN_TEXT: Record<NonNullable<ObservationAnamnesis['pattern']>, string> = { constant: 'dauerhaft', episodes: 'kommt und geht', load: 'bei Belastung', rest: 'in Ruhe' };

export interface SeriesPoint {
  date: string;
  /** null = an diesem Tag gar kein Eintrag (Lücke); 0 = Eintrag ohne diese Beschwerde */
  value: number | null;
}

export interface ComplaintSummary {
  key: string;
  region: string;
  /** „Knie links“ – Seite ausgeschrieben */
  regionText: string;
  feature: string;
  featureText: string;
  /** Tage mit Angabe im Zeitraum */
  days: number;
  firstAt: string;
  lastAt: string;
  /** Skala der Werte: 0–10 (Schieber) oder 4 Stufen (sehr leicht … stark) */
  scale: 'score' | 'level';
  max: number;
  avg: number;
  /** „6 von 10“ bzw. „mittel“; „Stärke nicht erfasst“, wenn kein Tag eine Stärke hat */
  maxText: string;
  avgText: string;
  /** Tage mit Angabe, aber ohne Stärke – zählen nicht in Ø und Höchstwert */
  unratedDays: number;
  qualities: string[];
  companions: string[];
  /** Anlass, wie angegeben */
  context: string[];
  onsetText?: string;
  patternText?: string;
  daytime: string[];
  worse: string[];
  better: string[];
  radiatesText?: string;
  flares: number;
  series: SeriesPoint[];
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('de-DE');
const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];

/** Stufe, die einem Mittelwert am nächsten liegt (0,5 sehr leicht … 3 stark) – nie aufgerundet auf „leicht“. */
const nearestLevel = (v: number) => LEVELS.reduce((a, b) => (Math.abs(b.value - v) < Math.abs(a.value - v) ? b : a)).label;

/**
 * Tage mit Körper-Angaben (irgendeine Stelle). Nur an diesen Tagen heißt „keine Angabe zu dieser Stelle“ = 0;
 * an allen anderen Tagen ist es eine Lücke – ein Eintrag nur zu Schlaf oder Medikament sagt nichts über Schmerz.
 */
export function bodyTrackedDays(data: AppData): Set<string> {
  return new Set(observationsOf(data.trackers, data.entries).map((o) => entryDay(o.timestamp)));
}

/** Tage (YYYY-MM-DD) mit irgendeinem Tagebuch-Eintrag. */
export function trackedDays(data: AppData): Set<string> {
  const out = new Set(data.entries.map((e) => entryDay(e.timestamp)));
  for (const [k, d] of Object.entries(data.days ?? {})) if (d && Object.keys(d).length) out.add(k);
  return out;
}

export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = parseDayKey(from); dayKey(d) <= to; d = addDays(d, 1)) out.push(dayKey(d));
  return out;
}

export function complaintSummaries(data: AppData, from: string, to: string): ComplaintSummary[] {
  const obs = observationsOf(data.trackers, data.entries).filter((o) => {
    const d = entryDay(o.timestamp);
    return d >= from && d <= to;
  });
  const flaredEntries = new Set(data.entries.filter((e) => e.flare).map((e) => e.id));
  const tracked = bodyTrackedDays(data);
  const days = dayRange(from, to);
  const groups = new Map<string, Observation[]>();
  for (const o of obs) groups.set(`${o.region}|${o.feature}`, [...(groups.get(`${o.region}|${o.feature}`) ?? []), o]);

  return [...groups.entries()]
    .map(([key, list]) => {
      const [region, feature] = key.split('|');
      const scale: 'score' | 'level' = list.every((o) => o.score !== undefined) ? 'score' : 'level';
      // ohne Stärke: zählt als Tag mit Angabe, aber nicht in Ø und Höchstwert (nichts wird erfunden)
      const val = (o: Observation) => (scale === 'score' ? o.score : (o.level ?? (o.score !== undefined ? levelFromScore(o.score) : undefined)));
      const byDay = new Map<string, number>();
      const allDays = new Set<string>();
      for (const o of list) {
        const d = entryDay(o.timestamp);
        allDays.add(d);
        const v = val(o);
        if (v !== undefined) byDay.set(d, Math.max(byDay.get(d) ?? 0, v));
      }
      const vals = [...byDay.values()];
      const max = vals.length ? Math.max(...vals) : 0;
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      const unratedDays = [...allDays].filter((d) => !byDay.has(d)).length;
      const unrated = unratedDays ? ` (an ${unratedDays} Tagen Stärke nicht erfasst)` : '';
      const sorted = [...list].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      const latest = [...sorted].reverse();
      const withOnset = latest.map(extras).find((o) => o.onset)?.onset;
      const ex = latest.map(extras);
      const pick = <K extends keyof ObservationAnamnesis>(k: K) => ex.find((o) => o[k] !== undefined)?.[k];
      const radiates = pick('radiates') as string[] | undefined;
      const pattern = pick('pattern') as ObservationAnamnesis['pattern'];
      return {
        key,
        region,
        regionText: regionName(region),
        feature,
        featureText: featureLabel(feature),
        days: allDays.size,
        firstAt: sorted[0].timestamp,
        lastAt: sorted[sorted.length - 1].timestamp,
        scale,
        max,
        avg,
        maxText: !vals.length ? 'Stärke nicht erfasst' : scale === 'score' ? `${fmt(max)} von 10` : nearestLevel(max),
        avgText: !vals.length ? 'Stärke nicht erfasst' : `${scale === 'score' ? `Ø ${fmt(avg)} von 10` : `Ø ${nearestLevel(avg)}`}${unrated}`,
        unratedDays,
        qualities: uniq(list.flatMap((o) => o.quality ?? [])),
        companions: uniq(list.flatMap((o) => o.with ?? [])),
        context: uniq(list.flatMap((o) => o.context ?? [])),
        onsetText: withOnset ? `seit ${withOnset.approx ? 'ca. ' : ''}${dayText(withOnset.date)}${withOnset.mode ? `, ${withOnset.mode === 'sudden' ? 'plötzlich' : 'schleichend'}` : ''}` : undefined,
        patternText: pattern ? PATTERN_TEXT[pattern] : undefined,
        daytime: uniq(ex.flatMap((o) => o.daytime ?? [])),
        worse: uniq(ex.flatMap((o) => o.worse ?? [])),
        better: uniq(ex.flatMap((o) => o.better ?? [])),
        radiatesText: radiates?.length ? radiates.map(regionName).join(', ') : undefined,
        flares: new Set(list.filter((o) => flaredEntries.has(o.entryId)).map((o) => entryDay(o.timestamp))).size,
        // Wert · 0 (an diesem Tag Körper-Angaben, aber nicht zu dieser Stelle) · null (Lücke oder Stärke nicht erfasst)
        series: days.map((d) => ({ date: d, value: byDay.has(d) ? byDay.get(d)! : allDays.has(d) ? null : tracked.has(d) ? 0 : null })),
      };
    })
    .sort((a, b) => b.days - a.days || b.lastAt.localeCompare(a.lastAt));
}

export interface MedUse {
  name: string;
  /** Tage, an denen das Mittel im Tagebuch steht */
  days: number;
  dates: string[];
}

/** Bedarfsmedikation laut Tagebuch: je Mittel die Tage mit Einnahme – nur zählen. */
export function diaryMedicationUse(data: AppData, from: string, to: string): MedUse[] {
  const by = new Map<string, { name: string; dates: Set<string> }>();
  const trackers = new Map(data.trackers.map((t) => [t.id, t]));
  for (const e of data.entries) {
    const day = entryDay(e.timestamp);
    if (day < from || day > to) continue;
    const t = trackers.get(e.trackerId);
    for (const f of t?.fields.filter(isMedField) ?? []) {
      const v = e.values[f.id];
      if (typeof v !== 'string') continue;
      for (const item of listItems(v)) {
        const name = itemName(item);
        const k = name.toLocaleLowerCase('de-DE');
        const m = by.get(k) ?? { name, dates: new Set<string>() };
        m.dates.add(day);
        by.set(k, m);
      }
    }
  }
  return [...by.values()].map((m) => ({ name: m.name, days: m.dates.size, dates: [...m.dates].sort() })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name, 'de'));
}

/** Weitere Linien unter der Beschwerdekurve – nebeneinander gezeigt, ohne Zusammenhang zu behaupten. */
export interface Overlays {
  medDays: string[];
  therapyDays: string[];
  sleep: SeriesPoint[];
  steps: SeriesPoint[];
}

export function overlays(data: AppData, from: string, to: string): Overlays {
  const days = dayRange(from, to);
  const sleepOf = (d: string) => data.health?.[d]?.sleepHours ?? data.days?.[d]?.sleepHours ?? null;
  return {
    medDays: [...new Set(diaryMedicationUse(data, from, to).flatMap((m) => m.dates))].sort(),
    therapyDays: [...new Set((data.clinical?.therapies ?? []).flatMap((t) => (t.sessions ?? []).map((s) => s.date)).filter((d) => d >= from && d <= to))].sort(),
    sleep: days.map((d) => ({ date: d, value: sleepOf(d) })),
    steps: days.map((d) => ({ date: d, value: data.health?.[d]?.steps ?? null })),
  };
}
