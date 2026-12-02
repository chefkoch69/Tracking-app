import { sameData } from '../core/model/cloudModel';
import { baseOf, mergeData, pushWithMerge, rawDiff, type RemoteState, type RevIO, type SyncBase, type SyncConflict } from '../core/model/syncMerge';
import type { AppData } from '../core/model/types';

/**
 * Speicher-Schleife für die eigene Cloudflare-Version (mit Revisionen), unabhängig von React und
 * damit testbar (T-001).
 *
 *  - Es läuft immer nur EIN Speichervorgang; wer währenddessen speichern will, setzt nur „nochmal“.
 *  - Nach einem Konflikt wird der zusammengeführte Stand an die App übergeben (`setLocal`). Bis die
 *    App ihn tatsächlich anzeigt (React rendert verzögert), arbeitet die Schleife mit diesem
 *    zusammengeführten Stand weiter – nie mit dem veralteten lokalen Stand von vorher.
 */
export interface SyncEngineDeps {
  io: RevIO;
  /** aktueller Stand der App */
  getLocal(): AppData;
  /** zusammengeführten Stand in die App übernehmen (darf verzögert sichtbar werden) */
  setLocal(next: AppData): void;
  /** gemeinsamer Stand nach erfolgreichem Schreiben (zum Merken der Basis) */
  onSynced(remote: RemoteState): void;
  onConflicts(list: SyncConflict[]): void;
}

export function createSyncEngine(deps: SyncEngineDeps, initial: RemoteState) {
  let remote = initial;
  let flushing = false;
  let again = false;
  /** zusammengeführter Stand, den die App noch nicht zurückmeldet, und der App-Stand von davor */
  let override: { next: AppData; staleAt: AppData } | null = null;

  const local = (): AppData => {
    const cur = deps.getLocal();
    if (override && cur === override.staleAt) return override.next;
    override = null;
    return cur;
  };
  const hand = (next: AppData) => {
    override = { next, staleAt: deps.getLocal() };
    deps.setLocal(next);
  };

  /** Gibt es Ungespeichertes (gemessen an den Rohdokumenten am Server)? */
  const pendingWork = () => {
    const { write, remove } = rawDiff(remote.fps, local(), remote.ids);
    return write.length > 0 || remove.length > 0;
  };

  async function flush(): Promise<{ conflicts: number } | 'queued'> {
    if (flushing) {
      again = true;
      return 'queued';
    }
    flushing = true;
    let conflicts = 0;
    try {
      do {
        again = false;
        const target = local();
        if (!pendingWork()) break;
        const res = await pushWithMerge(deps.io, target, remote, baseOf(remote.data));
        remote = res.remote;
        deps.onSynced(remote);
        conflicts += res.conflicts.length;
        deps.onConflicts(res.conflicts);
        if (res.replaced) {
          // Was während des Speicherns lokal dazukam, auf den zusammengeführten Stand legen.
          const now = local();
          const m = now === target ? null : mergeData(now, res.remote.data, baseOf(target));
          if (m) {
            conflicts += m.conflicts.length;
            deps.onConflicts(m.conflicts);
          }
          const next = m ? m.merged : res.remote.data;
          if (!sameData(next, now)) hand(next);
          // Lokale Änderungen von währenddessen müssen noch hoch
          if (m) again = true;
        }
      } while (again);
      return { conflicts };
    } finally {
      flushing = false;
    }
  }

  return {
    flush,
    pendingWork,
    get remote() {
      return remote;
    },
    /** Neuer Serverstand von außen (z. B. Abruf, als nichts ausstand) */
    setRemote(r: RemoteState) {
      remote = r;
    },
  };
}

/**
 * Höchstens ein Speicherlauf gleichzeitig (V-06). Wer währenddessen auslöst (z. B. eine neue
 * Änderung, während noch geschrieben wird), bekommt genau EINEN weiteren Lauf direkt danach –
 * nichts bleibt liegen, bis zufällig die nächste Änderung kommt.
 */
export function createSerialRunner(run: () => Promise<void>) {
  let running = false;
  let again = false;
  async function trigger(): Promise<void> {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        await run();
      } while (again);
    } finally {
      running = false;
    }
  }
  return {
    trigger,
    get running() {
      return running;
    },
  };
}

/** Erster automatischer Neuversuch nach einem Fehler, danach doppelt so lang bis höchstens … */
export const RETRY_FIRST_MS = 15_000;
export const RETRY_MAX_MS = 5 * 60_000;

/**
 * Wartezeit bis zum nächsten automatischen Speicherversuch nach `failures` Fehlschlägen in Folge
 * (15 s, 30 s, 60 s … bis 5 min). null = nicht automatisch wiederholen: Bei „App veraltet“
 * (update_required), „Speicher voll“ (quota_exceeded) und abgelaufener Anmeldung (login) ändert ein
 * Neuversuch nichts; dort hilft nur Neuladen, Aufräumen oder Anmelden.
 */
export function retryDelay(failures: number, code?: string): number | null {
  if (code === 'update_required' || code === 'quota_exceeded' || code === 'login') return null;
  return Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** Math.max(0, failures - 1));
}

/**
 * Erster Abgleich mit offline geänderten Daten (T-001): erst zusammenführen, dann – BEVOR der
 * lokale Stand ersetzt wird – Sicherung und abweichende Fassungen dauerhaft speichern. Scheitert
 * das (z. B. Browser-Speicher voll), wird PAUSIERT: der lokale Stand bleibt unverändert, nichts wird
 * ersetzt oder hochgeladen; die App bietet „Als Datei sichern“ und „Erneut versuchen“ an.
 */
export function planOfflineMerge(args: {
  local: AppData;
  remote: AppData;
  base: SyncBase | null;
  existingConflicts: SyncConflict[];
  /** dauerhaft speichern; false/Fehler = nicht gesichert */
  saveBackup(local: AppData): boolean;
  saveConflicts(all: SyncConflict[]): boolean;
}): { ok: true; merged: AppData; conflicts: SyncConflict[] } | { ok: false; reason: 'backup' | 'conflicts' } {
  const m = mergeData(args.local, args.remote, args.base);
  const safe = (f: () => boolean) => {
    try {
      return f();
    } catch {
      return false;
    }
  };
  if (!args.base && !safe(() => args.saveBackup(args.local))) return { ok: false, reason: 'backup' };
  if (m.conflicts.length && !safe(() => args.saveConflicts([...args.existingConflicts, ...m.conflicts]))) return { ok: false, reason: 'conflicts' };
  return { ok: true, merged: m.merged, conflicts: m.conflicts };
}
