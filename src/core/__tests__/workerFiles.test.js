import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * K1c: Dokumente (Fotos/PDF) im Worker – nur nach Anmeldung, nur erlaubte Typen mit passendem Inhalt,
 * höchstens 10 MB, Abruf und Löschen. Nur synthetische Bytes.
 */

let n = 0;
async function loadWorker() {
  const src = readFileSync('scripts/worker-template.js', 'utf8');
  mkdirSync(join('node_modules', '.cache'), { recursive: true });
  const dir = mkdtempSync(join('node_modules', '.cache', 'worker-files-'));
  const file = join(dir, `worker-${n++}.mjs`);
  writeFileSync(file, `const FILES = {'/index.html': { type: 'text/html; charset=utf-8', text: '<!doctype html>' }};\n${src}\n`);
  return (await import(/* @vite-ignore */ pathToFileURL(resolve(file)).href)).default;
}

/** KV mit Bytes und Metadaten wie bei Cloudflare. */
function fakeKV() {
  const m = new Map();
  const meta = new Map();
  return {
    m,
    get: async (k, type) => (m.has(k) ? (type === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null),
    getWithMetadata: async (k) => (m.has(k) ? { value: m.get(k), metadata: meta.get(k) ?? null } : { value: null, metadata: null }),
    put: async (k, v, opts) => {
      m.set(k, typeof v === 'string' ? v : new Uint8Array(v).slice().buffer);
      if (opts?.metadata) meta.set(k, opts.metadata);
    },
    delete: async (k) => void (m.delete(k), meta.delete(k)),
    list: async ({ prefix }) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
}

async function setup() {
  const worker = await loadWorker();
  const env = { DATA: fakeKV(), PASSWORT: 'geheim-123' };
  const jar = new Map();
  const go = async (method, path, { form, body, headers: extra = {} } = {}) => {
    const headers = new Headers({ 'cf-connecting-ip': '203.0.113.9', ...extra });
    if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    let payload = body;
    if (form) {
      payload = new URLSearchParams(form);
      headers.set('content-type', 'application/x-www-form-urlencoded');
    }
    const res = await worker.fetch(new Request(`https://x.test${path}`, { method, headers, body: payload, redirect: 'manual' }), env);
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const [k, v] = pair.split('=');
      jar.set(k.trim(), v);
    }
    return res;
  };
  return { env, go, login: () => go('POST', '/login', { form: { password: 'geheim-123' } }) };
}

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]); // %PDF-1.7
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);

describe('Worker: Dokumente (K1c)', () => {
  it('ohne Anmeldung: weder hochladen noch abrufen', async () => {
    const { go, env } = await setup();
    expect((await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf' } })).status).toBe(401);
    await env.DATA.put('file:' + 'a'.repeat(32), PDF, { metadata: { type: 'application/pdf', name: 'x.pdf' } });
    expect((await go('GET', '/api/file/' + 'a'.repeat(32))).status).toBe(401);
  });

  it('hochladen, abrufen (gleiche Bytes, Typ, privat), löschen', async () => {
    const { go, login } = await setup();
    await login();
    const up = await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent('Arztbrief Ü.pdf') } });
    expect(up.status).toBe(200);
    const meta = await up.json();
    expect(meta).toMatchObject({ type: 'application/pdf', name: 'Arztbrief Ü.pdf', size: PDF.length });
    expect(meta.id).toMatch(/^[0-9a-f]{32}$/);
    const get = await go('GET', `/api/file/${meta.id}`);
    expect(get.status).toBe(200);
    expect(get.headers.get('content-type')).toBe('application/pdf');
    expect(get.headers.get('cache-control')).toBe('private, no-store');
    expect(get.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await get.arrayBuffer())).toEqual(PDF);
    expect((await go('DELETE', `/api/file/${meta.id}`)).status).toBe(200);
    expect((await go('GET', `/api/file/${meta.id}`)).status).toBe(404);
  });

  it('nur Fotos und PDF, Inhalt muss zum Typ passen, höchstens 10 MB', async () => {
    const { go, login } = await setup();
    await login();
    expect((await go('POST', '/api/file', { body: '<svg onload=alert(1)>', headers: { 'content-type': 'image/svg+xml' } })).status).toBe(415);
    expect((await go('POST', '/api/file', { body: '<html>', headers: { 'content-type': 'text/html' } })).status).toBe(415);
    expect((await go('POST', '/api/file', { body: '<html>', headers: { 'content-type': 'application/pdf' } })).status).toBe(415);
    expect((await go('POST', '/api/file', { body: JPG, headers: { 'content-type': 'image/jpeg' } })).status).toBe(200);
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    big.set(PDF);
    expect((await go('POST', '/api/file', { body: big, headers: { 'content-type': 'application/pdf' } })).status).toBe(413);
    expect((await go('GET', '/api/file/../auth:pw')).status).not.toBe(200);
    expect((await go('GET', '/api/file/xyz')).status).toBe(400);
  });

  it('gefährliche Zeichen im Dateinamen werden entfernt', async () => {
    const { go, login } = await setup();
    await login();
    const up = await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent('../../a<b>\n.pdf') } });
    expect((await up.json()).name).toBe('.. .. a b .pdf');
  });

  it('langer Name mit Emoji an der Schnittstelle: kein halbes Zeichen, Datei bleibt abrufbar', async () => {
    const { go, login, env } = await setup();
    await login();
    const name = 'a'.repeat(119) + '📄' + '.pdf';
    const up = await go('POST', '/api/file', { body: PDF, headers: { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(name) } });
    const meta = await up.json();
    expect(Array.from(meta.name)).toHaveLength(120);
    expect(meta.name.endsWith('📄')).toBe(true);
    expect((await go('GET', `/api/file/${meta.id}`)).status).toBe(200);
    // alter, kaputter Name im Speicher: Abruf wirft nicht
    await env.DATA.put('file:' + 'b'.repeat(32), PDF, { metadata: { type: 'application/pdf', name: 'x\ud83d' } });
    const old = await go('GET', '/api/file/' + 'b'.repeat(32));
    expect(old.status).toBe(200);
    expect(old.headers.get('content-disposition')).toContain('Dokument');
  });
});
