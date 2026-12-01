#!/usr/bin/env node
// Wiederherstellungs-Probe gegen STAGING (R2-06, #20) – nur synthetische Daten.
// Aufruf: STAGING_PASSWORT=… node scripts/staging-restore-probe.mjs [https://mein-befinden-staging.….workers.dev]
// Ablauf: anmelden → Testdokument schreiben → „versehentlich“ leeren → Fassungen auflisten →
// alte Fassung zurückholen → Inhalt vergleichen → zweiter Client mit veralteter Revision bekommt 409 →
// Testdokument wieder löschen. Bricht mit Fehlercode ab, wenn etwas nicht stimmt.
const base = (process.argv[2] || 'https://mein-befinden-staging.build-your-own-tracker.workers.dev').replace(/\/$/, '');
const pw = process.env.STAGING_PASSWORT;
if (!pw) throw new Error('STAGING_PASSWORT fehlt (nur Staging-Passwort, nie das der Produktion).');
if (!/staging/.test(base)) throw new Error('Die Probe läuft nur gegen eine Staging-Adresse.');

const ok = (cond, msg) => {
  if (!cond) throw new Error(`✗ ${msg}`);
  console.log(`✓ ${msg}`);
};

const login = await fetch(`${base}/login`, { method: 'POST', body: new URLSearchParams({ password: pw, next: '/' }), redirect: 'manual' });
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
ok(login.status === 303 && cookie, 'Anmeldung an Staging');
const api = (method, path, body) =>
  fetch(`${base}${path}`, { method, headers: { cookie, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

const path = `entries/2099-W${String(1 + Math.floor(Math.random() * 50)).padStart(2, '0')}`; // Zukunftswoche, kollidiert nicht mit echten Daten
const start = await api('GET', '/api/docs');
ok(start.status === 200, 'Daten lesen');
let rev = start.body.revs?.[path] ?? 0;
const original = { week: path.slice(8), items: { probe: { id: 'probe', trackerId: 't', timestamp: '2099-01-01T08:00:00Z', values: { note: 'synthetisch' } } } };

let r = await api('PUT', `/api/doc?path=${path}&rev=${rev}`, original);
ok(r.status === 200, 'Testdokument geschrieben');
rev = r.body.rev;
r = await api('PUT', `/api/doc?path=${path}&rev=${rev}`, { week: original.week, items: {} });
ok(r.status === 200, '„Versehentlich“ geleert');
rev = r.body.rev;

const stale = await api('PUT', `/api/doc?path=${path}&rev=${rev - 1}`, { week: original.week, items: { x: 1 } });
ok(stale.status === 409, 'Zweiter Client mit veralteter Revision wird abgewiesen (409), nichts überschrieben');

const versions = await api('GET', `/api/doc/versions?path=${path}`);
ok(versions.status === 200 && versions.body.versions.length >= 1, `Fassungen aufgelistet (${versions.body.versions?.length})`);
r = await api('POST', `/api/doc/restore?path=${path}&id=${versions.body.versions[0].id}&rev=${rev}`);
ok(r.status === 200, 'Alte Fassung zurückgeholt');
rev = r.body.rev;

const after = await api('GET', '/api/docs');
ok(JSON.stringify(after.body.docs[path]) === JSON.stringify(original), 'Inhalt nach dem Wiederherstellen identisch');

r = await api('DELETE', `/api/doc?path=${path}&rev=${rev}`);
ok(r.status === 200, 'Testdokument wieder entfernt');
console.log('Wiederherstellungs-Probe bestanden.');
