import { addDays, dayKey, diaryDay, entryDay, parseDayKey } from '../model/dates';
import type { Entry, FieldDef, FieldValue, Tracker } from '../model/types';
import { isEmptyValue } from '../fields/fieldTypes';
import { fieldByLabel, normLabel } from '../fields/labels';
import { dayCheckins } from './moments';

/**
 * D-039 (6) – „Schlaf (letzte Nacht)“: Was die letzte Nacht beschreibt, gehört zu dem Tag, an dem es passiert ist.
 * - „Handy weggelegt um“ gehört zum **Abend davor** (Abend-Eintrag des Vortags, sonst Tageseintrag des Vortags).
 * - „Wecker gestellt auf“ gehört zu dem **Morgen, an dem er klingelt** – gespeichert dort, wo er zuerst
 *   angegeben wurde (Morgen-Eintrag, sonst Abend-Eintrag des Vortags), gelesen immer über {@link alarmFor}.
 * - alles andere zum Morgen-Eintrag, sonst zum Tageseintrag dieses Tags.
 */

export const ALARM_LABEL = 'Wecker gestellt auf';
/** Gehört zum Abend davor (wird beim Schlafengehen gefragt). */
export const EVENING_NIGHT_LABELS = new Set(['handy weggelegt um']);

const prevDay = (day: string) => dayKey(addDays(parseDayKey(day), -1));

/** Tageseintrag (daily) eines Tags, falls vorhanden. */
export function dailyOf(t: Pick<Tracker, 'id'>, entries: Entry[], day: string): Entry | undefined {
  return entries.find((e) => e.trackerId === t.id && e.daily && entryDay(e.timestamp) === day);
}

/** Wohin ein Wert aus „Schlaf (letzte Nacht)“ von `day` geschrieben wird: in einen Eintrag oder in den Tageseintrag eines Tags. */
export type SleepTarget = { kind: 'entry'; entry: Entry } | { kind: 'daily'; day: string };

const has = (e: Entry | undefined, f: FieldDef) => !!e && !isEmptyValue(e.values[f.id]);

/**
 * Ziel für einen Wert aus „Schlaf (letzte Nacht)“ am Tagebuch-Tag `day` (F5). Rein, ohne Speichern.
 */
export function sleepTarget(t: Tracker, f: FieldDef, day: string, entries: Entry[]): SleepTarget {
  const morning = dayCheckins(t, entries, day).morning;
  const evening = dayCheckins(t, entries, prevDay(day)).evening;
  if (EVENING_NIGHT_LABELS.has(normLabel(f.label))) return evening ? { kind: 'entry', entry: evening } : { kind: 'daily', day: prevDay(day) };
  if (normLabel(f.label) === normLabel(ALARM_LABEL)) {
    if (has(morning, f)) return { kind: 'entry', entry: morning! };
    if (has(evening, f)) return { kind: 'entry', entry: evening! };
  }
  return morning ? { kind: 'entry', entry: morning } : { kind: 'daily', day };
}

/** Wert eines Nachtfelds für „Schlaf (letzte Nacht)“ von `day` – dort, wo {@link sleepTarget} schreibt. */
export function sleepValue(t: Tracker, f: FieldDef, day: string, entries: Entry[]): FieldValue | undefined {
  const target = sleepTarget(t, f, day, entries);
  const own = target.kind === 'entry' ? target.entry.values[f.id] : dailyOf(t, entries, target.day)?.values[f.id];
  if (!isEmptyValue(own)) return own as FieldValue;
  // Frühere Fassungen schrieben „Handy weggelegt“ der letzten Nacht in den Tageseintrag dieses Tags – weiter lesbar
  if (EVENING_NIGHT_LABELS.has(normLabel(f.label))) {
    const legacy = dailyOf(t, entries, day)?.values[f.id];
    if (!isEmptyValue(legacy)) return legacy as FieldValue;
  }
  if (target.kind === 'entry') {
    const daily = dailyOf(t, entries, day)?.values[f.id];
    if (!isEmptyValue(daily)) return daily as FieldValue;
  }
  return undefined;
}

/** Änderung am Speicher: Einträge speichern bzw. entfernen. */
export interface EntryChanges {
  save: Entry[];
  remove: string[];
}

/**
 * Tageseintrag eines Tags ändern (wie `useDaily().set`): leere Werte entfernen, ohne Eintrag und ohne Werte nichts
 * anlegen, ein leerer Tageseintrag ohne Körper/Schub wird entfernt. Neu angelegt heute zur Uhrzeit jetzt, an einem
 * früheren Tag um 12 Uhr (Tageseinträge sind „daily“, die Uhrzeit zählt nicht).
 */
export function patchDaily(
  t: Pick<Tracker, 'id'>,
  entries: Entry[],
  day: string,
  patch: Record<string, FieldValue | undefined>,
  now: Date,
  newId: () => string,
): EntryChanges {
  const entry = dailyOf(t, entries, day);
  const values: Record<string, FieldValue> = { ...(entry?.values ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || isEmptyValue(v)) delete values[k];
    else values[k] = v;
  }
  if (!entry && !Object.keys(values).length) return { save: [], remove: [] };
  if (!Object.keys(values).length && entry && !entry.body?.length && !entry.flare) return { save: [], remove: [entry.id] };
  const ts = day === diaryDay(now) ? now : new Date(parseDayKey(day).getTime() + 12 * 3600e3);
  return { save: [entry ? { ...entry, values } : { id: newId(), trackerId: t.id, timestamp: ts.toISOString(), values, daily: true }], remove: [] };
}

/**
 * Einen Wert in „Schlaf (letzte Nacht)“ von `day` setzen bzw. leeren (F5). Ein alter, widersprechender Wert im
 * Tageseintrag dieses Tags (frühere Fassung) wird dabei entfernt.
 */
export function writeSleepValue(t: Tracker, f: FieldDef, day: string, entries: Entry[], v: FieldValue | undefined, now: Date, newId: () => string): EntryChanges {
  const target = sleepTarget(t, f, day, entries);
  if (target.kind === 'daily') {
    const out = patchDaily(t, entries, target.day, { [f.id]: v }, now, newId);
    if (target.day !== day && dailyOf(t, entries, day)?.values[f.id] !== undefined) {
      const rest = entries.filter((e) => !out.remove.includes(e.id)).map((e) => out.save.find((s) => s.id === e.id) ?? e).concat(out.save.filter((s) => !entries.some((e) => e.id === s.id)));
      const legacy = patchDaily(t, rest, day, { [f.id]: undefined }, now, newId);
      return { save: [...out.save, ...legacy.save], remove: [...out.remove, ...legacy.remove] };
    }
    return out;
  }
  const values = { ...target.entry.values };
  if (v === undefined || v === null || isEmptyValue(v)) delete values[f.id];
  else values[f.id] = v;
  const save: Entry[] = [{ ...target.entry, values }];
  const remove: string[] = [];
  if (dailyOf(t, entries, day)?.values[f.id] !== undefined) {
    const legacy = patchDaily(t, entries, day, { [f.id]: undefined }, now, newId);
    save.push(...legacy.save);
    remove.push(...legacy.remove);
  }
  return { save, remove };
}

/** Wecker für den Morgen von `day` (N2): woher er kommt und der Eintrag, in dem er steht. */
export interface AlarmInfo {
  value: string;
  /** 'morning': im Morgen-Eintrag angegeben · 'evening': am Abend davor · 'daily': im Tageseintrag */
  source: 'morning' | 'evening' | 'daily';
  entry?: Entry;
}

/**
 * Der Wecker, der am Morgen von `day` geklingelt hat (N2, D-039 (6)) – eine Funktion für Morgen-Karte, Schlaf-Karte
 * und Startwert der Aufwachzeit. Reihenfolge: Morgen-Eintrag dieses Tags, Abend-Eintrag des Vortags, Tageseintrag.
 */
export function alarmFor(t: Tracker, day: string, entries: Entry[]): AlarmInfo | undefined {
  const f = fieldByLabel(t, ALARM_LABEL, { includeHidden: true });
  if (!f) return undefined;
  const morning = dayCheckins(t, entries, day).morning;
  const evening = dayCheckins(t, entries, prevDay(day)).evening;
  const str = (e: Entry | undefined) => (e && typeof e.values[f.id] === 'string' && e.values[f.id] ? (e.values[f.id] as string) : undefined);
  if (str(morning)) return { value: str(morning)!, source: 'morning', entry: morning };
  if (str(evening)) return { value: str(evening)!, source: 'evening', entry: evening };
  const daily = dailyOf(t, entries, day);
  if (str(daily)) return { value: str(daily)!, source: 'daily', entry: daily };
  return undefined;
}
