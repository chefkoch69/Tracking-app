import { parseDayKey } from '../model/dates';
import type { HealthDay } from '../model/types';

/** Schlafdauer als Uhr-Angabe: 6,32 h → „6:19 h“ (statt Dezimalstunden). */
export function sleepClock(hours: number): string {
  const total = Math.round(hours * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} h`;
}

/** Kurzes Datum für Listen: „Fr 4.12.“ (ohne Jahr, ohne Punkt nach dem Wochentag). */
export function shortDay(key: string): string {
  const d = parseDayKey(key);
  const wd = d.toLocaleDateString('de-DE', { weekday: 'short' }).replace(/\.$/, '');
  return `${wd} ${d.getDate()}.${d.getMonth() + 1}.`;
}

/** Eine Angabe eines Tages: kurzes Wort und Wert. */
export interface HealthFact {
  key: keyof HealthDay;
  label: string;
  value: string;
}

/**
 * MEHR-6: die vorhandenen Werte eines Tages für „Armband & Schlaf › Letzte Tage“, immer in derselben
 * Reihenfolge; leere Werte fehlen (keine Spalten voller „–“).
 */
export function healthFacts(d: HealthDay): HealthFact[] {
  const n = (v: number) => v.toLocaleString('de-DE');
  const out: HealthFact[] = [];
  if (d.wake) out.push({ key: 'wake', label: 'wach', value: d.wake });
  if (d.sleepHours !== undefined) out.push({ key: 'sleepHours', label: 'Schlaf', value: sleepClock(d.sleepHours) });
  if (d.steps !== undefined) out.push({ key: 'steps', label: 'Schritte', value: n(d.steps) });
  if (d.restingHr !== undefined) out.push({ key: 'restingHr', label: 'Ruhepuls', value: n(d.restingHr) });
  if (d.activeKcal !== undefined) out.push({ key: 'activeKcal', label: 'aktiv', value: `${n(d.activeKcal)} kcal` });
  if (d.exerciseMin !== undefined) out.push({ key: 'exerciseMin', label: 'Training', value: `${n(d.exerciseMin)} min` });
  if (d.weight !== undefined) out.push({ key: 'weight', label: 'Gewicht', value: `${n(d.weight)} kg` });
  if (d.bodyFat !== undefined) out.push({ key: 'bodyFat', label: 'Fett', value: `${n(d.bodyFat)} %` });
  return out;
}
