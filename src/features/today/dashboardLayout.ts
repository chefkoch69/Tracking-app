/**
 * Startseiten-Layout (Reihenfolge, ausgeblendete Karten, zusätzliche Tracker) – nur auf diesem
 * Gerät gespeichert. Einzige Stelle, die den Speicherschlüssel und das Format kennt.
 */
const STORAGE_KEY = 'byot:dashboard-layout';

export interface Layout {
  order: string[];
  hidden: string[];
  trackers: string[];
}

/** Bereinigt einen gelesenen Wert: nur Texte, keine Dubletten, fehlende Listen leer. */
export function cleanLayout(raw: unknown): Layout {
  const r = raw && typeof raw === 'object' ? (raw as Partial<Record<keyof Layout, unknown>>) : {};
  const ids = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string'))] : []);
  return { order: ids(r.order), hidden: ids(r.hidden), trackers: ids(r.trackers) };
}

export function readLayout(): Layout {
  try {
    return cleanLayout(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return cleanLayout(null);
  }
}

/** Speichert das Layout; false, wenn der Speicher des Browsers es nicht annimmt. */
export function writeLayout(layout: Layout): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanLayout(layout)));
    return true;
  } catch {
    return false;
  }
}
