import { describe, expect, it } from 'vitest';
import { browser, fakeKV, loadWorker, sha } from './workerHarness';

/**
 * T-003: Anmeldung des Workers (scripts/worker-template.js) – zufällige Sitzungen, Abmelden,
 * „Überall abmelden“, Passwortwechsel, Übergang alter Cookies, Fehlversuch-Sperre, Browser-Regeln.
 * Ohne D1 (KV-Modus); nur synthetische Werte.
 */

/** Kleiner Browser (siehe workerHarness): merkt Cookies je Name, folgt keinen Weiterleitungen. */
async function setup({ secret } = {}) {
  const worker = await loadWorker({
    files: {
      '/index.html': { type: 'text/html; charset=utf-8', text: '<!doctype html><title>App</title>' },
      '/assets/modell.glb': { type: 'model/gltf-binary', external: true },
    },
  });
  const env = { DATA: fakeKV(), ...(secret ? { PASSWORT: secret } : {}) };
  const b = browser(worker, env);
  const go = (method, path, form, headers, body) => b.go(method, path, { form, headers, body });
  return { env, jar: b.jar, go, ip: b.ip };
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

describe('Health-Eingang (Kurzbefehl) und Adressen', () => {
  it('Schlüssel erneuern: der alte Schlüssel gilt danach nicht mehr, der neue schon', async () => {
    const { env, go } = await setup({ secret: 'pass-wort-1' });
    // einen Schlüssel gibt es nur angemeldet
    expect((await go('POST', '/api/health-key')).status).toBe(401);
    await go('POST', '/login', { password: 'pass-wort-1', next: '/' });
    const first = (await (await go('POST', '/api/health-key')).json()).key;
    const second = (await (await go('POST', '/api/health-key')).json()).key;
    expect(second).not.toBe(first);
    const send = (key) => go('POST', '/api/health', undefined, { authorization: `Bearer ${key}` }, '{"steps":1234}');
    expect((await send(first)).status).toBe(401);
    expect((await go('POST', `/api/wake?key=${first}`)).status).toBe(401);
    expect((await send(second)).status).toBe(200);
    expect([...env.DATA.m.keys()].filter((k) => k.startsWith('healthin:'))).toHaveLength(1);
    // leer oder ohne Schlüssel: abgelehnt
    expect((await go('POST', '/api/health', undefined, { authorization: `Bearer ${second}` }, ' ')).status).toBe(400);
    expect((await go('POST', '/api/health', undefined, {}, '{"steps":1}')).status).toBe(401);
  });

  it('Eingang: nur angemeldet lesbar; Löschen trifft nur healthin:-Einträge', async () => {
    const { env, go } = await setup({ secret: 'pass-wort-1' });
    await env.DATA.put('auth:healthkey', await sha('hk-xyz'));
    await env.DATA.put('healthin:1', '{"steps":1000}');
    expect((await go('GET', '/api/health-inbox')).status).toBe(401);
    expect((await go('DELETE', '/api/health-inbox?id=healthin:1')).status).toBe(401);
    expect(env.DATA.m.has('healthin:1')).toBe(true);
    await go('POST', '/login', { password: 'pass-wort-1', next: '/' });
    const inbox = await (await go('GET', '/api/health-inbox')).json();
    expect(inbox.items).toEqual([{ id: 'healthin:1', text: '{"steps":1000}' }]);
    // andere Schlüssel lassen sich über den Eingang nicht löschen
    expect((await go('DELETE', '/api/health-inbox?id=auth:healthkey')).status).toBe(200);
    expect(env.DATA.m.has('auth:healthkey')).toBe(true);
    expect((await go('DELETE', '/api/health-inbox?id=healthin:1')).status).toBe(200);
    expect(env.DATA.m.has('healthin:1')).toBe(false);
  });

  it('kaputte Prozent-Kodierung in der Adresse ergibt 400 statt eines Absturzes', async () => {
    const { go } = await setup({ secret: 'pass-wort-1' });
    expect((await go('GET', '/%E0')).status).toBe(400);
    expect((await go('GET', '/api/%E0%A4%A')).status).toBe(400);
  });
});

describe('Rücksprung nach der Anmeldung (V-12): keine offene Weiterleitung', () => {
  const evil = ['/\\evil.example', '/\t/evil.example', '//evil.example', '/\\/evil.example', 'https://evil.example/', '/\n/evil.example'];

  it('GET /login mit bestehender Sitzung leitet nur innerhalb der App weiter', async () => {
    const { go } = await setup({ secret: 'pass-wort-1' });
    await go('POST', '/login', { password: 'pass-wort-1', next: '/' });
    for (const n of evil) {
      const r = await go('GET', `/login?next=${encodeURIComponent(n)}`);
      expect(r.status).toBe(303);
      expect(new URL(r.headers.get('location')).origin, n).toBe('https://x.test');
      expect(new URL(r.headers.get('location')).pathname, n).toBe('/');
    }
    const ok = await go('GET', `/login?next=${encodeURIComponent('/#/mehr')}`);
    expect(ok.headers.get('location')).toBe('https://x.test/#/mehr');
  });

  it('POST /login leitet nur innerhalb der App weiter, gültiger Rücksprung bleibt erhalten', async () => {
    for (const n of evil) {
      const { go } = await setup({ secret: 'pass-wort-1' });
      const r = await go('POST', '/login', { password: 'pass-wort-1', next: n });
      expect(r.status).toBe(303);
      expect(r.headers.get('location'), n).toBe('/');
    }
    const { go } = await setup({ secret: 'pass-wort-1' });
    const r = await go('POST', '/login', { password: 'pass-wort-1', next: '/#/mehr' });
    expect(r.headers.get('location')).toBe('/#/mehr');
    // falsches Passwort: Rücksprung im Formular ist ebenfalls bereinigt
    const { go: go2 } = await setup({ secret: 'pass-wort-1' });
    const page = await (await go2('POST', '/login', { password: 'falsch', next: '/\\evil.example' })).text();
    expect(page).toContain('name="next" value="/"');
  });
});
