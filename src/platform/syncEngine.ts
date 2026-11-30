import { sameData } from '../core/model/cloudModel';
import { baseOf, mergeData, pushWithMerge, rawDiff, type RemoteState, type RevIO, type SyncConflict } from '../core/model/syncMerge';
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
