import { useMemo } from 'react';
import { recentValues } from '../core/fields/presets';
import { diaryDay } from '../core/model/dates';
import type { FieldValue } from '../core/model/types';
import { useStore } from '../state/store';
import { useEntryClock, useEntryDay, useEntryTime } from './entryContext';

/**
 * D-039: Bezug für Startwerte und „jetzt“ in einem Eingabefeld – der Tag, in den eingetragen wird,
 * ob das heute ist (ohne feste Uhrzeit aus der Tagesansicht) und der Zeitpunkt, vor dem eigene
 * Werte zählen. Die Regeln selbst stehen in `core/fields/presets.ts`.
 */
export function useEntryMoment() {
  const day = useEntryDay();
  const clock = useEntryClock();
  const entryAt = useEntryTime();
  const now = new Date();
  // Mit fester Uhrzeit (Tipp in der Tagesansicht) passt „jetzt“ nicht – wie bei der Zeitwahl der Leiste
  const isToday = !clock && day === diaryDay(now);
  return { day, isToday, now, hour: now.getHours(), ref: entryAt() };
}

/** Eigene Werte eines Felds vor `ref`, neueste zuerst (leer, wenn `fieldId` fehlt). */
export function useRecentValues(fieldId: string | undefined, ref: Date): { v: FieldValue; t: Date }[] {
  const { data } = useStore();
  // auf die Minute genau – sonst rechnete jedes Neuzeichnen neu
  const minute = Math.floor(ref.getTime() / 60000);
  return useMemo(() => (fieldId ? recentValues(data.entries, fieldId, new Date(minute * 60000)) : []), [data.entries, fieldId, minute]);
}
