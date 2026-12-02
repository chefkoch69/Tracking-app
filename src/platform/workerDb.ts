/**
 * Online-Speicher der eigenen Cloudflare-Version: dieselbe kleine Schnittstelle wie der
 * claude.ai-Speicher (doc/collection, set/delete, onSnapshot), umgesetzt über die API des
 * Workers (/api/docs). Neue Stände von anderen Geräten werden beim Öffnen, beim Zurückkehren
 * in die App und regelmäßig abgefragt.
 */

import { busy } from './autoUpdate';

/** `rev`: Revision des Dokuments in genau diesem Stand (undefined = Server ohne Revisionen). */
type Snapshot = { exists: boolean; id: string; rev?: number; data(): unknown; metadata: { fromCache: boolean; hasPendingWrites: boolean } };
/** Schreiben mit ausdrücklicher Vorbedingung: die Revision des Stands, auf dem die Änderung beruht. */
export type WriteOpts = { rev?: number };
type QuerySnap = { docs: Snapshot[]; size: number; empty: boolean; metadata: { fromCache: boolean; hasPendingWrites: boolean }; revs?: Record<string, number> };
type ErrorCb = (e: { code?: string }) => void;

/** Sitzung abgelaufen (401). `code` wie bei den anderen Fehlern, damit die App es anzeigen kann. */
class NeedsLogin extends Error {
  code = 'login';
}

/** Adresse der Anmeldung, die danach an dieselbe Stelle der App zurückführt. */
export function loginUrl(): string {
  return `/login?next=${encodeURIComponent(window.location.pathname + window.location.hash)}`;
}

async function api(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) throw new NeedsLogin('login');
  // 409: ein anderes Gerät hat das Dokument inzwischen geändert (T-001)
  if (res.status === 409) throw Object.assign(new Error('conflict'), { code: 'conflict' });
  // 428: Server verlangt eine Revision (ältere App-Version) – Änderungen bleiben lokal
  if (res.status === 428) throw Object.assign(new Error('update_required'), { code: 'update_required' });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: res.status === 413 ? 'quota_exceeded' : 'upstream_error' });
  return res;
}

export function createWorkerDb() {
  const docs = new Map<string, unknown>();
  /** Revision je Dokument, wie zuletzt vom Server gemeldet. null = Server kennt keine Revisionen (ältere Version / lokaler Test). */
  let revs: Map<string, number> | null = null;
  /**
   * Revision für einen Schreibvorgang. Ausdrücklich übergeben (empfohlen: aus dem Snapshot, auf dem
   * die Änderung beruht), sonst die zuletzt bekannte; ohne Revisionen am Server nichts.
   */
  const revQuery = (path: string, opts?: WriteOpts) => (opts?.rev !== undefined ? `&rev=${opts.rev}` : revs ? `&rev=${revs.get(path) ?? 0}` : '');
  const docListeners = new Map<string, Set<{ next: (s: Snapshot) => void; err?: ErrorCb }>>();
  const colListeners = new Map<string, Set<{ next: (q: QuerySnap) => void; err?: ErrorCb }>>();
  let loaded = false;
  let inflight: Promise<void> | null = null;

  const meta = { fromCache: false, hasPendingWrites: false };
  const snap = (path: string): Snapshot => ({
    id: path.split('/').pop()!,
    exists: docs.has(path),
    rev: revs ? revs.get(path) ?? 0 : undefined,
    data: () => (docs.has(path) ? structuredClone(docs.get(path)) : undefined),
    metadata: meta,
  });
  const query = (col: string): QuerySnap => {
    const list = [...docs.keys()].filter((k) => k.startsWith(`${col}/`) && k.split('/').length === 2).sort().map(snap);
    // revs: alle Revisionen dieses Abrufs, auch gelöschte Dokumente (Grabsteine)
    return { docs: list, size: list.length, empty: !list.length, metadata: meta, revs: revs ? Object.fromEntries(revs) : undefined };
  };
  const notify = () => {
    if (!loaded) return;
    docListeners.forEach((set, path) => set.forEach((l) => l.next(snap(path))));
    colListeners.forEach((set, col) => set.forEach((l) => l.next(query(col))));
  };
  const report = (code: string) => {
    docListeners.forEach((set) => set.forEach((l) => l.err?.({ code })));
    colListeners.forEach((set) => set.forEach((l) => l.err?.({ code })));
  };
  /**
   * Sitzung abgelaufen: zur Anmeldung (danach zurück in die App) – aber nie mitten aus einer
   * Eingabe heraus (V-08). Dann erst melden („Bitte neu anmelden“) und umleiten, sobald nicht mehr
   * getippt wird (beim Zurückkehren in die App, beim Verlassen des Felds oder spätestens beim
   * nächsten Prüfen).
   */
  let loginPending = false;
  const toLogin = () => {
    loginPending = false;
    window.location.href = loginUrl();
  };
  const needLogin = () => {
    if (!busy()) return toLogin();
    if (!loginPending) {
      loginPending = true;
      report('login');
    }
  };
  const loginIfIdle = () => {
    if (loginPending && !busy()) toLogin();
  };
  const fail = (e: unknown) => {
    if (e instanceof NeedsLogin) return needLogin();
    report((e as { code?: string })?.code ?? 'unavailable');
  };

  const refresh = () => {
    if (inflight) return inflight;
    inflight = (async () => {
      try {
        const res = await api('GET', '/api/docs');
        const body = (await res.json()) as { docs: Record<string, unknown>; revs?: Record<string, number> | null };
        docs.clear();
        for (const [k, v] of Object.entries(body.docs ?? {})) docs.set(k, v);
        revs = body.revs ? new Map(Object.entries(body.revs)) : null;
        loaded = true;
        notify();
      } catch (e) {
        fail(e);
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  };

  // Neue Stände von anderen Geräten: beim Zurückkehren in die App und jede Minute.
  document.addEventListener('visibilitychange', () => {
    loginIfIdle();
    if (document.visibilityState === 'visible') void refresh();
  });
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void refresh();
  }, 60000);
  // Ausstehende Anmeldung nachholen, sobald die Eingabe fertig ist.
  document.addEventListener('focusout', () => window.setTimeout(loginIfIdle, 0));
  window.setInterval(loginIfIdle, 5000);

  const docRef = (path: string) => ({
    id: path.split('/').pop()!,
    path,
    async get() {
      if (!loaded) await refresh();
      return snap(path);
    },
    /** Schreibt und liefert die neue Revision (undefined ohne Revisionen am Server). */
    async set(data: unknown, opts?: WriteOpts): Promise<number | undefined> {
      let rev: number | undefined;
      try {
        const res = await api('PUT', `/api/doc?path=${encodeURIComponent(path)}${revQuery(path, opts)}`, data);
        const body = (await res.json().catch(() => ({}))) as { rev?: number | null };
        if (typeof body.rev === 'number') rev = body.rev;
      } catch (e) {
        if (e instanceof NeedsLogin) needLogin();
        throw Object.assign(new Error('save failed'), { code: (e as { code?: string })?.code ?? 'unavailable' });
      }
      docs.set(path, structuredClone(data));
      if (revs && rev !== undefined) revs.set(path, rev);
      return rev;
    },
    /** Löscht (auf dem Server bleibt ein Grabstein mit Revision) und liefert die neue Revision. */
    async delete(opts?: WriteOpts): Promise<number | undefined> {
      let rev: number | undefined;
      try {
        const res = await api('DELETE', `/api/doc?path=${encodeURIComponent(path)}${revQuery(path, opts)}`);
        const body = (await res.json().catch(() => ({}))) as { rev?: number | null };
        if (typeof body.rev === 'number') rev = body.rev;
      } catch (e) {
        if (e instanceof NeedsLogin) needLogin();
        throw Object.assign(new Error('delete failed'), { code: (e as { code?: string })?.code ?? 'unavailable' });
      }
      docs.delete(path);
      if (revs && rev !== undefined) revs.set(path, rev);
      return rev;
    },
    onSnapshot(next: (s: Snapshot) => void, err?: ErrorCb) {
      const set = docListeners.get(path) ?? new Set();
      const l = { next, err };
      set.add(l);
      docListeners.set(path, set);
      if (loaded) next(snap(path));
      else void refresh();
      return () => set.delete(l);
    },
  });

  return {
    /** Unterstützt der Server Revisionen (dann sind Konflikte erkennbar)? */
    hasRevisions: () => revs !== null,
    /**
     * Alles frisch vom Server laden – für das Zusammenführen bei Konflikten. Scheitert der Abruf,
     * scheitert auch dieser Aufruf (kein Rückgriff auf einen älteren Zwischenspeicher).
     * Liefert Rohdokumente samt den dazu passenden Revisionen.
     */
    async loadAll(): Promise<{ docs: Record<string, unknown>; revs: Record<string, number> | null }> {
      const res = await api('GET', '/api/docs').catch((e) => {
        if (e instanceof NeedsLogin) needLogin();
        throw e;
      });
      const body = (await res.json()) as { docs: Record<string, unknown>; revs?: Record<string, number> | null };
      docs.clear();
      for (const [k, v] of Object.entries(body.docs ?? {})) docs.set(k, v);
      revs = body.revs ? new Map(Object.entries(body.revs)) : null;
      loaded = true;
      return { docs: structuredClone(body.docs ?? {}), revs: body.revs ?? null };
    },
    doc: docRef,
    collection: (col: string) => ({
      doc: (id: string) => docRef(`${col}/${id}`),
      onSnapshot(next: (q: QuerySnap) => void, err?: ErrorCb) {
        const set = colListeners.get(col) ?? new Set();
        const l = { next, err };
        set.add(l);
        colListeners.set(col, set);
        if (loaded) next(query(col));
        else void refresh();
        return () => set.delete(l);
      },
    }),
  };
}
