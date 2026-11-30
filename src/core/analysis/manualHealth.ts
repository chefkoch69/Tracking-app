import type { DayNote, HealthDay } from '../model/types';

/**
 * Gesundheitswerte für die Auswertung: Armband/Health zuerst, sonst die von Hand
 * eingetragene Schlafdauer aus der Tageskarte (FB-06).
 */
export function healthWithManual(health: Record<string, HealthDay> = {}, days: Record<string, DayNote> = {}): Record<string, HealthDay> {
  const out: Record<string, HealthDay> = { ...health };
  for (const [k, d] of Object.entries(days)) {
    if (typeof d.sleepHours !== 'number') continue;
    if (typeof out[k]?.sleepHours === 'number') continue;
    out[k] = { ...(out[k] ?? { date: k, source: 'manual' as const }), date: k, sleepHours: d.sleepHours };
  }
  return out;
}
