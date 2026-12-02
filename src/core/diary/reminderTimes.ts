/**
 * Uhrzeiten der Push-Erinnerungen (Mehr › Erinnerungen).
 * Ohne React und ohne Browser-APIs, damit es sich testen lässt.
 */

/** Name einer Erinnerungszeit nach der Uhrzeit – nicht nach der Stelle in der Liste. */
export function reminderTimeLabel(hhmm: string): string {
  const h = Number(hhmm.split(':')[0]);
  if (!Number.isFinite(h)) return 'Uhrzeit';
  if (h < 4) return 'Nachts';
  if (h < 11) return 'Morgens';
  if (h < 17) return 'Tagsüber';
  return 'Abends';
}

/**
 * Zeit an Stelle `i` setzen (leer = entfernen, `i` hinter dem Ende = hinzufügen).
 * Ergebnis sortiert und ohne doppelte Zeiten.
 */
export function setReminderTime(times: string[], i: number, value: string): string[] {
  const next = i >= times.length ? [...times, value] : times.map((t, j) => (j === i ? value : t));
  return [...new Set(next.filter(Boolean))].sort();
}
