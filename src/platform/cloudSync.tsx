import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { cloudDiff, sameData, type CloudWeek } from '../core/model/cloudModel';
import type { AppData } from '../core/model/types';
import { exportJson } from '../core/model/storage';
import { saveFile } from './save';
import { useStore } from '../state/store';
import { IS_WORKER } from '../app/env';
import { createWorkerDb, loginUrl } from './workerDb';
import { createSerialRunner, createSyncEngine, planOfflineMerge, retryDelay } from './syncEngine';
import { applyConflictVersion, baseOf, remoteFromRaw, type RemoteState, type SyncBase, type SyncConflict } from '../core/model/syncMerge';

/** Online-Speicher gibt es nur in der eigenen Cloudflare-Version. */
const hasRemote = () => IS_WORKER;

/**
 * Abgleich mit dem Online-Speicher der eigenen Cloudflare-Version (Worker-Datenbank).
 *
 * - Nur verfügbar in der Cloudflare-Version (nach der Anmeldung); sonst bleibt alles lokal. Früher auch:
 *   Eigentümer ist; sonst bleibt alles lokal (Status "local").
 * - Erstes Öffnen mit leerer Cloud: der lokale Stand wird hochgeladen.
 * - Danach ist die Cloud maßgeblich; lokale Änderungen, die noch nicht
 *   hochgeladen waren ("dirty"), gehen beim Verbinden zuerst hinauf.
 * - Geschrieben wird gebündelt (kurz nach der letzten Änderung), nacheinander
 *   und nur für Dokumente, die sich tatsächlich geändert haben.
 */

export type SyncStatus = 'local' | 'connecting' | 'synced' | 'saving' | 'offline' | 'error';

interface SyncState {
  status: SyncStatus;
  message?: string;
  lastSaved?: Date;
  /** Sitzung abgelaufen – „Neu anmelden“ anbieten (V-08). */
  needsLogin?: boolean;
}

const LOGIN_MESSAGE = 'Anmeldung abgelaufen – bitte neu anmelden. Deine Änderungen bleiben auf diesem Gerät und werden danach hochgeladen.';

/** Wiederherstellungspunkt (ohne Daten): wann und wovor er angelegt wurde. */
export type RestorePointInfo = { savedAt: string; reason: string };

interface SyncCtx extends SyncState {
  conflicts: SyncConflict[];
  /** Die andere Fassung übernehmen (und den Konflikt als erledigt markieren). */
  takeOther(id: string): void;
  /** Übernommene Fassung behalten, Konflikt schließen. */
  dismiss(id: string): void;
  /** Abgleich angehalten, weil die lokale Sicherung nicht gespeichert werden konnte */
  paused: boolean;
  /** lokalen Stand + Konflikte (+ Wiederherstellungspunkt) als Datei sichern */
  exportBackup(): void;
  /** vorhandener Wiederherstellungspunkt auf diesem Gerät (V-07) */
  restorePoint: RestorePointInfo | null;
  /** Wiederherstellungspunkt als einlesbare Sicherungsdatei speichern */
  downloadRestorePoint(): void;
}

const Ctx = createContext<SyncCtx>({
  status: 'local',
  conflicts: [],
  takeOther: () => {},
  dismiss: () => {},
  paused: false,
  exportBackup: () => {},
  restorePoint: null,
  downloadRestorePoint: () => {},
});
export const useSyncStatus = () => useContext(Ctx);

const DIRTY_KEY = 'byot:dirty';
const setDirty = (v: boolean) => {
  try {
    if (v) localStorage.setItem(DIRTY_KEY, '1');
    else localStorage.removeItem(DIRTY_KEY);
  } catch {
    /* ohne Browser-Speicher geht es auch */
  }
};
const isDirty = () => {
  try {
    return localStorage.getItem(DIRTY_KEY) === '1';
  } catch {
    return false;
  }
};

// Fingerabdrücke des letzten gemeinsamen Stands – damit nach einem Neuladen (z. B. offline
// geändert, dann App geschlossen) noch erkennbar ist, wer seitdem was geändert hat (T-001).
const BASE_KEY = 'byot:sync-base';
const loadBase = (): SyncBase | null => {
  try {
    const raw = localStorage.getItem(BASE_KEY);
    return raw ? (JSON.parse(raw) as SyncBase) : null;
  } catch {
    return null;
  }
};
const saveBase = (d: AppData | null) => {
  try {
    if (d) localStorage.setItem(BASE_KEY, JSON.stringify(baseOf(d)));
    else localStorage.removeItem(BASE_KEY);
  } catch {
    /* ohne Browser-Speicher geht es auch */
  }
};

// Konflikte: die NICHT übernommene Fassung bleibt hier erhalten, bis man sie prüft (nur auf diesem Gerät).
const CONFLICTS_KEY = 'byot:sync-conflicts';
const loadConflicts = (): SyncConflict[] => {
  try {
    return JSON.parse(localStorage.getItem(CONFLICTS_KEY) ?? '[]') as SyncConflict[];
  } catch {
    return [];
  }
};
/** Alle offenen Konflikte dauerhaft speichern – ohne Obergrenze (nichts wird still verworfen). false = Speichern gescheitert. */
const saveConflicts = (list: SyncConflict[]): boolean => {
  try {
    if (list.length) localStorage.setItem(CONFLICTS_KEY, JSON.stringify(list));
    else localStorage.removeItem(CONFLICTS_KEY);
    return true;
  } catch {
    return false;
  }
};
// Wiederherstellungspunkt (V-07): der lokale Stand, bevor er ersetzt wurde – z. B. vor einem Abgleich
// ohne gemeinsamen Stand (Übergang/offline). Nur der letzte Punkt wird aufgehoben (Platz im Browser).
export const BACKUP_KEY = 'byot:backup-before-merge';
const RESTORE_EVENT = 'byot:restore-point';
type RestorePoint = RestorePointInfo & { data: AppData };

/**
 * Wiederherstellungspunkt speichern (ersetzt den vorigen). false = gescheitert (z. B. Browser-Speicher
 * voll) – der Aufrufer muss das melden bzw. anhalten. Wiederverwendbar, z. B. vor dem Einlesen einer Sicherung.
 */
export function saveRestorePoint(reason: string, data: AppData): boolean {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), reason, data }));
  } catch {
    return false;
  }
  try {
    window.dispatchEvent(new Event(RESTORE_EVENT));
  } catch {
    /* ohne Fenster (Test) */
  }
  return true;
}

/** Gespeicherten Wiederherstellungspunkt lesen (auch ältere Fassung ohne `reason`). */
export function loadRestorePoint(): RestorePoint | null {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<RestorePoint>) : null;
    if (!p || typeof p.savedAt !== 'string' || !p.data || typeof p.data !== 'object') return null;
    return { savedAt: p.savedAt, reason: typeof p.reason === 'string' ? p.reason : 'merge', data: p.data };
  } catch {
    return null;
  }
}
const restoreInfo = (p: RestorePoint | null): RestorePointInfo | null => (p ? { savedAt: p.savedAt, reason: p.reason } : null);

/** Sicherung vor einem Abgleich ohne gemeinsamen Stand. false = gescheitert → Abgleich wird pausiert (planOfflineMerge). */
const saveBackup = (d: AppData): boolean => saveRestorePoint('merge', d);

/** Lokalen Stand + offene Konflikte (+ Wiederherstellungspunkt) als Datei sichern (Ausweg, wenn der Browser-Speicher voll ist). */
const downloadBackup = (d: AppData, conflicts: SyncConflict[]) => {
  const restorePoint = loadRestorePoint();
  void saveFile(
    `mein-befinden-sicherung-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ savedAt: new Date().toISOString(), data: d, conflicts, ...(restorePoint ? { restorePoint } : {}) }, null, 1),
    'application/json',
  );
};

/** Wiederherstellungspunkt als normale Sicherungsdatei – lässt sich unter „Sicherung einlesen“ zurückholen. */
const downloadRestorePoint = () => {
  const p = loadRestorePoint();
  if (p) void saveFile(`mein-befinden-wiederherstellungspunkt-${p.savedAt.slice(0, 10)}.json`, exportJson(p.data), 'application/json');
};

/** Server-Stand aus den Snapshots (Daten und Revisionen stammen aus demselben Abruf). */
type Snap = { exists: boolean; id?: string; rev?: number; data(): unknown };
function remoteFromSnaps(meta: Snap, weeks: Snap[], allRevs?: Record<string, number>): RemoteState {
  const docs: Record<string, unknown> = {};
  if (meta.exists) docs['diary/meta'] = meta.data();
  for (const w of weeks) {
    const d = w.data() as Partial<CloudWeek>;
    docs[`entries/${w.id ?? d?.week}`] = d;
  }
  const withRev = meta.rev !== undefined;
  const revs: Record<string, number> = {};
  if (withRev) {
    revs['diary/meta'] = meta.rev!;
    for (const w of weeks) revs[`entries/${w.id ?? (w.data() as Partial<CloudWeek>)?.week}`] = w.rev ?? 0;
  }
  // Revisionen gelöschter Wochen (Grabsteine) mitnehmen, damit ein Neuanlegen gleich passt
  return remoteFromRaw(docs, withRev ? { ...(allRevs ?? {}), ...revs } : null);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

export function CloudSyncProvider({ children }: { children: ReactNode }) {
  const { data, dispatch } = useStore();
  const [state, setState] = useState<SyncState>({ status: hasRemote() ? 'connecting' : 'local' });
  const db = useRef<Db | null>(null);
  /** Zuletzt mit der Cloud übereinstimmender Zustand. */
  const synced = useRef<AppData | null>(null);
  /** Derselbe Stand als Server-Abbild: Rohdokumente + Revisionen (nur eigene Cloudflare-Version). */
  const syncedRemote = useRef<RemoteState | null>(null);
  /** Speicher-Schleife für die Cloudflare-Version mit Revisionen (siehe syncEngine.ts) */
  const engine = useRef<ReturnType<typeof createSyncEngine> | null>(null);
  /** Gemeinsamen Stand merken (im Speicher und als Fingerabdruck im Browser). */
  const setSynced = (d: AppData | null, remote: RemoteState | null = null) => {
    synced.current = d;
    syncedRemote.current = remote;
    if (remote) engine.current?.setRemote(remote);
    saveBase(d);
  };
  const [conflicts, setConflicts] = useState<SyncConflict[]>(() => loadConflicts());
  const conflictsRef = useRef(conflicts);
  conflictsRef.current = conflicts;
  /** Abgleich angehalten (Sicherung gescheitert) – nichts ersetzen, nichts hochladen. */
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const addConflicts = (list: SyncConflict[]) => {
    if (!list.length) return;
    const next = [...conflictsRef.current, ...list];
    conflictsRef.current = next;
    setConflicts(next);
    if (!saveConflicts(next))
      setState({ status: 'error', message: 'Abweichende Fassungen konnten auf diesem Gerät nicht dauerhaft gespeichert werden (Speicher voll?). Bitte unter Mehr → Daten & Sicherung als Datei sichern.' });
  };
  const dismiss = (id: string) => {
    const next = conflictsRef.current.filter((c) => c.id !== id);
    conflictsRef.current = next;
    setConflicts(next);
    saveConflicts(next);
  };
  const takeOther = (id: string) => {
    const c = conflicts.find((x) => x.id === id);
    if (!c) return;
    dispatch({ type: 'data/replace', data: applyConflictVersion(latest.current, c) });
    dismiss(id);
  };
  /** Stand beim Start – Änderungen davor gelten als „noch nicht hochgeladen“. */
  const initial = useRef(data);
  const ready = useRef(false);
  const latest = useRef(data);
  latest.current = data;
  const timer = useRef<number | undefined>(undefined);
  /** Eine Speicherung ist geplant, aber noch nicht gestartet. */
  const pending = useRef(false);
  /** Genau ein Wiederholungs-Timer (V-06) und die Zahl der Fehlschläge in Folge (für die Wartezeit). */
  const retryTimer = useRef<number | undefined>(undefined);
  const failures = useRef(0);
  const clearRetry = () => {
    window.clearTimeout(retryTimer.current);
    retryTimer.current = undefined;
  };

  /** Ein Speicherlauf. Läuft nie doppelt (runner); was währenddessen dazukommt, folgt direkt danach. */
  const flushOnce = async () => {
    if (!db.current || !ready.current || pausedRef.current) return;
    try {
      let conflictCount = 0;
      if (engine.current) {
        // Eigene Cloudflare-Version mit Revisionen: Schleife mit Konflikt-Zusammenführung (syncEngine).
        if (engine.current.pendingWork()) setState((s) => ({ ...s, status: 'saving' }));
        const res = await engine.current.flush();
        if (res !== 'queued') conflictCount = res.conflicts;
        setDirty(engine.current.pendingWork());
      } else {
        const target = latest.current;
        const diff = cloudDiff(synced.current, target);
        if (diff.meta || diff.write.length || diff.remove.length) {
          setState((s) => ({ ...s, status: 'saving' }));
          if (diff.meta) await db.current.doc('diary/meta').set(diff.meta as unknown as Record<string, unknown>);
          for (const w of diff.write) await db.current.collection('entries').doc(w.week).set(w as unknown as Record<string, unknown>);
          for (const k of diff.remove) await db.current.collection('entries').doc(k).delete();
          setSynced(target);
        }
        setDirty(!sameData(synced.current!, latest.current));
      }
      failures.current = 0;
      clearRetry();
      setState({
        status: 'synced',
        lastSaved: new Date(),
        ...(conflictCount
          ? { message: `Auf einem anderen Gerät wurde gleichzeitig etwas geändert – zusammengeführt. ${conflictCount} Stelle(n) zum Prüfen unter Mehr → Daten & Sicherung.` }
          : {}),
      });
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setState({
        status: code === 'unavailable' ? 'offline' : 'error',
        ...(code === 'login' ? { needsLogin: true } : {}),
        message:
          code === 'login'
            ? LOGIN_MESSAGE
            : code === 'update_required'
            ? 'Die App wurde aktualisiert – bitte einmal neu laden. Deine Änderungen bleiben auf diesem Gerät und werden danach zusammengeführt.'
            : code === 'quota_exceeded'
            ? 'Der Online-Speicher ist voll. Sichere alte Einträge als Datei und lösche sie dann.'
            : code === 'unavailable'
              ? 'Gerade keine Verbindung – Änderungen bleiben auf diesem Gerät und werden später hochgeladen.'
              : 'Online speichern hat nicht geklappt. Deine Daten bleiben auf diesem Gerät.',
      });
      // Später erneut versuchen – immer nur EIN Timer, mit wachsender Pause; bei „App veraltet“
      // oder „Speicher voll“ nicht automatisch (ändert nichts).
      failures.current += 1;
      clearRetry();
      const delay = retryDelay(failures.current, code);
      if (delay !== null)
        retryTimer.current = window.setTimeout(() => {
          retryTimer.current = undefined;
          void flush();
        }, delay);
    }
  };
  const flushOnceRef = useRef(flushOnce);
  flushOnceRef.current = flushOnce;
  const runner = useRef<ReturnType<typeof createSerialRunner> | null>(null);
  runner.current ??= createSerialRunner(() => flushOnceRef.current());
  /** Läuft gerade ein Speichervorgang? */
  const isFlushing = () => runner.current!.running;
  const flush = () => runner.current!.trigger();

  // Verbinden und abonnieren – genau einmal.
  useEffect(() => {
    if (!hasRemote()) return;
    let cancelled = false;
    const unsubs: (() => void)[] = [];
    let metaSnap: (Snap & { metadata: { fromCache: boolean; hasPendingWrites: boolean } }) | null = null;
    let weekSnap: { docs: Snap[]; revs?: Record<string, number>; metadata: { fromCache: boolean; hasPendingWrites: boolean } } | null = null;
    let metaFinal = false;
    let weeksFinal = false;
    const loadTimer = window.setTimeout(() => {
      if (!ready.current && !cancelled) setState({ status: 'offline', message: 'Online-Speicher noch nicht erreichbar – du kannst ganz normal weiter eintragen.' });
    }, 10000);

    // Meta und Wochen kommen als getrennte Meldungen: kurz sammeln, dann gemeinsam auswerten,
    // damit nie ein halb aktualisierter Stand übernommen wird.
    let applyTimer: number | undefined;
    const scheduleApply = () => {
      window.clearTimeout(applyTimer);
      applyTimer = window.setTimeout(apply, ready.current ? 600 : 150);
    };
    const apply = () => {
      if (cancelled || !metaSnap || !weekSnap || !metaFinal || !weeksFinal) return;
      if (metaSnap.metadata.hasPendingWrites || weekSnap.metadata.hasPendingWrites) return;
      const remoteState = remoteFromSnaps(metaSnap, weekSnap.docs, weekSnap.revs);
      const remote = remoteState.data;
      if (!engine.current && remoteState.revs && db.current?.hasRevisions?.()) {
        const store = db.current;
        engine.current = createSyncEngine(
          {
            io: {
              write: (path, body, rev) => store.doc(path).set(body as Record<string, unknown>, { rev }),
              remove: (path, rev) => store.doc(path).delete({ rev }),
              loadRemote: async () => {
                const raw = await store.loadAll();
                return remoteFromRaw(raw.docs, raw.revs);
              },
            },
            getLocal: () => latest.current,
            setLocal: (next) => dispatch({ type: 'data/replace', data: next }),
            onSynced: (r) => setSynced(r.data, r),
            onConflicts: addConflicts,
          },
          remoteState,
        );
      }
      if (!ready.current) {
        ready.current = true;
        window.clearTimeout(loadTimer);
        const cloudEmpty = !metaSnap.exists && weekSnap.docs.length === 0;
        if (cloudEmpty) {
          // Erstes Mal: lokalen Stand hochladen.
          setSynced(null);
          void flush();
        } else if (isDirty()) {
          // Offline Geändertes: erst mit dem Online-Stand zusammenführen, dann hochladen –
          // sonst würde der lokale Stand ganze Wochen auf dem Server überschreiben (T-001).
          // Ohne gemeinsamen Stand gilt der Online-Stand; lokale Abweichungen werden vorher als
          // Sicherung und als „Stellen zum Prüfen“ dauerhaft gespeichert. Klappt das nicht: pausieren.
          const plan = planOfflineMerge({
            local: latest.current,
            remote,
            base: loadBase(),
            existingConflicts: conflictsRef.current,
            saveBackup,
            saveConflicts,
          });
          if (!plan.ok) {
            pausedRef.current = true;
            setPaused(true);
            setState({
              status: 'error',
              message:
                'Abgleich angehalten: Die Sicherung deines lokalen Stands konnte auf diesem Gerät nicht gespeichert werden (Speicher voll?). Dein lokaler Stand bleibt unverändert. Bitte unter Mehr → Daten & Sicherung als Datei sichern und erneut versuchen.',
            });
            return;
          }
          const m = plan;
          conflictsRef.current = [...conflictsRef.current, ...m.conflicts];
          setConflicts(conflictsRef.current);
          setSynced(remote, remoteState);
          if (!sameData(m.merged, latest.current)) dispatch({ type: 'data/replace', data: m.merged });
          else void flush();
        } else {
          setSynced(remote, remoteState);
          if (!sameData(remote, latest.current)) dispatch({ type: 'data/replace', data: remote });
          setState({ status: 'synced' });
        }
        return;
      }
      // Änderungen von einem anderen Gerät übernehmen (nie zurückschreiben).
      // Solange eigene Änderungen ausstehen, gewinnt der lokale Stand.
      if (isFlushing() || pending.current || isDirty() || pausedRef.current) return;
      if (synced.current && sameData(remote, synced.current)) {
        syncedRemote.current = remoteState;
        return;
      }
      setSynced(remote, remoteState);
      if (!sameData(remote, latest.current)) dispatch({ type: 'data/replace', data: remote });
    };

    // Wieder online: ausstehende Änderungen gleich hochladen statt auf den Timer zu warten.
    const onOnline = () => {
      clearRetry();
      void flush();
    };
    window.addEventListener('online', onOnline);

    (async () => {
      // Eigene Cloudflare-Version: angemeldet ist, wer das Passwort kennt – kein Besitzer-Check nötig.
      const store = IS_WORKER ? createWorkerDb() : null;
      if (cancelled) return;
      if (!store) {
        window.clearTimeout(loadTimer);
        setState({ status: 'local', message: 'Online-Speicher hier nicht verfügbar – deine Daten bleiben auf diesem Gerät.' });
        return;
      }
      db.current = store;
      const onError = (e: { code?: string }) => {
        window.clearTimeout(loadTimer);
        if (e?.code === 'login') return setState({ status: 'error', needsLogin: true, message: LOGIN_MESSAGE });
        setState({ status: e?.code === 'revoked' ? 'local' : 'offline', message: 'Verbindung zum Online-Speicher unterbrochen – deine Daten bleiben auf diesem Gerät.' });
      };
      unsubs.push(
        store.doc('diary/meta').onSnapshot((s: typeof metaSnap) => {
          metaSnap = s;
          if (s && !s.metadata.fromCache) metaFinal = true;
          scheduleApply();
        }, onError),
      );
      unsubs.push(
        store.collection('entries').onSnapshot((q: typeof weekSnap) => {
          weekSnap = q;
          if (q && !q.metadata.fromCache) weeksFinal = true;
          scheduleApply();
        }, onError),
      );
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimer);
      window.clearTimeout(applyTimer);
      window.clearTimeout(timer.current);
      clearRetry();
      window.removeEventListener('online', onOnline);
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lokale Änderungen gebündelt hochladen.
  useEffect(() => {
    if (!db.current || !ready.current) {
      // Noch nicht verbunden: Änderungen trotzdem als „ausstehend“ merken – beim Verbinden wird zusammengeführt.
      if (hasRemote() && data !== initial.current) setDirty(true);
      return;
    }
    if (synced.current && sameData(synced.current, data)) {
      // nichts ausstehend (z. B. Offline-Abgleich ergab genau den Online-Stand) → wieder Online-Stände übernehmen
      if (!isFlushing() && !(engine.current?.pendingWork() ?? false)) setDirty(false);
      return;
    }
    setDirty(true);
    pending.current = true;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      pending.current = false;
      void flush();
    }, 800);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const [restorePoint, setRestorePoint] = useState<RestorePointInfo | null>(() => restoreInfo(loadRestorePoint()));
  useEffect(() => {
    const update = () => setRestorePoint(restoreInfo(loadRestorePoint()));
    window.addEventListener(RESTORE_EVENT, update);
    return () => window.removeEventListener(RESTORE_EVENT, update);
  }, []);

  const exportBackup = () => downloadBackup(latest.current, conflictsRef.current);
  return (
    <Ctx.Provider value={{ ...state, conflicts, takeOther, dismiss, paused, exportBackup, restorePoint, downloadRestorePoint }}>{children}</Ctx.Provider>
  );
}

const LABEL: Record<SyncStatus, string> = {
  local: 'Nur auf diesem Gerät gespeichert',
  connecting: 'Verbinde …',
  synced: 'Privat gespeichert – auf all deinen Geräten',
  saving: 'Speichert …',
  offline: 'Offline – auf diesem Gerät gesichert, wird später übertragen',
  error: 'Online-Speicher gerade gestört – auf diesem Gerät gesichert',
};

export function SyncBadge() {
  const s = useSyncStatus();
  if (s.status === 'local' && !hasRemote()) return null;
  const icon = s.status === 'synced' ? '☁︎✓' : s.status === 'saving' || s.status === 'connecting' ? '☁︎…' : s.status === 'local' ? '⌂' : '☁︎!';
  return (
    <a href="#/settings" className={`sync-badge ${s.status}`} title={s.message ?? LABEL[s.status]} aria-label={LABEL[s.status]}>
      {icon}
    </a>
  );
}

export function SyncInfo() {
  const s = useSyncStatus();
  return (
    <>
      <p className={`sync-info ${s.status}`}>
        <b>{LABEL[s.status]}</b>
        {s.lastSaved && s.status === 'synced' && <span className="muted"> · zuletzt {s.lastSaved.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>}
        {s.message && <span className="muted"> · {s.message}</span>}
      </p>
      {s.needsLogin && (
        <p>
          <a className="btn small" href={loginUrl()}>Neu anmelden</a>
        </p>
      )}
      {s.paused && (
        <div className="sync-conflicts">
          <p className="small">
            <b>Abgleich angehalten.</b> Auf diesem Gerät ist zu wenig Platz für die Sicherung. Nichts wurde ersetzt oder hochgeladen.
          </p>
          <span className="inline">
            <button type="button" className="btn small" onClick={s.exportBackup}>Als Datei sichern</button>
            <button type="button" className="btn ghost small" onClick={() => window.location.reload()}>Erneut versuchen</button>
          </span>
        </div>
      )}
      {s.conflicts.length > 0 && <ConflictList />}
      {s.restorePoint && <RestorePointNote point={s.restorePoint} onSave={s.downloadRestorePoint} />}
    </>
  );
}

const RESTORE_REASON: Record<string, string> = {
  merge: 'bevor er mit dem Online-Stand zusammengeführt wurde',
  import: 'bevor eine Sicherung eingelesen wurde',
};

/** Hinweis auf den Wiederherstellungspunkt mit „Als Datei sichern“ (V-07). */
function RestorePointNote({ point, onSave }: { point: RestorePointInfo; onSave(): void }) {
  return (
    <div className="sync-conflicts sync-restore">
      <p className="small">
        <b>Sicherung vom {dateDe(point.savedAt)} vorhanden.</b> So sah dein Stand auf diesem Gerät aus, {RESTORE_REASON[point.reason] ?? 'bevor er ersetzt wurde'}. Als
        Datei gesichert, lässt er sich jederzeit unter „Sicherung einlesen“ zurückholen.
      </p>
      <span className="inline">
        <button type="button" className="btn small" onClick={onSave}>Als Datei sichern</button>
      </span>
    </div>
  );
}

const dateDe = (iso: string) => new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Verständliche Bezeichnung einer Metadaten-Einheit („health.2026-11-20“ → „Gesundheitsdaten 20.11.2026“). */
function metaLabel(key: string): string {
  const [top, rest] = key.includes('.') ? [key.slice(0, key.indexOf('.')), key.slice(key.indexOf('.') + 1)] : key.includes('#') ? [key.slice(0, key.indexOf('#')), ''] : [key, ''];
  const day = /^\d{4}-\d{2}-\d{2}$/.test(rest) ? ` ${new Date(rest).toLocaleDateString('de-DE')}` : '';
  const names: Record<string, string> = {
    health: 'Gesundheitsdaten', days: 'Tagesnotiz/Stimmung', weather: 'Wetter', reminders: 'Erinnerungen', trackers: 'Tagebuch-Einstellungen',
    experiments: 'Ausprobieren', labs: 'Laborwert', history: 'Vorgeschichte', docs: 'Dokument', bodyFeatures: 'Körper-Merkmal', bodyFavorites: 'Körper-Favorit', profile: 'Profil', weatherLoc: 'Wetter-Ort',
  };
  return `${names[top] ?? top}${day}`;
}

/**
 * Zusammengeführte Stellen zum Prüfen: übernommen wurde eine Fassung, die andere ist hier
 * erhalten. „Andere übernehmen“ tauscht sie aus, „Passt so“ schließt den Hinweis.
 */
function ConflictList() {
  const s = useSyncStatus();
  return (
    <div className="sync-conflicts">
      <p className="small">
        <b>{s.conflicts.length} Stelle(n) zum Prüfen.</b> Auf zwei Geräten wurde dasselbe geändert, oder ein Abgleich lief ohne gemeinsamen Stand. Nichts ist verloren – die andere Fassung liegt hier.
      </p>
      {s.conflicts.length > 50 && (
        <p className="small">
          Angezeigt werden die neuesten 50 von {s.conflicts.length}.{' '}
          <button type="button" className="linkish" onClick={s.exportBackup}>Alle als Datei sichern</button>
        </p>
      )}
      <ul>
        {s.conflicts.slice(-50).reverse().map((c) => {
          const other = c.other as { timestamp?: string; values?: Record<string, unknown> } | null;
          const what = c.kind === 'entry' ? `Eintrag${other?.timestamp ? ` vom ${dateDe(other.timestamp)}` : ''}` : metaLabel(c.key);
          const why =
            c.reason === 'delete-vs-edit'
              ? c.kept === 'local'
                ? 'Auf einem anderen Gerät gelöscht, hier bearbeitet – die Bearbeitung ist behalten.'
                : 'Hier gelöscht, auf einem anderen Gerät bearbeitet – die Bearbeitung ist behalten.'
              : c.reason === 'no-base'
                ? other === null
                  ? `Nur auf ${c.kept === 'local' ? 'diesem' : 'dem anderen'} Gerät vorhanden – behalten. Falls es woanders absichtlich gelöscht wurde: löschen.`
                  : 'Auf beiden Geräten unterschiedlich – eine Fassung behalten.'
                : `Auf beiden Geräten geändert – die ${c.kept === 'local' ? 'Fassung dieses Geräts' : 'neuere Fassung des anderen Geräts'} ist behalten.`;
          return (
            <li key={c.id}>
              <span>
                <b>{what}</b> <small className="muted">· {dateDe(c.at)}</small>
                <br />
                <small>{why}</small>
              </span>
              <span className="inline">
                <button type="button" className="btn small" onClick={() => s.takeOther(c.id)}>
                  {other === null ? 'Löschen' : 'Andere Fassung'}
                </button>
                <button type="button" className="btn ghost small" onClick={() => s.dismiss(c.id)}>
                  Passt so
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
