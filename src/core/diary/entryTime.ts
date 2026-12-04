import { addDays, DAY_START_HOUR, diaryDay, parseDayKey } from '../model/dates';

/** Übliche Uhrzeit je Moment, wenn für einen vergangenen Tag nachgetragen wird. */
export const MOMENT_HOUR: Record<string, number> = { morning: 8, midday: 13, evening: 21 };

/** Tag, in den eingetragen wird: der gewählte – ohne Wahl der aktuelle Tagebuch-Tag (03:00 → Vortag). */
export function resolveEntryDay(day: string | null | undefined, now = new Date()): string {
  return day || diaryDay(now);
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Uhrzeit „HH:MM“ am Tagebuch-Tag: vor 4 Uhr gehört sie zum nächsten Kalendertag (01:30 nach Mitternacht). */
export function clockOnDiaryDay(day: string, clock: string): Date {
  const m = CLOCK.exec(clock);
  const base = parseDayKey(day);
  if (!m) {
    base.setHours(12, 0, 0, 0);
    return base;
  }
  const h = Number(m[1]);
  const d = h < DAY_START_HOUR ? addDays(base, 1) : base;
  d.setHours(h, Number(m[2]), 0, 0);
  return d;
}

/**
 * Zeitpunkt für einen neuen Eintrag (FB-01, Nachtragen).
 * - Heute (oder kein Tag gewählt): jetzt, abzüglich „vor … Minuten“.
 * - Vergangener Tag: dieser Tag zur üblichen Uhrzeit des Moments (Morgen 8, Mittag 13, Abend 21,
 *   sonst 12 Uhr), abzüglich „vor … Minuten“ – der Eintrag landet sicher am gewählten Tag.
 * - Mit Uhrzeit (`clock`, D-032): genau diese Uhrzeit am Tagebuch-Tag (vor 4 Uhr = nächster Kalendertag).
 */
export function entryTime(day: string | null | undefined, moment?: string, minutesAgo = 0, now = new Date(), clock?: string): Date {
  // D-032: feste Uhrzeit (Tipp in der Tagesansicht, „um 14:15“) – am gewählten Tagebuch-Tag, auch heute
  if (clock && CLOCK.test(clock)) return new Date(clockOnDiaryDay(day || diaryDay(now), clock).getTime() - minutesAgo * 60000);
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
