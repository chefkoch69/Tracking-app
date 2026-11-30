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
    // neu anlegen mit rev=0
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { a: 1 } })).body).toEqual({ ok: true, rev: 1 });
    // zweites Anlegen mit rev=0 ist ein Konflikt
    const c = await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { b: 1 } });
    expect(c.status).toBe(409);
    expect(c.body).toMatchObject({ error: 'conflict', rev: 1, body: { items: { a: 1 } } });
    // mit rev=1 klappt es
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=1', { week: '2026-W48', items: { a: 1, b: 1 } })).body).toEqual({ ok: true, rev: 2 });
    // veraltete Revision → 409, Inhalt bleibt unverändert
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

  it('Altbestand ohne Revision (rev 0) lässt sich mit rev=0 aktualisieren', async () => {
    const e = await env();
    // Tabelle wie vor T-001 – ohne Spalte rev – mit vorhandenem Dokument
    e.DB.raw.exec("CREATE TABLE docs (path TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at TEXT NOT NULL); INSERT INTO docs VALUES ('entries/2026-W40', '{\"week\":\"2026-W40\",\"items\":{}}', '2026-10-01')");
    const all = await call(e, 'GET', '/api/docs');
    expect(all.body.revs['entries/2026-W40']).toBe(0);
    expect((await call(e, 'PUT', '/api/doc?path=entries/2026-W40&rev=0', { week: '2026-W40', items: { x: 1 } })).body).toEqual({ ok: true, rev: 1 });
  });

  it('ältere App-Versionen (ohne rev) schreiben weiter wie bisher, Revision zählt hoch', async () => {
    const e = await env();
    expect((await call(e, 'PUT', '/api/doc?path=diary/meta', { v: 1 })).body).toEqual({ ok: true, rev: 1 });
    expect((await call(e, 'PUT', '/api/doc?path=diary/meta', { v: 1, x: 2 })).body).toEqual({ ok: true, rev: 2 });
  });

  it('Löschen mit veralteter Revision → 409; schon gelöscht → ok', async () => {
    const e = await env();
    await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=0', { week: '2026-W48', items: { a: 1 } });
    await call(e, 'PUT', '/api/doc?path=entries/2026-W48&rev=1', { week: '2026-W48', items: { a: 1, b: 1 } });
    expect((await call(e, 'DELETE', '/api/doc?path=entries/2026-W48&rev=1')).status).toBe(409);
    expect((await call(e, 'DELETE', '/api/doc?path=entries/2026-W48&rev=2')).body).toEqual({ ok: true });
    expect((await call(e, 'DELETE', '/api/doc?path=entries/2026-W48&rev=2')).body).toEqual({ ok: true });
    expect((await call(e, 'GET', '/api/docs')).body.docs).toEqual({});
  });
});
