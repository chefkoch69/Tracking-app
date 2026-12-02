import { normalize } from '../core/model/storage';
import type { AppData } from '../core/model/types';

/**
 * Lokale Kopie des Tagebuchs im Browser-Speicher (localStorage). Bewusst hinter einer schmalen
 * Schnittstelle, damit der Store davon nichts Genaues wissen muss.
 */
export interface StorageAdapter {
  load(): AppData | null;
  save(data: AppData): void;
}

const KEY = 'byot:data';

export const localStorageAdapter: StorageAdapter = {
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? normalize(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  },
  save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      console.error('Speichern fehlgeschlagen', e);
    }
  },
};
