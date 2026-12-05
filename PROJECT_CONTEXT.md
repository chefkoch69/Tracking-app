# PROJECT_CONTEXT – „Mein Befinden“

Einstieg für Mitwirkende. Die gemeinsamen Arbeitsregeln stehen in [AGENTS.md](AGENTS.md).

| Frage | Quelle |
| --- | --- |
| Was soll die App können? | [Produkt](project-docs/PRODUCT.md) · [Übersicht](project-docs/UEBERSICHT.md) |
| Wo gehören Änderungen hin? | [Architektur](project-docs/ARCHITECTURE.md) |
| Was ist als Nächstes dran? | [Roadmap](project-docs/ROADMAP.md) · [GitHub Issues](https://github.com/chefkoch69/Tracking-app/issues) |
| Welche Entscheidungen gelten? | [Entscheidungsregister](project-docs/DECISIONS.md) |
| Wer arbeitet an welchem Teil? | [KI-Kanal](project-docs/AI_CHANNEL.md) |

Die Projektdokumentation liegt unter `project-docs/`. Es gibt nur noch eine App: die Cloudflare-Version (GitHub Pages und claude.ai-Vorschau wurden am 01.12. abgeschaltet).

## 1. Projektidee, Zielgruppe, Ziel

**Idee:** Ein ruhiges, persönliches **Körper- und Symptom-Tagebuch** als Web-App (installierbar auf dem iPhone-Homescreen). Man trägt mit wenigen Tipps oder per Sprache Beschwerden, Essen, Schlaf, Medikamente usw. ein. Die App zeigt danach, **was mit besseren oder schlechteren Tagen zusammenhängt**, und erstellt einen **Arztbericht**.

**Zielgruppe:** Primär private Einzelpersonen, die Gesundheit und Alltag mit wenig Eingabeaufwand dokumentieren möchten. Eine spätere Mehrbenutzer-Version ist eine eigene Entscheidung.

**Ziele:**
1. Eintragen in Sekunden: Kacheln, Favoriten, Sprache, automatische Daten aus Apple Health und Zepp.
2. Muster erkennen („Wirkungen“, Auffälligkeiten, Ausprobieren-Experimente). Ausdrücklich als Zusammenhang, nicht als Diagnose.
3. Arzttermine vorbereiten: Bericht, Fragen, Laborwerte, Schübe.
4. Daten gehören dem Nutzer: eigene Cloudflare-Instanz, Export, keine Werbung.

---

## 2. Integrations- und Betriebsstand

- Integrationsbasis ist der GitHub-Standardbranch `claude/build-own-tracker-kev5yg`. Produktion: Worker `mein-befinden`. Testumgebung mit eigener Datenbank: `mein-befinden-staging` ([RESTORE.md](project-docs/RESTORE.md)).
- Der Stand je Funktion steht **nur** in der [Roadmap](project-docs/ROADMAP.md), damit es keine widersprüchlichen Listen gibt.
- GitHub Actions prüft Pull Requests mit Typecheck, Vitest, Build und Playwright.

## 3. Technologie-Stack und Abhängigkeiten

| Bereich | Technik |
|---|---|
| UI | React 19, TypeScript 5.8, Hash-Routing (eigener Mini-Router) |
| Build | Vite 6 (Ziele: normal = lokal, `worker` = Cloudflare) |
| Tests | Vitest 3, Playwright und Worker-Tests mit lokalem SQLite-Adapter |
| Hosting | Cloudflare Worker (App ins Skript eingebettet; große 3D-Modelle im KV, `scripts/upload-static.mjs`), Wrangler 4.166.0 per `npx` |
| Speicher Server | Cloudflare **D1** (SQLite, Tabellen `docs`, `doc_versions`) + **KV** `DATA` (Anmeldung, Sitzungen, Health-Eingang, Push-Abos, Dokumente, 3D-Modelle) |
| Speicher Client | `localStorage` (`byot:data`), Sync zum Worker |
| Push | Web Push mit VAPID (der private Schlüssel ist nur ein Cloudflare-Secret), Cron alle 15 min |
| Laufzeit-Abhängigkeiten | `react`, `react-dom`, `three` (3D-Körper, nachgeladen), `uplot` (Kurven im Verlauf), `@zip.js/zip.js` (Zepp-ZIP, nachgeladen), `@fontsource/nunito`, `@fontsource/shantell-sans` |
| Externe Dienste | Open-Meteo (Wetter + Geokodierung, ohne Schlüssel) |

Kein Backend-Framework, keine UI-Bibliothek. Die Kurven im Verlauf zeichnet uPlot, alle anderen Diagramme sind eigene SVGs.

---

## 4. Architektur und Ordnerstruktur

Ordner, Module und Importregeln stehen **nur** in [ARCHITECTURE.md](project-docs/ARCHITECTURE.md) (eine Quelle).
Kurz: `src/core/` (Fachlogik ohne React, mit Tests), `src/state/` (Store), `src/platform/` (Speicher, Sync, Push,
Health, Wetter), `src/features/` (ein Ordner je Bereich: `today`, `entry`, `history`, `body`, `labs`, `doctor`,
`experiments`, `settings`, `builder`), `src/components/` (gemeinsame UI), `src/app/` (Rahmen, Router, Tab-Leiste),
`src/styles/` (CSS in fester Reihenfolge), `e2e/` (Playwright), `scripts/` (Worker `worker-template.js`,
`build-worker.mjs`, `upload-static.mjs`, Staging-Probe).

**Prinzipien:**
- `core/` ist frei von React und wird getestet. UI-Komponenten rufen nur `core/` und den Store auf.
- **Ein Tracker für alles:** Die Vorlage „Mein Befinden“ (`templates.ts`, Schlüssel `now`, `quick: true`) enthält alle Felder in Abschnitten (`group`). Neue Felder der Vorlage werden bestehenden Trackern beim Start automatisch hinzugefügt (`autoUpgrade.ts` → `templateUpgrades`).
- Felder sind **schema-getrieben** (`FieldDef`: type, label, config, group, `showIf`-Bedingung, hidden). Fragen-Texte kommen aus `QUESTIONS` in `moments.ts`.
- **Tagebuch-Tag** endet um 4 Uhr früh (`DAY_START_HOUR = 4`, `diaryDay`, `entryDay`). Einträge um 0:46 zählen zum Vortag.
- **Routing:** Hash-Routen (`src/app/router.ts`), u. a. `#/` (Heute, `?d=` für einen Tag), `#/now`, `#/now/talk`, `#/data` (Verlauf), `#/body?r=&f=` (Körper, `&v=vorgeschichte`), `#/arzt`, `#/mehr` und `#/mehr/<sub>`, `#/befunde`, `#/wirkungen`, `#/try`, `#/t/<id>/entry/<entryId>`. Alte Adressen (`#/settings/<sub>`, `#/trends`) leiten weiter.

---

## 5. Bereits implementierte Funktionen ✅

**Eintragen**
- „Heute“ mit drei festen Check-ins **Morgen / Mittag / Abend**. Erkennung über das Ereignis-Feld (`aufgestanden`, `Mittags-Check`, `schlafen gegangen`). Erledigte Check-ins lassen sich ansehen und bearbeiten.
- Zwischendurch-Einträge:
  - **Beschwerde:** 9 Kacheln in einem 3×3-Raster. Jeder Tipp erhöht die Stufe (0,5/1/2/3). Die Details lassen sich je Beschwerde aufklappen.
  - **Essen** und **Medizin**, jeweils mit Favoriten.
  - **Was hilft:** Maßnahmen plus „Hat es geholfen?“.
  - **Toilette:** Bristol-Skala.
  - **Messen:** Blutdruck, Puls, Temperatur, Gewicht, SpO₂.
  - **Erzählen:** Sprache.
- Über **„Suchen oder anlegen“** findet man etwa 50 Beschwerden und 25 Maßnahmen oder legt eigene an. Neue Beschwerden werden als Feld im Tracker angelegt.
- **Erzählen:** Browser-Diktat (`useDictation`) oder Tastatur-Mikrofon. Ein lokaler Regel-Parser (`core/diary/speech.ts`, ohne KI) erkennt:
  - Beschwerden mit Stärke und Details, Essen, Getränke, Medikamente, Maßnahmen;
  - Aufwachzeit, Wecker, Nasenpflaster, Nasenbluten-Details, Kälte-Kontext, Messwerte;
  - Körperstellen (`core/body/speech.ts`).

  Erfundene Stärken gibt es nicht: Nicht genannte Stärken bleiben leer. Vor dem Speichern sieht man eine Vorschau.
- **Autokorrektur** von Diktierfehlern in Essens- und Medikamentenlisten (`autocorrect.ts`).
- **Tag abschließen** (`DayNote.closed`). **Stimmung** je Tag (`DayNote.mood`).

**Körper**
- Körperkarte mit Figur aus **vier Ansichten** (vorne, hinten, rechts, links) und Gelenk-Ringen. Die Heatmap lässt sich nach Zeitraum und Merkmal filtern.
- **Schritt-für-Schritt-Eintrag:** Wo → Was → Stärke 0–10 → Schmerzart → Auslöser/Kontext → Begleitbeschwerden → Notiz und „Schub“.
- **Favoriten** (Stelle × Merkmal), eigene Merkmale, Verlauf je Stelle, **Zeitraffer** über 12 Wochen.
- **Abgeleitete Beobachtungen:** Kälte, Kopf und Bauch aus dem Tagebuch erscheinen automatisch auf der Karte. So gibt es ein System, keine doppelten Einträge.
- **Drehbarer Kopf** (`HeadMap`, 5 Ansichten) für feine Kopfschmerz-Regionen. Die Bauchkarte ist ein Feldtyp `bodymap`.

**Auswerten**
- **Verlauf:** Tage, Monat, „Was auffällt“ (Insights in Klartext), Wochenrückblick.
- **Wirkungen** (`core/analysis/impacts.ts`):
  - Vergleich „Tage mit Faktor vs. ohne“, am selben oder am nächsten Tag, in Prozent der Skala;
  - Anzahl der Tage und Hinweis „noch unsicher“ unter 5 Tagen;
  - Darstellung als Liste oder Raster.
  - Faktoren: Essen inkl. Lebensmittelgruppen, Medikamente, Maßnahmen, Ereignisse, Auswahlfelder, Schlaf, Schritte, HRV, Wetter.
- **Ausprobieren:** Experimente mit Vorher/Nachher-Auswertung.
- **Arztbericht:**
  - Zeitraum, Übersichtstabelle, Auffälligkeiten, Tagesprotokoll;
  - Körperbeobachtungen, Schübe, Laborwerte, Gesundheitsdaten;
  - Druck/Export;
- **Befunde** (Mehr › Befunde): Laborwerte mit dem Referenzbereich des Labors (D-012), Markierung „hoch/niedrig“ und Vergleich zweier Befunde.

**Automatische Daten**
- **Apple Health** über einen iPhone-Kurzbefehl: POST an `/api/health` mit Health-Schlüssel.
  - Format 1: JSON in einer Zeile.
  - Format 2: Rohzeilen `S|…` (Schlaf), `T|…` (Schritte), `H|…` (Puls), `V|…` (HRV) über mehrere Tage, damit auch rückwirkend nachgetragen werden kann.
  - Daraus berechnet die App Nächte, Schlafdauer, Schritte, Ruhepuls und HRV.
- **Aufwachen** über `/api/wake?key=` (Kurzbefehl „Wecker gestoppt“).
- **Zepp-Export** (ZIP mit CSV): Schlaf, Aktivität, Herzfrequenz.
- **Wetter** über Open-Meteo: Temperatur, Luftdruck inkl. Änderung zum Vortag, Regen, Luftfeuchte. Die Koordinaten werden auf 0,1° gerundet, abgerufen wird höchstens alle 6 h.

**Plattform**
- Passwortschutz und Einrichtungs-Flow (`/setup`, `/login`), Session-Cookie.
- Cloud-Sync mit Revisionen und Zusammenführen je Eintrag, frühere Fassungen in D1 (siehe Abschnitt 6). Automatisches Update der App, aber nicht, solange ein Formular ungespeichert ist (`data-dirty`).
- **Web-Push-Erinnerungen** über einen Cron, App-Badge.
- **Einrichtung** in sechs kurzen Schritten für neue Nutzer: Willkommen, Bereiche, Ausführlichkeit (welche Karten „Heute“ zeigt), Auslöser, Beispiel, Wetter (`features/today/Onboarding.tsx`).
- **Generischer Tracker-Baukasten** (Ursprung des Projekts, „build-your-own-tracker“): eigene Tracker mit Feldern, Ansichten und Zeitplänen. Er ist weiterhin vorhanden, aber in der Oberfläche nachrangig.

---

## 6. Datenmodell, Datenbank, Schnittstellen

**Kerntypen** (`src/core/model/types.ts`):
- `AppData`:
  - `trackers`, `entries`, `reminders`, `profile`
  - `health: Record<YYYY-MM-DD, HealthDay>`
  - `experiments`, `days: Record<day, DayNote>`
  - `bodyFavorites`, `bodyFeatures`
  - `weather: Record<day, WeatherDay>`, `weatherLoc`, `labs: LabValue[]`
  - `history: HistoryEvent[]` (Vorgeschichte, K1b), `docs: DocFile[]` (Angaben zu Fotos/PDF, K1c)
- `Tracker`: id, name, `fields: FieldDef[]`, schedule, views, `quick?`, `demo?`, `archived?`.
- `FieldDef`:
  - `type`: number, measurement, scale, select, multiselect, checkbox, text, time, timerange, bodymap, …;
  - `label`, `config` (options, min, max, levels, unit, polarity, splitList, aggregation, …);
  - `group`, `showIf` (Bedingung auf ein anderes Feld, auch `equals`), `hidden`, `description`.
- `Entry`: id, trackerId, timestamp (ISO), `values: Record<fieldId, FieldValue>`, `body?: BodyObservation[]`, `flare?`, `daily?` (Tageswerte).
- `BodyObservation`: region, feature, level (0,5–3), score (0–10), quality[], context[], with[], note.
- `HealthDay`: wake, sleepStart, sleepHours, steps, restingHr, hrv, activeKcal, exerciseMin, weight, bodyFat, source.
- `DayNote`: mood (1–5; Tageswert = Abend, sonst Mittag, D-023), moodScore (1–10), moodMidday, moodEvening, feelingsMidday, feelingsEvening (Gefühle je Moment, D-038), feelings (alt: ganzer Tag, wird beim ersten Ändern dem Moment zugeordnet), note, energy, sleepHours, strength, closed. Alle Felder optional.

Maßgeblich sind `src/core/model/types.ts` und [ARCHITECTURE.md](project-docs/ARCHITECTURE.md) (Daten, stabile IDs, Umgebungen); hier nur der Überblick.

**Wichtig:** Werte werden über die **Feld-ID** gespeichert. Logik sucht Felder meist über das **Label** (`fieldByLabel`). Ein umbenanntes Label in der Vorlage kann Logik brechen.

**Cloud-Speicher** (`cloudModel.ts`, `workerDb.ts`, Worker):
- Dokumente nach Pfad:
  - `diary/meta`: Tracker, Profil, Gesundheit, Wetter usw.;
  - `entries/<Kalenderwoche>`: Einträge je Woche.
- D1:
  - `docs(path PK, body, updated_at, rev, deleted)` – jede Änderung erhöht die Revision; Löschen setzt nur die Löschmarke, damit eine alte Revision nie wieder gültig wird;
  - `doc_versions(id, path, body, saved_at)` – die letzten 30 Fassungen je Dokument für die Wiederherstellung (`/api/doc/versions`, `/api/doc/restore`).
- **Gleichzeitiges Bearbeiten auf zwei Geräten** (T-001, `core/model/syncMerge.ts`, `platform/syncEngine.ts`):
  - Die App schreibt mit der Revision, die sie zuletzt gelesen hat. Ist sie veraltet, antwortet der Worker mit **409** und dem aktuellen Stand.
  - Die App führt dann **je ID** zusammen: Einträge je Eintrags-ID, Metadaten je Einheit (Tag in `days`/`health`, Tracker, Befund, Ereignis …). Grundlage ist ein Fingerabdruck je Einheit vom letzten gemeinsamen Stand.
  - Hat nur eine Seite geändert, gilt diese (auch Löschen). Haben beide geändert, gilt das neuere `updatedAt` (bei Löschen gegen Bearbeiten die Bearbeitung); die andere Fassung bleibt als **Konflikt** mit vollem Inhalt erhalten und lässt sich in der App übernehmen.
  - Beim ersten Abgleich ohne gemeinsamen Stand gilt der Online-Stand; lokal abweichende Fassungen bleiben als Konflikt, und die App sichert vorher den lokalen Stand. Klappt das Sichern nicht, wird pausiert statt ersetzt.

**Worker-API** (`scripts/worker-template.js`), alle Routen unter `/api/` außer Health/Wake hinter dem Login:

| Route | Zweck |
|---|---|
| `GET /api/docs`, `GET/PUT/DELETE /api/doc?path=&rev=` | Cloud-Dokumente lesen/schreiben/löschen; veraltete Revision → 409 mit aktuellem Stand |
| `GET /api/doc/versions?path=`, `POST /api/doc/restore` | frühere Fassungen anzeigen und zurückholen (mit Revision) |
| `POST /api/file`, `GET/DELETE /api/file/<id>` | Dokumente (Fotos/PDF ≤ 10 MB) zur Vorgeschichte, nur nach Anmeldung |
| `GET/DELETE /api/sessions` | angemeldete Geräte anzeigen, überall abmelden |
| `GET /api/status` | Status/Version |
| `POST /api/health-key` | Health-Schlüssel erzeugen (Anzeige im UI) |
| `GET/DELETE /api/health-inbox` | Eingang der Health-Daten |
| `/api/push`, `POST /api/push/test` | Push-Abo verwalten, Test |
| `POST /api/health` | **ohne Login**, mit Health-Schlüssel (Bearer oder `?key=`), max. ~2 MB Text |
| `GET/POST /api/wake?key=` | **ohne Login**, Aufwachzeit setzen |
| `/setup`, `/login`, `/logout` | Passwort festlegen / anmelden |

**Externe Schnittstellen:** `api.open-meteo.com`, `geocoding-api.open-meteo.com` (nur gerundete Koordinaten bzw. Ortsname).

---

## 7. UI/UX und Designsystem

- **Sprache:** durchgehend Deutsch, natürliche Fragen („Wie stark?“), kurze Texte.
- **Leitlinie:** wenig Energie nötig. Ein Tipp statt Formular, Details nur auf Wunsch, große Tippflächen (≥ 44 px), Hinweise wie „Weiß heißt nur ‚nichts eingetragen‘“.
- **Verbindliches Aussehen:** [project-docs/DESIGN.md](project-docs/DESIGN.md) – helles Design (D-022) und eine Richtung für jede Bewertung: links gut (grün), rechts schlecht (rot) (D-035, ersetzt D-021). Die Werte dort sind maßgeblich, hier steht nur der Überblick.
- **Schriften:** *Shantell Sans* (Handschrift) für Überschriften, Knöpfe, Reiter und Chips, *Nunito* für Fließtext.
- **Symbole:** eigene „Doodle“-SVG-Icons (`components/Doodle.tsx`), keine Emoji-Abhängigkeit im Kern.
- **Stil-Ebenen** (`src/styles`, Reihenfolge in `index.css`; spätere Dateien überschreiben frühere): Tokens → Layout → Controls → … → `10-soft.css` (weiße Karten, Tab-Leiste) → … → `18-nacht.css` (altes Nacht-Design, greift nicht mehr) → **`20-hell.css`** (helles Design: Kopfband Violett → Blau, helle Fläche, dunkle 3D-Bühne, Druck) → `21-*.css` (Durchsichten je Bereich) → `22-*.css` (Lesbarkeit und Anzeige je Bereich).
- **Kein Dunkelmodus:** `index.html` setzt fest `data-theme="light"`; die App folgt nicht der Systemeinstellung. Dunkel bleibt nur die 3D-Bühne; Druck und Arztbericht sind schwarz auf weiß.
- **Navigation:** Tab-Leiste unten (Heute, Verlauf, Körper, Arzt, Mehr – D-018). Unterseiten haben eine „Zurück“-Leiste.
- **Designhistorie:**
  - Der Nutzer empfand frühe Entwürfe als „KI-mäßig“ und den Handschrift-Sticker-Stil als „unchillig“.
  - Danach kam der ruhige Modus. Später wünschte sich der Nutzer, ihn mit dem Look von Bearable zu kombinieren (Farbband, Karten).
  - Bilder anderer Apps dienen nur als **Ideen**. Marken, Maskottchen und konkrete Gestaltung werden nicht kopiert.

---

## 8. Wichtige Entscheidungen und Begründung

| Entscheidung | Begründung |
|---|---|
| Web-App statt nativer iOS-App | Kostenlos, sofort nutzbar und ohne App Store. Kehrseite: kein direkter HealthKit-Zugriff, daher der Kurzbefehl. |
| Eigener Cloudflare-Worker des Nutzers | Daten bleiben beim Nutzer, Free Tier, Passwortschutz, Push möglich. |
| D1 statt nur KV | Versionierung/Wiederherstellung, größere Datenmengen. |
| **Ein** Tracker mit Abschnitten | Ein System statt paralleler Tracker. Auswertungen über alle Bereiche. |
| Körperkarte im selben `Entry` | Keine parallele Datenhaltung. Abgeleitete Beobachtungen statt Doppel-Eingaben. |
| Lokaler Sprach-Parser, KI optional | Datenschutz und keine Kosten. Kein API-Schlüssel nötig. Es werden keine Audiodaten gespeichert. |
| Keine erfundenen Werte | Nicht genannte Stärken bleiben leer. „Nicht dokumentiert“ ≠ „beschwerdefrei“. |
| Tagebuch-Tag bis 4 Uhr | Spätes Zubettgehen soll nicht den nächsten Tag verfälschen. |
| Wirkungen nur als Zusammenhang | Kleine Datenmengen, keine Kausalität. Ausdrücklicher Hinweis und „noch unsicher“. |
| Vorlagen-Upgrades statt Migrationen | Neue Felder erscheinen automatisch bei bestehenden Nutzern, ohne Datenverlust. |
| Kein Auto-Reload bei ungespeicherter Eingabe | Der Nutzer hatte einen Eintrag „verloren“ geglaubt. |

---

## 9. Technische Schulden und Datenschutz

Label-basierte Zuordnungen in den Schnellabläufen, parallele alte und neue Skalen, das Speicherlimit von `localStorage` sowie große Bundles bleiben Prüfbereiche. Die fachliche Reihenfolge und Zuständigkeit stehen in der [Roadmap](project-docs/ROADMAP.md).

Der Worker enthält widerrufbare Sitzungen, Login-Begrenzung und Entscheidungen zur Abwärtskompatibilität. Die Installation bleibt ein privates Einzelinstanz-Modell. Wiederherstellung und Zwei-Geräte-Sync sind für ein getrenntes Staging zu prüfen. Produktionsdaten, persönliche Angaben und Zugangsdaten gehören nicht in GitHub, Testumgebungen, Screenshots oder KI-Prompts.

## 10. Lokal starten und testen

Die verbindlichen Befehle und die Freigaberegeln stehen in [AGENTS.md](AGENTS.md). `npm run dev` startet die lokale App. `npm run build:worker` erzeugt das Worker-Artefakt für lokale bzw. isolierte Tests. Die [Architektur](project-docs/ARCHITECTURE.md) erklärt die Umgebungsgrenzen.
