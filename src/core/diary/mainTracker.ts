import type { Tracker } from '../model/types';

/**
 * Das Haupt-Tagebuch – eine Regel für alle Seiten (Heute, Eintragen, Körper, Ausprobieren,
 * Mehr, Einrichtung), damit nie zwei Seiten in verschiedene Tagebücher schreiben:
 * der Schnell-Check-in („Mein Befinden“), nicht archiviert, bevorzugt kein Beispiel-Tracker.
 */
export function mainTracker(trackers: readonly Tracker[]): Tracker | undefined {
  const quick = trackers.filter((t) => t.quick && !t.archived);
  return quick.find((t) => !t.demo) ?? quick[0];
}
