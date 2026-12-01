import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * T-001: Revisionen im Worker. Der Worker (scripts/worker-template.js) wird mit einer echten
 * SQLite-Datenbank (node:sqlite) als Ersatz für Cloudflare D1 getestet – inkl. Batch als Transaktion.
 */


function fakeD1() {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(':memory:');
  class Stmt {
    constructor(sql) {
      this.sql = sql;
      this.args = [];
    }
    bind(...a) {
      this.args = a;
      return this;
    }
    exec() {
      const st = db.prepare(this.sql);
      if (/^\s*(SELECT|PRAGMA)/i.test(this.sql)) return { results: st.all(...this.args), meta: { changes: 0 } };
      const info = st.run(...this.args);
      return { results: [], meta: { changes: Number(info.changes) } };
    }
    async run() {
      return this.exec();
    }
    async all() {
      return this.exec();
    }
    async first(col) {
      const r = this.exec().results[0];
      return r ? (col ? r[col] : r) : null;
    }
  }
  return {
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => s.exec());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    raw: db,
  };
}

function fakeKV() {
  const m = new Map();
  return {
    get: async (k, type) => (m.has(k) ? (type === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null),
    put: async (k, v) => void m.set(k, v),
    delete: async (k) => void m.delete(k),
    list: async ({ prefix }) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
}

/** Frisches Worker-Modul je Test – der Worker merkt sich die DB-Einrichtung pro Instanz (wie in Cloudflare). */
let n = 0;
async function loadWorker() {
  const src = readFileSync('scripts/worker-template.js', 'utf8');
  // innerhalb des Projekts (Vite lädt nur von dort), in node_modules/.cache – nicht im Git
  mkdirSync(join('node_modules', '.cache'), { recursive: true });
  const dir = mkdtempSync(join('node_modules', '.cache', 'worker-test-'));
  const file = join(dir, `worker-${n++}.mjs`);
  writeFileSync(file, `const FILES = {};\n${src}\nexport { putDoc, deleteDoc, listDocs, handleApi };\n`);
  return import(/* @vite-ignore */ pathToFileURL(resolve(file)).href);
}

const env = async () => ({ DB: fakeD1(), DATA: fakeKV(), W: await loadWorker() });
const req = (method, path, body) => {
  const url = new URL(`https://x.test${path}`);
  return [new Request(url, { method, body: body === undefined ? undefined : JSON.stringify(body) }), url];
};
const call = async (e, method, path, body) => {
  const [r, u] = req(method, path, body);
  const res = await e.W.handleApi(r, e, u);
  return { status: res.status, body: await res.json() };
};

describe('Worker: Dokumente mit Revisionen (T-001)', () => {
  it('liefert Revisionen, schreibt nur mit aktueller Revision, sonst 409 mit aktuellem Stand', async () => {
    const e = await env();
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { a: 1 } })).body).toEqual({ ok: true, rev: 1 });
    const c = await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { b: 1 } });
    expect(c.status).toBe(409);
    expect(c.body).toMatchObject({ error: 'conflict', rev: 1, body: { items: { a: 1 } } });
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=1', { week: '2026-W48', items: { a: 1, b: 1 } })).body).toEqual({ ok: true, rev: 2 });
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=1', { week: '2026-W48', items: {} })).status).toBe(409);
    const all = await call(e, 'GET', '/api/docs');
    expect(all.body.docs['entries/2026-W48'].items).toEqual({ a: 1, b: 1 });
    expect(all.body.revs['entries/2026-W48']).toBe(2);
  });

  it('bei einem Konflikt entsteht keine zusätzliche Version im Verlauf', async () => {
    const e = await env();
    await call(e, 'PUT', '/api/doc?path=diary/meta&rev=0', { v: 1, n: 1 });
    await call(e, 'PUT', '/api/doc?path=diary/meta&rev=1', { v: 1, n: 2 });
    const before = e.DB.raw.prepare('SELECT COUNT(*) AS n FROM doc_versions').get().n;
    expect((await call(e, 'PUT', '/api/doc?path=diary/meta&rev=1', { v: 1, n: 3 })).status).toBe(409);
    expect(e.DB.raw.prepare('SELECT COUNT(*) AS n FROM doc_versions').get().n).toBe(before);
  });

  it('Altbestand ohne Revisions-Spalten wird migriert und lässt sich mit rev=0 aktualisieren', async () => {
    const e = await env();
    e.DB.raw.exec("CREATE TABLE docs (path TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at TEXT NOT NULL); INSERT INTO docs VALUES ('entries/2026-W40', '{\"week\":\"2026-W40\",\"items\":{}}', '2026-10-01')");
    const all = await call(e, 'GET', '/api/docs');
    expect(all.body.revs['entries/2026-W40']).toBe(0);
    expect(all.body.docs['entries/2026-W40']).toEqual({ week: '2026-W40', items: {} });
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W40&rev=0', { week: '2026-W40', items: { x: 1 } })).body).toEqual({ ok: true, rev: 1 });
  });

  it('Migration verträgt gleichzeitig startende Instanzen (Spalte schon da)', async () => {
    const e = await env();
    const other = await loadWorker(); // zweite Worker-Instanz, gleiche Datenbank
    const [a, b] = await Promise.all([call(e, 'GET', '/api/docs'), call({ ...e, W: other }, 'GET', '/api/docs')]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    const cols = e.DB.raw.prepare('PRAGMA table_info(docs)').all().map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['rev', 'deleted']));
  });

  it('ohne oder mit ungültiger Revision wird nicht mehr überschrieben (428), Inhalt bleibt', async () => {
    const e = await env();
    await call(e, 'PUT', '/api/doc?path=diary/meta&rev=0', { v: 1, keep: true });
    for (const q of ['', '&rev=', '&rev=abc', '&rev=-1', '&rev=1.5']) {
      const r = await call(e, 'PUT', `/api/doc?path=diary/meta${q}`, { v: 1, keep: false });
      expect(r.status).toBe(428);
      expect(r.body.error).toBe('update_required');
    }
    expect((await call(e, 'DELETE', '/api/doc?path=diary/meta')).status).toBe(428);
    expect((await call(e, 'GET', '/api/docs')).body.docs['diary/meta']).toEqual({ v: 1, keep: true });
  });

  it('Löschen hinterlässt einen Grabstein: Revision steigt weiter, alte Revision wird nie wieder gültig', async () => {
    const e = await env();
    await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { a: 1 } }); // rev 1
    expect((await call(e, 'DELETE', '/api/doc?path=entries/2026-W48&rev=0')).status).toBe(409);
    expect((await call(e, 'DELETE', '/api/doc?path=entries/2026-W48&rev=1')).body).toEqual({ ok: true, rev: 2 });
    // schon gelöscht = ok (liefert aktuelle Revision)
    expect((await call(e, 'DELETE', '/api/doc?path=entries/2026-W48&rev=1')).body).toEqual({ ok: true, rev: 2 });
    const all = await call(e, 'GET', '/api/docs');
    expect(all.body.docs).toEqual({});
    expect(all.body.revs['entries/2026-W48']).toBe(2);
    // Neuanlegen mit rev=0 (veraltetes Gerät) → Konflikt; mit Grabstein-Revision 2 → ok, Revision 3
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { b: 1 } })).status).toBe(409);
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=2', { week: '2026-W48', items: { b: 1 } })).body).toEqual({ ok: true, rev: 3 });
    // die alte Revision 1 bleibt ungültig
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=1', { week: '2026-W48', items: {} })).status).toBe(409);
  });
});

// ---------------------------------------------------------------------------------------------
// Adapter: echter Client (src/platform/workerDb.ts) ↔ echter Worker ↔ SQLite

describe('Client-Adapter (workerDb) gegen den Worker', () => {
  /** fetch → handleApi des Workers; Browser-Globale minimal nachgebildet. */
  async function setup({ failGet } = {}) {
    const e = await env();
    let failing = false;
    globalThis.document = { addEventListener() {}, visibilityState: 'hidden' };
    globalThis.window = { setInterval() {}, location: { href: '', pathname: '/', hash: '' } };
    globalThis.fetch = async (path, init = {}) => {
      if (failing && (init.method ?? 'GET') === 'GET') throw new TypeError('Failed to fetch');
      const url = new URL(`https://x.test${path}`);
      return e.W.handleApi(new Request(url, { method: init.method ?? 'GET', body: init.body }), e, url);
    };
    const { createWorkerDb } = await import('../../platform/workerDb');
    const db = createWorkerDb();
    return { e, db, setFailing: (v) => (failing = v), failGet };
  }
  const snapOf = (db, path) => new Promise((res) => db.doc(path).onSnapshot((s) => res(s)));

  it('Hintergrund-Abruf ändert nicht die Vorbedingung eines Schreibvorgangs auf altem Stand', async () => {
    const { e, db } = await setup();
    await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { a: 1 } });
    const s1 = await snapOf(db, 'entries/2026-W48'); // Gerät lädt Stand mit Revision 1
    expect(s1.rev).toBe(1);
    // anderes Gerät schreibt; dieses Gerät ruft im Hintergrund neu ab (Revision jetzt 2 im Zwischenspeicher)
    await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=1', { week: '2026-W48', items: { a: 1, b: 1 } });
    await db.loadAll();
    // lokale Änderung beruht auf Revision 1 → muss Konflikt geben, nicht still überschreiben
    await expect(db.doc('entries/2026-W48').set({ week: '2026-W48', items: { a: 1, c: 1 } }, { rev: s1.rev })).rejects.toMatchObject({ code: 'conflict' });
    expect((await call(e, 'GET', '/api/docs')).body.docs['entries/2026-W48'].items).toEqual({ a: 1, b: 1 });
  });

  it('loadAll scheitert bei Verbindungsfehler statt alten Zwischenspeicher zu liefern', async () => {
    const { e, db, setFailing } = await setup();
    await call(e, 'PUT', '/api/doc?path=diary/meta&rev=0', { v: 1 });
    await db.loadAll();
    setFailing(true);
    await expect(db.loadAll()).rejects.toBeTruthy();
  });

  it('Löschen und Neuanlegen über den Client: Revisionen fallen nie zurück', async () => {
    const { db } = await setup();
    expect(await db.doc('entries/2026-W48').set({ week: '2026-W48', items: { a: 1 } }, { rev: 0 })).toBe(1);
    expect(await db.doc('entries/2026-W48').delete({ rev: 1 })).toBe(2);
    await expect(db.doc('entries/2026-W48').set({ week: '2026-W48', items: { x: 1 } }, { rev: 0 })).rejects.toMatchObject({ code: 'conflict' });
    const all = await db.loadAll();
    expect(all.revs['entries/2026-W48']).toBe(2);
    expect(await db.doc('entries/2026-W48').set({ week: '2026-W48', items: { x: 1 } }, { rev: 2 })).toBe(3);
  });
});

describe('Worker: frühere Fassung wiederherstellen (R2-06, #20)', () => {
  it('schreiben → ändern → Fassung zurückholen ergibt den alten Inhalt; der überschriebene Stand bleibt im Verlauf', async () => {
    const e = await env();
    const path = 'entries/2026-W49';
    const original = { week: '2026-W49', items: { a: { id: 'a', values: { note: 'synthetisch' } } } };
    await call(e, 'PUT', `/api/doc?path=${path}&rev=0`, original);
    await call(e, 'PUT', `/api/doc?path=${path}&rev=1`, { week: '2026-W49', items: {} }); // versehentlich geleert
    const list = await call(e, 'GET', `/api/doc/versions?path=${path}`);
    expect(list.status).toBe(200);
    expect(list.body.versions).toHaveLength(1);
    const r = await call(e, 'POST', `/api/doc/restore?path=${path}&id=${list.body.versions[0].id}&rev=2`);
    expect(r.body).toMatchObject({ ok: true, rev: 3 });
    expect((await call(e, 'GET', '/api/docs')).body.docs[path]).toEqual(original);
    // der geleerte Stand ist nicht verloren, sondern selbst eine Fassung
    expect((await call(e, 'GET', `/api/doc/versions?path=${path}`)).body.versions).toHaveLength(2);
  });

  it('veraltete Revision → 409, unbekannte Fassung → 404, fremder Pfad → 404, Unsinn → 400/428', async () => {
    const e = await env();
    await call(e, 'PUT', '/api/doc?path=diary/meta&rev=0', { v: 1, n: 1 });
    await call(e, 'PUT', '/api/doc?path=diary/meta&rev=1', { v: 1, n: 2 });
    await call(e, 'PUT', '/api/doc?path=entries/2026-W01&rev=0', { week: '2026-W01', items: {} });
    const id = (await call(e, 'GET', '/api/doc/versions?path=diary/meta')).body.versions[0].id;
    expect((await call(e, 'POST', `/api/doc/restore?path=diary/meta&id=${id}&rev=1`)).status).toBe(409);
    expect((await call(e, 'POST', '/api/doc/restore?path=diary/meta&id=999&rev=2')).status).toBe(404);
    expect((await call(e, 'POST', `/api/doc/restore?path=entries/2026-W01&id=${id}&rev=1`)).status).toBe(404);
    expect((await call(e, 'POST', `/api/doc/restore?path=diary/meta&id=abc&rev=2`)).status).toBe(400);
    expect((await call(e, 'POST', `/api/doc/restore?path=diary/meta&id=${id}`)).status).toBe(428);
    expect((await call(e, 'GET', '/api/docs')).body.docs['diary/meta']).toEqual({ v: 1, n: 2 });
  });
});
