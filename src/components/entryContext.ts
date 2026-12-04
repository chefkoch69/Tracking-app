import { createContext, createElement, useContext, type ReactNode } from 'react';
import { entryTime, resolveEntryDay } from '../core/diary/entryTime';
import { addDays, dayKey, parseDayKey } from '../core/model/dates';

/**
 * Der einzige Kontext für den Tag, in den gerade eingetragen wird (YYYY-MM-DD).
 * null = heute, live nach dem Tagebuch-Tag (bis 4 Uhr früh zählt noch der Vortag).
 * `clock` (D-032, optional): feste Uhrzeit „HH:MM“ – z. B. ein angetippter Zeitpunkt in der Tagesansicht.
 */
const EntryDayContext = createContext<string | null>(null);
const EntryClockContext = createContext<string | undefined>(undefined);
/** D-039: ausdrücklicher Zeitpunkt des Eintrags (ISO), z. B. „Wann?“ im Formular – nur für Startwerte und „jetzt“. */
const EntryAtContext = createContext<string | undefined>(undefined);
/** D-039: Tagebuch-Tag des Abends, zu dem Nachtfelder (Handy, Wecker) hier gehören – in der Schlaf-Karte der Vortag. */
const NightOfContext = createContext<string | undefined>(undefined);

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
export function EntryDayProvider({ day, clock, at, children }: { day: string | null; clock?: string; at?: string; children: ReactNode }) {
  // Ein innerer Tag ohne eigene Uhrzeit übernimmt die Uhrzeit von außen (z. B. MomentCard im Fenster der Tagesansicht)
  const outerClock = useContext(EntryClockContext);
  const outerAt = useContext(EntryAtContext);
  return createElement(
    EntryDayContext.Provider,
    { value: day },
    createElement(EntryClockContext.Provider, { value: clock ?? outerClock }, createElement(EntryAtContext.Provider, { value: at ?? outerAt }, children)),
  );
}

/**
 * „Schlaf (letzte Nacht)“ für den Tagebuch-Tag `day`: Felder, die die Nacht beschreiben, gehören zum Abend
 * davor (D-039, F1) – dort gibt es kein „jetzt“, solange dieser Abend nicht heute ist.
 */
export function LastNightProvider({ day, children }: { day: string; children: ReactNode }) {
  return createElement(NightOfContext.Provider, { value: dayKey(addDays(parseDayKey(day), -1)) }, children);
}

/** Ausdrücklicher Eintragszeitpunkt (ISO), falls gesetzt. */
export function useEntryAt(): string | undefined {
  return useContext(EntryAtContext);
}

/** Tag des Abends, zu dem Nachtfelder gehören (nur in der Schlaf-Karte gesetzt). */
export function useNightOf(): string | undefined {
  return useContext(NightOfContext);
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
