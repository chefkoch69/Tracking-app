// Cloudflare Worker für „Mein Befinden“ – wird von scripts/build-worker.mjs mit den App-Dateien
// (Konstante FILES) zu dist-worker/worker.js zusammengesetzt.
//
// - Ohne Passwort kommt niemand hinein. Festgelegt wird es einmalig in der App (/setup) mit einem
//   Einrichtungs-Code, dessen Hash im Speicher liegt (auth:setup); gespeichert wird nur ein PBKDF2-Hash.
//   Ein Cloudflare-Geheimnis PASSWORT geht ebenfalls (Notweg); ohne beides bleibt die App gesperrt.
// - Nach der Anmeldung bekommt das Gerät eine eigene, zufällige Sitzung (Cookie __Host-mb_session,
//   1 Jahr; gespeichert wird im KV nur ihr Hash). Abmelden beendet sie wirklich, „Überall abmelden“
//   beendet alle. Ein neues Passwort macht alle Sitzungen ungültig (T-003).
// - Tagebuch-Daten (/api/docs, /api/doc): Datenbank D1 (Bindung DB) mit Revision je Dokument
//   (T-001, Konflikte ergeben 409) und früheren Fassungen (doc_versions) – nur angemeldet.
//   Ohne D1 (lokaler Test) dient der KV-Speicher als Ablage, dann ohne Revisionen.
// - KV-Speicher (Bindung DATA): Anmeldung (auth:*, sess:*, fail:*), Dokumente der Vorgeschichte
//   (file:*, gelöschte 30 Tage im Papierkorb trash:file:*), Health-Eingang des Kurzbefehls (healthin:*), Erinnerungen (push:*) und große
//   3D-Modelle (static:*).

/* global FILES */
const PUBLIC = new Set(['/icon-180.png', '/icon-192.png', '/icon-512.png', '/icon.svg', '/manifest.webmanifest']);
/** Frühere, aus dem Passwort abgeleitete Sitzung – nur noch während einer Übergangsfrist gültig. */
const LEGACY_COOKIE = 'mb_session';
/** Neue Sitzung: zufällig, je Gerät, widerrufbar. __Host- = nur über HTTPS, nur diese Domain. */
const COOKIE = '__Host-mb_session';
/** So lange nach der ersten neuen Sitzung werden alte Cookies noch umgestellt (Geräte, die selten öffnen). */
const LEGACY_GRACE = 60 * 60 * 24 * 30;
/** Fehlversuche insgesamt (alle Adressen) pro Stunde, bevor die Anmeldung kurz gesperrt wird. */
const MAX_FAILS_ALL = 100;
const YEAR = 60 * 60 * 24 * 365;
const MAX_FAILS = 10;
const enc = new TextEncoder();
const decoded = new Map();

function fileBody(path, f) {
  if (f.text !== undefined) return f.text;
  if (!decoded.has(path)) decoded.set(path, Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)));
  return decoded.get(path);
}

const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000',
  'permissions-policy': 'camera=(), payment=(), usb=(), geolocation=(self), microphone=(self)',
};
/**
 * Browser-Regeln für die App-Seiten (T-003): Skripte, Schriften und Daten nur von hier;
 * nach außen nur Open-Meteo (Wetter). Inline-Stile sind nötig (React style-Attribute, Anmeldeseite).
 */
const CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval': nur WebAssembly (Entpacken der 3D-Modelle, Meshopt) – kein eval für JavaScript
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/** Große Dateien (3D-Modelle) liegen im KV-Speicher unter static:<pfad> (scripts/upload-static.mjs). */
async function externalBody(env, path) {
  if (!env?.DATA) return null;
  return env.DATA.get(`static:${path}`, 'stream');
}

async function serveFile(request, path, env) {
  if (path.endsWith('/')) path += 'index.html';
  let f = FILES[path];
  if (!f && !path.includes('.', path.lastIndexOf('/'))) {
    path = '/index.html';
    f = FILES[path];
  }
  if (!f) return new Response('Nicht gefunden', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY } });
  const fresh = path === '/index.html' || path === '/sw.js' || path === '/manifest.webmanifest';
  let body = null;
  if (f.external) {
    body = await externalBody(env, path);
    if (!body) return new Response('Datei nicht verfügbar', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY } });
    if (request.method === 'HEAD') body = null;
  } else if (request.method !== 'HEAD') body = fileBody(path, f);
  return new Response(body, {
    headers: {
      'content-type': f.type,
      'cache-control': fresh ? 'no-cache' : 'public, max-age=31536000, immutable',
      ...SECURITY,
      ...(f.type.startsWith('text/html') ? { 'content-security-policy': CSP } : {}),
    },
  });
}

// ---------- Anmeldung ----------

const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function sessionToken(password) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode('mein-befinden-session-v1')));
}

function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function samePassword(given, expected) {
  // Über Hashes vergleichen: gleiche Länge, keine Rückschlüsse aus der Laufzeit.
  const h = async (s) => b64url(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  return same(await h(given), await h(expected));
}

function readCookie(request, name) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function pbkdf2(password, saltB64) {
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256));
}
async function sha(s) {
  return b64url(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

/** Woran das Passwort geprüft wird: Cloudflare-Geheimnis oder in der App festgelegt (gespeichert als Hash). */
async function passwordState(env) {
  if (env.PASSWORT) return { kind: 'secret', key: env.PASSWORT };
  const rec = env.DATA ? await env.DATA.get('auth:pw', 'json') : null;
  return rec ? { kind: 'kv', key: rec.hash, rec } : null;
}
async function checkPassword(state, given) {
  if (state.kind === 'secret') return samePassword(given, state.key);
  return same(await pbkdf2(given, state.rec.salt), state.rec.hash);
}

/** Fingerabdruck des aktuellen Passworts – Sitzungen gelten nur, solange er sich nicht ändert. */
const pwPrint = async (state) => (await sha(`pw:${state.key}`)).slice(0, 16);

/** Set-Cookie-Wert, der ein Cookie im Browser löscht. */
const clearCookie = (name) => `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** Neue zufällige Sitzung anlegen; liefert den Set-Cookie-Wert. */
async function newSession(env, state, request) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const rec = { pw: await pwPrint(state), created: new Date().toISOString(), seen: new Date().toISOString(), ua: (request.headers.get('user-agent') || '').slice(0, 120) };
  await env.DATA.put(`sess:${await sha(token)}`, JSON.stringify(rec), { expirationTtl: YEAR });
  // Übergangsfrist für alte Cookies starten (einmalig)
  if (!(await env.DATA.get('auth:legacy-until'))) await env.DATA.put('auth:legacy-until', String(Date.now() + LEGACY_GRACE * 1000));
  return `${COOKIE}=${token}; Path=/; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * Angemeldet? Ergebnis: { ok, upgrade? }. `upgrade` = Set-Cookie für ein Gerät, das noch das alte,
 * aus dem Passwort abgeleitete Cookie hatte (während der Übergangsfrist automatisch umgestellt).
 */
async function signedIn(request, env, state) {
  if (!state) return { ok: false };
  const token = readCookie(request, COOKIE);
  if (token) {
    const key = `sess:${await sha(token)}`;
    const rec = await env.DATA.get(key, 'json');
    if (rec && rec.pw === (await pwPrint(state))) {
      // „zuletzt gesehen“ höchstens einmal am Tag schreiben
      if (Date.now() - Date.parse(rec.seen || 0) > 86400000) await env.DATA.put(key, JSON.stringify({ ...rec, seen: new Date().toISOString() }), { expirationTtl: YEAR });
      return { ok: true };
    }
  }
  const legacy = readCookie(request, LEGACY_COOKIE);
  if (legacy && same(legacy, await sessionToken(state.key))) {
    const until = Number((await env.DATA.get('auth:legacy-until')) || 0);
    if (!until || Date.now() < until) {
      const cookie = await newSession(env, state, request);
      return { ok: true, upgrade: [cookie, clearCookie(LEGACY_COOKIE)] };
    }
  }
  return { ok: false };
}

/** Sitzung dieses Geräts beenden. */
async function endSession(request, env) {
  const token = readCookie(request, COOKIE);
  if (token) await env.DATA.delete(`sess:${await sha(token)}`);
}

/** Alle Sitzungen beenden (auch alte Cookies sofort ungültig). */
async function endAllSessions(env) {
  let cursor;
  do {
    const page = await env.DATA.list({ prefix: 'sess:', cursor });
    await Promise.all(page.keys.map((k) => env.DATA.delete(k.name)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  await env.DATA.put('auth:legacy-until', '1');
}

async function listSessions(env) {
  const page = await env.DATA.list({ prefix: 'sess:' });
  const recs = await Promise.all(page.keys.map((k) => env.DATA.get(k.name, 'json')));
  return recs.filter(Boolean).map((r) => ({ created: r.created, seen: r.seen, device: r.ua }));
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/**
 * Rücksprung nach der Anmeldung: nur Adressen dieser App. Browser behandeln Backslash wie „/“ und
 * überspringen Tabs/Zeilenumbrüche – „/<Backslash>evil.example“ oder „/<Tab>/evil.example“ würden sonst auf
 * eine fremde Seite führen (Phishing nach dem Passwort). Darum: Backslash und Steuerzeichen ablehnen,
 * auflösen und nur bei gleicher Herkunft Pfad, Abfrage und Anker zurückgeben.
 */
function safeNext(n) {
  if (typeof n !== 'string' || !n.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(n)) return '/';
  try {
    const base = 'https://app.invalid';
    const u = new URL(n, base);
    return u.origin === base ? u.pathname + u.search + u.hash : '/';
  } catch {
    return '/';
  }
}

const CSS = `
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef3fc;color:#13254b;
font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px 16px}
main{width:min(380px,100%);background:#fff;border:1px solid #e1e8f5;border-radius:20px;padding:28px 22px;
box-shadow:0 10px 32px rgba(29,64,150,.12);display:flex;flex-direction:column;gap:12px}
img{width:64px;height:64px;border-radius:16px}h1{margin:4px 0 0;font-size:1.5rem}p{margin:0;color:#4a5878}
label{font-weight:700;font-size:.9rem}input{font:inherit;padding:12px 14px;border:1px solid #c9d4ea;border-radius:14px;width:100%}
input:focus{outline:2px solid #2b5ff0;outline-offset:1px}
button{font:inherit;font-weight:700;color:#fff;background:#2b5ff0;border:0;border-radius:999px;padding:13px 18px;cursor:pointer}
.err{color:#d23a43;font-weight:600}ol{margin:0;padding-left:1.2rem;color:#13254b}li{margin:.35rem 0}code{background:#eef3fc;padding:1px 6px;border-radius:6px}`;

function page(title, inner, status = 200, headers = {}) {
  return new Response(
    `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">` +
      `<meta name="theme-color" content="#ffffff"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Befinden">` +
      `<link rel="apple-touch-icon" href="/icon-180.png"><link rel="manifest" href="/manifest.webmanifest"><title>${esc(title)}</title><style>${CSS}</style></head>` +
      `<body><main>${inner}</main></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...SECURITY, 'content-security-policy': CSP, ...headers } },
  );
}

function loginPage(next, error) {
  return page(
    'Mein Befinden – Anmelden',
    `<img src="/icon-180.png" alt=""><h1>Mein Befinden</h1><p>Bitte gib dein Passwort ein.</p>
<form method="post" action="/login" style="display:flex;flex-direction:column;gap:10px">
<input type="hidden" name="next" value="${esc(next)}">
<input type="text" name="username" value="Mein Befinden" autocomplete="username" style="display:none" aria-hidden="true" tabindex="-1">
<label for="pw">Passwort</label><input id="pw" type="password" name="password" autocomplete="current-password" required autofocus>
<button type="submit">Anmelden</button></form>${error ? `<p class="err">${esc(error)}</p>` : ''}`,
    error ? 401 : 200,
  );
}

function setupPage(error) {
  return page(
    'Mein Befinden – Passwort festlegen',
    `<img src="/icon-180.png" alt=""><h1>Passwort festlegen</h1>
<p>Einmalig: Gib den Einrichtungs-Code ein, den dir Claude im Chat genannt hat, und wähle dein Passwort.</p>
<form method="post" action="/setup" style="display:flex;flex-direction:column;gap:10px">
<label for="code">Einrichtungs-Code</label><input id="code" name="code" autocomplete="one-time-code" autocapitalize="characters" required>
<input type="text" name="username" value="Mein Befinden" autocomplete="username" style="display:none" aria-hidden="true" tabindex="-1">
<label for="pw">Neues Passwort (mind. 8 Zeichen)</label><input id="pw" type="password" name="password" autocomplete="new-password" minlength="8" required>
<label for="pw2">Passwort wiederholen</label><input id="pw2" type="password" name="password2" autocomplete="new-password" minlength="8" required>
<button type="submit">Speichern &amp; loslegen</button></form>${error ? `<p class="err">${esc(error)}</p>` : ''}`,
    error ? 400 : 200,
  );
}

/** Zu viele Fehlversuche – je Adresse (10/Std.) und insgesamt (100/Std., gegen verteiltes Raten). */
async function tooManyFails(env, ip) {
  if (!env.DATA) return false;
  if (Number((await env.DATA.get('fail:all')) || 0) >= MAX_FAILS_ALL) return true;
  return !!ip && Number((await env.DATA.get(`fail:${ip}`)) || 0) >= MAX_FAILS;
}
async function countFail(env, ip) {
  if (!env.DATA) return;
  const all = Number((await env.DATA.get('fail:all')) || 0) + 1;
  await env.DATA.put('fail:all', String(all), { expirationTtl: 3600 });
  if (!ip) return;
  const n = Number((await env.DATA.get(`fail:${ip}`)) || 0) + 1;
  await env.DATA.put(`fail:${ip}`, String(n), { expirationTtl: 3600 });
}

/** Set-Cookie-Kopfzeilen an eine Antwort hängen (z. B. Umstellung alter Sitzungen). */
function withCookies(res, cookies) {
  if (!cookies || !cookies.length) return res;
  const out = new Response(res.body, res);
  for (const c of cookies) out.headers.append('set-cookie', c);
  return out;
}

// ---------- Daten ----------

const DOC_PATH = /^(diary\/meta|entries\/\d{4}-W\d{2})$/;
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY } });

// Datenbank (Cloudflare D1, SQLite): eine Tabelle mit den Tagebuch-Dokumenten und eine mit
// früheren Fassungen. Cloudflare sichert D1 zusätzlich automatisch (Wiederherstellung bis 30 Tage).
// Ohne D1-Bindung (lokaler Test) dient der KV-Speicher als Ablage.
// Verlauf je Dokument: die letzten KEEP_VERSIONS Fassungen UND zusätzlich die letzte Fassung jedes
// Kalendertags (UTC) der letzten KEEP_DAYS Tage. diary/meta ändert sich bei jeder Stimmungs-Eingabe –
// 30 Fassungen reichen dort oft nur Stunden zurück, die Tagesfassungen einen Monat.
const KEEP_VERSIONS = 30;
const KEEP_DAYS = 30;
let dbReady = null;
function ensureDb(env) {
  if (!env.DB) return Promise.resolve(false);
  dbReady ??= (async () => {
    await env.DB.batch([
      env.DB.prepare('CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at TEXT NOT NULL)'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS doc_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL, body TEXT NOT NULL, saved_at TEXT NOT NULL)'),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS doc_versions_path ON doc_versions (path, id)'),
    ]);
    // Revision je Dokument (T-001): Schreiben nur, wenn der Client den aktuellen Stand kannte.
    // Bestehende Dokumente starten mit Revision 0. Gelöschte Dokumente bleiben als Grabstein-Zeile
    // (deleted = 1) mit ihrer Revision erhalten – so wird eine alte Revision nie wieder gültig.
    // Mehrere Worker-Instanzen können gleichzeitig starten: „Spalte gibt es schon“ ist dann kein Fehler.
    for (const ddl of ['ALTER TABLE docs ADD COLUMN rev INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE docs ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0']) {
      const col = ddl.split(' ')[5];
      const cols = await env.DB.prepare('PRAGMA table_info(docs)').all();
      if ((cols.results || []).some((c) => c.name === col)) continue;
      try {
        await env.DB.prepare(ddl).run();
      } catch (e) {
        if (!/duplicate column/i.test(String(e?.message ?? e))) throw e;
      }
    }
    // Einmalig: bisherige Daten aus dem KV-Speicher übernehmen (der KV-Stand bleibt als Kopie liegen).
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM docs WHERE deleted = 0').first('n');
    if (!n && env.DATA) {
      const old = await listKvDocs(env);
      const now = new Date().toISOString();
      const rows = Object.entries(old).map(([path, body]) =>
        env.DB.prepare('INSERT OR IGNORE INTO docs (path, body, updated_at) VALUES (?, ?, ?)').bind(path, JSON.stringify(body), now),
      );
      if (rows.length) await env.DB.batch(rows);
    }
    return true;
  })().catch((e) => {
    dbReady = null;
    throw e;
  });
  return dbReady;
}

async function listKvDocs(env) {
  const out = {};
  let cursor;
  do {
    const page = await env.DATA.list({ prefix: 'doc:', cursor });
    const values = await Promise.all(page.keys.map((k) => env.DATA.get(k.name, 'json')));
    page.keys.forEach((k, i) => {
      if (values[i] !== null) out[k.name.slice(4)] = values[i];
    });
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

/**
 * Alle Dokumente und ihre Revisionen. `revs` enthält auch gelöschte Dokumente (Grabsteine), damit
 * ein Client ein gelöschtes Dokument nur mit der aktuellen Revision neu anlegen kann.
 * Ohne D1 (lokaler Test) gibt es keine Revisionen (revs = null).
 */
async function listDocs(env) {
  if (!(await ensureDb(env))) return { docs: await listKvDocs(env), revs: null };
  const { results } = await env.DB.prepare('SELECT path, body, rev, deleted FROM docs').all();
  return {
    docs: Object.fromEntries(results.filter((r) => !r.deleted).map((r) => [r.path, JSON.parse(r.body)])),
    revs: Object.fromEntries(results.map((r) => [r.path, r.rev])),
  };
}

async function currentDoc(env, path) {
  const row = await env.DB.prepare('SELECT body, rev, deleted FROM docs WHERE path = ?').bind(path).first();
  return row ? { body: row.deleted ? null : JSON.parse(row.body), rev: row.rev } : { body: null, rev: 0 };
}

/**
 * Dokument schreiben – nur, wenn die gespeicherte Revision noch genau `rev` ist. Prüfen und
 * Schreiben passieren in EINER Transaktion (D1-Batch). rev 0 = neues Dokument (es gab nie eins)
 * oder Altbestand mit Revision 0. Ein gelöschtes Dokument wird mit seiner Grabstein-Revision neu belegt.
 * Ergebnis: { ok: true, rev } oder { conflict: true, rev, body } mit dem aktuellen Stand.
 */
async function putDoc(env, path, text, rev) {
  if (!(await ensureDb(env))) {
    await env.DATA.put(`doc:${path}`, text);
    return { ok: true, rev: null };
  }
  const now = new Date().toISOString();
  const steps = [
    // alte Fassung aufheben (nicht bei Grabsteinen), dann bedingt überschreiben, dann Verlauf kürzen
    env.DB.prepare('INSERT INTO doc_versions (path, body, saved_at) SELECT path, body, updated_at FROM docs WHERE path = ? AND rev = ? AND deleted = 0 AND body <> ?').bind(path, rev, text),
    env.DB.prepare('UPDATE docs SET body = ?, updated_at = ?, rev = rev + 1, deleted = 0 WHERE path = ? AND rev = ?').bind(text, now, path, rev),
  ];
  if (rev === 0) steps.push(env.DB.prepare('INSERT OR IGNORE INTO docs (path, body, updated_at, rev, deleted) VALUES (?, ?, ?, 1, 0)').bind(path, text, now));
  const since = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
  steps.push(
    env.DB.prepare(
      'DELETE FROM doc_versions WHERE path = ? ' +
        'AND id NOT IN (SELECT id FROM doc_versions WHERE path = ? ORDER BY id DESC LIMIT ?) ' +
        'AND id NOT IN (SELECT MAX(id) FROM doc_versions WHERE path = ? AND saved_at >= ? GROUP BY substr(saved_at, 1, 10))',
    ).bind(path, path, KEEP_VERSIONS, path, since),
  );
  const res = await env.DB.batch(steps);
  const changed = (res[1].meta?.changes ?? 0) + (rev === 0 ? res[2].meta?.changes ?? 0 : 0);
  if (!changed) return { conflict: true, ...(await currentDoc(env, path)) };
  return { ok: true, rev: rev + 1 };
}

/**
 * Dokument löschen – nur mit aktueller Revision. Die Zeile bleibt als Grabstein (deleted = 1) mit
 * erhöhter Revision stehen; die letzte Fassung kommt in den Verlauf. Schon gelöscht = ok.
 */
async function deleteDoc(env, path, rev) {
  if (!(await ensureDb(env))) {
    await env.DATA.delete(`doc:${path}`);
    return { ok: true, rev: null };
  }
  const now = new Date().toISOString();
  const res = await env.DB.batch([
    env.DB.prepare('INSERT INTO doc_versions (path, body, saved_at) SELECT path, body, updated_at FROM docs WHERE path = ? AND rev = ? AND deleted = 0').bind(path, rev),
    env.DB.prepare("UPDATE docs SET deleted = 1, body = '{}', updated_at = ?, rev = rev + 1 WHERE path = ? AND rev = ? AND deleted = 0").bind(now, path, rev),
  ]);
  if (res[1].meta?.changes) return { ok: true, rev: rev + 1 };
  const cur = await currentDoc(env, path);
  return cur.body === null ? { ok: true, rev: cur.rev } : { conflict: true, ...cur };
}

/** `?rev=` als nicht-negative ganze Zahl, sonst null. */
function revParam(url) {
  const v = url.searchParams.get('rev');
  return v !== null && /^\d+$/.test(v) ? Number(v) : null;
}

async function handleApi(request, env, url) {
  if (!env.DATA) return json({ error: 'Kein Speicher verbunden.' }, 500);
  if (url.pathname === '/api/docs' && request.method === 'GET') return json(await listDocs(env));
  if (url.pathname === '/api/push') {
    if (request.method === 'GET') {
      const cfg = { ...PUSH_DEFAULT, ...((await env.DATA.get('push:settings', 'json')) || {}) };
      return json({ publicKey: env.VAPID_PUBLIC || null, devices: (await pushSubs(env)).length, ...cfg });
    }
    if (request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) || {};
      if (body.subscription !== undefined) {
        const endpoint = body.subscription?.endpoint;
        if (!validPushEndpoint(endpoint)) return json({ error: 'Ungültiges Abo.' }, 400);
        const id = `push:sub:${(await sha(endpoint)).slice(0, 24)}`;
        await env.DATA.put(id, JSON.stringify({ endpoint }));
      }
      const old = (await env.DATA.get('push:settings', 'json')) || {};
      const next = { ...old };
      if (Array.isArray(body.times)) next.times = body.times.filter((t) => /^\d{2}:\d{2}$/.test(t)).slice(0, 6).sort();
      if (typeof body.tz === 'string' && body.tz.length < 64) next.tz = body.tz;
      if (typeof body.enabled === 'boolean') next.enabled = body.enabled;
      await env.DATA.put('push:settings', JSON.stringify(next));
      return json({ ok: true });
    }
  }
  if (url.pathname === '/api/push/test' && request.method === 'POST') {
    if (!env.VAPID_PRIVATE) return json({ error: 'Erinnerungen sind auf dem Server nicht eingerichtet.' }, 500);
    return json(await sendPushToAll(env));
  }
  if (url.pathname === '/api/status' && request.method === 'GET') {
    // Für „Daten & Sicherung“: wo und wie viel gespeichert ist.
    if (!(await ensureDb(env))) return json({ storage: 'kv' });
    const docs = await env.DB.prepare('SELECT COUNT(*) AS n, MAX(updated_at) AS last FROM docs WHERE deleted = 0').first();
    const versions = await env.DB.prepare('SELECT COUNT(*) AS n FROM doc_versions').first('n');
    return json({ storage: 'd1', docs: docs.n, lastSaved: docs.last, versions });
  }
  if (url.pathname === '/api/health-key' && request.method === 'POST') {
    // Neuer Schlüssel für den Kurzbefehl; nur der Hash wird gespeichert, ein alter Schlüssel wird ungültig.
    const key = b64url(crypto.getRandomValues(new Uint8Array(24)));
    await env.DATA.put('auth:healthkey', await sha(key));
    return json({ key });
  }
  if (url.pathname === '/api/health-inbox') {
    if (request.method === 'GET') {
      const page = await env.DATA.list({ prefix: 'healthin:' });
      const items = await Promise.all(page.keys.map(async (k) => ({ id: k.name, text: await env.DATA.get(k.name) })));
      return json({ items: items.filter((x) => x.text) });
    }
    if (request.method === 'DELETE') {
      const id = url.searchParams.get('id') || '';
      if (id.startsWith('healthin:')) await env.DATA.delete(id);
      return json({ ok: true });
    }
  }
  // Wiederherstellen (R2-06): frühere Fassungen eines Dokuments auflisten und eine davon zurückholen.
  // Zurückholen ist ein normales Schreiben mit Revision: der aktuelle Stand wandert selbst in den Verlauf,
  // nichts geht verloren, und eine veraltete Revision ergibt 409 wie beim Sync.
  if (url.pathname === '/api/doc/versions' && request.method === 'GET') {
    const path = url.searchParams.get('path') || '';
    if (!DOC_PATH.test(path)) return json({ error: 'Ungültiger Pfad.' }, 400);
    if (!(await ensureDb(env))) return json({ versions: [] });
    const { results } = await env.DB.prepare('SELECT id, saved_at, LENGTH(body) AS size FROM doc_versions WHERE path = ? ORDER BY id DESC').bind(path).all();
    return json({ versions: results.map((r) => ({ id: r.id, savedAt: r.saved_at, size: r.size })) });
  }
  if (url.pathname === '/api/doc/restore' && request.method === 'POST') {
    const path = url.searchParams.get('path') || '';
    const id = Number(url.searchParams.get('id'));
    const rev = revParam(url);
    if (!DOC_PATH.test(path) || !Number.isInteger(id) || id <= 0) return json({ error: 'Ungültige Angabe.' }, 400);
    if (rev === null) return json({ error: 'update_required', message: 'Bitte die App neu laden – sie wurde aktualisiert.' }, 428);
    if (!(await ensureDb(env))) return json({ error: 'Wiederherstellen braucht die Datenbank.' }, 400);
    const v = await env.DB.prepare('SELECT body FROM doc_versions WHERE id = ? AND path = ?').bind(id, path).first();
    if (!v) return json({ error: 'Diese Fassung gibt es nicht.' }, 404);
    const r = await putDoc(env, path, v.body, rev);
    return r.conflict ? json({ error: 'conflict', rev: r.rev, body: r.body }, 409) : json({ ...r, restored: id });
  }
  if (url.pathname === '/api/doc') {
    const path = url.searchParams.get('path') || '';
    if (!DOC_PATH.test(path)) return json({ error: 'Ungültiger Pfad.' }, 400);
    if (request.method === 'PUT') {
      const text = await request.text();
      if (text.length > 5_000_000) return json({ error: 'Zu groß.' }, 413);
      try {
        JSON.parse(text);
      } catch {
        return json({ error: 'Kein gültiges JSON.' }, 400);
      }
      const rev = revParam(url);
      // Ohne gültige Revision (ältere App-Version) wird nicht mehr blind überschrieben (T-001).
      // Die alte App behält ihre Änderungen lokal; nach dem automatischen Update führt sie zusammen.
      if (rev === null && (await ensureDb(env))) return json({ error: 'update_required', message: 'Bitte die App neu laden – sie wurde aktualisiert.' }, 428);
      const r = await putDoc(env, path, text, rev);
      return r.conflict ? json({ error: 'conflict', rev: r.rev, body: r.body }, 409) : json(r);
    }
    if (request.method === 'DELETE') {
      const rev = revParam(url);
      if (rev === null && (await ensureDb(env))) return json({ error: 'update_required', message: 'Bitte die App neu laden – sie wurde aktualisiert.' }, 428);
      const r = await deleteDoc(env, path, rev);
      return r.conflict ? json({ error: 'conflict', rev: r.rev, body: r.body }, 409) : json(r);
    }
  }
  if (url.pathname === '/api/trash' && request.method === 'GET') return json({ files: await listTrash(env) });
  if (url.pathname === '/api/file' || url.pathname.startsWith('/api/file/')) return handleFile(request, env, url);
  return json({ error: 'Nicht gefunden.' }, 404);
}

// ---------- Dokumente (K1c): Fotos und PDFs an Ereignissen der Vorgeschichte ----------
// Liegen im vorhandenen KV-Speicher unter file:<id>, nur nach der Anmeldung abrufbar (Entscheidung des
// Eigentümers 01.12.: Möglichkeit A). Nur Bilder und PDF – kein HTML/SVG, damit nichts ausgeführt werden kann.
const FILE_MAX = 10 * 1024 * 1024;
const FILE_TYPES = {
  'application/pdf': (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46, // %PDF
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP',
  'image/heic': (b) => String.fromCharCode(...b.slice(4, 8)) === 'ftyp',
  'image/heif': (b) => String.fromCharCode(...b.slice(4, 8)) === 'ftyp',
};
const FILE_ID = /^[0-9a-f]{32}$/;
const fileName = (raw) => {
  let n = '';
  try {
    n = decodeURIComponent(raw || '');
  } catch {
    n = '';
  }
  // nach Zeichen kürzen (nicht nach UTF-16-Einheiten), damit kein halbes Emoji übrig bleibt
  const clean = Array.from(n.replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').trim()).slice(0, 120).join('');
  // einzelne (unpaarige) Surrogate entfernen – vollständige Emojis bleiben
  return clean.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '') || 'Dokument';
};
/** Content-Disposition, das nie wirft (auch bei kaputten Namen aus älteren Uploads). */
const disposition = (name) => {
  try {
    return `inline; filename*=UTF-8''${encodeURIComponent(name || 'Dokument')}`;
  } catch {
    return "inline; filename*=UTF-8''Dokument";
  }
};

async function handleFile(request, env, url) {
  if (url.pathname === '/api/file' && request.method === 'POST') {
    const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const check = FILE_TYPES[type];
    if (!check) return json({ error: 'Nur Fotos (JPEG, PNG, WebP, HEIC) und PDF.' }, 415);
    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > FILE_MAX) return json({ error: 'Die Datei ist größer als 10 MB.' }, 413);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.length) return json({ error: 'Die Datei ist leer.' }, 400);
    if (bytes.length > FILE_MAX) return json({ error: 'Die Datei ist größer als 10 MB.' }, 413);
    if (!check(bytes)) return json({ error: 'Der Inhalt passt nicht zum Dateityp.' }, 415);
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
    const meta = { type, name: fileName(request.headers.get('x-file-name')), size: bytes.length, at: new Date().toISOString() };
    await env.DATA.put(`file:${id}`, bytes, { metadata: meta });
    return json({ id, ...meta });
  }
  const restore = /^\/api\/file\/([0-9a-f]{32})\/restore$/.exec(url.pathname);
  if (restore) return request.method === 'POST' ? restoreFile(env, restore[1]) : json({ error: 'Nicht erlaubt.' }, 405);
  const id = url.pathname.slice('/api/file/'.length);
  if (!FILE_ID.test(id)) return json({ error: 'Ungültige Datei.' }, 400);
  if (request.method === 'GET') {
    const r = await env.DATA.getWithMetadata(`file:${id}`, 'arrayBuffer');
    if (!r || r.value === null) return json({ error: 'Diese Datei gibt es nicht (mehr).' }, 404);
    const meta = r.metadata || {};
    const type = FILE_TYPES[meta.type] ? meta.type : 'application/octet-stream';
    return new Response(r.value, {
      headers: {
        'content-type': type,
        'content-disposition': disposition(meta.name),
        'cache-control': 'private, no-store',
        ...SECURITY,
      },
    });
  }
  if (request.method === 'DELETE') {
    // V-15: nicht sofort löschen, sondern 30 Tage in den Papierkorb. Erst kopieren, dann das Original
    // entfernen – schlägt das Kopieren fehl, bleibt die Datei unverändert liegen.
    const r = await env.DATA.getWithMetadata(`file:${id}`, 'arrayBuffer');
    if (!r || r.value === null) return json({ ok: true }); // schon weg oder schon im Papierkorb
    const meta = { ...(r.metadata || {}), deletedAt: new Date().toISOString() };
    await env.DATA.put(`${TRASH}${id}`, r.value, { metadata: meta, expirationTtl: TRASH_TTL });
    await env.DATA.delete(`file:${id}`);
    return json({ ok: true, trash: true });
  }
  return json({ error: 'Nicht erlaubt.' }, 405);
}

// ---------- Papierkorb für Dokumente (V-15) ----------
// Gelöschte Dateien liegen 30 Tage unter trash:file:<id> (KV löscht sie danach selbst) und lassen sich
// bis dahin wiederherstellen. Die Angaben (Name, Typ, Größe) stehen in den Metadaten, damit die Liste
// ohne die Dateien selbst auskommt.
const TRASH = 'trash:file:';
const TRASH_TTL = 60 * 60 * 24 * 30;

async function listTrash(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.DATA.list({ prefix: TRASH, cursor });
    for (const k of page.keys) {
      const id = k.name.slice(TRASH.length);
      if (!FILE_ID.test(id)) continue;
      const m = k.metadata || {};
      const deletedAt = typeof m.deletedAt === 'string' ? m.deletedAt : null;
      // Ablauf aus KV (Sekunden); fehlt er, aus dem Löschzeitpunkt berechnen
      const expiresAt = k.expiration ? new Date(k.expiration * 1000).toISOString() : deletedAt ? new Date(Date.parse(deletedAt) + TRASH_TTL * 1000).toISOString() : null;
      out.push({
        id,
        name: typeof m.name === 'string' ? m.name : 'Dokument',
        type: typeof m.type === 'string' && FILE_TYPES[m.type] ? m.type : 'application/octet-stream',
        size: Number(m.size) || 0,
        ...(typeof m.at === 'string' ? { at: m.at } : {}),
        deletedAt,
        expiresAt,
      });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
}

async function restoreFile(env, id) {
  const r = await env.DATA.getWithMetadata(`${TRASH}${id}`, 'arrayBuffer');
  if (!r || r.value === null) return json({ error: 'Diese Datei ist nicht (mehr) im Papierkorb.' }, 404);
  const { deletedAt: _deletedAt, ...meta } = r.metadata || {};
  // erst zurücklegen (ohne Ablauf), dann aus dem Papierkorb nehmen
  await env.DATA.put(`file:${id}`, r.value, { metadata: meta });
  await env.DATA.delete(`${TRASH}${id}`);
  return json({ id, ...meta });
}


// ---------- Erinnerungen (Web Push) ----------
// Das iPhone bekommt eine Mitteilung ohne Inhalt; den Text wählt der Service Worker nach Tageszeit.
// So ist keine Verschlüsselung nötig. Erinnert wird nur, wenn seit einer Weile nichts eingetragen wurde.

const PUSH_DEFAULT = { times: ['09:00', '14:00', '20:30'], tz: 'Europe/Vienna', quietMinutes: 90 };

async function vapidAuth(env, endpoint) {
  const jwk = JSON.parse(env.VAPID_PRIVATE);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const head = enc({ typ: 'JWT', alg: 'ES256' });
  const body = enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || 'https://example.com' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64url(sig)}, k=${env.VAPID_PUBLIC}`;
}

async function pushSubs(env) {
  const page = await env.DATA.list({ prefix: 'push:sub:' });
  const subs = await Promise.all(page.keys.map(async (k) => ({ id: k.name, sub: await env.DATA.get(k.name, 'json') })));
  return subs.filter((x) => x.sub?.endpoint);
}

/** Nur echte Push-Dienste: https, vernünftige Länge (das Abo kommt vom Browser, wird aber geprüft). */
function validPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return false;
  try {
    return new URL(endpoint).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * An alle Geräte senden. Jedes Gerät einzeln: Ein kaputtes Abo (wirft, Zeitüberschreitung, ungültige
 * Adresse) hält die anderen nicht auf. Abgemeldete Abos (404/410) werden entfernt.
 */
async function sendPushToAll(env) {
  let sent = 0;
  let failed = 0;
  for (const { id, sub } of await pushSubs(env)) {
    try {
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: { Authorization: await vapidAuth(env, sub.endpoint), TTL: '3600', Urgency: 'normal', 'Content-Length': '0' },
      });
      if (res.status === 404 || res.status === 410) await env.DATA.delete(id);
      else if (res.ok) sent++;
      else failed++;
    } catch {
      failed++;
    }
  }
  return { sent, failed };
}

/** Uhrzeit und Datum in der Zeitzone des Nutzers. */
function localNow(tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
}

/** Zeitpunkt des letzten Eintrags (aus den Wochen-Dokumenten der Datenbank). */
async function lastEntryAt(env) {
  if (!(await ensureDb(env))) return 0;
  const { results } = await env.DB.prepare("SELECT body FROM docs WHERE path LIKE 'entries/%' AND deleted = 0 ORDER BY path DESC LIMIT 2").all();
  let last = 0;
  for (const r of results) {
    const items = Object.values(JSON.parse(r.body).items || {});
    for (const e of items) last = Math.max(last, Date.parse(e.timestamp) || 0);
  }
  return last;
}

async function remind(env) {
  if (!env.VAPID_PRIVATE || !env.DATA) return;
  const cfg = { ...PUSH_DEFAULT, ...((await env.DATA.get('push:settings', 'json')) || {}) };
  if (cfg.enabled === false) return;
  const now = localNow(cfg.tz);
  const due = cfg.times.find((t) => {
    const [h, m] = t.split(':').map(Number);
    const d = now.minutes - (h * 60 + m);
    return d >= 0 && d < 15;
  });
  if (!due) return;
  const mark = `push:sent:${now.date}:${due}`;
  if (await env.DATA.get(mark)) return;
  await env.DATA.put(mark, '1', { expirationTtl: 2 * 86400 });
  if (Date.now() - (await lastEntryAt(env)) < cfg.quietMinutes * 60000) return; // gerade erst eingetragen
  await sendPushToAll(env);
}

// ---------- Apple-Health-Kurzbefehl ----------

/**
 * Schlüssel des Kurzbefehls prüfen (an einer Stelle für /api/wake und /api/health). Bevorzugt im
 * Header (Authorization: Bearer …); in der Adresse (?key=) weiter erlaubt, damit eingerichtete
 * Kurzbefehle funktionieren – Adressen können aber in Protokollen landen. Gespeichert ist nur der Hash.
 */
async function healthKeyOk(request, env, url) {
  const auth = request.headers.get('authorization') || '';
  const key = (auth.replace(/^Bearer\s+/i, '').trim() || url.searchParams.get('key') || '').trim();
  const expected = env.DATA ? await env.DATA.get('auth:healthkey') : null;
  return !!key && !!expected && same(await sha(key), expected);
}

// ---------- Einstieg ----------

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(remind(env));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    let path;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      // kaputte Prozent-Kodierung (z. B. /%E0): klare Ablehnung statt eines Absturzes
      return new Response('Ungültige Adresse', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY } });
    }
    const ip = request.headers.get('cf-connecting-ip') || '';

    if (PUBLIC.has(path)) return serveFile(request, path, env);

    if (path === '/setup') {
      if (await passwordState(env)) return Response.redirect(new URL('/login', url).toString(), 303);
      if (request.method !== 'POST') return setupPage();
      if (await tooManyFails(env, ip)) return page('Zu viele Versuche', '<h1>Zu viele Versuche</h1><p>Bitte versuch es in einer Stunde nochmal.</p>', 429);
      const form = await request.formData();
      const code = String(form.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const pw = String(form.get('password') || '');
      const expected = await env.DATA.get('auth:setup');
      if (!expected || !same(await sha(code), expected)) {
        await countFail(env, ip);
        return setupPage('Der Einrichtungs-Code stimmt nicht.');
      }
      if (pw.length < 8) return setupPage('Das Passwort braucht mindestens 8 Zeichen.');
      if (pw !== String(form.get('password2') || '')) return setupPage('Die beiden Passwörter sind nicht gleich.');
      const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      const rec = { salt, hash: await pbkdf2(pw, salt) };
      await env.DATA.put('auth:pw', JSON.stringify(rec));
      await env.DATA.delete('auth:setup');
      await endAllSessions(env);
      const st = await passwordState(env);
      return new Response(null, {
        status: 303,
        headers: { location: '/', 'set-cookie': await newSession(env, st, request), 'cache-control': 'no-store' },
      });
    }

    const state = await passwordState(env);

    if (path === '/login') {
      if (!state) return Response.redirect(new URL('/setup', url).toString(), 303);
      const next = safeNext(url.searchParams.get('next'));
      if (request.method === 'POST') {
        if (await tooManyFails(env, ip)) return page('Zu viele Versuche', '<h1>Zu viele Versuche</h1><p>Bitte versuch es in einer Stunde nochmal.</p>', 429);
        const form = await request.formData();
        const to = safeNext(form.get('next'));
        if (await checkPassword(state, String(form.get('password') || ''))) {
          return new Response(null, {
            status: 303,
            headers: { location: to, 'set-cookie': await newSession(env, state, request), 'cache-control': 'no-store' },
          });
        }
        await countFail(env, ip);
        return loginPage(to, 'Das Passwort stimmt nicht.');
      }
      if ((await signedIn(request, env, state)).ok) return Response.redirect(new URL(next, url).toString(), 303);
      return loginPage(next);
    }

    if (path === '/logout') {
      // Sitzung wirklich beenden – nicht nur das Cookie im Browser löschen.
      if (env.DATA) await endSession(request, env);
      const h = new Headers({ location: '/login', 'cache-control': 'no-store' });
      h.append('set-cookie', clearCookie(COOKIE));
      h.append('set-cookie', clearCookie(LEGACY_COOKIE));
      return new Response(null, { status: 303, headers: h });
    }

    // Apple-Health-Kurzbefehl: eigener Schlüssel statt Anmeldung (Kurzbefehle haben kein Cookie).
    // Wecker ausgeschaltet → Aufstehzeit. Eine iPhone-Automation ruft nur diese Adresse auf
    // (Schlüssel in der Adresse); die Uhrzeit ist der Zeitpunkt des Aufrufs.
    if (path === '/api/wake' && (request.method === 'GET' || request.method === 'POST')) {
      if (!(await healthKeyOk(request, env, url))) return json({ error: 'Schlüssel fehlt oder stimmt nicht.' }, 401);
      await env.DATA.put(`healthin:${Date.now()}`, JSON.stringify({ wake: new Date().toISOString() }), { expirationTtl: 60 * 60 * 24 * 30 });
      return new Response('Guten Morgen ☀ – Aufstehzeit gespeichert.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    if (path === '/api/health' && request.method === 'POST') {
      if (!(await healthKeyOk(request, env, url))) return json({ error: 'Schlüssel fehlt oder stimmt nicht.' }, 401);
      const text = await request.text();
      if (!text.trim() || text.length > 2_000_000) return json({ error: 'Leer oder zu groß.' }, 400);
      await env.DATA.put(`healthin:${Date.now()}`, text, { expirationTtl: 60 * 60 * 24 * 30 });
      return new Response('Gespeichert ✓ – „Mein Befinden“ übernimmt die Werte beim nächsten Öffnen.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }

    const isApi = path.startsWith('/api/');
    if (!state) return isApi ? json({ error: 'Noch kein Passwort festgelegt.' }, 503) : Response.redirect(new URL('/setup', url).toString(), 303);
    const auth = await signedIn(request, env, state);
    if (!auth.ok) {
      if (isApi) return json({ error: 'Bitte anmelden.' }, 401);
      return Response.redirect(new URL(`/login?next=${encodeURIComponent(path + url.search)}`, url).toString(), 303);
    }
    if (isApi && path === '/api/sessions') {
      if (request.method === 'GET') return withCookies(json({ sessions: await listSessions(env) }), auth.upgrade);
      // „Überall abmelden“: alle Sitzungen beenden (auch diese)
      if (request.method === 'DELETE') {
        await endAllSessions(env);
        return withCookies(json({ ok: true }), [clearCookie(COOKIE)]);
      }
    }
    const res = isApi ? await handleApi(request, env, url) : await serveFile(request, path, env);
    return withCookies(res, auth.upgrade);
  },
};
