import { isEmptyValue } from '../fields/fieldTypes';
import type { Entry, FieldDef, FieldValue } from '../model/types';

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

/**
 * Einen Schnell-Eintrag (Kacheln) ändern: Was die Kacheln nicht zeigen, bleibt unverändert.
 * Abgewählte Beschwerden fallen samt ihren Details weg, gewählte bekommen die neuen Werte.
 * Eine Beschwerde mit 0 („keine“), die nicht angetippt wurde, bleibt 0.
 */
export function mergeQuickValues(
  base: Record<string, FieldValue>,
  symptoms: { id: string; detailIds: string[] }[],
  next: Record<string, FieldValue>,
): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = { ...base };
  for (const s of symptoms) {
    const had = typeof base[s.id] === 'number' && (base[s.id] as number) > 0;
    if (!had && !(s.id in next)) continue;
    delete out[s.id];
    for (const d of s.detailIds) delete out[d];
  }
  return { ...out, ...next };
}

/** Gruppe, in die „＋ Andere Beschwerde“ selbst angelegte Beschwerden legt. */
export const OWN_SYMPTOM_GROUP = 'Weitere Beschwerden';

/**
 * Welche weiteren Beschwerden (außer den festen Kacheln) als Kachel bleiben:
 * selbst angelegte und solche, die in den letzten `days` Tagen eingetragen wurden.
 */
export function extraSymptomTiles(more: FieldDef[], entries: Entry[], ref: Date, days = 14): FieldDef[] {
  const since = ref.getTime() - days * 86400000;
  const used = new Set<string>();
  for (const e of entries) {
    if (new Date(e.timestamp).getTime() < since) continue;
    for (const f of more) {
      const v = e.values[f.id];
      if (typeof v === 'number' && v > 0) used.add(f.id);
    }
  }
  return more.filter((f) => f.group === OWN_SYMPTOM_GROUP || used.has(f.id));
}
