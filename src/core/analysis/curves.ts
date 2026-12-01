import { moodFromScore } from '../diary/mood';
import { addDays, dayKey, entryDay, parseDayKey } from '../model/dates';
import type { AppData } from '../model/types';
import { polarityOf } from '../fields/fieldTypes';
import { healthWithManual } from './manualHealth';

/**
 * E2: die drei festen Kurven im Verlauf – Befinden, Beschwerden, Schlaf.
 * Befinden: Stimmung des Tages (1–5). Beschwerden: stärkste Beschwerde des Tages (0–3);
 * an Tagen mit Einträgen, aber ohne Beschwerde zählt 0, Tage ganz ohne Eintrag bleiben Lücken.
 * Schlaf: Stunden (Armband/Health, sonst von Hand).
 */
export interface Curves {
  days: string[];
  mood: (number | null)[];
  symptoms: (number | null)[];
  sleep: (number | null)[];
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
  for (const e of data.entries) {
    if (!ids.has(e.trackerId)) continue;
    const k = entryDay(e.timestamp);
    if (!inRange.has(k)) continue;
    tracked.add(k);
    for (const f of worse.get(e.trackerId) ?? []) {
      const v = e.values[f.id];
      if (typeof v === 'number') symMax.set(k, Math.max(symMax.get(k) ?? 0, v));
    }
  }
  for (const [k, d] of Object.entries(data.days ?? {})) if (inRange.has(k) && (d.mood !== undefined || d.moodScore !== undefined || d.energy !== undefined || d.note)) tracked.add(k);
  const health = healthWithManual(data.health, data.days);
  return {
    days,
    mood: days.map((k) => { const d = data.days?.[k]; return d?.mood ?? (typeof d?.moodScore === 'number' ? moodFromScore(d.moodScore) : null); }),
    symptoms: days.map((k) => (symMax.has(k) ? symMax.get(k)! : tracked.has(k) ? 0 : null)),
    sleep: days.map((k) => health[k]?.sleepHours ?? null),
    tracked: tracked.size,
  };
}

/** Mittelwert der vorhandenen Werte (null = keine Werte). */
export function curveAverage(values: (number | null)[]): number | null {
  const xs = values.filter((v): v is number => v !== null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
