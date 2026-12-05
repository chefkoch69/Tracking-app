import type { HealthDay } from '../model/types';
import type { InputPreset } from '../fields/presets';

/**
 * D-039 (5), F3 – Aufwachzeit (`health[Tag].wake`). Sie steht nur da, wenn das Armband sie liefert oder man sie
 * selbst wählt. Aus der Speicherzeit wird nichts mehr geschätzt (ersetzt D-026 im Teil „Aufwachzeit aus der
 * Speicherzeit“). Alte Werte bleiben, wie sie sind.
 */

/**
 * Startwert des Rads „Wann bist du aufgewacht?“: der Wecker vom Vorabend, sonst die letzte eigene Aufwachzeit,
 * sonst 07:00. „jetzt“ nur heute vor 10 Uhr ({@link nowAllowed} mit `now: 'morning'`).
 */
export const WAKE_PRESET: InputPreset = { startFrom: ['alarm', 'recent'], start: '07:00', now: 'morning' };

/** Letzte Aufwachzeit vor dem Tag `day` (Armband oder selbst), neueste zuerst gesucht. */
export function lastWakeBefore(health: Record<string, HealthDay | undefined> | undefined, day: string): string | undefined {
  const days = Object.keys(health ?? {})
    .filter((k) => k < day && !!health?.[k]?.wake)
    .sort();
  const k = days[days.length - 1];
  return k ? health![k]!.wake : undefined;
}

/**
 * ✕ an der Aufwachzeit: die selbst eingetragene Zeit entfernen. Ein Wert vom Armband bleibt (null = nichts zu tun).
 * Das Ergebnis geht an `health/upsert` – `wake: undefined` überschreibt beim Zusammenführen den alten Wert.
 */
export function clearedWake(h: HealthDay | undefined): HealthDay | null {
  if (!h?.wake || h.source === 'health') return null;
  return { ...h, wake: undefined };
}
