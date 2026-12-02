import { isEmptyValue } from '../fields/fieldTypes';
import type { Entry, FieldValue } from '../model/types';

/**
 * „zuletzt …“ beim Eintragen: der letzte Wert eines Felds VOR dem Zeitpunkt, für den gerade
 * eingetragen wird (höchstens `windowH` Stunden davor). Beim Nachtragen eines früheren Tages
 * zählen spätere Einträge nicht – sonst stünde dort ein Wert aus der Zukunft.
 * `entries` ist aufsteigend nach Zeit sortiert (wie `entriesOf`).
 */
export function lastValueBefore(entries: Entry[], fieldId: string, ref: Date, windowH = 24): { v: FieldValue; t: Date } | null {
  const end = ref.getTime();
  const limit = end - windowH * 3600 * 1000;
  for (let i = entries.length - 1; i >= 0; i--) {
    const t = new Date(entries[i].timestamp);
    if (t.getTime() >= end) continue;
    if (t.getTime() < limit) break;
    const v = entries[i].values[fieldId];
    if (!isEmptyValue(v)) return { v: v as FieldValue, t };
  }
  return null;
}
