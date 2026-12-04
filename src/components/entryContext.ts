import { createContext, createElement, useContext, type ReactNode } from 'react';
import { entryTime, resolveEntryDay } from '../core/diary/entryTime';

/**
 * Der einzige Kontext für den Tag, in den gerade eingetragen wird (YYYY-MM-DD).
 * null = heute, live nach dem Tagebuch-Tag (bis 4 Uhr früh zählt noch der Vortag).
 * `clock` (D-032, optional): feste Uhrzeit „HH:MM“ – z. B. ein angetippter Zeitpunkt in der Tagesansicht.
 */
const EntryDayContext = createContext<string | null>(null);
const EntryClockContext = createContext<string | undefined>(undefined);

export function EntryDayProvider({ day, clock, children }: { day: string | null; clock?: string; children: ReactNode }) {
  // Ein innerer Tag ohne eigene Uhrzeit übernimmt die Uhrzeit von außen (z. B. MomentCard im Fenster der Tagesansicht)
  const outerClock = useContext(EntryClockContext);
  return createElement(EntryDayContext.Provider, { value: day }, createElement(EntryClockContext.Provider, { value: clock ?? outerClock }, children));
}

/** Der Tagebuch-Tag, in den gerade eingetragen wird. */
export function useEntryDay(): string {
  return resolveEntryDay(useContext(EntryDayContext));
}

/** Feste Uhrzeit „HH:MM“, falls gesetzt (dann gibt es kein „Jetzt / vor 15 Min“). */
export function useEntryClock(): string | undefined {
  return useContext(EntryClockContext);
}

/** Zeitpunkt für einen neuen Eintrag – heute jetzt, sonst am gewählten Tag; mit Uhrzeit genau dann. */
export function useEntryTime() {
  const day = useContext(EntryDayContext);
  const clock = useContext(EntryClockContext);
  return (moment?: string, minutesAgo = 0) => entryTime(day, moment, minutesAgo, new Date(), clock);
}
