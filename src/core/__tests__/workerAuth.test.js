import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * T-003: Anmeldung des Workers (scripts/worker-template.js) – zufällige Sitzungen, Abmelden,
 * „Überall abmelden“, Passwortwechsel, Übergang alter Cookies, Fehlversuch-Sperre, Browser-Regeln.
 * Ohne D1 (KV-Modus); nur synthetische Werte.
 */

let n = 0;
async function loadWorker() {
  const src = readFileSync('scripts/worker-template.js', 'utf8');
  mkdirSync(join('node_modules', '.cache'), { recursive: true });
  const dir = mkdtempSync(join('node_modules', '.cache', 'worker-auth-'));
  const file = join(dir, `worker-${n++}.mjs`);
  const files = {
    '/index.html': { type: 'text/html; charset=utf-8', text: '<!doctype html><title>App</title>' },
    '/assets/modell.glb': { type: 'model/gltf-binary', external: true },
  };
  writeFileSync(file, `const FILES = ${JSON.stringify(files)};\n${src}\n`);
  return (await import(/* @vite-ignore */ pathToFileURL(resolve(file)).href)).default;
}

function fakeKV() {
  const m = new Map();
  return {
    m,
    get: async (k, type) => (m.has(k) ? (type === 'json' ? JSON.parse(m.get(k)) : type === 'stream' ? new Response(m.get(k)).body : m.get(k)) : null),
    put: async (k, v) => void m.set(k, String(v)),
    delete: async (k) => void m.delete(k),
    list: async ({ prefix }) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
}

const sha = async (s) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Kleiner Browser: merkt Cookies je Name, folgt keinen Weiterleitungen. */
async function setup({ secret } = {}) {
  const worker = await loadWorker();
  const env = { DATA: fakeKV(), ...(secret ? { PASSWORT: secret } : {}) };
  const jar = new Map();
  const ip = { value: '203.0.113.5' };
  const go = async (method, path, form, extraHeaders = {}) => {
    const headers = new Headers({ 'cf-connecting-ip': ip.value, ...extraHeaders });
    if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    let body;
    if (form) {
      body = new URLSearchParams(form);
      headers.set('content-type', 'application/x-www-form-urlencoded');
    }
    const res = await worker.fetch(new Request(`https://x.test${path}`, { method, headers, body, redirect: 'manual' }), env);
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = c.split(';');
      const [k, v] = pair.split('=');
      if (attrs.some((a) => /max-age=0/i.test(a))) jar.delete(k.trim());
      else jar.set(k.trim(), v);
    }
    return res;
  };
  return { env, jar, go, ip };
}

describe('Große Dateien (3D-Modelle) als statische Dateien', () => {
  it('liefert sie nur nach der Anmeldung, aus dem KV-Speicher (static:<pfad>), mit richtigem Typ', async () => {
    const { env, go } = await setup({ secret: 'geheim-123' });
    await env.DATA.put('static:/assets/modell.glb', 'glTF');
    const before = await go('GET', '/assets/modell.glb');
    expect(before.status).not.toBe(200);
    await go('POST', '/login', { password: 'geheim-123' });
    const r = await go('GET', '/assets/modell.glb');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('model/gltf-binary');
    expect(await r.text()).toBe('glTF');
    // fehlt die Datei im Speicher: 404 statt leerer Antwort
    await env.DATA.delete('static:/assets/modell.glb');
    expect((await go('GET', '/assets/modell.glb')).status).toBe(404);
  });
});

describe('Worker-Anmeldung (T-003)', () => {
  it('Einrichten, angemeldet bleiben, Abmelden beendet die Sitzung wirklich', async () => {
    const { env, jar, go } = await setup();
    await env.DATA.put('auth:setup', await sha('CODE1234'));
    const r = await go('POST', '/setup', { code: 'CODE1234', password: 'geheim-123', password2: 'geheim-123' });
    expect(r.status).toBe(303);
    expect(jar.has('__Host-mb_session')).toBe(true);
    const token = jar.get('__Host-mb_session');
    // im KV liegt nur der Hash der Sitzung, nicht das Cookie selbst
    expect([...env.DATA.m.keys()].some((k) => k.includes(token))).toBe(false);
    expect((await go('GET', '/api/status')).status).not.toBe(401);
    // Abmelden
    await go('GET', '/logout');
    expect(jar.has('__Host-mb_session')).toBe(false);
    // auch ein vorher gestohlenes Cookie gilt danach nicht mehr
    jar.set('__Host-mb_session', token);
    expect((await go('GET', '/api/status')).status).toBe(401);
  });

  it('„Überall abmelden“ beendet alle Geräte', async () => {
    const a = await setup({ secret: 'pass-wort-1' });
    await a.go('POST', '/login', { password: 'pass-wort-1', next: '/' });
    const tokenA = a.jar.get('__Host-mb_session');
    // zweites Gerät mit derselben Speicherung
    const b = await setup({ secret: 'pass-wort-1' });
    b.env.DATA = a.env.DATA;
    await b.go('POST', '/login', { password: 'pass-wort-1', next: '/' });
    expect((await a.go('GET', '/api/sessions')).status).toBe(200);
    expect((await (await a.go('GET', '/api/sessions')).json()).sessions).toHaveLength(2);
    expect((await a.go('DELETE', '/api/sessions')).status).toBe(200);
    expect((await b.go('GET', '/api/status')).status).toBe(401);
    a.jar.set('__Host-mb_session', tokenA);
    expect((await a.go('GET', '/api/status')).status).toBe(401);
  });

  it('neues Passwort macht alte Sitzungen ungültig', async () => {
    const { env, jar, go } = await setup({ secret: 'erstes-passwort' });
    await go('POST', '/login', { password: 'erstes-passwort', next: '/' });
    expect((await go('GET', '/api/status')).status).not.toBe(401);
    env.PASSWORT = 'zweites-passwort';
    expect((await go('GET', '/api/status')).status).toBe(401);
    expect(jar.has('__Host-mb_session')).toBe(true);
  });

  it('altes Cookie wird während der Übergangsfrist umgestellt, danach nicht mehr angenommen', async () => {
    const { env, jar, go } = await setup({ secret: 'pass-wort-1' });
    // Cookie wie vor T-003: HMAC des Passworts
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('pass-wort-1'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const legacy = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('mein-befinden-session-v1'))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    jar.set('mb_session', legacy);
    const r = await go('GET', '/api/status');
    expect(r.status).not.toBe(401);
    // umgestellt: neues Cookie da, altes gelöscht
    expect(jar.has('__Host-mb_session')).toBe(true);
    expect(jar.has('mb_session')).toBe(false);
    // nach Ablauf der Frist gilt das alte Cookie nicht mehr
    await env.DATA.put('auth:legacy-until', String(Date.now() - 1000));
    jar.clear();
    jar.set('mb_session', legacy);
    expect((await go('GET', '/api/status')).status).toBe(401);
  });

  it('Fehlversuche: je Adresse nach 10 gesperrt, insgesamt nach 100', async () => {
    const { go, ip } = await setup({ secret: 'pass-wort-1' });
    for (let i = 0; i < 10; i++) expect((await go('POST', '/login', { password: 'falsch', next: '/' })).status).toBe(401);
    expect((await go('POST', '/login', { password: 'pass-wort-1', next: '/' })).status).toBe(429);
    // andere Adressen: verteiltes Raten
    for (let i = 0; i < 90; i++) {
      ip.value = `198.51.100.${i}`;
      await go('POST', '/login', { password: 'falsch', next: '/' });
    }
    ip.value = '192.0.2.1';
    expect((await go('POST', '/login', { password: 'pass-wort-1', next: '/' })).status).toBe(429);
  });

  it('Browser-Regeln (CSP) auf App- und Anmeldeseiten; Health-Schlüssel auch per Header', async () => {
    const { env, go } = await setup({ secret: 'pass-wort-1' });
    const login = await go('GET', '/login');
    expect(login.headers.get('content-security-policy')).toMatch(/default-src 'self'/);
    expect(login.headers.get('strict-transport-security')).toMatch(/max-age=/);
    await go('POST', '/login', { password: 'pass-wort-1', next: '/' });
    const app = await go('GET', '/');
    expect(app.status).toBe(200);
    expect(app.headers.get('content-security-policy')).toMatch(/connect-src 'self' https:\/\/api\.open-meteo\.com/);
    // 3D-Modelle brauchen WebAssembly (Meshopt), aber kein eval für JavaScript
    expect(app.headers.get('content-security-policy')).toMatch(/script-src 'self' 'wasm-unsafe-eval'(;|$)/);
    expect(app.headers.get('content-security-policy')).not.toMatch(/'unsafe-eval'/);
    await env.DATA.put('auth:healthkey', await sha('hk-123'));
    expect((await go('POST', '/api/wake', undefined, { authorization: 'Bearer hk-123' })).status).toBe(200);
    expect((await go('POST', '/api/wake?key=falsch')).status).toBe(401);
  });
});
