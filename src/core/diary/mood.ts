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
  // E1/D-021: dieselben Wörter wie auf den Stimmungs-Tasten und bei Schlaf/Befinden (sehr schlecht … sehr gut)
  score <= 2 ? 'sehr schlecht' : score <= 4 ? 'schlecht' : score <= 6 ? 'okay' : score <= 8 ? 'gut' : 'sehr gut';

/** Gefühle zum Antippen – gut, neutral, schwer. */
export const FEELINGS = [
  'glücklich', 'dankbar', 'zuversichtlich', 'ruhig', 'entspannt', 'motiviert', 'verbunden',
  'okay', 'müde', 'gelangweilt', 'verwirrt',
  'gestresst', 'ängstlich', 'gereizt', 'frustriert', 'traurig', 'überfordert', 'einsam', 'krank', 'erschöpft',
];
