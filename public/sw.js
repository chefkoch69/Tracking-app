// Minimaler Service Worker: Offline-Cache (network-first) und Klick auf Benachrichtigungen.
// v5: einmal alles neu – ältere Fassungen konnten Fehlerseiten oder die Anmeldeseite unter
// Asset-Adressen enthalten.
const CACHE = 'byot-v5';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

/** Nur echte, vollständige Antworten dieser App aufheben – keine Fehlerseiten, keine Weiterleitungen (z. B. zur Anmeldung). */
const cacheable = (res) => !!res && res.ok && res.type === 'basic' && !res.redirected;
const isHtml = (res) => (res.headers.get('content-type') || '').includes('text/html');

/** Ordner der gebauten Dateien, z. B. „/assets/“ (bzw. „/<repo>/assets/“ auf GitHub Pages). */
const assetsPath = () => new URL('assets/', self.registration.scope).pathname;
/** Gebaute Dateien haben einen 8-stelligen Inhalts-Hash im Namen, z. B. „Body3D-Dayavqcm.js“. */
const HASHED = /[\w.-]+-[\w-]{8}\.(?:js|css|glb|woff2?|ttf|png|jpe?g|svg|webp|wasm)/g;

let prunedFor = null;
/**
 * Alte Build-Dateien aufräumen (V-18): Mit jeder Version bekommen die Dateien neue Namen; ohne
 * Aufräumen sammeln sich Skripte und 3D-Modelle (bis 1,9 MB je Datei) auf dem Handy. Behalten wird,
 * was die neue index.html braucht – auch indirekt (Skript → nachgeladener Teil → 3D-Modell, CSS → Schrift).
 * Klappt das Nachverfolgen nicht vollständig (offline), wird nichts gelöscht.
 */
async function pruneAssets(html) {
  const main = html.match(/assets\/(index-[\w-]+\.js)/)?.[1];
  if (!main || main === prunedFor) return;
  const base = assetsPath();
  const cache = await caches.open(CACHE);
  const needed = new Set();
  const queue = [];
  const scan = (text) => {
    for (const [name] of text.matchAll(HASHED)) {
      if (needed.has(name)) continue;
      needed.add(name);
      if (/\.(?:js|css)$/.test(name)) queue.push(name);
    }
  };
  scan(html);
  while (queue.length) {
    const url = new URL(base + queue.shift(), self.registration.scope).href;
    let res = await cache.match(url);
    if (!res) {
      try {
        res = await fetch(url);
      } catch {
        return; // offline: lieber nichts löschen
      }
      if (!cacheable(res)) continue; // gibt es nicht (z. B. zufälliger Treffer im Code)
      await cache.put(url, res.clone());
    }
    scan(await res.text());
  }
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith(base) && !needed.has(path.slice(base.length))) await cache.delete(req);
  }
  prunedFor = main;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Daten und Anmeldung nie aus dem Zwischenspeicher – immer direkt vom Server.
  if (/^\/(api|login|logout)(\/|$|\?)/.test(url.pathname)) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (cacheable(res)) {
          const copy = res.clone();
          const page = isHtml(res) ? res.clone() : null;
          e.waitUntil(
            caches
              .open(CACHE)
              .then((c) => c.put(req, copy))
              .then(() => page && page.text().then(pruneAssets))
              .catch(() => undefined),
          );
        }
        return res;
      })
      // Offline: aus dem Zwischenspeicher. Die Startseite als Ersatz nur für Seitenaufrufe –
      // nie HTML für ein fehlendes Skript oder Bild.
      .catch(() =>
        caches
          .match(req)
          .then((r) => r || (req.mode === 'navigate' ? caches.match('./') : undefined))
          .then((r) => r || Response.error()),
      ),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '#/', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(target);
          return c.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

// Erinnerung vom Server (ohne Inhalt): freundlicher Text je nach Tageszeit, Zahl am App-Symbol.
const NUDGES = {
  morning: ['Guten Morgen ☀', 'Wie hast du geschlafen? Ein Tipp reicht.'],
  day: ['Kurzer Check 🌿', 'Wie geht’s dir gerade? Dauert 5 Sekunden.'],
  evening: ['Bevor der Tag endet 🌙', 'Wie war dein Tag? Ein Tipp reicht.'],
};
self.addEventListener('push', (e) => {
  const h = new Date().getHours();
  const [title, body] = h < 11 ? NUDGES.morning : h < 18 ? NUDGES.day : NUDGES.evening;
  e.waitUntil(
    Promise.all([
      self.registration.showNotification(title, { body, tag: 'checkin', icon: './icon-192.png', badge: './icon-192.png', data: { url: '#/' } }),
      self.navigator.setAppBadge ? self.navigator.setAppBadge(1).catch(() => undefined) : undefined,
    ]),
  );
});
