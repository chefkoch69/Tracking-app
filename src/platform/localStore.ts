import { dayKey } from '../core/model/dates';
import { normalize } from '../core/model/storage';
import type { AppData } from '../core/model/types';

/**
 * Lokale Kopie des Tagebuchs im Browser-Speicher (localStorage). Bewusst hinter einer schmalen
 * Schnittstelle, damit der Store davon nichts Genaues wissen muss.
 */
export interface StorageAdapter {
  load(): AppData | null;
  /** false = nicht gespeichert (z. B. Browser-Speicher voll) */
  save(data: AppData): boolean;
  /** Was beim Laden aufgefallen ist (nur nach load()). */
  loadProblem?(): LoadProblem | null;
}

/**
 * Der gespeicherte Stand ließ sich nicht lesen. `keptAs` = Schlüssel der unveränderten Kopie;
 * null = die Kopie ging nicht (Speicher voll) – dann bleibt das Original stehen und wird nicht überschrieben.
 */
export interface LoadProblem {
  kind: 'unreadable';
  keptAs: string | null;
}

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const DATA_KEY = 'byot:data';
/** Kopien unlesbarer Stände: „byot:data-unreadable-JJJJ-MM-TT“ (bei mehreren am Tag mit -2, -3 …). */
export const UNREADABLE_PREFIX = 'byot:data-unreadable-';
// Gleiche Schlüssel wie in cloudSync.tsx: „noch nicht hochgeladen“ und der letzte gemeinsame Stand.
const DIRTY_KEY = 'byot:dirty';
const BASE_KEY = 'byot:sync-base';

/**
 * Adapter über einen Schlüssel-Wert-Speicher (im Browser: localStorage).
 *
 * Schutz vor Datenverlust (V-01): Lässt sich der gespeicherte Stand nicht lesen, startet die App leer.
 * Dann darf weder der Rohwert überschrieben werden noch der erste Abgleich den leeren Stand als
 * „alles gelöscht“ verstehen. Deshalb: Rohwert zuerst unverändert beiseitelegen, dann „noch nicht
 * hochgeladen“ und den gemeinsamen Stand vergessen – so gilt beim Verbinden der Online-Stand und
 * nichts wird online gelöscht (siehe syncMerge.ts, Abgleich ohne Basis).
 */
export function createLocalAdapter(store: () => KeyValueStore, today: () => string = () => dayKey(new Date())): StorageAdapter {
  let problem: LoadProblem | null = null;
  /** true = Original nicht überschreiben (unlesbar und keine Kopie möglich) */
  let keepOriginal = false;

  const forgetSyncState = (s: KeyValueStore) => {
    for (const k of [DIRTY_KEY, BASE_KEY]) {
      try {
        s.removeItem(k);
      } catch {
        /* nichts weiter zu tun */
      }
    }
  };

  const keepCopy = (s: KeyValueStore, raw: string): string | null => {
    const base = `${UNREADABLE_PREFIX}${today()}`;
    for (let i = 1; i < 50; i++) {
      const key = i === 1 ? base : `${base}-${i}`;
      try {
        const there = s.getItem(key);
        if (there === raw) return key;
        if (there !== null) continue;
        s.setItem(key, raw);
        return key;
      } catch {
        return null;
      }
    }
    return null;
  };

  return {
    load() {
      problem = null;
      keepOriginal = false;
      let s: KeyValueStore;
      let raw: string | null;
      try {
        s = store();
        raw = s.getItem(DATA_KEY);
      } catch {
        return null;
      }
      if (!raw) {
        // Kein lokaler Stand, aber noch ein gemeinsamer Stand? Dann sähe der Abgleich alles als gelöscht an.
        forgetSyncState(s);
        return null;
      }
      try {
        return normalize(JSON.parse(raw));
      } catch {
        const keptAs = keepCopy(s, raw);
        keepOriginal = keptAs === null;
        forgetSyncState(s);
        problem = { kind: 'unreadable', keptAs };
        return null;
      }
    },
    save(data) {
      if (keepOriginal) return false;
      try {
        store().setItem(DATA_KEY, JSON.stringify(data));
        return true;
      } catch {
        return false;
      }
    },
    loadProblem: () => problem,
  };
}

export const localStorageAdapter: StorageAdapter = createLocalAdapter(() => localStorage);

/** Rohtext eines unlesbaren Stands (zum Sichern als Datei); null, wenn nicht vorhanden. */
export function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Aufgehobene unlesbare Stände auf diesem Gerät (Schlüssel und Größe in Zeichen). */
export function listUnreadable(): { key: string; size: number }[] {
  try {
    const out: { key: string; size: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(UNREADABLE_PREFIX)) out.push({ key, size: localStorage.getItem(key)?.length ?? 0 });
    }
    return out.sort((a, b) => a.key.localeCompare(b.key));
  } catch {
    return [];
  }
}

/** Aufgehobenen unlesbaren Stand entfernen (nur Schlüssel mit dem festen Präfix). */
export function removeUnreadable(key: string): void {
  if (!key.startsWith(UNREADABLE_PREFIX)) return;
  try {
    localStorage.removeItem(key);
  } catch {
    /* nichts weiter zu tun */
  }
}

/**
 * Wiederherstellungspunkt: der Stand unmittelbar vor einem Ersetzen (z. B. Sicherung einlesen, V-46).
 * Liegt nur auf diesem Gerät, es gibt immer nur den letzten. Anders als ein Datei-Download lässt sich
 * prüfen, ob er wirklich gespeichert wurde.
 */
export const RESTORE_KEY = 'byot:restore-point';

export interface RestorePoint {
  savedAt: string;
  /** Anlass, z. B. 'import' */
  reason: string;
  data: AppData;
}

const browserStore = (): KeyValueStore => localStorage;

/** Wiederherstellungspunkt schreiben. false = nicht gespeichert (z. B. Speicher voll) – dann ausdrücklich nachfragen. */
export function saveRestorePoint(reason: string, data: AppData, store: () => KeyValueStore = browserStore, now = new Date()): boolean {
  try {
    const point: RestorePoint = { savedAt: now.toISOString(), reason, data };
    const text = JSON.stringify(point);
    const s = store();
    s.setItem(RESTORE_KEY, text);
    return s.getItem(RESTORE_KEY) === text;
  } catch {
    return false;
  }
}

/** Letzten Wiederherstellungspunkt lesen; null, wenn keiner da oder unlesbar. */
export function loadRestorePoint(store: () => KeyValueStore = browserStore): RestorePoint | null {
  try {
    const raw = store().getItem(RESTORE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<RestorePoint>;
    if (typeof p.savedAt !== 'string' || typeof p.reason !== 'string' || !p.data) return null;
    return { savedAt: p.savedAt, reason: p.reason, data: normalize(p.data) };
  } catch {
    return null;
  }
}
