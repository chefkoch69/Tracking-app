import { fromCloud, stableStringify, toCloud, type CloudMeta, type CloudWeek } from './cloudModel';
import type { AppData, Entry } from './types';

/**
 * Zusammenführen bei gleichzeitigen Änderungen auf mehreren Geräten (T-001).
 *
 * Grundidee: Für jeden Eintrag (per ID) und jede Einheit der Metadaten (z. B. ein Tag in
 * `health`, ein Tracker per ID) wird verglichen, wer seit dem letzten gemeinsamen Stand
 * („Basis“) etwas geändert hat. Die Basis wird nur als kurzer Fingerabdruck je Einheit
 * gespeichert, nicht als Kopie der Daten.
 *
 * Regeln:
 *  - Nur eine Seite hat geändert → diese Änderung gilt (auch Löschen).
 *  - Beide haben geändert → eine Fassung wird übernommen (siehe unten), die andere bleibt als
 *    **Konflikt-Eintrag** (`SyncConflict`) mit vollem Inhalt erhalten und wird angezeigt; man kann
 *    jederzeit zur anderen Fassung wechseln.
 *      · gelöscht vs. bearbeitet → die Bearbeitung wird übernommen
 *      · bearbeitet vs. bearbeitet → neueres `updatedAt` wird übernommen, sonst die lokale
 *      · Metadaten-Einheit → die lokale wird übernommen
 *  - Ohne Basis (erster Abgleich nach dem Update mit offline geänderten Daten): Es ist nicht
 *    entscheidbar, ob etwas hier neu oder anderswo gelöscht wurde. Darum gilt der Online-Stand;
 *    jede lokal abweichende Fassung bleibt als Konflikt erhalten und wird erst hochgeladen, wenn
 *    man sie übernimmt (nichts taucht ungefragt wieder auf, nichts geht verloren). Zusätzlich
 *    sichert die App vorher den lokalen Stand (siehe cloudSync).
 */

export interface SyncBase {
  entries: Record<string, string>;
  meta: Record<string, string>;
}

/** Eine nicht eindeutig auflösbare Änderung – die andere Fassung bleibt erhalten. */
export interface SyncConflict {
  id: string;
  /** 'entry' = Tagebuch-Eintrag (key = Eintrags-ID), 'meta' = Einheit der Metadaten (key wie in metaUnits) */
  kind: 'entry' | 'meta';
  key: string;
  /** Warum: beide geändert · gelöscht gegen bearbeitet · ohne gemeinsamen Stand vereinigt */
  reason: 'both-changed' | 'delete-vs-edit' | 'no-base';
  /** Woher die übernommene Fassung stammt */
  kept: 'local' | 'remote';
  /** Die NICHT übernommene Fassung (null = dort gelöscht/nicht vorhanden). Bei 'no-base' die lokale. */
  other: unknown | null;
  at: string;
}

export interface MergeResult {
  merged: AppData;
  conflicts: SyncConflict[];
}

/** Kurzer Fingerabdruck (FNV-1a, 32 Bit + Länge) – reicht, um „geändert/unverändert“ zu erkennen. */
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
const ID_ARRAYS = ['trackers', 'experiments', 'labs', 'bodyFeatures', 'bodyFavorites', 'history', 'docs'] as const;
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

/** Einheiten wieder zu Metadaten zusammensetzen; Reihenfolge der Listen wie im ersten Stand, Neues hinten an. */
function buildMeta(units: Map<string, unknown>, ...order: CloudMeta[]): CloudMeta {
  const out: Record<string, unknown> = { v: 1 };
  for (const k of MAP_KEYS) out[k] = {};
  for (const k of ID_ARRAYS) {
    const ids: string[] = [];
    for (const src of order) {
      const arr = (src as unknown as Record<string, unknown>)[k];
      if (Array.isArray(arr)) for (const item of arr) {
        const id = idOf(k, item);
        if (!ids.includes(id)) ids.push(id);
      }
    }
    for (const [key] of units) if (key.startsWith(`${k}#`) && !ids.includes(key.slice(k.length + 1))) ids.push(key.slice(k.length + 1));
    out[k] = ids.filter((id) => units.has(`${k}#${id}`)).map((id) => units.get(`${k}#${id}`));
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
let seq = 0;
const conflictId = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Lokalen und entfernten Stand zusammenführen (siehe Regeln oben). */
export function mergeData(local: AppData, remote: AppData, base: SyncBase | null, now = new Date()): MergeResult {
  const conflicts: SyncConflict[] = [];
  const at = now.toISOString();
  const note = (kind: SyncConflict['kind'], key: string, reason: SyncConflict['reason'], kept: 'local' | 'remote', other: unknown) =>
    conflicts.push({ id: conflictId(), kind, key, reason, kept, other: other ?? null, at });

  /** Gemeinsame Entscheidung für Einträge und Metadaten-Einheiten. */
  function decide<T>(kind: SyncConflict['kind'], key: string, l: T | undefined, r: T | undefined, b: string | undefined, hasBase: boolean, preferNewer?: (l: T, r: T) => boolean): T | undefined {
    const hl = l === undefined ? undefined : hashOf(l);
    const hr = r === undefined ? undefined : hashOf(r);
    if (hl === hr) return l;
    if (hasBase) {
      if (hl === b) return r;
      if (hr === b) return l;
      // beide geändert
      if (l === undefined) {
        note(kind, key, 'delete-vs-edit', 'remote', null);
        return r;
      }
      if (r === undefined) {
        note(kind, key, 'delete-vs-edit', 'local', null);
        return l;
      }
      const takeRemote = preferNewer ? preferNewer(l, r) : false;
      note(kind, key, 'both-changed', takeRemote ? 'remote' : 'local', takeRemote ? l : r);
      return takeRemote ? r : l;
    }
    // Ohne Basis ist nicht entscheidbar, wer was geändert/gelöscht hat: der Online-Stand gilt, die
    // abweichende lokale Fassung wird NICHT hochgeladen, sondern zur Entscheidung aufgehoben.
    note(kind, key, 'no-base', 'remote', l ?? null);
    return r;
  }

  // --- Einträge, je ID
  const L = new Map(local.entries.map((e) => [e.id, e]));
  const R = new Map(remote.entries.map((e) => [e.id, e]));
  const entries: Entry[] = [];
  for (const id of new Set([...L.keys(), ...R.keys()])) {
    const pick = decide('entry', id, L.get(id), R.get(id), base?.entries[id], !!base, (l, r) => newer(r, l));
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
    const pick = decide('meta', key, lu.get(key), ru.get(key), base?.meta[key], !!base);
    if (pick !== undefined) units.set(key, pick);
  }
  const merged: AppData = { ...fromCloud(buildMeta(units, lm, rm), []), entries };
  return { merged, conflicts };
}

/** Eine Konflikt-Fassung übernehmen: Eintrag bzw. Metadaten-Einheit durch `other` ersetzen (null = entfernen). */
export function applyConflictVersion(data: AppData, c: SyncConflict): AppData {
  if (c.kind === 'entry') {
    const rest = data.entries.filter((e) => e.id !== c.key);
    const entries = c.other ? [...rest, { ...(c.other as Entry), updatedAt: new Date().toISOString() }] : rest;
    return { ...data, entries: entries.sort((a, b) => a.timestamp.localeCompare(b.timestamp)) };
  }
  const meta = toCloud(data).meta;
  const units = metaUnits(meta);
  if (c.other === null) units.delete(c.key);
  else units.set(c.key, c.other);
  return { ...fromCloud(buildMeta(units, meta), []), entries: data.entries };
}

// ---------------------------------------------------------------------------------------------
// Stand am Server: Daten + Rohdokument-Fingerabdrücke + Revisionen (immer aus DEMSELBEN Abruf)

export interface RemoteState {
  data: AppData;
  /** Fingerabdruck je Rohdokument, genau wie gespeichert (z. B. mit doppelten Einträgen) */
  fps: Map<string, string>;
  /** Revision je Dokument (auch gelöschte) aus demselben Abruf; null = Server ohne Revisionen */
  revs: Map<string, number> | null;
  /** Eintrags-IDs je Wochendokument, wie gespeichert – für die sichere Schreib-Reihenfolge */
  ids: Map<string, Set<string>>;
}

const itemIds = (doc: unknown) => new Set(Object.keys(((doc as Partial<CloudWeek>)?.items ?? {}) as object));

export function remoteFromRaw(docs: Record<string, unknown>, revs: Record<string, number> | null): RemoteState {
  const weeks = Object.entries(docs)
    .filter(([k]) => k.startsWith('entries/'))
    .map(([, v]) => v as Partial<CloudWeek>);
  return {
    data: fromCloud(docs['diary/meta'] as Partial<CloudMeta> | undefined, weeks),
    fps: new Map(Object.entries(docs).map(([k, v]) => [k, stableStringify(v)])),
    revs: revs ? new Map(Object.entries(revs)) : null,
    ids: new Map(Object.entries(docs).filter(([k]) => k.startsWith('entries/')).map(([k, v]) => [k, itemIds(v)])),
  };
}

/**
 * Was geschrieben/gelöscht werden muss, damit der Server genau `target` enthält – verglichen mit den
 * Rohdokumenten. Zwei Phasen, damit ein Abbruch an JEDER Stelle keinen Eintrag verliert:
 *  1. Alle Dokumente, die nichts verlieren, in ihrer Endfassung – und Dokumente, aus denen ein
 *     Eintrag nur WEGVERSCHOBEN wird (er steht in `target` in einer anderen Woche), zunächst in einer
 *     Zwischenfassung, die diesen Eintrag noch enthält (auch bei gekreuzten Wochenwechseln).
 *  2. Diese Dokumente in ihrer Endfassung, danach Löschungen ganzer Wochen.
 * Nach einem Abbruch steht ein Eintrag höchstens doppelt (beim Lesen bereinigt), nie nirgends.
 */
export function rawDiff(fps: Map<string, string>, target: AppData, ids: Map<string, Set<string>> = new Map()) {
  const { meta, weeks } = toCloud(target);
  const want = new Map<string, unknown>([['diary/meta', meta], ...[...weeks].map(([k, w]) => [`entries/${k}`, w] as [string, unknown])]);
  const byId = new Map(target.entries.map((e) => [e.id, e]));
  const first: [string, unknown][] = [];
  const second: [string, unknown][] = [];
  for (const [path, body] of want) {
    if (fps.get(path) === stableStringify(body)) continue;
    const before = ids.get(path) ?? new Set<string>();
    const after = itemIds(body);
    const moved = [...before].filter((id) => !after.has(id) && byId.has(id));
    if (!moved.length) {
      first.push([path, body]);
      continue;
    }
    const w = body as CloudWeek;
    const interim: CloudWeek = { ...w, items: { ...w.items, ...Object.fromEntries(moved.map((id) => [id, byId.get(id)!])) } };
    if (fps.get(path) !== stableStringify(interim)) first.push([path, interim]);
    second.push([path, body]);
  }
  // Wochen, die ganz wegfallen: verschobene Einträge stehen nach Phase 1 schon in ihrer neuen Woche
  const remove = [...fps.keys()].filter((p) => p.startsWith('entries/') && !want.has(p));
  return { write: [...first, ...second], remove };
}

/** Schnittstelle zum Speicher mit Revisionen (Cloudflare-Worker). */
export interface RevIO {
  /** Schreibt mit Vorbedingung `rev`; liefert die neue Revision. Wirft `{code:'conflict'}` bei veraltetem Stand. */
  write(path: string, body: unknown, rev: number | undefined): Promise<number | undefined>;
  remove(path: string, rev: number | undefined): Promise<number | undefined>;
  /** Aktuellen Stand frisch laden (wirft bei Fehler). */
  loadRemote(): Promise<RemoteState>;
}

export const isConflict = (e: unknown) => (e as { code?: string })?.code === 'conflict';

/**
 * Lokale Änderungen hochladen. Grundlage ist `remote` – der Serverstand samt Revisionen, auf dem
 * `target` beruht. Bei einem Konflikt: frisch laden, zusammenführen, erneut schreiben (max. `maxRetries`).
 * Wurde ein Teil schon geschrieben (z. B. Wochenwechsel: Zielwoche ja, Quellwoche nein), sieht der
 * nächste Durchgang das an den Rohdokumenten und räumt es auf.
 */
export async function pushWithMerge(
  io: RevIO,
  target: AppData,
  remote: RemoteState,
  base: SyncBase | null,
  maxRetries = 3,
): Promise<{ remote: RemoteState; conflicts: SyncConflict[]; replaced: boolean }> {
  const conflicts: SyncConflict[] = [];
  let replaced = false;
  for (let attempt = 0; ; attempt++) {
    const fps = new Map(remote.fps);
    const revs = remote.revs ? new Map(remote.revs) : null;
    const idsNow = new Map(remote.ids);
    try {
      const { write, remove } = rawDiff(fps, target, idsNow);
      for (const [path, body] of write) {
        const rev = await io.write(path, body, revs ? revs.get(path) ?? 0 : undefined);
        fps.set(path, stableStringify(body));
        if (path.startsWith('entries/')) idsNow.set(path, itemIds(body));
        if (revs && rev !== undefined) revs.set(path, rev);
      }
      for (const path of remove) {
        const rev = await io.remove(path, revs ? revs.get(path) ?? 0 : undefined);
        fps.delete(path);
        idsNow.delete(path);
        if (revs && rev !== undefined) revs.set(path, rev);
      }
      return { remote: { data: target, fps, revs, ids: idsNow }, conflicts, replaced };
    } catch (e) {
      if (!isConflict(e) || attempt >= maxRetries) throw e;
      const fresh = await io.loadRemote();
      const m = mergeData(target, fresh.data, base);
      conflicts.push(...m.conflicts);
      replaced = true;
      target = m.merged;
      remote = fresh;
      base = baseOf(fresh.data);
    }
  }
}
