import { bodyComplaintsOf } from '../body/complaints';
import { moodFromScore } from '../diary/mood';
import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { AppData } from '../model/types';
import { polarityOf } from '../fields/fieldTypes';
import { healthWithManual } from './manualHealth';
import { lieByDay } from '../diary/getUp';
import { isActivityOnly } from '../diary/activities';

/**
 * E2/V2: die festen Kurven im Verlauf – Befinden, Beschwerden (stärkste oder einzeln), Schlaf, Energie, Schritte.
 * Befinden: Stimmung des Tages (1–5). Beschwerden: stärkste Beschwerde des Tages (0–3), auch von der Körperkarte;
 * an Tagen mit Einträgen, aber ohne Beschwerde zählt 0, Tage ganz ohne Eintrag bleiben Lücken.
 * Schlaf: Stunden (Armband/Health, sonst von Hand).
 */
export interface Curves {
  days: string[];
  mood: (number | null)[];
  symptoms: (number | null)[];
  sleep: (number | null)[];
  /** V2: Energie 1–5 (von Hand) */
  energy: (number | null)[];
  /** V2: Schritte (Armband/Health) */
  steps: (number | null)[];
  /** D-026: Minuten zwischen Aufwachen und Aufstehen (berechnet aus Aufwachzeit und „Aufgestanden um“) */
  lie: (number | null)[];
  /** V2: einzelne Beschwerden (Tageshöchstwert, 0 an eingetragenen Tagen), häufigste zuerst */
  complaints: { label: string; values: (number | null)[]; daysWith: number }[];
  /** Tage mit irgendeinem Eintrag im Zeitraum */
  tracked: number;
}

/** Ab so vielen Tagen mit Einträgen zeigen die Kurven etwas Sinnvolles. */
export const CURVE_MIN_DAYS = 7;

export function dailyCurves(data: AppData, end: string, length = 30): Curves {
  const days = Array.from({ length }, (_, i) => dayKey(addDays(parseDayKey(end), i - length + 1)));
  const inRange = new Set(days);
  const trackers = data.trackers.filter((t) => !t.archived && !t.demo);
  const ids = new Set(trackers.map((t) => t.id));
  const worse = new Map(trackers.map((t) => [t.id, t.fields.filter((f) => f.type === 'scale' && !f.hidden && polarityOf(f) === 'higher-worse')]));
  const tracked = new Set<string>();
  const symMax = new Map<string, number>();
  const byLabel = new Map<string, Map<string, number>>();
  for (const e of data.entries) {
    if (!ids.has(e.trackerId)) continue;
    const k = entryDay(e.timestamp);
    if (!inRange.has(k)) continue;
    // D-030: reine Aktivität ist keine Aussage über Beschwerden – der Tag bleibt sonst eine Lücke
    if (!isActivityOnly(e)) tracked.add(k);
    for (const f of worse.get(e.trackerId) ?? []) {
      const v = e.values[f.id];
      if (typeof v !== 'number') continue;
      symMax.set(k, Math.max(symMax.get(k) ?? 0, v));
      const m = byLabel.get(f.label) ?? new Map<string, number>();
      m.set(k, Math.max(m.get(k) ?? 0, v));
      byLabel.set(f.label, m);
    }
    // Beschwerden von der Körperkarte – wie auf „Heute“ und in der Tagesliste
    for (const b of e.body?.length ? bodyComplaintsOf(trackers, [e], data.bodyFeatures) : []) {
      symMax.set(k, Math.max(symMax.get(k) ?? 0, b.level));
      const m = byLabel.get(b.label) ?? new Map<string, number>();
      m.set(k, Math.max(m.get(k) ?? 0, b.level));
      byLabel.set(b.label, m);
    }
  }
  for (const [k, d] of Object.entries(data.days ?? {})) if (inRange.has(k) && (d.mood !== undefined || d.moodScore !== undefined || d.energy !== undefined || d.note)) tracked.add(k);
  const health = healthWithManual(data.health, data.days);
  const lie = lieByDay(trackers, data.entries, data.health ?? {});
  return {
    days,
    mood: days.map((k) => { const d = data.days?.[k]; return d?.mood ?? (typeof d?.moodScore === 'number' ? moodFromScore(d.moodScore) : null); }),
    symptoms: days.map((k) => (symMax.has(k) ? symMax.get(k)! : tracked.has(k) ? 0 : null)),
    sleep: days.map((k) => health[k]?.sleepHours ?? null),
    energy: days.map((k) => data.days?.[k]?.energy ?? null),
    steps: days.map((k) => data.health?.[k]?.steps ?? null),
    lie: days.map((k) => lie.get(k) ?? null),
    complaints: [...byLabel.entries()]
      .map(([label, m]) => ({ label, values: days.map((k) => (m.has(k) ? m.get(k)! : tracked.has(k) ? 0 : null)), daysWith: [...m.values()].filter((v) => v > 0).length }))
      .filter((c) => c.daysWith > 0)
      .sort((a, b) => b.daysWith - a.daysWith || a.label.localeCompare(b.label, 'de'))
      .slice(0, 6),
    tracked: tracked.size,
  };
}

/** Mittelwert der vorhandenen Werte (null = keine Werte). */
export function curveAverage(values: (number | null)[]): number | null {
  const xs = values.filter((v): v is number => v !== null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
