import type { FieldDef, Tracker } from '../model/types';

/**
 * Eine Regel für den Vergleich von Feld- und Auswahl-Namen: ohne Leerzeichen am Rand,
 * ohne Groß/Klein (deutsch). Überall dort, wo Felder über ihren Namen gefunden werden.
 */
export const normLabel = (s: string): string => s.trim().toLocaleLowerCase('de-DE');

/** Gleicher Name nach normLabel. */
export const sameLabel = (a: string, b: string): boolean => normLabel(a) === normLabel(b);

/**
 * Feld eines Trackers über seinen Namen. Standard: nur sichtbare Felder (was man gerade abfragt).
 * `includeHidden` für Rückblicke und Umbauten, die auch ausgeblendete Felder mit alten Werten brauchen.
 */
export function fieldByLabel(t: Pick<Tracker, 'fields'>, label: string, opts: { includeHidden?: boolean } = {}): FieldDef | undefined {
  const k = normLabel(label);
  return t.fields.find((f) => (opts.includeHidden || !f.hidden) && normLabel(f.label) === k);
}
