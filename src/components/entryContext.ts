import { createContext, createElement, useContext, type ReactNode } from 'react';
import { entryTime, resolveEntryDay } from '../core/diary/entryTime';

/**
 * Der einzige Kontext für den Tag, in den gerade eingetragen wird (YYYY-MM-DD).
 * null = heute, live nach dem Tagebuch-Tag (bis 4 Uhr früh zählt noch der Vortag).
 */
const EntryDayContext = createContext<string | null>(null);

export function EntryDayProvider({ day, children }: { day: string | null; children: ReactNode }) {
  return createElement(EntryDayContext.Provider, { value: day }, children);
}

/** Der Tagebuch-Tag, in den gerade eingetragen wird. */
export function useEntryDay(): string {
  return resolveEntryDay(useContext(EntryDayContext));
}

/** Zeitpunkt für einen neuen Eintrag – heute jetzt, sonst am gewählten Tag. */
export function useEntryTime() {
  const day = useContext(EntryDayContext);
  return (moment?: string, minutesAgo = 0) => entryTime(day, moment, minutesAgo);
}
