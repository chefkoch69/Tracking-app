# Sicherung und Wiederherstellung

Stand: 01.12.2026 (R1-05, R2-05, R2-06, Issue #20). Geprüft mit synthetischen Daten gegen Staging.

## Was gesichert wird

| Ebene | Was | Wie lange | Wer kann zurückholen |
|---|---|---|---|
| Fassungen je Dokument | Tabelle `doc_versions`: die letzten 30 Fassungen jeder Woche bzw. jedes Metadokuments | bis 30 Fassungen | Worker-API (unten) |
| Datenbank als Ganzes | D1-Zeitreise (Time Travel) | 30 Tage | Eigentümer mit Cloudflare-Zugang |
| Gerät | localStorage `byot:data` | dauerhaft im Browser | App |
| Datei | JSON-Sicherung („Daten & Sicherung“ → „Als Datei sichern“) | so lange die Datei existiert | App („Sicherung einlesen“) |
| Dokumente (Fotos, PDF) | Papierkorb im KV: gelöschte Dateien unter `trash:file:<id>` (V-15) | 30 Tage, danach löscht KV sie selbst | App (Ereignis-Formular → „Papierkorb (30 Tage)“) |

## Weg 1: einzelne Woche zurückholen (Normalfall)

1. Fassungen ansehen: `GET /api/doc/versions?path=entries/2026-W49` liefert `id`, `savedAt` und `size`.
2. Zurückholen: `POST /api/doc/restore?path=entries/2026-W49&id=<id>&rev=<aktuelle Revision>`.
   - Der aktuelle Stand wird dabei **selbst als Fassung gesichert**. Nichts geht verloren.
   - Bei veralteter Revision antwortet die API mit 409, wie beim Sync.
3. Die Geräte übernehmen den Stand beim nächsten Abgleich.

Beide Endpunkte gibt es nur nach Anmeldung. In der App gibt es dafür noch keine Oberfläche (R2-14).

## Gelöschte Dokumente zurückholen (Papierkorb, V-15)

Fotos und PDFs der Vorgeschichte werden beim Löschen nicht sofort entfernt. Der Worker legt sie mit Namen, Typ, Größe und Löschzeitpunkt (`deletedAt`) 30 Tage unter `trash:file:<id>` ab (KV `expirationTtl`). Erst danach sind sie endgültig weg. Er kopiert zuerst und entfernt dann das Original. Schlägt das Kopieren fehl, bleibt die Datei liegen.

- In der App: Ereignis öffnen oder neu anlegen → Dokumente → „Papierkorb (30 Tage)“ → „Wiederherstellen“. Die Datei hängt nach dem Speichern an diesem Ereignis. Die frühere Art (Arztbrief, Befund …) wird neu vorgeschlagen. Abbrechen legt die Datei wieder in den Papierkorb.
- Über die API (nur angemeldet): `GET /api/trash` listet die Dateien mit `deletedAt` und `expiresAt`. `POST /api/file/<id>/restore` legt eine Datei zurück unter `file:<id>`, ohne Ablauf.
- Die KV-Liste kann bis etwa eine Minute hinterherhinken. Eine gerade gelöschte Datei erscheint dann erst beim nächsten Öffnen.
- Die D1-Datenbank ist davon nicht betroffen. Die Dateien liegen nicht in der JSON-Sicherung.

## Weg 2: ganze Datenbank auf einen Zeitpunkt (Notfall)

Nur der Eigentümer, nur nach Rücksprache:

```
npx wrangler d1 time-travel info mein-befinden-db
npx wrangler d1 time-travel restore mein-befinden-db --timestamp=<ISO-Zeitpunkt vor dem Fehler>
```

Wrangler gibt dabei eine Lesezeichen-ID des alten Stands aus. Mit ihr lässt sich der Schritt rückgängig machen. Danach alle Geräte einmal neu laden.

## Weg 3: aus einer JSON-Sicherung

„Daten & Sicherung“ → „Sicherung einlesen“. **Achtung:** Das **ersetzt** die jetzigen Daten nach einer Rückfrage, es führt nicht zusammen. Vorher eine aktuelle Sicherung anlegen. Ein zusammenführender Import ist als R2-15 geplant.

## Probe (regelmäßig und nach Änderungen an Speicher oder Sync)

```
STAGING_PASSWORT=… node scripts/staging-restore-probe.mjs
```

Hinter einem Proxy zusätzlich `NODE_USE_ENV_PROXY=1` setzen. Die Probe läuft nur gegen eine Staging-Adresse und nutzt eine Zukunftswoche (2099). Ablauf:
1. Schreiben, Leeren, Fassungen auflisten, Zurückholen, Vergleichen.
2. Ein zweiter Client mit veralteter Revision muss 409 bekommen.
3. Danach wird das Testdokument entfernt.

Letzter Lauf: 01.12.2026, bestanden (alle 9 Schritte).

## Staging

- Worker `mein-befinden-staging` mit eigener D1 (`mein-befinden-staging-db`) und eigenem KV. Kein Cron, kein Push.
- Veröffentlichen: `npm run deploy:staging`. Das braucht keine Freigabe, weil Staging nur synthetische Daten enthält.
- Das Passwort ist ein eigenes Secret `PASSWORT` nur für Staging. Es steht nicht im Repo. Ändern: `npx wrangler secret put PASSWORT --env staging`.
- Der Test `environments.test.js` stellt sicher, dass Staging nie Produktionsressourcen eingetragen hat.

## Große Dateien (3D-Modelle)

Seit #47 bettet der Worker große Binärdateien (`.glb`) nicht mehr ein. `npm run deploy` lädt sie mit `scripts/upload-static.mjs` in den KV-Speicher (`static:<pfad>`); die Dateinamen enthalten einen Hash, vorhandene werden übersprungen. Fehlt eine Datei im KV, liefert der Worker 404 und die App fällt auf die flache Figur zurück. Wiederherstellen: `npm run deploy` erneut ausführen.
