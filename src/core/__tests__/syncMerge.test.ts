import { describe, expect, it } from 'vitest';
import { fromCloud, toCloud } from '../model/cloudModel';
import { baseOf, mergeData, pushWithMerge, type RevIO } from '../model/syncMerge';
import type { AppData, Entry } from '../model/types';

/** Synthetische Testdaten – keine echten Tagebuch-Einträge. */
const entry = (id: string, day: number, note = '', updatedAt?: string): Entry => ({
  id,
  trackerId: 't1',
  timestamp: new Date(Date.UTC(2026, 10, day, 10)).toISOString(),
  values: note ? { f1: note } : {},
  ...(updatedAt ? { updatedAt } : {}),
});
const data = (entries: Entry[], extra: Partial<AppData> = {}): AppData => ({ version: 1, trackers: [], reminders: {}, entries, ...extra });
const ids = (d: AppData) => d.entries.map((e) => e.id).sort();

/** Kleiner Server mit Revisionen je Dokument – verhält sich wie der Worker (409 bei veraltetem Stand). */
class FakeServer {
  docs = new Map<string, { body: unknown; rev: number }>();
  /** Wird vor jedem Schreibvorgang aufgerufen – um „gleichzeitig“ ein anderes Gerät schreiben zu lassen. */
  beforeWrite?: () => void;
  load(d: AppData) {
    const { meta, weeks } = toCloud(d);
    this.docs.set('diary/meta', { body: meta, rev: 1 });
    for (const [k, w] of weeks) this.docs.set(`entries/${k}`, { body: w, rev: 1 });
  }
  state(): AppData {
    const meta = this.docs.get('diary/meta')?.body as never;
    const weeks = [...this.docs].filter(([k]) => k.startsWith('entries/')).map(([, v]) => v.body as never);
    return fromCloud(meta, weeks);
  }
}

/** Ein Gerät: kennt Revisionen wie der echte Client (workerDb). */
function device(server: FakeServer): RevIO & { sync(): AppData } {
  const revs = new Map<string, number>();
  const io = {
    sync() {
      revs.clear();
      for (const [k, v] of server.docs) revs.set(k, v.rev);
      return server.state();
    },
    async write(path: string, body: unknown) {
      server.beforeWrite?.();
      const cur = server.docs.get(path);
      if ((cur?.rev ?? 0) !== (revs.get(path) ?? 0)) throw Object.assign(new Error('conflict'), { code: 'conflict' });
      const rev = (cur?.rev ?? 0) + 1;
      server.docs.set(path, { body: structuredClone(body), rev });
      revs.set(path, rev);
    },
    async remove(path: string) {
      const cur = server.docs.get(path);
      if (cur && cur.rev !== (revs.get(path) ?? 0)) throw Object.assign(new Error('conflict'), { code: 'conflict' });
      server.docs.delete(path);
      revs.delete(path);
    },
    async loadRemote() {
      return io.sync();
    },
  };
  return io;
}

/** Gerät lädt den Stand, ändert lokal, lädt später hoch (mit Basis = geladener Stand). */
async function edit(_server: FakeServer, dev: ReturnType<typeof device>, start: AppData, change: (d: AppData) => AppData) {
  const target = change(start);
  return pushWithMerge(dev, target, start, baseOf(start));
}

describe('T-001: Sync ohne Überschreiben', () => {
  it('zwei unabhängige Einträge in derselben Woche bleiben beide erhalten', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 23)]));
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync(); // B hat jetzt einen veralteten Stand, sobald A schreibt
    await edit(server, a, sa, (d) => data([...d.entries, entry('ea', 24, 'A')]));
    const res = await edit(server, b, sb, (d) => data([...d.entries, entry('eb', 24, 'B')]));
    expect(ids(server.state())).toEqual(['e0', 'ea', 'eb']);
    expect(res.replaced).toBe(true);
    expect(ids(res.synced)).toEqual(['e0', 'ea', 'eb']);
  });

  it('gleichzeitige Bearbeitung desselben Eintrags: die neuere gilt', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 23, 'alt', '2026-11-23T10:00:00Z')]));
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync();
    // A speichert später (neuer), schreibt aber zuerst – B schreibt danach mit älterem Zeitstempel
    await edit(server, a, sa, () => data([entry('e0', 23, 'von A', '2026-11-23T12:00:00Z')]));
    const res = await edit(server, b, sb, () => data([entry('e0', 23, 'von B', '2026-11-23T11:00:00Z')]));
    expect(server.state().entries[0].values.f1).toBe('von A');
    expect(res.conflicts).toBe(1);
  });

  it('Löschen gegen veralteten Stand: Löschung bleibt; Bearbeitung schlägt Löschung', async () => {
    // 1) A löscht, B (veraltet) fügt etwas anderes hinzu → gelöscht bleibt gelöscht
    const s1 = new FakeServer();
    s1.load(data([entry('e0', 23), entry('e1', 23)]));
    const a1 = device(s1);
    const b1 = device(s1);
    const x = a1.sync();
    const y = b1.sync();
    await edit(s1, a1, x, (d) => data(d.entries.filter((e) => e.id !== 'e1')));
    await edit(s1, b1, y, (d) => data([...d.entries, entry('e2', 24)]));
    expect(ids(s1.state())).toEqual(['e0', 'e2']);

    // 2) A löscht, B bearbeitet denselben Eintrag → die Bearbeitung bleibt (nichts geht verloren)
    const s2 = new FakeServer();
    s2.load(data([entry('e0', 23), entry('e1', 23, 'alt')]));
    const a2 = device(s2);
    const b2 = device(s2);
    const p = a2.sync();
    const q = b2.sync();
    await edit(s2, a2, p, (d) => data(d.entries.filter((e) => e.id !== 'e1')));
    await edit(s2, b2, q, (d) => data(d.entries.map((e) => (e.id === 'e1' ? { ...e, values: { f1: 'neu' }, updatedAt: '2026-11-23T12:00:00Z' } : e))));
    expect(s2.state().entries.find((e) => e.id === 'e1')?.values.f1).toBe('neu');
  });

  it('Wochenwechsel: verschobener Eintrag erscheint genau einmal', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 24), entry('mv', 24, 'x')])); // KW 48
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync();
    // A verschiebt „mv“ in die nächste Woche
    await edit(server, a, sa, (d) => data(d.entries.map((e) => (e.id === 'mv' ? { ...e, timestamp: entry('mv', 30).timestamp, updatedAt: '2026-11-30T10:00:00Z' } : e))));
    // B (veraltet) trägt in KW 48 etwas Neues ein
    await edit(server, b, sb, (d) => data([...d.entries, entry('nb', 25)]));
    const st = server.state();
    expect(st.entries.filter((e) => e.id === 'mv')).toHaveLength(1);
    expect(st.entries.find((e) => e.id === 'mv')?.timestamp).toBe(entry('mv', 30).timestamp);
    expect(ids(st)).toEqual(['e0', 'mv', 'nb']);
    // und in den Wochendokumenten steht „mv“ nur in einer Woche
    const weeks = [...server.docs].filter(([k]) => k.startsWith('entries/'));
    expect(weeks.filter(([, v]) => 'mv' in ((v.body as { items: object }).items ?? {}))).toHaveLength(1);
  });

  it('Retry mit dazwischenfunkendem Gerät (zweiter 409) führt trotzdem alles zusammen', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 23)]));
    const a = device(server);
    const b = device(server);
    const sb = b.sync();
    await edit(server, a, a.sync(), (d) => data([...d.entries, entry('ea', 24)]));
    // Beim ersten Schreibversuch nach dem Neuladen schreibt C noch schnell dazwischen
    let loads = 0;
    const realLoad = b.loadRemote;
    b.loadRemote = async () => {
      const r = await realLoad();
      if (++loads === 1) {
        const c = device(server);
        await edit(server, c, c.sync(), (d) => data([...d.entries, entry('ec', 25)]));
      }
      return r;
    };
    const res = await edit(server, b, sb, (d) => data([...d.entries, entry('eb', 24)]));
    expect(loads).toBe(2);
    expect(ids(server.state())).toEqual(['e0', 'ea', 'eb', 'ec']);
    expect(ids(res.synced)).toEqual(['e0', 'ea', 'eb', 'ec']);
  });
});

describe('Zusammenführen (mergeData)', () => {
  it('ohne Basis (Übergang/offline): nichts geht verloren', () => {
    const local = data([entry('a', 23), entry('same', 23, 'L')]);
    const remote = data([entry('b', 23), entry('same', 23, 'R')]);
    const { merged, conflicts } = mergeData(local, remote, null);
    expect(ids(merged)).toEqual(['a', 'b', 'same']);
    expect(merged.entries.find((e) => e.id === 'same')?.values.f1).toBe('L');
    expect(conflicts).toBe(1);
  });

  it('Metadaten je Einheit: verschiedene Tage von beiden Seiten, gleicher Tag lokal', () => {
    const base = data([], { health: { '2026-11-20': { date: '2026-11-20', steps: 1, source: 'health' } } });
    const local = data([], {
      health: { '2026-11-20': { date: '2026-11-20', steps: 2, source: 'health' }, '2026-11-21': { date: '2026-11-21', steps: 5, source: 'health' } },
    });
    const remote = data([], {
      health: { '2026-11-20': { date: '2026-11-20', steps: 3, source: 'health' }, '2026-11-22': { date: '2026-11-22', steps: 7, source: 'health' } },
      days: { '2026-11-22': { mood: 4 } },
    });
    const { merged, conflicts } = mergeData(local, remote, baseOf(base));
    expect(Object.keys(merged.health ?? {}).sort()).toEqual(['2026-11-20', '2026-11-21', '2026-11-22']);
    expect(merged.health?.['2026-11-20'].steps).toBe(2);
    expect(merged.days?.['2026-11-22'].mood).toBe(4);
    expect(conflicts).toBe(1);
  });

  it('Löschung in den Metadaten von der anderen Seite wird übernommen', () => {
    const base = data([], { days: { '2026-11-20': { mood: 3 }, '2026-11-21': { mood: 2 } } });
    const local = data([], { days: { '2026-11-20': { mood: 3 }, '2026-11-21': { mood: 2 } } });
    const remote = data([], { days: { '2026-11-20': { mood: 3 } } });
    expect(Object.keys(mergeData(local, remote, baseOf(base)).merged.days ?? {})).toEqual(['2026-11-20']);
  });
});
