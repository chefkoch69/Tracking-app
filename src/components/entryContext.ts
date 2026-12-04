import { createContext, createElement, useContext, type ReactNode } from 'react';
import { entryTime, resolveEntryDay } from '../core/diary/entryTime';

/**
 * Der einzige Kontext für den Tag, in den gerade eingetragen wird (YYYY-MM-DD).
 * null = heute, live nach dem Tagebuch-Tag (bis 4 Uhr früh zählt noch der Vortag).
 * `clock` (D-032, optional): feste Uhrzeit „HH:MM“ – z. B. ein angetippter Zeitpunkt in der Tagesansicht.
 */
const EntryDayContext = createContext<string | null>(null);
const EntryClockContext = createContext<string | undefined>(undefined);

/**
 * D-034 (optional): Entwurf aus der Tagesansicht mit Beginn und Länge. Das Aktivitäts-Formular übernimmt
 * Beginn und Dauer daraus und meldet Änderungen zurück (der Entwurf im Raster wächst mit) – in beide Richtungen.
 */
export interface EntryDraft {
  /** Beginn „HH:MM“ */
  start: string;
  /** Länge in Minuten; fehlt = ohne Dauer */
  minutes?: number;
  onChange(start: string, minutes: number | undefined): void;
}
const EntryDraftContext = createContext<EntryDraft | undefined>(undefined);

export function EntryDayProvider({ day, clock, draft, children }: { day: string | null; clock?: string; draft?: EntryDraft; children: ReactNode }) {
  // Ein innerer Tag ohne eigene Uhrzeit übernimmt die Uhrzeit von außen (z. B. MomentCard im Fenster der Tagesansicht)
  const outerClock = useContext(EntryClockContext);
  // ein innerer Tag ohne Entwurf hat auch keinen (z. B. eine vorhandene Aktivität im Fenster)
  return createElement(
    EntryDayContext.Provider,
    { value: day },
    createElement(EntryDraftContext.Provider, { value: draft }, createElement(EntryClockContext.Provider, { value: clock ?? outerClock }, children)),
  );
}

/** Entwurf mit Länge aus der Tagesansicht (D-034), sonst undefined. */
export function useEntryDraft(): EntryDraft | undefined {
  return useContext(EntryDraftContext);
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
