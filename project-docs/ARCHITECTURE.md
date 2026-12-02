# Architektur – Mein Befinden

Stand: 30.11.2026. Der Stand wurde gegen den Code geprüft. Entscheidungen stehen in [DECISIONS.md](DECISIONS.md).

## Grundform: modularer Monolith

Eine React/TypeScript-Web-App (Vite) und ein Cloudflare-Worker. Es gibt keinen Frameworkwechsel. Module werden schrittweise geschärft.

```
src/core/       Fachlogik, rein TypeScript, ohne React und ohne Browser-APIs (Ziel: auch in einer nativen App nutzbar)
src/state/      App-Zustand (Store, Aktionen/Reducer)
src/platform/   Anbindungen: Speicher, Sync, Push, Wetter, Diktat, Health-Eingang
src/features/   Bildschirme je Bereich (React)
src/components/ gemeinsam genutzte UI (Sheet, BodyViewer, SearchOrCreate …)
src/app/        App-Rahmen, Router, Navigation
src/styles/     CSS in nummerierter Reihenfolge (spätere Datei gewinnt)
scripts/        Worker-Vorlage und Build-Skripte
e2e/            Playwright-Browsertests (mobile Ansicht)
```

**Regel:** `src/core` importiert nie aus `features`, `state`, `platform` oder `react`. Tests der Fachlogik liegen in `src/core/__tests__`.

## Module (Soll) und wo sie heute liegen

| Modul | Heute | Zustand |
|---|---|---|
| Universal Tracking Engine | `core/model/types.ts` (Tracker, FieldDef, Entry), `core/fields/*` | vorhanden |
| Tracker-Definitionen / Vorlagen | `core/fields/templates.ts`, `features/builder/*` | vorhanden |
| Messgrößen | `FieldDef` mit `type`, `config` (Einheit, Skala, Polarität, Aggregation) | vorhanden; siehe Risiko „Label-Bindung“ |
| Beobachtungen | `Entry.values`, Tageswerte `Entry.daily`, Tagesnotiz `DayNote` | vorhanden |
| Check-ins | `core/diary/moments.ts`, `features/today/MomentCard`, `QuickCheck` | vorhanden; feste Momente (Morgen/Mittag/Abend) |
| Ereignisse | Feld „Was ist passiert?“ (Mehrfachauswahl), `DayNote.strength` | vorhanden |
| Dashboard-Konfiguration | `features/today/DashboardCards.tsx` (Reihenfolge, Ein/Aus) | teilweise |
| Körpermodell | `core/body/regions.ts` (stabile Regions-IDs), `components/BodyFigure`, `Body3D` | vorhanden |
| Körperbeobachtungen | `Entry.body: BodyObservation[]`, `core/body/*`, `features/body/*` | vorhanden |
| Erinnerungen | `platform/reminders.ts`, `pushReminders.ts`, Worker-Cron | vorhanden |
| Gesundheitsintegrationen | `platform/healthInbox.ts` (Apple-Health-Kurzbefehl), `core/diary/zeppImport.ts` | vorhanden |
| Auswertungs-Engine | `core/analysis/impacts.ts`, `trends.ts`, `manualHealth.ts` | vorhanden |
| Experimente | `features/experiments`, `AppData.experiments` | vorhanden |
| Arztberichte | `features/doctor/*` (Druckansicht, Laborwerte) | vorhanden |
| Datenpersistenz | `core/model/storage.ts` (localStorage `byot:data`, `normalize`) | vorhanden; IndexedDB offen |
| Synchronisierung | `platform/syncEngine.ts`, `cloudSync.tsx`, `core/model/syncMerge.ts`, Worker `/api/docs` (D1, Revisionen) | vorhanden |

## Daten

- **Ein Dokument `AppData`** (Version 1) mit Trackern, Einträgen, Tagesnotizen (`days`), Gesundheitswerten (`health`), Wetter, Laborwerten, Experimenten, Körper-Favoriten und der **Vorgeschichte** (`history`, K1b).
- **Vorgeschichte:** `HistoryEvent { id, type, regions?, start: FuzzyDate, end?, status, source, verified, title, note?, docIds?, labIds?, createdAt, updatedAt }`. `FuzzyDate { date: 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD', precision, approx? }` – ungefähre Angaben bleiben ungefähr. Liegt im Meta-Dokument, Sync je ID wie `labs`; ungültige Einträge verwirft `cleanHistory()` beim Einlesen. Später Grundlage für `HealthEvent` (Masterplan 3a).
- **Lokal:** localStorage, laden und reparieren über `normalize()`. Neue Felder sind immer optional. Alte Daten bleiben ohne Migration lesbar.
- **Dokumente (K1c):** Dateien im KV unter `file:<32 hex>` mit Metadaten (Typ, Name, Größe), Abruf nur nach Anmeldung über `/api/file/<id>`; Angaben `docs[]` (`DocFile`) im Meta-Dokument, Verweise über `HistoryEvent.docIds`.
- **Server:** D1-Tabellen `docs` (mit Revision, Löschmarke) und `doc_versions` (letzte Fassungen je Dokument). Dazu kommt die D1-Zeitreise (30 Tage). In KV liegen Anmeldung, Sitzungen, Health-Eingang und Push-Abos.
- **Sync:** Bei Konflikten werden Einträge je ID und Tageswerte je Tag zusammengeführt (`syncMerge`). Nicht lösbare Konflikte landen in einer Sicherungsdatei.

### Stabile IDs

| Objekt | Primärschlüssel | Hinweis |
|---|---|---|
| Tracker, Eintrag, Feld | zufällige ID (`uid()`) | stabil |
| Körperregion | sprechende ID, z. B. `knie-r` | stabil. **Nie umbenennen**, neue Unterregionen bekommen neue IDs. Abgesichert durch einen Test. |
| Körpermerkmal | ID, z. B. `schmerz` | stabil |
| Vorgeschichte-Ereignis | zufällige ID (`uid()`) | stabil; Körperstellen als Region-IDs |
| Tagesnotiz | Datum `YYYY-MM-DD` | stabil |

**Bekanntes Risiko (Label-Bindung):** Die Tageskarten finden einige Felder über ihren **sichtbaren Namen** (`byLabel('Schlafqualität')`, `'Was ist passiert?'` …). Ebenso sind Einfluss-Stärken (`DayNote.strength`) über den Text des Einflusses verknüpft. Benennt jemand ein Feld um, verliert die Karte die Verbindung. Die Daten selbst gehen dabei nicht verloren. Aufgabe **R2-07** stellt das auf feste Schlüssel (`FieldDef.key`) um.

## Umgebungen

| Umgebung | Stand | Ziel |
|---|---|---|
| Development | lokal `npm run dev`, Daten nur im Browser | bleibt so |
| Test/CI | GitHub Actions: Unit, Build, mobile Browser-Tests, Test-Build als Artefakt | erweitern um Typecheck (erledigt in diesem PR) |
| Staging | Worker `mein-befinden-staging`, eigene D1/KV, kein Cron, eigenes Passwort; `npm run deploy:staging` | nur synthetische Daten ([RESTORE.md](RESTORE.md)) |
| Production | Worker `mein-befinden` | Deploy nur mit Freigabe des Eigentümers |

## Sicherheit (Kurzstand)

- Passwort als PBKDF2-Hash, Fehlversuchs-Sperre (pro Adresse und global), Sitzungen je Gerät, gespeichert nur als Hash und widerrufbar (#10).
- Der Health-Eingang ist mit einem eigenen Schlüssel geschützt.
- Geheimnisse liegen nur als Cloudflare-Secrets, nie im Repo.
- Wiederherstellen: `GET /api/doc/versions`, `POST /api/doc/restore` (nur angemeldet), mit Revision und Probe gegen Staging ([RESTORE.md](RESTORE.md)).
- Offen: automatischer Export, Wiederherstellen in der App, Sicherheitsprüfung der Health-Schnittstelle (siehe ROADMAP Phase 2).
