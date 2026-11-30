import { fromCloud, stableStringify, toCloud, cloudDiff, type CloudMeta } from './cloudModel';
import type { AppData, Entry } from './types';

/**
 * Zusammenführen bei gleichzeitigen Änderungen auf mehreren Geräten (T-001).
 *
 * Grundidee: Für jeden Eintrag (per ID) und jede Einheit der Metadaten (z. B. ein Tag in
 * `health`, ein Tracker per ID) wird verglichen, wer seit dem letzten gemeinsamen Stand
 * („Basis“) etwas geändert hat. Die Basis wird nur als kurzer Fingerabdruck je Einheit
 * gespeichert, nicht als Kopie der Daten.
 *
 * Regeln (bewusst einfach und datenschonend):
 *  - Nur eine Seite hat geändert → diese Änderung gilt (auch Löschen).
 *  - Beide haben geändert:
 *      · Eintrag gelöscht vs. bearbeitet → die Bearbeitung bleibt (nichts geht verloren).
 *      · Eintrag auf beiden Seiten bearbeitet → der mit dem neueren `updatedAt` gilt,
 *        ohne Zeitangabe oder bei Gleichstand der lokale.
 *      · Metadaten auf beiden Seiten geändert → lokal gilt; wird als Konflikt gezählt.
 *  - Ohne Basis (z. B. erster Start nach dem Update mit offline geänderten Daten):
 *    vereinigen – was es auf einer Seite gibt, bleibt erhalten; bei Unterschieden gilt
 *    der neuere Eintrag bzw. der lokale Stand. Löschungen anderer Geräte können dann
 *    einmalig zurückkommen, Einträge gehen aber nicht verloren.
 */

export interface SyncBase {
  entries: Record<string, string>;
  meta: Record<string, string>;
}

export interface MergeResult {
  merged: AppData;
  /** Wie oft beide Seiten dieselbe Sache unterschiedlich geändert hatten. */
  conflicts: number;
}

/** Kurzer Fingerabdruck (FNV-1a, 32 Bit) – reicht, um „geändert/unverändert“ zu erkennen. */
export function hashOf(x: unknown): string {
  const s = stableStringify(x);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

const MAP_KEYS = ['health', 'days', 'weather', 'reminders'] as const;
const ID_ARRAYS = ['trackers', 'experiments', 'labs', 'bodyFeatures', 'bodyFavorites'] as const;
const idOf = (key: string, x: unknown): string => {
  const o = x as Record<string, unknown>;
  if (key === 'bodyFavorites') return `${o.region}|${o.feature}`;
  return String(o.id);
};

/** Metadaten in kleine Einheiten zerlegen: je Tag, je Tracker, je Laborwert … */
export function metaUnits(meta: CloudMeta): Map<string, unknown> {
  const out = new Map<string, unknown>();
  const m = meta as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(m)) {
    if (v === undefined) continue;
    if ((MAP_KEYS as readonly string[]).includes(k) && v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [sub, val] of Object.entries(v as Record<string, unknown>)) if (val !== undefined) out.set(`${k}.${sub}`, val);
    } else if ((ID_ARRAYS as readonly string[]).includes(k) && Array.isArray(v)) {
      for (const item of v) out.set(`${k}#${idOf(k, item)}`, item);
    } else {
      out.set(k, v);
    }
  }
  return out;
}

/** Einheiten wieder zu Metadaten zusammensetzen; Reihenfolge der Listen wie lokal, Neues von außen hinten an. */
function buildMeta(units: Map<string, unknown>, local: CloudMeta, remote: CloudMeta): CloudMeta {
  const out: Record<string, unknown> = { v: 1 };
  for (const k of MAP_KEYS) out[k] = {};
  for (const k of ID_ARRAYS) out[k] = [];
  const order = (k: string) => {
    const ids: string[] = [];
    for (const src of [local, remote]) {
      const arr = (src as unknown as Record<string, unknown>)[k];
      if (Array.isArray(arr)) for (const item of arr) {
        const id = idOf(k, item);
        if (!ids.includes(id)) ids.push(id);
      }
    }
    return ids;
  };
  for (const k of ID_ARRAYS) {
    out[k] = order(k).filter((id) => units.has(`${k}#${id}`)).map((id) => units.get(`${k}#${id}`));
  }
  for (const [key, val] of units) {
    const dot = key.indexOf('.');
    const top = dot > 0 ? key.slice(0, dot) : key;
    if ((MAP_KEYS as readonly string[]).includes(top) && dot > 0) (out[top] as Record<string, unknown>)[key.slice(dot + 1)] = val;
    else if (!key.includes('#')) out[key] = val;
  }
  return out as unknown as CloudMeta;
}

/** Fingerabdrücke des gemeinsamen Stands – für die spätere Entscheidung „wer hat geändert“. */
export function baseOf(data: AppData): SyncBase {
  const entries: Record<string, string> = {};
  for (const e of data.entries) entries[e.id] = hashOf(e);
  const meta: Record<string, string> = {};
  for (const [k, v] of metaUnits(toCloud(data).meta)) meta[k] = hashOf(v);
  return { entries, meta };
}

const newer = (a: Entry, b: Entry) => (a.updatedAt ?? '') > (b.updatedAt ?? '');

/** Lokalen und entfernten Stand zusammenführen (siehe Regeln oben). */
export function mergeData(local: AppData, remote: AppData, base: SyncBase | null): MergeResult {
  let conflicts = 0;

  // --- Einträge, je ID
  const L = new Map(local.entries.map((e) => [e.id, e]));
  const R = new Map(remote.entries.map((e) => [e.id, e]));
  const entries: Entry[] = [];
  for (const id of new Set([...L.keys(), ...R.keys()])) {
    const l = L.get(id);
    const r = R.get(id);
    const hl = l ? hashOf(l) : undefined;
    const hr = r ? hashOf(r) : undefined;
    let pick: Entry | undefined;
    if (hl === hr) pick = l;
    else if (base) {
      const b = base.entries[id];
      const lChanged = hl !== b;
      const rChanged = hr !== b;
      if (!lChanged) pick = r;
      else if (!rChanged) pick = l;
      else {
        conflicts++;
        pick = !l ? r : !r ? l : newer(r, l) ? r : l;
      }
    } else {
      if (l && r) conflicts++;
      pick = !l ? r : !r ? l : newer(r, l) ? r : l;
    }
    if (pick) entries.push(pick);
  }
  entries.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  // --- Metadaten, je Einheit
  const lm = toCloud(local).meta;
  const rm = toCloud(remote).meta;
  const lu = metaUnits(lm);
  const ru = metaUnits(rm);
  const units = new Map<string, unknown>();
  for (const key of new Set([...lu.keys(), ...ru.keys()])) {
    const l = lu.get(key);
    const r = ru.get(key);
    const hl = l === undefined ? undefined : hashOf(l);
    const hr = r === undefined ? undefined : hashOf(r);
    let pick: unknown;
    if (hl === hr) pick = l;
    else if (base) {
      const b = base.meta[key];
      if (hl === b) pick = r;
      else if (hr === b) pick = l;
      else {
        conflicts++;
        pick = l !== undefined ? l : r;
      }
    } else {
      if (l !== undefined && r !== undefined) conflicts++;
      pick = l !== undefined ? l : r;
    }
    if (pick !== undefined) units.set(key, pick);
  }
  const meta = buildMeta(units, lm, rm);
  const merged: AppData = { ...fromCloud(meta, []), entries };
  return { merged, conflicts };
}

/** Schnittstelle zum Speicher mit Revisionen (Cloudflare-Worker). */
export interface RevIO {
  write(path: string, body: unknown): Promise<void>;
  remove(path: string): Promise<void>;
  /** Aktuellen Stand neu laden (setzt dabei auch die bekannten Revisionen neu). */
  loadRemote(): Promise<AppData>;
}

export const isConflict = (e: unknown) => (e as { code?: string })?.code === 'conflict';

/**
 * Lokale Änderungen hochladen. Meldet der Speicher einen Konflikt (anderes Gerät war schneller),
 * wird neu geladen, zusammengeführt und erneut geschrieben – höchstens `maxRetries` Mal.
 * Rückgabe: der nun gemeinsame Stand und ob er vom lokalen abweicht (dann in die App übernehmen).
 */
export async function pushWithMerge(
  io: RevIO,
  target: AppData,
  synced: AppData | null,
  base: SyncBase | null,
  maxRetries = 3,
): Promise<{ synced: AppData; conflicts: number; replaced: boolean }> {
  let conflicts = 0;
  let replaced = false;
  for (let attempt = 0; ; attempt++) {
    try {
      const diff = cloudDiff(synced, target);
      if (diff.meta) await io.write('diary/meta', diff.meta);
      for (const w of diff.write) await io.write(`entries/${w.week}`, w);
      for (const k of diff.remove) await io.remove(`entries/${k}`);
      return { synced: target, conflicts, replaced };
    } catch (e) {
      if (!isConflict(e) || attempt >= maxRetries) throw e;
      const remote = await io.loadRemote();
      const m = mergeData(target, remote, base);
      conflicts += m.conflicts;
      replaced = true;
      target = m.merged;
      synced = remote;
      base = baseOf(remote);
    }
  }
}
