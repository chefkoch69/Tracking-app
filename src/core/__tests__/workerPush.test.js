import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { browser, fakeD1, fakeKV, loadWorkerModule } from './workerHarness';

/**
 * V-13: Erinnerungen (Web Push) im Worker – ein kaputtes Abo hält die anderen nicht auf, abgemeldete
 * Abos werden entfernt, nur https-Endpunkte werden angenommen, remind() sendet einmal im Zeitfenster
 * und nicht kurz nach einem Eintrag. Push-Dienst ist ein fetch-Stub; nur synthetische Werte.
 */

let vapid;
beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  vapid = { VAPID_PRIVATE: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)), VAPID_PUBLIC: 'synthetischer-schluessel' };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Push-Dienst: Antwort je Endpunkt (Zahl = Status, 'throw' = Netzfehler). */
function pushService(answers) {
  const calls = [];
  vi.stubGlobal('fetch', async (url, init) => {
    calls.push({ url: String(url), auth: init?.headers?.Authorization });
    const a = answers[String(url)] ?? 201;
    if (a === 'throw') throw new TypeError('network down');
    return new Response(null, { status: a });
  });
  return calls;
}

async function setup({ db = false } = {}) {
  const W = await loadWorkerModule({ exports: ['handleApi'] });
  const env = { DATA: fakeKV(), PASSWORT: 'pass-wort-1', ...vapid, ...(db ? { DB: fakeD1() } : {}) };
  const b = browser(W.default, env);
  await b.go('POST', '/login', { form: { password: 'pass-wort-1' } });
  const subscribe = (endpoint) => b.go('POST', '/api/push', { body: JSON.stringify({ subscription: { endpoint } }), headers: { 'content-type': 'application/json' } });
  return { W, env, go: b.go, subscribe };
}

describe('Push-Versand (V-13)', () => {
  it('ein werfendes Abo blockiert die anderen nicht; 410 entfernt das Abo', async () => {
    const { env, go, subscribe } = await setup();
    for (const e of ['https://push.example/a', 'https://push.example/kaputt', 'https://push.example/weg', 'https://push.example/b']) expect((await subscribe(e)).status).toBe(200);
    const calls = pushService({ 'https://push.example/kaputt': 'throw', 'https://push.example/weg': 410 });
    const r = await go('POST', '/api/push/test');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ sent: 2, failed: 1 });
    expect(calls).toHaveLength(4);
    expect(calls[0].auth).toMatch(/^vapid t=.+, k=synthetischer-schluessel$/);
    const left = await Promise.all([...env.DATA.m.keys()].filter((k) => k.startsWith('push:sub:')).map((k) => env.DATA.get(k, 'json')));
    expect(left.map((s) => s.endpoint).sort()).toEqual(['https://push.example/a', 'https://push.example/b', 'https://push.example/kaputt']);
  });

  it('nimmt nur https-Endpunkte unter 1 KB an; Einstellungen ohne Abo bleiben möglich', async () => {
    const { env, subscribe, go } = await setup();
    for (const bad of ['http://push.example/a', 'javascript:alert(1)', 'kein-url', `https://push.example/${'x'.repeat(1100)}`, 42]) {
      expect((await subscribe(bad)).status, String(bad).slice(0, 30)).toBe(400);
    }
    expect([...env.DATA.m.keys()].some((k) => k.startsWith('push:sub:'))).toBe(false);
    const r = await go('POST', '/api/push', { body: JSON.stringify({ times: ['08:00', 'quatsch'], enabled: true }), headers: { 'content-type': 'application/json' } });
    expect(r.status).toBe(200);
    expect(await env.DATA.get('push:settings', 'json')).toMatchObject({ times: ['08:00'], enabled: true });
  });

  it('remind(): sendet einmal im Zeitfenster, nicht doppelt, nicht außerhalb und nicht kurz nach einem Eintrag', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T07:00:00Z'));
    const { W, env, subscribe, go } = await setup({ db: true });
    await subscribe('https://push.example/a');
    await go('POST', '/api/push', { body: JSON.stringify({ times: ['08:00', '20:00'], tz: 'UTC' }), headers: { 'content-type': 'application/json' } });
    const calls = pushService({});
    const tick = async (iso) => {
      vi.setSystemTime(new Date(iso));
      const waits = [];
      await W.default.scheduled({}, env, { waitUntil: (p) => waits.push(p) });
      await Promise.all(waits);
    };
    await tick('2026-11-20T07:59:00Z'); // vor dem Fenster
    expect(calls).toHaveLength(0);
    await tick('2026-11-20T08:05:00Z'); // im Fenster
    expect(calls).toHaveLength(1);
    await tick('2026-11-20T08:10:00Z'); // gleiches Fenster: nicht nochmal
    expect(calls).toHaveLength(1);
    await tick('2026-11-20T08:20:00Z'); // nach dem Fenster
    expect(calls).toHaveLength(1);
    // Ruhezeit: vor 30 Minuten eingetragen → keine Erinnerung um 20:00
    const ts = '2026-11-20T19:35:00.000Z';
    const put = await go('PUT', '/api/doc?path=entries/2026-W47&rev=0', { body: JSON.stringify({ week: '2026-W47', items: { e1: { id: 'e1', timestamp: ts, values: {} } } }) });
    expect(put.status).toBe(200);
    await tick('2026-11-20T20:05:00Z');
    expect(calls).toHaveLength(1);
    // ausgeschaltet → nichts
    await go('POST', '/api/push', { body: JSON.stringify({ enabled: false }), headers: { 'content-type': 'application/json' } });
    await tick('2026-11-21T08:05:00Z');
    expect(calls).toHaveLength(1);
  });
});
