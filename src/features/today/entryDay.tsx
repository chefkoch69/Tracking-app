import { createContext, useContext, type ReactNode } from 'react';
import { entryTime } from '../../core/diary/entryTime';
import { diaryDay } from '../../core/model/dates';

/** Für welchen Tag „Eintragen mit Uhrzeit“ gerade schreibt (null = heute, live). */
const EntryDayContext = createContext<string | null>(null);

export function EntryDayProvider({ day, children }: { day: string | null; children: ReactNode }) {
  return <EntryDayContext.Provider value={day}>{children}</EntryDayContext.Provider>;
}

/** Der Tagebuch-Tag, in den gerade eingetragen wird. */
export function useEntryDay(): string {
  return useContext(EntryDayContext) ?? diaryDay(new Date());
}

/** Zeitpunkt für einen neuen Eintrag – heute jetzt, sonst am gewählten Tag. */
export function useEntryTime() {
  const day = useContext(EntryDayContext);
  return (moment?: string, minutesAgo = 0) => entryTime(day, moment, minutesAgo);
}
