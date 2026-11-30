import { isEmptyValue, scaleLevels } from '../fields/fieldTypes';
import { entryDay } from '../model/dates';
import type { Entry, FieldDef, FieldValue, Tracker } from '../model/types';

export function entriesForDay(entries: Entry[], trackerId: string, day: string): Entry[] {
  return entries.filter((entry) => entry.trackerId === trackerId && entryDay(entry.timestamp) === day);
}

/** Die höchste dokumentierte Beschwerde bzw. der zuletzt erfasste Wert. */
export function cardValueSource(entries: Entry[], field: FieldDef, highest = false): Entry | undefined {
  let source: Entry | undefined;
  for (const entry of entries) {
    const value = entry.values[field.id];
    if (highest ? typeof value !== 'number' || !Number.isFinite(value) : isEmptyValue(value)) continue;
    if (source) {
      const previous = source.values[field.id];
      if (highest && value !== previous) {
        if (Number(value) < Number(previous)) continue;
      } else if (Date.parse(entry.timestamp) < Date.parse(source.timestamp)) {
        continue;
      }
    }
    source = entry;
  }
  return source;
}

/** Explizite Null nur für unbeantwortete, unbedingte Beschwerdeskalen mit Nullstufe. */
export function noSymptomsPatch(fields: FieldDef[], entries: Entry[]): Record<string, FieldValue> {
  return Object.fromEntries(fields
    .filter((field) => !field.hidden && !field.showIf && scaleLevels(field.config).some((level) => level.value === 0) && !cardValueSource(entries, field, true))
    .map((field) => [field.id, 0]));
}

export function patchCardEntry(
  entries: Entry[],
  target: Entry,
  patch: Record<string, FieldValue | undefined>,
  existingId?: string,
): Entry[] {
  const candidates = entriesForDay(entries, target.trackerId, entryDay(target.timestamp));
  const entry = existingId ? candidates.find((item) => item.id === existingId) : candidates.find((item) => item.daily);
  if (existingId && !entry) return entries;

  const values = { ...entry?.values };
  for (const [id, value] of Object.entries(patch)) {
    if (value === undefined || isEmptyValue(value)) delete values[id];
    else values[id] = value;
  }
  if (!Object.keys(values).length && !entry?.body?.length && !entry?.flare) {
    return entry ? entries.filter((item) => item.id !== entry.id) : entries;
  }
  return entry
    ? entries.map((item) => item.id === entry.id ? { ...item, values } : item)
    : [...entries, { ...target, values }];
}

const DAY_SLEEP_FIELDS = new Set([
  'Schlafqualität', 'Nasenpflaster', 'Nachts aufgewacht', 'Nachts aufs Klo',
  'Wecker gestellt auf', 'Gleich aufgestanden?', 'Handy weggelegt um',
]);

/** Bereits auf der Karte erfasste Schlafwerte beim Check-in am selben Ort aktualisieren. */
export function reuseCardSleepValues(entries: Entry[], entry: Entry, tracker?: Tracker) {
  if (entry.daily || !tracker?.quick) return { entries, entry };
  const eventField = tracker.fields.find((field) => field.label === 'Was ist passiert?');
  const events = eventField && entry.values[eventField.id];
  if (!Array.isArray(events) || !events.some((event) => event === 'aufgestanden' || event === 'schlafen gegangen')) return { entries, entry };
  const days = entriesForDay(entries, tracker.id, entryDay(entry.timestamp));
  const previous = days.find((item) => item.id === entry.id);
  const values = { ...entry.values };
  let changed = false;
  for (const field of tracker.fields) {
    const value = values[field.id];
    if (!DAY_SLEEP_FIELDS.has(field.label) || isEmptyValue(value) || !isEmptyValue(previous?.values[field.id])) continue;
    const source = cardValueSource(days, field);
    if (!source?.daily) continue;
    entries = patchCardEntry(entries, source, { [field.id]: value }, source.id);
    delete values[field.id];
    changed = true;
  }
  return { entries, entry: changed ? { ...entry, values } : entry };
}
