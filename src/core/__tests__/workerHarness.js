import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Gemeinsame Test-Hilfe für den Cloudflare-Worker (scripts/worker-template.js): Modul laden,
 * KV- und D1-Ersatz, kleiner Browser mit Cookies. Nur synthetische Werte.
 *
 * Jede Ladung ergibt eine frische Modul-Instanz (der Worker merkt sich z. B. die DB-Einrichtung pro
 * Instanz, wie in Cloudflare). Die dafür nötige Datei liegt nur kurz in node_modules/.cache
 * (Vite lädt nur aus dem Projekt) und wird gleich nach dem Import wieder gelöscht – es bleibt kein
 * Müll im Cache liegen.
 */

const CACHE_DIR = join('node_modules', '.cache', 'worker-harness');
let n = 0;

/**
 * @param {{ files?: Record<string, unknown>, exports?: string[] }} [opts]
 *   files: Inhalt der Konstante FILES; exports: zusätzlich exportierte interne Funktionen
 * @returns {Promise<Record<string, any>>} Modul (default = Worker, dazu die gewünschten Funktionen)
 */
export async function loadWorkerModule({ files = {}, exports = [] } = {}) {
  const src = readFileSync('scripts/worker-template.js', 'utf8');
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = join(CACHE_DIR, `worker-${process.pid}-${Date.now()}-${n++}.mjs`);
  writeFileSync(file, `const FILES = ${JSON.stringify(files)};\n${src}\n${exports.length ? `export { ${exports.join(', ')} };\n` : ''}`);
  try {
    return await import(/* @vite-ignore */ pathToFileURL(resolve(file)).href);
  } finally {
    rmSync(file, { force: true });
  }
}

/** Nur der Worker (default-Export). */
export async function loadWorker(opts) {
  return (await loadWorkerModule(opts)).default;
}

/**
 * KV wie bei Cloudflare: Text, JSON, Stream, Bytes mit Metadaten und Ablauf (expirationTtl → expiration
 * in Sekunden, nur gemerkt, nicht abgelaufen). `m` und `exp` geben Einblick für Tests.
 */
export function fakeKV() {
  const m = new Map();
  const meta = new Map();
  const exp = new Map();
  return {
    m,
    exp,
    get: async (k, type) => {
      if (!m.has(k)) return null;
      const v = m.get(k);
      if (type === 'json') return JSON.parse(v);
      if (type === 'stream') return new Response(v).body;
      return v;
    },
    getWithMetadata: async (k) => (m.has(k) ? { value: m.get(k), metadata: meta.get(k) ?? null } : { value: null, metadata: null }),
    put: async (k, v, opts) => {
      m.set(k, typeof v === 'string' ? v : v instanceof Uint8Array || v instanceof ArrayBuffer ? new Uint8Array(v).slice().buffer : String(v));
      if (opts?.metadata) meta.set(k, opts.metadata);
      else meta.delete(k);
      if (opts?.expirationTtl) exp.set(k, Math.floor(Date.now() / 1000) + opts.expirationTtl);
      else exp.delete(k);
    },
    delete: async (k) => void (m.delete(k), meta.delete(k), exp.delete(k)),
    list: async ({ prefix }) => ({
      keys: [...m.keys()]
        .filter((k) => k.startsWith(prefix))
        .map((name) => ({ name, ...(meta.has(name) ? { metadata: meta.get(name) } : {}), ...(exp.has(name) ? { expiration: exp.get(name) } : {}) })),
      list_complete: true,
    }),
  };
}

/** D1-Ersatz mit echter SQLite-Datenbank (node:sqlite), Batch als Transaktion. `raw` für Prüfungen. */
export function fakeD1() {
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

/** SHA-256 wie im Worker (base64url) – z. B. für Einrichtungs-Code und Health-Schlüssel. */
export const sha = async (s) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/**
 * Kleiner Browser: merkt Cookies je Name (Max-Age=0 löscht), folgt keinen Weiterleitungen.
 * go(method, path, { form, body, headers })
 */
export function browser(worker, env, { ip = '203.0.113.5' } = {}) {
  const jar = new Map();
  const addr = { value: ip };
  const go = async (method, path, { form, body, headers: extra = {} } = {}) => {
    const headers = new Headers({ 'cf-connecting-ip': addr.value, ...extra });
    if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    let payload = body;
    if (form) {
      payload = new URLSearchParams(form);
      headers.set('content-type', 'application/x-www-form-urlencoded');
    }
    const res = await worker.fetch(new Request(`https://x.test${path}`, { method, headers, body: payload, redirect: 'manual' }), env);
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = c.split(';');
      const [k, v] = pair.split('=');
      if (attrs.some((a) => /max-age=0/i.test(a))) jar.delete(k.trim());
      else jar.set(k.trim(), v);
    }
    return res;
  };
  return { jar, go, ip: addr };
}
