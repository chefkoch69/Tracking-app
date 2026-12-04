import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * V-18: Service Worker (public/sw.js) – nur gültige Antworten cachen, Startseite als Ersatz nur für
 * Seitenaufrufe, alte Build-Dateien beim Laden einer neuen index.html aufräumen.
 * Der Service Worker läuft mit nachgebildetem self/caches/fetch; nur synthetische Inhalte.
 */

const ORIGIN = 'https://app.test';

function fakeCaches() {
  const stores = new Map();
  const key = (r) => (typeof r === 'string' ? new URL(r, `${ORIGIN}/`).href : r.url);
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      m,
      match: async (r) => m.get(key(r))?.clone(),
      put: async (r, res) => void m.set(key(r), res),
      keys: async () => [...m.keys()].map((url) => ({ url })),
      delete: async (r) => m.delete(key(r)),
    };
  };
  return {
    stores,
    open,
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
    match: async (r) => {
      for (const m of stores.values()) if (m.has(key(r))) return m.get(key(r)).clone();
      return undefined;
    },
  };
}

/** Antwort wie vom eigenen Server (type „basic“). */
function res(body, { status = 200, type = 'text/html', redirected = false } = {}) {
  const r = new Response(body, { status, headers: { 'content-type': type } });
  Object.defineProperty(r, 'type', { value: 'basic' });
  Object.defineProperty(r, 'redirected', { value: redirected });
  return r;
}

function loadSw(server) {
  const listeners = {};
  const caches = fakeCaches();
  const fetched = [];
  const self = {
    addEventListener: (t, f) => (listeners[t] = f),
    registration: { scope: `${ORIGIN}/` },
    clients: { claim: async () => undefined },
    skipWaiting: () => undefined,
  };
  const fetch = async (r) => {
    const url = typeof r === 'string' ? r : r.url;
    fetched.push(url);
    const answer = server.online === false ? 'offline' : server.files[url];
    if (answer === 'offline' || server.online === false) throw new TypeError('Failed to fetch');
    if (!answer) return res('Nicht gefunden', { status: 404, type: 'text/plain' });
    return typeof answer === 'function' ? answer() : res(answer.body, answer);
  };
  new Function('self', 'caches', 'fetch', 'location', 'Response', readFileSync('public/sw.js', 'utf8'))(self, caches, fetch, { origin: ORIGIN }, Response);
  /** Anfrage durch den Service Worker schicken; wartet auch auf Hintergrundarbeit (waitUntil). */
  const request = async (path, { mode = 'cors' } = {}) => {
    const waits = [];
    let response;
    const ev = {
      request: { url: `${ORIGIN}${path}`, method: 'GET', mode },
      respondWith: (p) => (response = p),
      waitUntil: (p) => waits.push(p),
    };
    listeners.fetch(ev);
    const r = await response;
    // Hintergrundarbeit kann weitere waitUntil-Aufrufe anstoßen
    for (let i = 0; i < waits.length; i++) await waits[i];
    return r;
  };
  /** Übernimmt der Service Worker diese Anfrage überhaupt? */
  const handled = (path) => {
    let used = false;
    listeners.fetch({ request: { url: `${ORIGIN}${path}`, method: 'GET', mode: 'cors' }, respondWith: (p) => ((used = true), p.catch(() => undefined)), waitUntil: () => undefined });
    return used;
  };
  /** Nur die Antwort, ohne auf die Hintergrundarbeit zu warten. */
  const respond = (path, { mode = 'cors', cache = 'default' } = {}) => {
    let response;
    listeners.fetch({ request: { url: `${ORIGIN}${path}`, method: 'GET', mode, cache }, respondWith: (p) => (response = p), waitUntil: () => undefined });
    return response;
  };
  return { request, respond, handled, caches, fetched, store: async () => (await caches.open('byot-v5')).m };
}

const html = (main, css) => `<!doctype html><script type="module" src="./assets/${main}"></script><link rel="stylesheet" href="./assets/${css}">`;

describe('Service Worker: nur gültige Antworten cachen (V-18)', () => {
  it('404, 500 und Weiterleitungen (Anmeldeseite) landen nicht im Zwischenspeicher', async () => {
    const server = {
      files: {
        [`${ORIGIN}/assets/gut-AAAAAAAA.js`]: { body: 'ok', type: 'text/javascript' },
        [`${ORIGIN}/assets/kaputt-BBBBBBBB.js`]: { body: 'Fehler', status: 500, type: 'text/plain' },
        [`${ORIGIN}/assets/umgeleitet-CCCCCCCC.js`]: { body: '<form>Anmelden</form>', redirected: true },
      },
    };
    const sw = loadSw(server);
    await sw.request('/assets/gut-AAAAAAAA.js');
    await sw.request('/assets/fehlt-DDDDDDDD.js');
    await sw.request('/assets/kaputt-BBBBBBBB.js');
    await sw.request('/assets/umgeleitet-CCCCCCCC.js');
    expect([...(await sw.store()).keys()]).toEqual([`${ORIGIN}/assets/gut-AAAAAAAA.js`]);
    // Daten und Anmeldung gehen nie über den Service Worker
    for (const p of ['/api/docs', '/login?next=%2F', '/logout']) expect(sw.handled(p), p).toBe(false);
    expect(sw.handled('/assets/gut-AAAAAAAA.js')).toBe(true);
  });

  it('offline: fehlendes Skript bekommt kein HTML; Seitenaufruf bekommt die gespeicherte Startseite', async () => {
    const server = { files: { [`${ORIGIN}/`]: { body: html('index-AAAAAAAA.js', 'index-BBBBBBBB.css') } } };
    const sw = loadSw(server);
    await sw.request('/', { mode: 'navigate' });
    server.online = false;
    const js = await sw.request('/assets/neu-EEEEEEEE.js');
    expect(js.type).toBe('error');
    const page = await sw.request('/', { mode: 'navigate' });
    expect(await page.text()).toContain('index-AAAAAAAA.js');
    const deep = await sw.request('/irgendwo', { mode: 'navigate' });
    expect(await deep.text()).toContain('index-AAAAAAAA.js');
  });
});

describe('Service Worker: alte Build-Dateien aufräumen (V-18)', () => {
  it('neue index.html: nicht mehr benutzte Dateien weg, benutzte (auch 3D-Modell und Schrift) bleiben', async () => {
    const v1 = {
      [`${ORIGIN}/`]: { body: html('index-AAAAAAAA.js', 'index-CSS11111.css') },
      [`${ORIGIN}/assets/index-AAAAAAAA.js`]: { body: 'import("./Body3D-OLD11111.js")', type: 'text/javascript' },
      [`${ORIGIN}/assets/index-CSS11111.css`]: { body: 'src:url(./font-FONT1111.woff2)', type: 'text/css' },
      [`${ORIGIN}/assets/Body3D-OLD11111.js`]: { body: 'new URL("body-MODEL111.glb", import.meta.url)', type: 'text/javascript' },
      [`${ORIGIN}/assets/body-MODEL111.glb`]: { body: 'glTF', type: 'model/gltf-binary' },
      [`${ORIGIN}/assets/font-FONT1111.woff2`]: { body: 'wOF2', type: 'font/woff2' },
    };
    const server = { files: { ...v1 } };
    const sw = loadSw(server);
    for (const p of ['/', '/assets/index-AAAAAAAA.js', '/assets/index-CSS11111.css', '/assets/Body3D-OLD11111.js', '/assets/body-MODEL111.glb', '/assets/font-FONT1111.woff2']) await sw.request(p, { mode: p === '/' ? 'navigate' : 'cors' });
    expect((await sw.store()).size).toBe(6);

    // neue Version: neues Hauptskript und neuer Body3D-Teil, 3D-Modell und Schrift unverändert
    server.files = {
      [`${ORIGIN}/`]: { body: html('index-NEW22222.js', 'index-CSS11111.css') },
      [`${ORIGIN}/assets/index-NEW22222.js`]: { body: 'import("./Body3D-NEW22222.js")', type: 'text/javascript' },
      [`${ORIGIN}/assets/index-CSS11111.css`]: v1[`${ORIGIN}/assets/index-CSS11111.css`],
      [`${ORIGIN}/assets/Body3D-NEW22222.js`]: { body: 'new URL("body-MODEL111.glb", import.meta.url)', type: 'text/javascript' },
      [`${ORIGIN}/assets/body-MODEL111.glb`]: v1[`${ORIGIN}/assets/body-MODEL111.glb`],
      [`${ORIGIN}/assets/font-FONT1111.woff2`]: v1[`${ORIGIN}/assets/font-FONT1111.woff2`],
    };
    await sw.request('/', { mode: 'navigate' });
    const keys = [...(await sw.store()).keys()].map((u) => u.slice(ORIGIN.length)).sort();
    expect(keys).toEqual([
      '/',
      '/assets/Body3D-NEW22222.js',
      '/assets/body-MODEL111.glb',
      '/assets/font-FONT1111.woff2',
      '/assets/index-CSS11111.css',
      '/assets/index-NEW22222.js',
    ]);
  });

  it('kann das Nachverfolgen nicht abgeschlossen werden (offline), wird nichts gelöscht', async () => {
    const server = {
      files: {
        [`${ORIGIN}/`]: { body: html('index-AAAAAAAA.js', 'index-CSS11111.css') },
        [`${ORIGIN}/assets/alt-OLD11111.js`]: { body: 'x', type: 'text/javascript' },
      },
    };
    const sw = loadSw(server);
    await sw.request('/assets/alt-OLD11111.js');
    // Startseite kommt noch, die Skripte nicht mehr (Verbindung bricht ab)
    const page = server.files[`${ORIGIN}/`];
    server.files = { [`${ORIGIN}/`]: page, [`${ORIGIN}/assets/index-AAAAAAAA.js`]: 'offline' };
    await sw.request('/', { mode: 'navigate' });
    expect([...(await sw.store()).keys()]).toContain(`${ORIGIN}/assets/alt-OLD11111.js`);
  });
});

describe('Service Worker: schneller Start bei schwachem Netz (Smooth GLOBAL-5)', () => {
  afterEach(() => vi.useRealTimers());

  it('gebaute Dateien mit Hash kommen aus dem Zwischenspeicher, ohne aufs Netz zu warten', async () => {
    const server = { files: { [`${ORIGIN}/assets/index-AAAAAAAA.js`]: { body: 'v1', type: 'text/javascript' } } };
    const sw = loadSw(server);
    await sw.request('/assets/index-AAAAAAAA.js');
    const before = sw.fetched.length;
    const again = await sw.request('/assets/index-AAAAAAAA.js');
    expect(await again.text()).toBe('v1');
    expect(sw.fetched.length).toBe(before);
    // Dateien ohne Hash (z. B. Manifest) weiter zuerst vom Netz
    server.files[`${ORIGIN}/manifest.webmanifest`] = { body: '{}', type: 'application/manifest+json' };
    await sw.request('/manifest.webmanifest');
    await sw.request('/manifest.webmanifest');
    expect(sw.fetched.filter((u) => u.endsWith('manifest.webmanifest')).length).toBe(2);
  });

  it('Startseite: nach 1,5 s ohne Antwort kommt die gespeicherte Fassung; die frische wird danach abgelegt', async () => {
    const server = { files: { [`${ORIGIN}/`]: { body: html('index-AAAAAAAA.js', 'index-BBBBBBBB.css') } } };
    const sw = loadSw(server);
    await sw.request('/', { mode: 'navigate' });
    vi.useFakeTimers();
    server.files[`${ORIGIN}/`] = () => new Promise((r) => setTimeout(() => r(res(html('index-NEWNEWNE.js', 'index-BBBBBBBB.css'))), 5000));
    let page;
    void sw.respond('/', { mode: 'navigate' }).then((r) => (page = r));
    await vi.advanceTimersByTimeAsync(1200);
    expect(page).toBeUndefined();
    await vi.advanceTimersByTimeAsync(400);
    expect(await page.text()).toContain('index-AAAAAAAA.js');
    // das Netz läuft weiter und legt die neue Fassung ab
    await vi.advanceTimersByTimeAsync(3600);
    await vi.waitFor(async () => expect(await (await sw.store()).get(`${ORIGIN}/`).clone().text()).toContain('index-NEWNEWNE.js'));
    const stored = await (await sw.store()).get(`${ORIGIN}/`).clone().text();
    expect(stored).toContain('index-NEWNEWNE.js');
  });

  it('Prüfung mit „no-store“ (App neu laden) bekommt offline nie die gespeicherte Seite (GLOBAL-4)', async () => {
    const server = { files: { [`${ORIGIN}/`]: { body: html('index-AAAAAAAA.js', 'index-BBBBBBBB.css') } } };
    const sw = loadSw(server);
    await sw.request('/', { mode: 'navigate' });
    server.online = false;
    expect((await sw.respond('/', { cache: 'no-store' })).type).toBe('error');
    // normale Anfragen fallen offline weiter auf den Zwischenspeicher zurück
    expect(await (await sw.respond('/')).text()).toContain('index-AAAAAAAA.js');
  });

  it('Startseite ohne gespeicherte Fassung wartet aufs Netz statt eine Fehlerseite zu zeigen', async () => {
    vi.useFakeTimers();
    const server = { files: { [`${ORIGIN}/`]: () => new Promise((r) => setTimeout(() => r(res(html('index-AAAAAAAA.js', 'index-BBBBBBBB.css'))), 3000)) } };
    const sw = loadSw(server);
    const p = sw.request('/', { mode: 'navigate' });
    await vi.advanceTimersByTimeAsync(3500);
    expect(await (await p).text()).toContain('index-AAAAAAAA.js');
  });
});
