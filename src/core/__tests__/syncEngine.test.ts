import { describe, expect, it } from 'vitest';
import { toCloud } from '../model/cloudModel';
import { remoteFromRaw, type RevIO } from '../model/syncMerge';
import type { AppData, Entry } from '../model/types';
import { createSyncEngine } from '../../platform/syncEngine';

/** Synthetische Testdaten. */
const entry = (id: string, day: number): Entry => ({ id, trackerId: 't1', timestamp: new Date(Date.UTC(2026, 10, day, 10)).toISOString(), values: {} });
const data = (entries: Entry[]): AppData => ({ version: 1, trackers: [], reminders: {}, entries });
const ids = (d: AppData) => d.entries.map((e) => e.id).sort();

function server(initial: AppData) {
  const docs = new Map<string, { body: unknown; rev: number }>();
  const { meta, weeks } = toCloud(initial);
  docs.set('diary/meta', { body: meta, rev: 1 });
  for (const [k, w] of weeks) docs.set(`entries/${k}`, { body: w, rev: 1 });
  const snapshot = () => {
    const d: Record<string, unknown> = {};
    const r: Record<string, number> = {};
    for (const [k, v] of docs) {
      d[k] = structuredClone(v.body);
      r[k] = v.rev;
    }
    return remoteFromRaw(d, r);
  };
  const put = (path: string, body: unknown, rev: number | undefined) => {
    const cur = docs.get(path);
    if ((cur?.rev ?? 0) !== (rev ?? 0)) throw Object.assign(new Error('conflict'), { code: 'conflict' });
    docs.set(path, { body: structuredClone(body), rev: (rev ?? 0) + 1 });
    return (rev ?? 0) + 1;
  };
  return { docs, snapshot, put };
}

describe('Sync-Engine: verzögertes Übernehmen in die App (React rendert später)', () => {
  it('zweite Runde während eines langsamen Merges schreibt mit dem zusammengeführten Stand, nicht dem alten', async () => {
    const srv = server(data([entry('e0', 23)]));
    const start = srv.snapshot();
    // Anderes Gerät schreibt dazwischen → unser erster Schreibversuch gibt 409
    const other = srv.snapshot();
    srv.put('entries/' + [...toCloud(data([entry('o', 23)])).weeks.keys()][0], toCloud(data([...other.data.entries, entry('o', 23)])).weeks.values().next().value, 1);

    // „App“: setLocal wird erst später sichtbar (wie React nach dem Rendern)
    let appData = data([...start.data.entries, entry('l1', 23)]);
    let pendingRender: AppData | null = null;
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    const io: RevIO = {
      write: async (p, b, rev) => srv.put(p, b, rev),
      remove: async () => undefined,
      loadRemote: async () => {
        await slow; // langsamer Abruf beim Konflikt
        return srv.snapshot();
      },
    };
    const engine = createSyncEngine(
      {
        io,
        getLocal: () => appData,
        setLocal: (next) => (pendingRender = next), // noch nicht gerendert!
        onSynced: () => {},
        onConflicts: () => {},
      },
      start,
    );
    const first = engine.flush();
    // Während des langsamen Merges: neue lokale Änderung + erneuter Speicherwunsch (Timer)
    await Promise.resolve();
    appData = data([...appData.entries, entry('l2', 23)]);
    expect(await engine.flush()).toBe('queued');
    release();
    await first;
    // Entscheidend: direkt nach der Runde – BEVOR die App neu gerendert hat – darf nichts fehlen
    expect(ids(srv.snapshot().data)).toEqual(['e0', 'l1', 'l2', 'o']);
    // React hat inzwischen gerendert – erst jetzt (zu spät für die Engine) wäre der Stand sichtbar
    if (pendingRender) appData = data([...(pendingRender as AppData).entries, ...appData.entries.filter((e) => !(pendingRender as AppData).entries.some((x) => x.id === e.id))]);
    await engine.flush();
    const final = srv.snapshot().data;
    // nichts überschrieben: Eintrag des anderen Geräts und beide lokalen Einträge sind da
    expect(ids(final)).toEqual(['e0', 'l1', 'l2', 'o']);
  });
});

import { planOfflineMerge } from '../../platform/syncEngine';
import type { SyncConflict } from '../model/syncMerge';

describe('Erster Offline-Abgleich: Sicherung muss gelingen, sonst pausieren', () => {
  const local = data([entry('nur-lokal', 23), entry('e0', 23)]);
  const remote = data([entry('e0', 23), entry('nur-online', 24)]);

  it('Speicher voll beim Sichern → pausiert, lokaler Stand wird nicht ersetzt', () => {
    const r = planOfflineMerge({
      local, remote, base: null, existingConflicts: [],
      saveBackup: () => { throw new DOMException('QuotaExceededError'); },
      saveConflicts: () => true,
    });
    expect(r).toEqual({ ok: false, reason: 'backup' });
  });

  it('Speicher voll beim Ablegen der Konflikte → pausiert', () => {
    const r = planOfflineMerge({ local, remote, base: null, existingConflicts: [], saveBackup: () => true, saveConflicts: () => false });
    expect(r).toEqual({ ok: false, reason: 'conflicts' });
  });

  it('Sicherung gelingt → Online-Stand, lokale Abweichung gesichert und zum Prüfen vorgemerkt', () => {
    let saved: SyncConflict[] = [];
    let backup: AppData | null = null;
    const r = planOfflineMerge({
      local, remote, base: null, existingConflicts: [],
      saveBackup: (d) => ((backup = d), true),
      saveConflicts: (all) => ((saved = all), true),
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(ids(r.merged)).toEqual(['e0', 'nur-online']);
    expect(backup).toBe(local);
    expect(saved.find((c) => c.key === 'nur-lokal')?.other).toMatchObject({ id: 'nur-lokal' });
  });

  it('mehr als 300 offene Konflikte: nichts wird verworfen', () => {
    const many = Array.from({ length: 350 }, (_, i) => ({ id: `c${i}`, kind: 'entry', key: `k${i}`, reason: 'both-changed', kept: 'local', other: null, at: '' }) as SyncConflict);
    let saved: SyncConflict[] = [];
    const r = planOfflineMerge({ local, remote, base: null, existingConflicts: many, saveBackup: () => true, saveConflicts: (all) => ((saved = all), true) });
    expect(r.ok).toBe(true);
    expect(saved.length).toBe(350 + (r.ok ? r.conflicts.length : 0));
  });
});

// Im echten Ablauf entfernt der lokale Speicher bei unlesbarem Stand „dirty“ und die Basis (platform/localStore.ts),
// dann übernimmt cloudSync einfach den Online-Stand. Läuft trotzdem der Offline-Abgleich, darf er nichts löschen.
describe('Erster Abgleich nach unlesbarem lokalem Stand (V-01)', () => {
  it('leer lokal, keine Basis → Online-Stand gilt, nichts wird gelöscht', () => {
    const remote = data([entry('e1', 23), entry('e2', 24)]);
    let backup: AppData | null = null;
    const r = planOfflineMerge({ local: data([]), remote, base: null, existingConflicts: [], saveBackup: (d) => ((backup = d), true), saveConflicts: () => true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(ids(r.merged)).toEqual(['e1', 'e2']);
    // ohne Basis gilt online; die (hier fehlende) lokale Fassung wird nur vorgemerkt, nie als Löschung hochgeladen
    expect(r.conflicts.every((c) => c.kept === 'remote' && c.other === null)).toBe(true);
    expect(backup).not.toBeNull();
  });
});

import { createSerialRunner, retryDelay, RETRY_FIRST_MS, RETRY_MAX_MS } from '../../platform/syncEngine';

describe('Speicherlauf: Änderung während des Schreibens geht direkt danach hoch (V-06)', () => {
  it('verzögertes Schreiben + zweiter Auslöser → zweites Schreiben, nichts bleibt liegen', async () => {
    const srv = server(data([entry('e0', 23)]));
    let appData = data([...srv.snapshot().data.entries, entry('l1', 23)]);
    const writes: string[] = [];
    let release!: () => void;
    let gate: Promise<void> | null = new Promise<void>((r) => (release = r));
    const io: RevIO = {
      write: async (p, b, rev) => {
        if (gate) await gate; // erstes Schreiben hängt (langsames Netz)
        writes.push(p);
        return srv.put(p, b, rev);
      },
      remove: async () => undefined,
      loadRemote: async () => srv.snapshot(),
    };
    const engine = createSyncEngine({ io, getLocal: () => appData, setLocal: (n) => (appData = n), onSynced: () => {}, onConflicts: () => {} }, srv.snapshot());
    let runs = 0;
    const runner = createSerialRunner(async () => {
      runs++;
      await engine.flush();
    });
    const first = runner.trigger();
    await Promise.resolve();
    expect(runner.running).toBe(true);
    // während des Schreibens: neue Änderung, erneuter Speicherwunsch (wie der 800-ms-Timer der App)
    appData = data([...appData.entries, entry('l2', 23)]);
    await runner.trigger(); // kehrt sofort zurück, merkt sich „nochmal“
    gate = null;
    release();
    await first;
    expect(runs).toBe(2);
    expect(writes.length).toBe(2);
    expect(ids(srv.snapshot().data)).toEqual(['e0', 'l1', 'l2']);
    expect(engine.pendingWork()).toBe(false);
    expect(runner.running).toBe(false);
  });

  it('ohne Auslöser während des Laufs gibt es genau einen Lauf', async () => {
    let runs = 0;
    const runner = createSerialRunner(async () => void runs++);
    await runner.trigger();
    await runner.trigger();
    expect(runs).toBe(2);
  });
});

describe('Neuversuch nach Fehlern (V-06)', () => {
  it('wächst von 15 s bis höchstens 5 min', () => {
    expect([1, 2, 3, 4, 5, 6, 10].map((n) => retryDelay(n, 'unavailable'))).toEqual([15_000, 30_000, 60_000, 120_000, 240_000, 300_000, 300_000]);
    expect(retryDelay(1)).toBe(RETRY_FIRST_MS);
    expect(retryDelay(50)).toBe(RETRY_MAX_MS);
  });

  it('kein automatischer Neuversuch, wenn er nichts ändert (App veraltet, Speicher voll, Anmeldung abgelaufen)', () => {
    for (const code of ['update_required', 'quota_exceeded', 'login']) expect(retryDelay(1, code)).toBeNull();
  });
});
