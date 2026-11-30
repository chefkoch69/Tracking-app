# PROJECT_CONTEXT – „Mein Befinden“

Die [Produktspezifikation und Roadmap](project-docs/produktspezifikation.md) enthält den aktuellen Funktionsstand und die Abnahmekriterien für die nächsten Entwicklungsabschnitte.

> Einarbeitungs-Dokument für eine zweite KI (z. B. ChatGPT) und neue Mitwirkende.
> Stand: 30.11.2026, Branch `claude/build-own-tracker-kev5yg` (58 Commits).
> Enthält keine Passwörter, Tokens oder Schlüssel. Zugangsdaten liegen ausschließlich als
> Cloudflare-Secrets bzw. beim Eigentümer.
>
> **Kennzeichnung:** ✅ implementiert · 🚧 in Arbeit / unvollständig · 📋 geplant · ❓ vermutet / nicht verifiziert

---

## 1. Projektidee, Zielgruppe, Ziel

**Idee:** Ein ruhiges, persönliches **Körper- und Symptom-Tagebuch** als Web-App (installierbar auf dem iPhone-Homescreen). Man trägt mit wenigen Tipps oder per Sprache Beschwerden, Essen, Schlaf, Medikamente usw. ein. Die App zeigt danach, **was mit besseren oder schlechteren Tagen zusammenhängt**, und erstellt einen **Arztbericht**.

**Zielgruppe:**
- Primär: **ein einzelner Nutzer** (der Eigentümer). Er hat chronische, unklare Beschwerden: Bauch, Übelkeit, Nase/Nasenbluten, Kopf, Tinnitus, Müdigkeit, Kälteempfinden.
- Er ist nicht technisch versiert und hat oft wenig Energie („für einen abgestumpften Geist“). Daraus folgen die Leitlinien: so wenig Aufwand wie möglich, ruhiges Design, große Tippflächen, deutsche Sprache.
- Sekundär (📋): eine spätere Veröffentlichung für andere Menschen mit chronischen Beschwerden ist angedacht, aber noch nicht vorbereitet (siehe Abschnitt 11).

**Ziele:**
1. Eintragen in Sekunden: Kacheln, Favoriten, Sprache, automatische Daten aus Apple Health und Zepp.
2. Muster erkennen („Wirkungen“, Auffälligkeiten, Ausprobieren-Experimente). Ausdrücklich als Zusammenhang, nicht als Diagnose.
3. Arzttermine vorbereiten: Bericht, Fragen, Laborwerte, Schübe.
4. Daten gehören dem Nutzer: eigene Cloudflare-Instanz, Export, keine Werbung.

---

## 2. Aktueller Entwicklungsstand

- **Produktiv** als Cloudflare Worker `mein-befinden` (workers.dev-Subdomain des Eigentümers), passwortgeschützt, täglich genutzt.
- Letzter **deployter und gepushter** Stand: Commit `54c62db` (Was hilft, Suchen oder anlegen, Toilette nach Bristol, Messwerte, HRV, Tag abschließen, Erzählen-Kugel, Zeitraffer, Laborwerte, Einrichtung).
- 🚧 **Nicht committete Arbeit im Arbeitsverzeichnis** (zum Zeitpunkt dieses Dokuments):
  - Neuer Aufbau von „Heute“ als **einklappbare Tageskarten**, angelehnt an die Struktur der App „Bearable“. Gemeint ist der Aufbau, nicht das Aussehen: keine Maskottchen, keine Marken-Elemente.
  - Dateien: `src/features/today/DayCards.tsx` (neu) sowie Änderungen in `TodayPage.tsx`, `types.ts` (`Entry.daily`, `DayNote.energy`) und `store.tsx`.
  - **Es fehlt noch:** CSS für `.day-card`, `.dc-*`, `.scale-row`, `.sr-btn`, `.sym-*`, `.inf-*`, `.day-progress`, `.dp-*`, `.day-nav`, `.dn-*`, `.day-close-bar`, `.energy-*`, `.dc-pills`, `.dc-sync`, `.note-box`.
  - **Noch nicht erledigt:** Browser-Test, Tests für `useDaily`/`dayProgress`, Deploy.
  - Laut letzter Prüfung kompiliert `tsc` ohne Fehler.
- **Tests:** 107 Vitest-Tests grün (Stand des letzten Commits).

---

## 3. Technologie-Stack und Abhängigkeiten

| Bereich | Technik |
|---|---|
| UI | React 19, TypeScript 5.8, Hash-Routing (eigener Mini-Router) |
| Build | Vite 6 (Ziele: normal, `worker`, `artifact`, `pages`) |
| Tests | Vitest 3 (nur Kernlogik, kein UI-Test-Framework) |
| Hosting | Cloudflare Worker (alle Assets ins Skript eingebettet), Wrangler 4.166.0 per `npx` |
| Speicher Server | Cloudflare **D1** (SQLite, Tabellen `docs`, `doc_versions`) + **KV** `DATA` (Auth, Health-Eingang, Push-Abos) |
| Speicher Client | `localStorage` (`byot:data`), Sync zum Worker |
| Push | Web Push mit VAPID (der private Schlüssel ist nur ein Cloudflare-Secret), Cron alle 15 min |
| Laufzeit-Abhängigkeiten | `react`, `react-dom`, `@zip.js/zip.js` (Zepp-ZIP, lazy geladen), `@fontsource/*` (Shantell Sans, Nunito; weitere Fonts sind installiert, aber ❓ evtl. ungenutzt) |
| Externe Dienste | Open-Meteo (Wetter + Geokodierung, ohne Schlüssel); optional `window.claude` (nur in der claude.ai-Vorschau) |

Kein Backend-Framework, keine UI-Bibliothek, keine Chart-Bibliothek: Diagramme sind eigene SVGs.

---

## 4. Architektur und Ordnerstruktur

```
index.html, vite.config.ts, tsconfig.json, wrangler.jsonc
scripts/
  worker-template.js   Cloudflare Worker: Auth, API, Cron/Push, Auslieferung der App
  build-worker.mjs     bettet dist-Build in dist-worker/worker.js ein
  build-artifact.mjs   Einzeldatei-Build für claude.ai-Artefakte (Altlast/Alternative)
src/
  main.tsx             Einstieg
  app/                 App.tsx (Seitenwahl, Unterseiten-Leiste), router.ts, Nav.tsx (Tab-Leiste)
  state/store.tsx      zentraler Reducer + Context (alle Aktionen, Persistenz)
  core/                reine Logik, framework-frei, getestet
    model/             types.ts (Datenmodell), dates.ts (Tagebuch-Tag bis 4 Uhr), storage.ts,
                       cloudModel.ts (Aufteilung in Cloud-Dokumente), demo.ts, id.ts
    fields/            fieldTypes.ts (Feldtyp-Registry), templates.ts (Vorlage „Mein Befinden“),
                       trackerEdit.ts (Vorlagen-Upgrades, Zusammenführen), bodyMaps.ts (Bauch/Kopf-Regionen)
    diary/             moments.ts (Check-ins), speech.ts (Sprach-Parser), story.ts (Eintrag → Text),
                       feedback.ts, favorites.ts, schedule.ts, health.ts, healthSamples.ts,
                       zeppImport.ts, autocorrect.ts, experiments.ts, week.ts, library.ts
    body/              regions.ts, features.ts, observations.ts, speech.ts (Körperkarte)
    analysis/          analytics.ts, insights.ts, impacts.ts (Wirkungen), report.ts,
                       doctorSummary.ts, foodGroups.ts
    __tests__/         core, diary, speech, impacts, weather
  components/          Doodle (SVG-Icons), fieldInputs (alle Eingabetypen), BodyFigure, HeadMap,
                       BodyMap, Charts, EntryRow, SearchOrCreate, confirm, …
  features/
    today/             TodayPage, QuickCheck, MomentCard, HelperCard, FieldsCard, Onboarding,
                       SetupCard, DayCards (🚧)
    entry/             EntryPage, EntryForm, SpeakCard (Erzählen)
    body/              BodyPage, BodyFlow (Schritt für Schritt)
    history/           HistoryPage, ImpactsPage, Insights, WeekReviewCard, SymptomTrendCard, DataTable
    experiments/       ExperimentsPage („Ausprobieren“)
    doctor/            DoctorReport, ReportActions, LabsCard
    settings/          SettingsPage, HealthPanel, RemindersPanel, ZeppImport, WeatherCard
    builder/           TrackerBuilder/TrackerDetail + views (generischer Tracker-Baukasten, Ursprung des Projekts)
  platform/            Browser/Server-Anbindung: cloudSync, workerDb, healthInbox, pushReminders,
                       reminders, autoUpdate, autoUpgrade, useDictation, weather, useWeatherSync,
                       zipRead, save, claudeRuntime
  styles/              01-tokens … 10-soft.css (Reihenfolge = Überschreibreihenfolge, index.css)
```

**Prinzipien:**
- `core/` ist frei von React und wird getestet. UI-Komponenten rufen nur `core/` und den Store auf.
- **Ein Tracker für alles:** Die Vorlage „Mein Befinden“ (`templates.ts`, Schlüssel `now`, `quick: true`) enthält alle Felder in Abschnitten (`group`). Neue Felder der Vorlage werden bestehenden Trackern beim Start automatisch hinzugefügt (`autoUpgrade.ts` → `templateUpgrades`).
- Felder sind **schema-getrieben** (`FieldDef`: type, label, config, group, `showIf`-Bedingung, hidden). Fragen-Texte kommen aus `QUESTIONS` in `moments.ts`.
- **Tagebuch-Tag** endet um 4 Uhr früh (`DAY_START_HOUR = 4`, `diaryDay`, `entryDay`). Einträge um 0:46 zählen zum Vortag.
- **Routing:** Hash-Routen, u. a. `#/`, `#/now`, `#/now/talk`, `#/data?d=`, `#/body?r=&f=`, `#/wirkungen`, `#/try`, `#/arzt`, `#/settings/<sub>`, `#/t/<id>/entry/<entryId>`.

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
  - optional eine KI-Zusammenfassung, nur in der claude.ai-Laufzeit.
- **Laborwerte** mit Normbereich und Markierung „hoch/niedrig“.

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
- Cloud-Sync mit Versionen in D1. Automatisches Update der App, aber nicht, solange ein Formular ungespeichert ist (`data-dirty`).
- **Web-Push-Erinnerungen** über einen Cron, App-Badge.
- **Onboarding** in 3 Schritten für neue Nutzer: Welche Bereiche? Wetter?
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
- `Tracker`: id, name, `fields: FieldDef[]`, schedule, views, `quick?`, `demo?`, `archived?`.
- `FieldDef`:
  - `type`: number, measurement, scale, select, multiselect, checkbox, text, time, timerange, bodymap, …;
  - `label`, `config` (options, min, max, levels, unit, polarity, splitList, aggregation, …);
  - `group`, `showIf` (Bedingung auf ein anderes Feld, auch `equals`), `hidden`, `description`.
- `Entry`: id, trackerId, timestamp (ISO), `values: Record<fieldId, FieldValue>`, `body?: BodyObservation[]`, `flare?`, `daily?` (🚧).
- `BodyObservation`: region, feature, level (0,5–3), score (0–10), quality[], context[], with[], note.
- `HealthDay`: wake, sleepStart, sleepHours, steps, restingHr, hrv, activeKcal, exerciseMin, weight, bodyFat, source.
- `DayNote`: mood (1–5), energy (🚧 1–5), note, closed.

**Wichtig:** Werte werden über die **Feld-ID** gespeichert. Logik sucht Felder meist über das **Label** (`fieldByLabel`). Ein umbenanntes Label in der Vorlage kann Logik brechen.

**Cloud-Speicher** (`cloudModel.ts`, `workerDb.ts`, Worker):
- Dokumente nach Pfad:
  - `diary/meta`: Tracker, Profil, Gesundheit, Wetter usw.;
  - `entries/<Kalenderwoche>`: Einträge je Woche.
- D1:
  - `docs(path PK, body, updated_at)`;
  - `doc_versions(id, path, body, saved_at)` für Wiederherstellung.
- ❓ Die Konfliktbehandlung bei gleichzeitigem Bearbeiten auf zwei Geräten ist nicht im Detail verifiziert. Vermutlich gilt „letzter Schreiber gewinnt“ je Dokument.

**Worker-API** (`scripts/worker-template.js`), alle Routen unter `/api/` außer Health/Wake hinter dem Login:

| Route | Zweck |
|---|---|
| `GET /api/docs`, `GET/PUT/DELETE /api/doc?path=` | Cloud-Dokumente lesen/schreiben/löschen |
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
- **Schriften:** *Shantell Sans* (Handschrift) für Überschriften und Knöpfe, *Nunito* für Fließtext.
- **Symbole:** eigene „Doodle“-SVG-Icons (`components/Doodle.tsx`), keine Emoji-Abhängigkeit im Kern.
- **Stil-Ebenen** (`src/styles`), in Reihenfolge:
  - Tokens → Layout → Controls → … → `09-sketch-premium.css` (Handschrift, ruhige Pastellkacheln);
  - → **`10-soft.css`** (aktuell): blau-violettes **Farbband oben** mit Verlauf und Wolken, kühl-helle Fläche, **weiße Karten mit weichem Schatten**, Pillen-Knöpfe, Türkis als Akzent (`--soft-accent`).
- **Dunkelmodus** über `prefers-color-scheme` und `data-theme`.
- **Navigation:** Tab-Leiste unten (Heute, Verlauf, Körper, Ausprobieren, Einstellungen). Unterseiten haben eine „Zurück“-Leiste.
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

## 9. Bekannte Bugs und technische Schulden

- 🚧 **Tageskarten (`DayCards`) unvollständig:** CSS fehlt, nicht getestet, nicht deployt. „Heute“ sieht im aktuellen Arbeitsstand deshalb ungestylt aus. Vor einem Deploy fertigstellen oder zurücknehmen.
- **Label-Abhängigkeit:** Viel Logik findet Felder über deutsche Labels (`'Was gegessen?'`, `'Maßnahmen'` …). Fragil bei Umbenennungen oder Übersetzungen. Besser wären stabile Schlüssel je Vorlagenfeld.
- **Doppelte Stuhl-Felder:** `Stuhlgang` (alte Skala 0–4) und `Stuhl – Form (Bristol)` existieren parallel.
- **Große Dateien:** `TodayPage.tsx`, `fieldInputs.tsx`, `speech.ts` und `insights.ts` sind sehr lang. Aufteilen würde die Wartbarkeit verbessern.
- **CSS-Schichten:** 10 Dateien überschreiben sich gegenseitig (inkl. `!important`). Schwer vorherzusagen, das Aufräumen lohnt sich.
- **Keine UI-Tests:** Nur `core/` hat Tests. UI-Prüfungen erfolgen manuell bzw. per Ad-hoc-Playwright-Skript.
- **Sprach-Parser regelbasiert:** Ungewöhnliche Formulierungen werden nicht erkannt.
- **Erinnerungen:** Web Push funktioniert nur bei installierter Homescreen-App mit erteilter Erlaubnis. Die README nennt teils noch ältere Einschränkungen.
- ❓ Ungenutzte Fonts in `dependencies` (Caveat, Montserrat, Playfair Display).
- ❓ `build:artifact` und `build:pages` stammen aus früheren Hosting-Varianten und werden vermutlich nicht mehr genutzt.
- Vite meldet beim Build eine Chunk-Größen-Warnung (ein großes Bundle).

---

## 10. Sicherheits- und Performance-Risiken

**Sicherheit**
- **Ein gemeinsames Passwort, keine Benutzerkonten.** Für die private Nutzung ok, für eine Veröffentlichung ungeeignet.
- **Session-Token wird deterministisch aus dem gespeicherten Schlüssel abgeleitet.** „Abmelden“ macht ein gestohlenes Cookie also nicht ungültig. Nur ein Passwortwechsel hilft.
- **Kein Brute-Force-Schutz** (Rate-Limit) beim Login im Worker-Code gefunden. Empfehlung: KV-Zähler oder Cloudflare-Regel.
- **Health-Schlüssel per URL-Parameter** (`?key=`) möglich. URLs können in Logs oder im Verlauf landen. Bearer bevorzugen.
- Gesundheitsdaten liegen unverschlüsselt (Anwendungsebene) in D1. Cloudflare verschlüsselt im Ruhezustand. Eine Ende-zu-Ende-Verschlüsselung gibt es nicht.
- ❓ Keine Content-Security-Policy im Worker gesetzt.
- Externe Abfragen nur an Open-Meteo (gerundeter Ort). Die KI-Funktion läuft nur innerhalb der claude.ai-Laufzeit.
- Zugangsdaten (Passwort, `VAPID_PRIVATE`, Cloudflare-Token) gehören **nie** ins Repo. Der Eigentümer verwaltet sie im Cloudflare-Dashboard.

**Performance**
- Alle Daten liegen im Speicher und in `localStorage`. Das Limit (~5 MB) kann nach Jahren mit vielen Einträgen, Wetter- und Health-Daten erreicht werden.
- Auswertungen (`impacts`, `insights`, `observationsOf`) rechnen bei jedem Render über alle Einträge (teils `useMemo`). Bei großen Datenmengen kann das langsam werden.
- Der ganze Worker liefert ein einzelnes großes Bundle aus. Code-Splitting fehlt weitgehend (nur ZIP lazy).

---

## 11. Geplante Funktionen und offene Aufgaben 📋

**Kurzfristig**
1. **Tageskarten fertigstellen:** CSS, Test, Deploy. Danach entscheiden, wie sich die drei Check-ins und die Tageskarten zueinander verhalten.
2. Stuhl-Felder vereinheitlichen.
3. Habit-Tracker per Sprache aktualisieren („2 Liter getrunken“).
4. Langzeit-Diagramme je Körperstelle; Fotos zu einer Körperstelle.
5. Optionale echte KI-Auswertung der Sprache. Braucht einen API-Schlüssel und Datenschutz-Einwilligung.

**Vor einer Veröffentlichung**
- Mehrbenutzerfähigkeit: Konten, getrennte Daten, sichere Sessions, Passwort-Reset.
- Recht: DSGVO (Gesundheitsdaten = besondere Kategorie, Art. 9), Datenschutzerklärung, Einwilligung, Auftragsverarbeitung mit Cloudflare.
  - Keine Diagnose-Versprechen, um nicht als Medizinprodukt (MDR) zu gelten.
- Internationalisierung (mindestens Englisch), dafür stabile Feld-Schlüssel statt Labels.
- Optional: native iOS-App (TestFlight, 99 $/Jahr) für direkten HealthKit-Zugriff.

**Früher besprochen, offen**
- Schritt-für-Schritt-Begleitung beim Einrichten des iPhone-Kurzbefehls.
- Eigener Habit-Tracker-Baukasten als „Option B“.

---

## 12. Einschätzung und Verbesserungspotenzial

**Stärken**
- Sehr nutzerzentriert und konsequent auf wenig Aufwand ausgelegt.
- Saubere Trennung `core/` vs. UI.
- Gute Testabdeckung der Kernlogik.
- Durchdachte Datensparsamkeit: lokaler Parser, gerundeter Ort.
- Eigene Infrastruktur ohne laufende Kosten.

**Schwächen / Risiken**
- Funktionsumfang ist schnell gewachsen, „Heute“ wird überladen. Gefahr, das Ziel „ruhig, wenig Aufwand“ zu verfehlen.
- Label-basierte Logik und viele CSS-Schichten erschweren Änderungen.
- Single-User-Sicherheitsmodell.

**Empfehlungen, priorisiert**
1. „Heute“ entschlacken: eine klare Struktur (Tageskarten **oder** Check-ins als Hauptweg), Rest einklappen.
2. Stabile Feld-Schlüssel (`key`) in der Vorlage einführen und Label-Suche ersetzen.
3. CSS konsolidieren (Tokens + eine Komponentenschicht).
4. Login-Rate-Limit, Session-Rotation beim Abmelden, CSP.
5. Ein paar UI-Smoke-Tests (Playwright) für Kernflüsse: Eintragen, Körper-Flow, Wirkungen.
6. Daten wachsen lassen: Wetter- und Health-Daten aus `localStorage` auslagern (IndexedDB), Auswertungen memoisieren.

---

## 13. Lokal starten und testen

```bash
npm install            # Node 20+ empfohlen
npm run dev            # Vite-Dev-Server → http://localhost:5173 (Daten nur im localStorage des Browsers)
npm test               # Vitest (Kernlogik)
npm run typecheck      # tsc --noEmit
npm run build          # Produktions-Build (dist/)
```

- **Ohne Worker** läuft die App vollständig lokal: Daten in `localStorage`, kein Login, kein Push, kein Health-Eingang. Beim ersten Start erscheint das Onboarding.
- **Worker-Build lokal prüfen:** `npm run build:worker` erzeugt `dist-worker/worker.js`. Mit `npx wrangler@4.166.0 dev` lässt sich das lokal testen. Dafür braucht man eigene D1/KV-Bindungen bzw. lokale Emulation; IDs stehen in `wrangler.jsonc`.
- **Deploy** (nur der Eigentümer bzw. mit seiner Freigabe): `npm run deploy`. Benötigt ein Cloudflare-API-Token in der Umgebung (`CLOUDFLARE_API_TOKEN`), das **nicht** im Repo liegt.
- **Manuelle UI-Prüfung:** Bisher wurde mit Playwright (Chromium, Viewport 390×844) gegen den Dev-Server geklickt. Testdaten lassen sich über `localStorage['byot:data']` einspielen.
- **Hinweise für Änderungen:**
  - Neue Felder immer in `templates.ts` anlegen. Bestehende Tracker erhalten sie über `autoUpgrade` automatisch.
  - Labels nicht umbenennen, ohne alle Stellen zu prüfen (`grep` nach dem Label).
  - Neue Logik in `core/` ablegen und mit Vitest testen.
  - Arbeits-Branch: `claude/build-own-tracker-kev5yg`.
