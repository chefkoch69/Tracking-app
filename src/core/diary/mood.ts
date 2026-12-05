import { DAY_START_HOUR } from '../model/dates';
import type { DayNote } from '../model/types';

/**
 * Stimmung 1–10 (Funktionsplan FB-02 / S-02).
 * Jede Stufe hat ihre feste Farbe – sichtbar schon vor der Auswahl.
 * Für Auswertungen wird zusätzlich die alte 1–5-Stufe gespeichert (mood).
 */

export const MOOD_COLORS: Record<number, string> = {
  1: '#E5534B',
  2: '#EC6F5A',
  3: '#F0874A',
  4: '#F3A13F',
  5: '#E8B521',
  6: '#D9B000',
  7: '#6CC07E',
  8: '#4DB36D',
  9: '#2FB3A6',
  10: '#1F9E92',
};

/** Gesicht über jeder Spalte (1/2 → face1 … 9/10 → face5) */
export const faceOf = (score: number) => `face${Math.min(5, Math.max(1, Math.ceil(score / 2)))}`;

/** 1–10 → 1–5 (für Verlauf, Wirkungen, Erinnerungen) */
export const moodFromScore = (score: number) => Math.min(5, Math.max(1, Math.ceil(score / 2)));

/** Stimmung 1–10 eines Tages – ältere Einträge (nur 1–5) werden hochgerechnet. */
export function moodScoreOf(note?: DayNote): number | undefined {
  if (!note) return undefined;
  if (typeof note.moodScore === 'number') return note.moodScore;
  if (typeof note.mood === 'number') return note.mood * 2;
  return undefined;
}

export const MOOD_WORD = (score: number) =>
  // E1/D-035: dieselben Wörter wie auf den Stimmungs-Tasten und bei Schlaf/Befinden (sehr gut … sehr schlecht)
  score <= 2 ? 'sehr schlecht' : score <= 4 ? 'schlecht' : score <= 6 ? 'okay' : score <= 8 ? 'gut' : 'sehr gut';

/** Gefühle zum Antippen – gut, neutral, schwer. */
export const FEELINGS = [
  'glücklich', 'dankbar', 'zuversichtlich', 'ruhig', 'entspannt', 'motiviert', 'verbunden',
  'okay', 'müde', 'gelangweilt', 'verwirrt',
  'gestresst', 'ängstlich', 'gereizt', 'frustriert', 'traurig', 'überfordert', 'einsam', 'krank', 'erschöpft',
];

export type MoodMoment = 'midday' | 'evening';

/** Wert der Mittag- bzw. Abend-Taste. Ältere Tage ohne getrennte Angabe zeigen ihren Tageswert am Mittag. */
export function momentMood(note: DayNote | undefined, which: MoodMoment): number | undefined {
  if (!note) return undefined;
  if (which === 'evening') return note.moodEvening;
  if (note.moodMidday !== undefined) return note.moodMidday;
  return note.moodEvening === undefined ? note.mood : undefined;
}

/**
 * Zu welcher Stimmung ein Eintrag zwischendurch (Beschwerde) gehört – nach seiner Uhrzeit, wie die festen
 * Einträge (`checkinForHour`): ab 18 Uhr und nach Mitternacht (vor 4 Uhr, gleicher Tagebuch-Tag) zum Abend,
 * ebenso nach dem Abend-Eintrag des Tages (`eveningAt`); sonst zum Mittag. So zeigt eine Beschwerde am Abend
 * nie die Stimmung und die Gefühle vom Mittag und ändert sie nicht (Rückmeldung 04.12., #76 §1).
 */
export function moodMomentAt(at: Date, eveningAt?: string | Date): MoodMoment {
  const h = at.getHours();
  if (h >= 18 || h < DAY_START_HOUR) return 'evening';
  if (eveningAt !== undefined && at.getTime() >= new Date(eveningAt).getTime()) return 'evening';
  return 'midday';
}

/**
 * Mittag und Abend getrennt speichern (Rückmeldung 02.12.). Nochmal dieselbe Taste = leeren.
 * Der Tageswert (mood/moodScore) für Verlauf, Wirkungen und Arzt ist der Abend, sonst der Mittag.
 */
export function momentMoodPatch(note: DayNote | undefined, which: MoodMoment, value: number | undefined): Partial<DayNote> {
  const current = momentMood(note, which);
  const next = value === undefined || value === current ? undefined : value;
  const midday = which === 'midday' ? next : momentMood(note, 'midday');
  const evening = which === 'evening' ? next : note?.moodEvening;
  const day = evening ?? midday;
  // D-038: alte Tages-Gefühle vorher ihrem Moment zuordnen – sonst wanderten sie mit der neuen Taste mit
  return { ...settleFeelings(note), moodMidday: midday, moodEvening: evening, mood: day, moodScore: day === undefined ? undefined : day * 2 };
}

// ---------------------------------------------------------------------------
// Gefühle je Moment (D-038, Rückmeldung 04.12.: „am Abend sind noch die Gefühle vom Mittag ausgewählt“)

type FeelingsSlot = 'feelingsMidday' | 'feelingsEvening';
const SLOT: Record<MoodMoment, FeelingsSlot> = { midday: 'feelingsMidday', evening: 'feelingsEvening' };

/**
 * Zu welchem Moment die alte Tagesliste `feelings` gehört: zum Moment der damaligen Stimmung –
 * nur Abend → Abend, sonst Mittag (wie `momentMood`: ältere Tage zeigen ihren Tageswert am Mittag).
 */
export function legacyMoment(note: DayNote | undefined): MoodMoment {
  return note?.moodMidday === undefined && note?.moodEvening !== undefined ? 'evening' : 'midday';
}

const uniq = (list: string[]) => [...new Set(list)];

/**
 * Gefühle zur Mittag- bzw. Abend-Stimmung. Die alte Tagesliste zählt nur bei ihrem Moment mit
 * (vereinigt, damit eine noch alte App-Version nichts verschwinden lässt und nichts doppelt steht).
 * Der andere Moment beginnt leer – es wird nie etwas vorausgewählt (#76 §1).
 */
export function momentFeelings(note: DayNote | undefined, which: MoodMoment): string[] {
  if (!note) return [];
  const own = note[SLOT[which]] ?? [];
  return uniq(legacyMoment(note) === which ? [...own, ...(note.feelings ?? [])] : own);
}

/** Alte Tagesliste einmalig ihrem Moment zuordnen (nichts geht verloren, nichts doppelt). */
function settleFeelings(note: DayNote | undefined): Partial<DayNote> {
  if (!note?.feelings) return {};
  const which = legacyMoment(note);
  const list = momentFeelings(note, which);
  return { feelings: undefined, [SLOT[which]]: list.length ? list : undefined };
}

/** Gefühle eines Moments setzen; leer = Feld entfernen. Der andere Moment bleibt, wie er ist. */
export function momentFeelingsPatch(note: DayNote | undefined, which: MoodMoment, next: string[]): Partial<DayNote> {
  const list = uniq(next);
  return { ...settleFeelings(note), [SLOT[which]]: list.length ? list : undefined };
}

/**
 * Stimmung mit Gefühlen für die Karte „Stimmung“: mit beiden Momenten
 * „Mittag gut (ruhig)“, „Abend okay (gereizt)“, sonst „gut“, „ruhig“ … Leer ohne Stimmung.
 */
export function moodSummary(note: DayNote | undefined): string[] {
  const score = moodScoreOf(note);
  if (!note || score === undefined) return [];
  const midday = momentFeelings(note, 'midday');
  const evening = momentFeelings(note, 'evening');
  if (note.moodMidday !== undefined && note.moodEvening !== undefined) {
    const part = (label: string, mood: number, list: string[]) => `${label} ${MOOD_WORD(mood * 2)}${list.length ? ` (${list.join(', ')})` : ''}`;
    return [part('Mittag', note.moodMidday, midday), part('Abend', note.moodEvening, evening)];
  }
  return [MOOD_WORD(score), ...uniq([...midday, ...evening])];
}
