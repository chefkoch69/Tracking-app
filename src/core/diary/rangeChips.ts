import { DAY_START_HOUR, diaryDay, formatClock } from '../model/dates';

/**
 * K2 (D-039 (3)) – Beschwerde „von–bis“ (Zeitraum-Feld).
 * - „von“ heute: Chips „vor 30 Min · vor 1 Std · vor 2 Std“ (neben „jetzt“) – nur, solange der Zeitpunkt noch im
 *   heutigen Tagebuch-Tag liegt (um 04:20 gibt es kein „vor 1 Std“, das gehörte zum Vortag).
 * - beim Nachtragen kein „jetzt“ und kein „vor …“: die Räder starten bei der Uhrzeit des Eintrags ({@link rangeWheelStart}).
 * - „hält noch an“ wird gespeichert wie ein leeres „bis“ (so wie bisher).
 */

export const RANGE_AGO = [
  { minutes: 30, label: 'vor 30 Min' },
  { minutes: 60, label: 'vor 1 Std' },
  { minutes: 120, label: 'vor 2 Std' },
] as const;

/** Chips „vor …“ für „von“ am heutigen Tag: Beschriftung und Uhrzeit „HH:MM“. */
export function rangeAgoChips(now: Date): { label: string; clock: string }[] {
  const today = diaryDay(now);
  return RANGE_AGO.flatMap((c) => {
    const t = new Date(now.getTime() - c.minutes * 60000);
    return diaryDay(t) === today ? [{ label: c.label, clock: formatClock(t) }] : [];
  });
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
/** Minuten seit Beginn des Tagebuch-Tags (04:00) – so steht 01:00 nach 22:00. */
const dayMinutes = (clock: string) => {
  const m = CLOCK.exec(clock);
  if (!m) return NaN;
  return (((Number(m[1]) - DAY_START_HOUR) * 60 + Number(m[2])) % 1440 + 1440) % 1440;
};
/** Minuten seit 04:00 zurück in „HH:MM“ */
const clockOfDayMinutes = (dm: number) => {
  const t = (dm + DAY_START_HOUR * 60) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/**
 * Wo die Räder „von“ bzw. „bis“ beim ersten Tipp beginnen (sichtbar gesetzt, mit ✕ entfernbar):
 * bei der Uhrzeit des Eintrags (`ref`). „bis“ liegt nie vor „von“ – sonst „von“ + 30 Min.
 * Review (D-039 (7)): am heutigen Tag (`now` im selben Tagebuch-Tag) liegt „bis“ nie nach jetzt – dann kein Startwert
 * (undefined; z. B. „von jetzt“, dann Tipp auf „bis“: die Beschwerde hält vermutlich noch an).
 */
export function rangeWheelStart(which: 'from' | 'to', ref: Date, from?: string, now?: Date): string | undefined {
  const own = dayMinutes(formatClock(ref));
  // in Minuten seit 04:00 rechnen, ohne Umbruch: „von“ 03:50 + 30 wäre sonst 04:20 = Minute 20 und fiele durch die
  // Zukunftsprüfung (Codex #81); „bis“ bleibt im selben Tagebuch-Tag, höchstens 03:59
  const sm = which === 'to' && from && CLOCK.test(from) && own <= dayMinutes(from) ? Math.min(dayMinutes(from) + 30, 1439) : own;
  if (which === 'to' && now && diaryDay(now) === diaryDay(ref) && sm > dayMinutes(formatClock(now))) return undefined;
  return clockOfDayMinutes(sm);
}
