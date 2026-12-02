import { diaryDay, parseDayKey } from '../model/dates';

/** Übliche Uhrzeit je Moment, wenn für einen vergangenen Tag nachgetragen wird. */
export const MOMENT_HOUR: Record<string, number> = { morning: 8, midday: 13, evening: 21 };

/** Tag, in den eingetragen wird: der gewählte – ohne Wahl der aktuelle Tagebuch-Tag (03:00 → Vortag). */
export function resolveEntryDay(day: string | null | undefined, now = new Date()): string {
  return day || diaryDay(now);
}

/**
 * Zeitpunkt für einen neuen Eintrag (FB-01, Nachtragen).
 * - Heute (oder kein Tag gewählt): jetzt, abzüglich „vor … Minuten“.
 * - Vergangener Tag: dieser Tag zur üblichen Uhrzeit des Moments (Morgen 8, Mittag 13, Abend 21,
 *   sonst 12 Uhr), abzüglich „vor … Minuten“ – der Eintrag landet sicher am gewählten Tag.
 */
export function entryTime(day: string | null | undefined, moment?: string, minutesAgo = 0, now = new Date()): Date {
  if (!day || day === diaryDay(now)) return new Date(now.getTime() - minutesAgo * 60000);
  const base = parseDayKey(day);
  base.setHours(MOMENT_HOUR[moment ?? ''] ?? 12, 0, 0, 0);
  return new Date(base.getTime() - minutesAgo * 60000);
}

/**
 * Liegt der Zeitpunkt im aktuellen Tagebuch-Tag? Nur dann passt „ich frage später nach“ (die Nachfrage
 * nach dem Essen erscheint nur für heute) – beim Nachtragen eines früheren Tags nicht.
 */
export function isCurrentDiaryDay(ts: string | Date, now = new Date()): boolean {
  return diaryDay(new Date(ts)) === diaryDay(now);
}
