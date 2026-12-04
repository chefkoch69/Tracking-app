import { describe, expect, it } from 'vitest';
import { toCloud } from '../model/cloudModel';
import { applyConflictVersion, baseOf, mergeData, pushWithMerge, remoteFromRaw, type RemoteState, type RevIO } from '../model/syncMerge';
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
const conflictErr = () => Object.assign(new Error('conflict'), { code: 'conflict' });
const weeksWith = (server: FakeServer, id: string) =>
  [...server.docs].filter(([k, v]) => k.startsWith('entries/') && v.body && id in ((v.body as { items: object }).items ?? {}));

/**
 * Kleiner Server mit Revisionen je Dokument – verhält sich wie der Worker: 409 bei veraltetem
 * Stand, Löschen hinterlässt einen Grabstein mit Revision (Revisionen fallen nie zurück).
 */
class FakeServer {
  docs = new Map<string, { body: unknown | null; rev: number }>();
  load(d: AppData) {
    const { meta, weeks } = toCloud(d);
    this.docs.set('diary/meta', { body: meta, rev: 1 });
    for (const [k, w] of weeks) this.docs.set(`entries/${k}`, { body: w, rev: 1 });
  }
  raw() {
    const docs: Record<string, unknown> = {};
    const revs: Record<string, number> = {};
    for (const [k, v] of this.docs) {
      revs[k] = v.rev;
      if (v.body !== null) docs[k] = structuredClone(v.body);
    }
    return { docs, revs };
  }
  state(): AppData {
    const { docs, revs } = this.raw();
    return remoteFromRaw(docs, revs).data;
  }
  put(path: string, body: unknown, rev: number) {
    const cur = this.docs.get(path);
    if ((cur?.rev ?? 0) !== rev) throw conflictErr();
    this.docs.set(path, { body: structuredClone(body), rev: rev + 1 });
    return rev + 1;
  }
  del(path: string, rev: number) {
    const cur = this.docs.get(path);
    if (!cur || cur.body === null) return cur?.rev ?? 0;
    if (cur.rev !== rev) throw conflictErr();
    this.docs.set(path, { body: null, rev: rev + 1 });
    return rev + 1;
  }
}

/** Ein Gerät: die Schreib-Vorbedingung kommt (wie im echten Client) aus dem Snapshot. */
function device(server: FakeServer): RevIO & { sync(): RemoteState } {
  const io = {
    sync() {
      const { docs, revs } = server.raw();
      return remoteFromRaw(docs, revs);
    },
    async write(path: string, body: unknown, rev: number | undefined) {
      return server.put(path, body, rev ?? 0);
    },
    async remove(path: string, rev: number | undefined) {
      return server.del(path, rev ?? 0);
    },
    async loadRemote() {
      return io.sync();
    },
  };
  return io;
}

/** Gerät hat `start` geladen, ändert lokal und lädt hoch. */
const edit = (dev: RevIO, start: RemoteState, change: (d: AppData) => AppData) => pushWithMerge(dev, change(start.data), start, baseOf(start.data));
const move = (d: AppData, id: string, day: number) =>
  data(d.entries.map((e) => (e.id === id ? { ...e, timestamp: entry(id, day).timestamp, updatedAt: '2026-11-30T10:00:00Z' } : e)));

describe('T-001: Sync ohne Überschreiben', () => {
  it('zwei unabhängige Einträge in derselben Woche bleiben beide erhalten', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 23)]));
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync();
    await edit(a, sa, (d) => data([...d.entries, entry('ea', 24, 'A')]));
    const res = await edit(b, sb, (d) => data([...d.entries, entry('eb', 24, 'B')]));
    expect(ids(server.state())).toEqual(['e0', 'ea', 'eb']);
    expect(res.replaced).toBe(true);
    expect(res.conflicts).toEqual([]);
    expect(ids(res.remote.data)).toEqual(['e0', 'ea', 'eb']);
  });

  it('gleiche Bearbeitung auf zwei Geräten: neuere übernommen, die andere bleibt als Konflikt erhalten', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 23, 'alt', '2026-11-23T10:00:00Z')]));
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync();
    await edit(a, sa, () => data([entry('e0', 23, 'von A', '2026-11-23T12:00:00Z')]));
    const res = await edit(b, sb, () => data([entry('e0', 23, 'von B', '2026-11-23T11:00:00Z')]));
    expect(server.state().entries[0].values.f1).toBe('von A');
    expect(res.conflicts).toHaveLength(1);
    expect(res.conflicts[0]).toMatchObject({ kind: 'entry', key: 'e0', reason: 'both-changed', kept: 'remote' });
    expect((res.conflicts[0].other as Entry).values.f1).toBe('von B');
    expect(applyConflictVersion(res.remote.data, res.conflicts[0]).entries[0].values.f1).toBe('von B');
  });

  it('Löschen gegen veralteten Stand: Löschung bleibt; gegen Bearbeitung: Bearbeitung bleibt, Konflikt sichtbar', async () => {
    const s1 = new FakeServer();
    s1.load(data([entry('e0', 23), entry('e1', 23)]));
    const a1 = device(s1);
    const b1 = device(s1);
    const x = a1.sync();
    const y = b1.sync();
    await edit(a1, x, (d) => data(d.entries.filter((e) => e.id !== 'e1')));
    await edit(b1, y, (d) => data([...d.entries, entry('e2', 24)]));
    expect(ids(s1.state())).toEqual(['e0', 'e2']);

    const s2 = new FakeServer();
    s2.load(data([entry('e0', 23), entry('e1', 23, 'alt')]));
    const a2 = device(s2);
    const b2 = device(s2);
    const p = a2.sync();
    const q = b2.sync();
    await edit(a2, p, (d) => data(d.entries.filter((e) => e.id !== 'e1')));
    const res = await edit(b2, q, (d) => data(d.entries.map((e) => (e.id === 'e1' ? { ...e, values: { f1: 'neu' }, updatedAt: '2026-11-23T12:00:00Z' } : e))));
    expect(s2.state().entries.find((e) => e.id === 'e1')?.values.f1).toBe('neu');
    expect(res.conflicts[0]).toMatchObject({ key: 'e1', reason: 'delete-vs-edit', other: null });
    expect(ids(applyConflictVersion(res.remote.data, res.conflicts[0]))).toEqual(['e0']);
  });

  it('Wochenwechsel: verschobener Eintrag erscheint genau einmal', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 24), entry('mv', 24, 'x')]));
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync();
    await edit(a, sa, (d) => move(d, 'mv', 30));
    await edit(b, sb, (d) => data([...d.entries, entry('nb', 25)]));
    const st = server.state();
    expect(st.entries.filter((e) => e.id === 'mv')).toHaveLength(1);
    expect(ids(st)).toEqual(['e0', 'mv', 'nb']);
    expect(weeksWith(server, 'mv')).toHaveLength(1);
  });

  it('Wochenwechsel unterbrochen (Zielwoche geschrieben, dann Abbruch): nächster Abgleich räumt auf', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 24), entry('mv', 24, 'x')]));
    const a = device(server);
    const start = a.sync();
    const moved = move(start.data, 'mv', 30);
    let writes = 0;
    const flaky: RevIO = {
      ...a,
      async write(path, body, rev) {
        // nur ein Schreibvorgang gelingt, danach „Verbindung weg“
        if (++writes > 1) throw Object.assign(new Error('offline'), { code: 'unavailable' });
        return a.write(path, body, rev);
      },
    };
    await expect(pushWithMerge(flaky, moved, start, baseOf(start.data))).rejects.toMatchObject({ code: 'unavailable' });
    const mid = a.sync();
    // je nach Reihenfolge steht „mv“ jetzt in einer oder in zwei Wochen – gelesen wird er nur einmal
    expect(mid.data.entries.filter((e) => e.id === 'mv')).toHaveLength(1);
    // nächster Abgleich mit dem lokalen Stand bringt alles in Ordnung
    await pushWithMerge(a, moved, mid, baseOf(start.data));
    expect(weeksWith(server, 'mv')).toHaveLength(1);
    expect(server.state().entries.find((e) => e.id === 'mv')?.timestamp).toBe(entry('mv', 30).timestamp);
  });

  it('doppelter Eintrag in zwei Rohdokumenten wird beim nächsten Abgleich bereinigt', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 24)]));
    // Ausgangslage nach einem abgebrochenen Wochenwechsel: „mv“ steht alt in KW48 und neu in KW49
    const old = { ...entry('mv', 24, 'x'), updatedAt: '2026-11-24T10:00:00Z' };
    const neu = { ...entry('mv', 30, 'x'), updatedAt: '2026-11-30T10:00:00Z' };
    const w48 = [...server.docs.keys()].find((k) => k.startsWith('entries/'))!;
    const doc48 = server.docs.get(w48)!.body as { week: string; items: Record<string, Entry> };
    doc48.items.mv = old;
    const w49 = `entries/${toCloud(data([neu])).weeks.keys().next().value}`;
    server.docs.set(w49, { body: { week: w49.slice(8), items: { mv: neu } }, rev: 1 });
    const a = device(server);
    const s = a.sync();
    expect(s.data.entries.filter((e) => e.id === 'mv')).toEqual([neu]);
    await pushWithMerge(a, s.data, s, baseOf(s.data));
    expect(weeksWith(server, 'mv').map(([k]) => k)).toEqual([w49]);
  });

  it('gekreuzter Wochenwechsel: bei Abbruch nach JEDEM Schreibvorgang fehlt kein Eintrag', async () => {
    for (let failAt = 1; failAt <= 6; failAt++) {
      const server = new FakeServer();
      server.load(data([entry('x', 24, 'X'), entry('y', 30, 'Y')])); // x in KW48, y in KW49
      const a = device(server);
      const start = a.sync();
      // x → KW49, y → KW48 (gekreuzt)
      const target = move(move(start.data, 'x', 30), 'y', 24);
      let n = 0;
      const flaky: RevIO = {
        ...a,
        async write(path, body, rev) {
          if (++n >= failAt) throw Object.assign(new Error('offline'), { code: 'unavailable' });
          return a.write(path, body, rev);
        },
      };
      await pushWithMerge(flaky, target, start, baseOf(start.data)).catch(() => undefined);
      const st = server.state();
      expect(ids(st), `Abbruch bei Schreibvorgang ${failAt}`).toEqual(['x', 'y']);
      // und ein normaler nächster Abgleich bringt alles in die Endform
      const mid = a.sync();
      await pushWithMerge(a, target, mid, baseOf(start.data));
      expect(weeksWith(server, 'x')).toHaveLength(1);
      expect(weeksWith(server, 'y')).toHaveLength(1);
      expect(server.state().entries.find((e) => e.id === 'x')?.timestamp).toBe(entry('x', 30).timestamp);
    }
  });

  it('zweiter Konflikt während des Wiederholens: am Ende ist alles da', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 23)]));
    const a = device(server);
    const b = device(server);
    const sb = b.sync();
    await edit(a, a.sync(), (d) => data([...d.entries, entry('ea', 24)]));
    let loads = 0;
    const realLoad = b.loadRemote;
    b.loadRemote = async () => {
      const r = await realLoad();
      if (++loads === 1) {
        const c = device(server);
        await edit(c, c.sync(), (d) => data([...d.entries, entry('ec', 25)]));
      }
      return r;
    };
    const res = await edit(b, sb, (d) => data([...d.entries, entry('eb', 24)]));
    expect(loads).toBe(2);
    expect(ids(server.state())).toEqual(['e0', 'ea', 'eb', 'ec']);
    expect(ids(res.remote.data)).toEqual(['e0', 'ea', 'eb', 'ec']);
  });

  it('gelöschte Woche: ein veraltetes Gerät kann sie nicht mit alter Revision überschreiben', async () => {
    const server = new FakeServer();
    server.load(data([entry('e0', 23)]));
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync();
    await edit(a, sa, () => data([])); // Woche wird gelöscht → Grabstein mit höherer Revision
    const res = await edit(b, sb, (d) => data([...d.entries, entry('eb', 23)]));
    expect(ids(server.state())).toEqual(['eb']);
    expect(res.replaced).toBe(true);
  });
});

describe('Zusammenführen (mergeData)', () => {
  it('ohne Basis: Online-Stand gilt, lokale Abweichungen werden nicht hochgeladen, aber aufgehoben', () => {
    const local = data([entry('a', 23), entry('same', 23, 'L')]);
    const remote = data([entry('b', 23), entry('same', 23, 'R')]);
    const { merged, conflicts } = mergeData(local, remote, null);
    // nichts taucht ungefragt wieder auf: der zusammengeführte (hochzuladende) Stand ist der Online-Stand
    expect(ids(merged)).toEqual(['b', 'same']);
    expect(merged.entries.find((e) => e.id === 'same')?.values.f1).toBe('R');
    // …aber nichts geht verloren: die lokalen Fassungen stehen zur Entscheidung bereit
    const a = conflicts.find((c) => c.key === 'a')!;
    expect(a).toMatchObject({ reason: 'no-base', kept: 'remote' });
    expect((a.other as Entry).id).toBe('a');
    expect((conflicts.find((c) => c.key === 'same')!.other as Entry).values.f1).toBe('L');
    // „b“ fehlt lokal (neu online oder hier gelöscht?) → Hinweis mit other = null („Löschen“ möglich)
    expect(conflicts.find((c) => c.key === 'b')).toMatchObject({ other: null });
    // Übernehmen der lokalen Fassung
    expect(ids(applyConflictVersion(merged, a))).toEqual(['a', 'b', 'same']);
  });

  it('Metadaten je Einheit: verschiedene Tage von beiden Seiten; gleicher Tag lokal, andere Fassung erhalten', () => {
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
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: 'meta', key: 'health.2026-11-20', kept: 'local' });
    expect(applyConflictVersion(merged, conflicts[0]).health?.['2026-11-20'].steps).toBe(3);
  });

  it('Löschung in den Metadaten von der anderen Seite wird übernommen', () => {
    const base = data([], { days: { '2026-11-20': { mood: 3 }, '2026-11-21': { mood: 2 } } });
    const local = data([], { days: { '2026-11-20': { mood: 3 }, '2026-11-21': { mood: 2 } } });
    const remote = data([], { days: { '2026-11-20': { mood: 3 } } });
    expect(Object.keys(mergeData(local, remote, baseOf(base)).merged.days ?? {})).toEqual(['2026-11-20']);
  });

  it('D-031: nur die Notiz einer Beschwerde unterscheidet sich – zwei Geräte, keine geht verloren', async () => {
    const server = new FakeServer();
    const noted = (n: string, updatedAt: string): Entry => ({ ...entry('k1', 24, '', updatedAt), values: { kopf: 1 }, symptomDetails: { kopf: { worse: ['Bücken'], ...(n ? { note: n } : {}) } } });
    server.load(data([noted('', '2026-11-24T10:00:00Z')]));
    const a = device(server);
    const b = device(server);
    const sa = a.sync();
    const sb = b.sync();
    await edit(a, sa, () => data([noted('hinter den Augen', '2026-11-24T12:00:00Z')]));
    const res = await edit(b, sb, () => data([noted('eher pochend', '2026-11-24T11:00:00Z')]));
    expect(server.state().entries[0].symptomDetails!.kopf).toEqual({ worse: ['Bücken'], note: 'hinter den Augen' });
    expect(res.conflicts).toHaveLength(1);
    expect((res.conflicts[0].other as Entry).symptomDetails!.kopf.note).toBe('eher pochend');
  });
});
