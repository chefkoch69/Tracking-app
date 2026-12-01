import { healthWithManual } from './manualHealth';
import { addDays, dayKey, parseDayKey } from '../model/dates';
import type { AppData } from '../model/types';
import { outcomesOf } from './impacts';

/**
 * Trends: Messgrößen je Tag für frei zusammenstellbare Grafiken.
 * Gemeinsame Quelle für Tageskarten-Werte, Einträge mit Uhrzeit (Tageshöchstwert) und automatische Daten.
 */
export interface Metric {
  id: string;
  label: string;
  unit?: string;
  /** true: höher = besser (grün oben) */
  higherBetter: boolean;
  min: number;
  max: number;
  byDay: Map<string, number>;
}

export function metricsOf(data: AppData): Metric[] {
  const out: Metric[] = [];
  const fromDays = (key: 'mood' | 'energy', label: string) => {
    const m = new Map<string, number>();
    for (const [k, d] of Object.entries(data.days ?? {})) if (typeof d[key] === 'number') m.set(k, d[key] as number);
    return { id: key, label, higherBetter: true, min: 1, max: 5, byDay: m };
  };
  out.push(fromDays('mood', 'Stimmung'));
  out.push(fromDays('energy', 'Energie'));
  for (const o of outcomesOf(data.trackers, data.entries)) {
    if (o.id === 'mood') continue;
    out.push({ id: o.id, label: o.label, higherBetter: o.higherBetter, min: 0, max: o.range, byDay: o.byDay });
  }
  const health = (key: 'sleepHours' | 'steps' | 'restingHr' | 'hrv', label: string, unit: string, higherBetter: boolean) => {
    const m = new Map<string, number>();
    for (const [k, h] of Object.entries(healthWithManual(data.health, data.days))) if (typeof h[key] === 'number') m.set(k, h[key] as number);
    const vals = [...m.values()];
    return { id: `h:${key}`, label, unit, higherBetter, min: 0, max: vals.length ? Math.max(...vals) : 1, byDay: m };
  };
  out.push(health('sleepHours', 'Schlafdauer', 'h', true));
  out.push(health('steps', 'Schritte', '', true));
  out.push(health('restingHr', 'Ruhepuls', 'bpm', false));
  out.push(health('hrv', 'HRV', 'ms', true));
  const weather = (key: 'tmax' | 'pressure', label: string, unit: string) => {
    const m = new Map<string, number>();
    for (const [k, w] of Object.entries(data.weather ?? {})) if (typeof w[key] === 'number') m.set(k, w[key] as number);
    const vals = [...m.values()];
    return { id: `w:${key}`, label, unit, higherBetter: true, min: vals.length ? Math.min(...vals) : 0, max: vals.length ? Math.max(...vals) : 1, byDay: m };
  };
  out.push(weather('tmax', 'Temperatur (max.)', '°C'));
  out.push(weather('pressure', 'Luftdruck', 'hPa'));
  return out.filter((m) => m.byDay.size > 0);
}

/** Tage von `days` Tagen bis einschließlich `end` (YYYY-MM-DD). */
export function dayRange(end: string, days: number): string[] {
  const e = parseDayKey(end);
  return Array.from({ length: days }, (_, i) => dayKey(addDays(e, i - days + 1)));
}

/** Durchschnitt im Zeitraum und im gleich langen Zeitraum davor – für „besser/schlechter“. */
export function compare(m: Metric, range: string[]): { avg: number | null; prev: number | null; n: number } {
  const avg = (keys: string[]) => {
    const v = keys.map((k) => m.byDay.get(k)).filter((x): x is number => x !== undefined);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const prevRange = dayRange(dayKey(addDays(parseDayKey(range[0]), -1)), range.length);
  return { avg: avg(range), prev: avg(prevRange), n: range.filter((k) => m.byDay.has(k)).length };
}
