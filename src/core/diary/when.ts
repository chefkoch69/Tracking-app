import { diaryDay, formatClock } from '../model/dates';
import { clockOnDiaryDay, MOMENT_HOUR } from './entryTime';

/**
 * D-039 (4), F2 – Zeitpunkt eines neuen Eintrags in der Speichern-Leiste, ohne erfundene Uhrzeiten.
 * - Heute: „Jetzt · vor 15 Min · vor 30 Min · vor 1 Std · vor 2 Std · um …“. „um …“ öffnet ein Uhrzeit-Rad;
 *   eine Uhrzeit nach jetzt ist gesperrt („liegt in der Zukunft“).
 * - Früherer Tag: nur „um …“. Morgen, Mittag und Abend zeigen ihre übliche Uhrzeit sichtbar (änderbar).
 *   Ereignisse (Beschwerde, Essen, Medizin, Was hilft, Toilette, Messen) brauchen eine gewählte Uhrzeit –
 *   bis dahin geht „Speichern“ nicht.
 */

export const WHEN_CHOICES = [
  { key: 'now', label: 'Jetzt', minutes: 0 },
  { key: '15', label: 'vor 15 Min', minutes: 15 },
  { key: '30', label: 'vor 30 Min', minutes: 30 },
  { key: '60', label: 'vor 1 Std', minutes: 60 },
  { key: '120', label: 'vor 2 Std', minutes: 120 },
  { key: 'at', label: 'um …', minutes: 0 },
] as const;

/** Gewählter Zeitpunkt: ein Schlüssel aus {@link WHEN_CHOICES}, bei „um …“ mit Uhrzeit „HH:MM“ (leer = noch nicht gewählt). */
export interface When {
  key: string;
  clock?: string;
}

const CHECKINS = new Set(['morning', 'midday', 'evening']);
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const pad = (n: number) => String(n).padStart(2, '0');

/** Morgen, Mittag, Abend – die festen Einträge mit üblicher Uhrzeit. Alles andere ist ein Ereignis. */
export const isCheckinKind = (kind: string | undefined): boolean => CHECKINS.has(kind ?? '');

/** Übliche Uhrzeit eines Moments („08:00“, „13:00“, „21:00“) – für Ereignisse keine. */
export function momentClock(kind: string | undefined): string | undefined {
  const h = isCheckinKind(kind) ? MOMENT_HOUR[kind!] : undefined;
  return h === undefined ? undefined : `${pad(h)}:00`;
}

/** Muss die Uhrzeit gewählt werden, bevor gespeichert werden kann? Nur beim Nachtragen eines Ereignisses. */
export function needsClock(kind: string | undefined, isToday: boolean): boolean {
  return !isToday && !isCheckinKind(kind);
}

/** Anfangszustand: heute „Jetzt“; früherer Tag „um“ mit der üblichen Zeit des Moments bzw. ohne Uhrzeit. */
export function defaultWhen(kind: string | undefined, isToday: boolean): When {
  return isToday ? { key: 'now' } : { key: 'at', clock: momentClock(kind) };
}

/**
 * Zeitpunkt zum gewählten Stand – oder `null`, solange eine Uhrzeit fehlt.
 * `fixedClock` (Tipp in der Tagesansicht, D-032) geht vor. „vor … Min“ gibt es nur am heutigen Tag.
 */
export function whenDate(day: string, when: When, now: Date, fixedClock?: string): Date | null {
  if (fixedClock && CLOCK.test(fixedClock)) return clockOnDiaryDay(day, fixedClock);
  if (when.key === 'at') return when.clock && CLOCK.test(when.clock) ? clockOnDiaryDay(day, when.clock) : null;
  if (day !== diaryDay(now)) return null;
  const c = WHEN_CHOICES.find((x) => x.key === when.key) ?? WHEN_CHOICES[0];
  return new Date(now.getTime() - c.minutes * 60000);
}

/**
 * Zeitpunkt beim Tipp auf „Speichern“: „Jetzt“ und „vor … Min“ zählen ab `now` (dem Moment des Tipps), auch wenn
 * seit dem letzten Neuzeichnen 04:00 vorbei ist – dann gehört der Eintrag zum neuen Tagebuch-Tag. „um …“ und eine
 * feste Uhrzeit wie {@link whenDate}.
 */
export function whenSaveDate(day: string, when: When, now: Date, fixedClock?: string): Date | null {
  if ((fixedClock && CLOCK.test(fixedClock)) || when.key === 'at') return whenDate(day, when, now, fixedClock);
  const c = WHEN_CHOICES.find((x) => x.key === when.key) ?? WHEN_CHOICES[0];
  return new Date(now.getTime() - c.minutes * 60000);
}

/** Liegt der Zeitpunkt in der Zukunft? (dieselbe Minute wie jetzt zählt noch als jetzt) */
export function isFuture(at: Date, now: Date): boolean {
  return Math.floor(at.getTime() / 60000) > Math.floor(now.getTime() / 60000);
}

/** Übliche Essenszeiten: Frühstück, Mittag, Abend. Nur unsichtbarer Startpunkt des Rads. */
export const MEAL_CLOCKS = ['08:00', '12:30', '18:30'] as const;

const minutesOf = (clock: string) => {
  const m = CLOCK.exec(clock);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
/** Welche Mahlzeit zu einer Uhrzeit gehört: 0 Frühstück (4–10:30), 1 Mittag (bis 16 Uhr), 2 Abend. */
export function mealSlot(clock: string): 0 | 1 | 2 {
  const m = minutesOf(clock);
  if (m >= 4 * 60 && m < 10 * 60 + 30) return 0;
  if (m >= 10 * 60 + 30 && m < 16 * 60) return 1;
  return 2;
}

export interface AtStartContext {
  isToday: boolean;
  now: Date;
  /** Zeitpunkte früherer Mahlzeiten (beliebige Reihenfolge) – nur für Essen. */
  meals?: Date[];
}

/**
 * Wo das Rad von „um …“ beginnt (F2). Ein Startwert, nie still gespeichert.
 * - Essen: Uhrzeit derselben Mahlzeit vom letzten Mal; sonst 08:00 / 12:30 / 18:30 (heute die letzte vor jetzt).
 *   „Dieselbe Mahlzeit“ ist heute die letzte übliche Essenszeit vor jetzt, beim Nachtragen das Mittagessen.
 * - Morgen, Mittag, Abend beim Nachtragen: ihre übliche Uhrzeit.
 * - sonst heute jetzt, beim Nachtragen 12:00.
 */
export function atStart(kind: string | undefined, ctx: AtStartContext): string {
  const nowClock = formatClock(ctx.now);
  if (kind === 'meal') {
    let slot: 0 | 1 | 2 | undefined = 1;
    if (ctx.isToday) {
      const m = minutesOf(nowClock);
      const before = MEAL_CLOCKS.map((c, i) => ({ i: i as 0 | 1 | 2, ok: m < 4 * 60 || minutesOf(c) <= m })).filter((x) => x.ok);
      slot = before.length ? before[before.length - 1].i : undefined;
    }
    if (slot !== undefined) {
      const last = [...(ctx.meals ?? [])]
        .filter((t) => t.getTime() < ctx.now.getTime() && mealSlot(formatClock(t)) === slot)
        .sort((a, b) => b.getTime() - a.getTime())[0];
      return last ? formatClock(last) : MEAL_CLOCKS[slot];
    }
    return nowClock;
  }
  if (!ctx.isToday) return momentClock(kind) ?? '12:00';
  return nowClock;
}

/** Rückmeldung nach dem Speichern: „14:05“ – an einem anderen Tagebuch-Tag mit Datum: „14:00 am 03.12.“ */
export function savedAtText(at: Date, now: Date): string {
  const clock = formatClock(at);
  const day = diaryDay(at);
  if (day === diaryDay(now)) return clock;
  const [, mo, d] = day.split('-');
  return `${clock} am ${d}.${mo}.`;
}
