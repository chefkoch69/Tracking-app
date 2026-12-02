import type { DayNote } from './types';

/** Zählt dieser Wert als „nichts eingetragen“? undefined, null, '', nur Leerzeichen, false, [] und {}. */
function isBlank(v: unknown): boolean {
  if (v === undefined || v === null || v === false) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.keys(v).length === 0;
  return false;
}

/**
 * Ist die Tagesnotiz leer (dann wird der Tag entfernt)? Bewusst ohne feste Feldliste: auch
 * künftige oder unbekannte Felder halten den Tag fest, damit nichts still mitgelöscht wird.
 * Zahlen zählen immer als eingetragen – auch 0.
 */
export function isEmptyDayNote(note: DayNote | undefined): boolean {
  if (!note) return true;
  return Object.values(note).every(isBlank);
}
