import { useMemo } from 'react';
import { isLiveEntry, recentValues, type InputPreset } from '../core/fields/presets';
import type { FieldValue } from '../core/model/types';
import { useStore } from '../state/store';
import { useEntryAt, useEntryClock, useEntryDay, useEntryTime, useNightOf } from './entryContext';

/**
 * D-039: Bezug für Startwerte und „jetzt“ in einem Eingabefeld – der Tag, in den eingetragen wird,
 * ob gerade für „jetzt“ eingetragen wird (`isToday`, Regeln in `isLiveEntry`) und der Zeitpunkt, vor dem
 * eigene Werte zählen (`ref`: der ausdrückliche Eintragszeitpunkt, sonst wie beim Speichern).
 * Die Regeln selbst stehen in `core/fields/presets.ts`.
 */
export function useEntryMoment(preset?: InputPreset) {
  const day = useEntryDay();
  const clock = useEntryClock();
  const atIso = useEntryAt();
  const nightOf = useNightOf();
  const entryAt = useEntryTime();
  const now = new Date();
  const at = atIso ? new Date(atIso) : undefined;
  const explicit = at && Number.isFinite(at.getTime()) ? at : undefined;
  const isToday = isLiveEntry(preset, { day, now, clock, at: explicit, nightOf });
  return { day, isToday, now, hour: now.getHours(), ref: explicit ?? entryAt() };
}

/** Eigene Werte eines Felds vor `ref`, neueste zuerst (leer, wenn `fieldId` fehlt). */
export function useRecentValues(fieldId: string | undefined, ref: Date): { v: FieldValue; t: Date }[] {
  const { data } = useStore();
  // auf die Minute genau – sonst rechnete jedes Neuzeichnen neu
  const minute = Math.floor(ref.getTime() / 60000);
  return useMemo(() => (fieldId ? recentValues(data.entries, fieldId, new Date(minute * 60000)) : []), [data.entries, fieldId, minute]);
}
