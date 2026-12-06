# Roadmap – Mein Befinden

> **Was als Nächstes kommt, steht in der [Übersicht](UEBERSICHT.md) (E1, E2, E3 …).** Diese Roadmap ist das Langzeit-Archiv der Phasen 1–7.

Reihenfolge, keine Termine. **Sicherheit und Datenverlust gehen immer vor.** Stand: 30.11.2026, gegen den Code geprüft; Nachweise am 02.12. nachgezogen (Status geändert nur bei R3-10; wo der Status nicht mehr passt, steht „Status bestätigt der Eigentümer“).
Nach jeder abgeschlossenen Aufgabe wird der Status hier aktualisiert. Die Detailabläufe der Oberfläche stehen im
[Funktionsplan](archiv/FUNKTIONSPLAN.md) (FB-/S-Nummern).

**Status:** ✅ erledigt · 🟡 teilweise · ⬜ offen · ➖ bewusst zurückgestellt
**IDs:** `R<Phase>-<Nr>` – Aufgaben, Issues, Branches und PRs nennen diese ID.

---

## Phase 1 – Entwicklungsgrundlage

| ID | Aufgabe | Status | Nachweis / Lücke |
|---|---|---|---|
| R1-01 | Gemeinsame `AGENTS.md` | ✅ | Regeln für Claude und Codex, Dokumentenkarte, Akzeptanzkriterien |
| R1-02 | Aufgabenverwaltung (GitHub Issues; Linear ist nicht verbunden) | ✅ | Vorlage „Aufgabe“; Issues #20–#23 |
| R1-03 | Gemeinsame Projektdokumentation | ✅ | `project-docs/`: PRODUCT, ARCHITECTURE, ROADMAP, DECISIONS, FUNKTIONSPLAN, DESIGN |
| R1-04 | Einheitliche Architekturregeln | ✅ | [ARCHITECTURE.md](ARCHITECTURE.md) |
| R1-05 | Getrennte Umgebungen Dev/Staging/Prod | ✅ | Staging `mein-befinden-staging` mit eigener D1/KV, ohne Cron; Test `environments.test.js`; [RESTORE.md](RESTORE.md) (#20) |
| R1-06 | Git-Workflow mit Feature-Branches und PRs | ✅ | Integrationsbranch `claude/build-own-tracker-kev5yg`, PR-Vorlage |
| R1-07 | Gegenseitige Reviews Claude ↔ Codex | 🟡 | Regel in AGENTS.md; Codex prüft PRs nach Bedarf |
| R1-08 | Automatische Tests in GitHub Actions | 🟡 | `checks.yml`: Typecheck, Unit, Build, mobile Browser-Tests; **als Merge-Voraussetzung erzwingen** → #23 (Eigentümer) |
| R1-09 | Einheitliche Akzeptanzkriterien | ✅ | AGENTS.md → „Fertig heißt“ |

## Phase 2 – Sicherheit und Daten

| ID | Aufgabe | Status | Nachweis / Lücke |
|---|---|---|---|
| R2-01 | Sichere Anmeldung | ✅ | PBKDF2-Hash, Einrichtungs-Code (#10) |
| R2-02 | Schutz gegen Passwort-Raten | ✅ | Fehlversuchs-Sperre je Adresse und global (#10) |
| R2-03 | Sichere, widerrufbare Sitzungen | ✅ | zufällige Sitzung je Gerät, nur als Hash gespeichert, „Überall abmelden“ (#10) |
| R2-04 | Sichere Health-Schnittstelle | 🟡 | eigener Schlüssel (gehasht); **Prüfung** auf Größe, Typen und Rate-Limit offen |
| R2-05 | Automatische Backups | 🟡 | D1-Zeitreise 30 Tage + `doc_versions`; **regelmäßiger Export** außerhalb Cloudflare offen |
| R2-06 | Wiederherstellung testen | ✅ | Restore-API + Probe `scripts/staging-restore-probe.mjs` gegen Staging bestanden (01.12.); Worker-Tests (#20) |
| R2-07 | Stabile Feld-Schlüssel statt Namen | ⬜ | Tageskarten binden Felder über den sichtbaren Namen (siehe ARCHITECTURE „Label-Bindung“) → #22 |
| R2-08 | Mehrgeräte-Sync | ✅ | Revisionen, Zusammenführen (#4) |
| R2-09 | Konflikte bei gleichzeitigen Änderungen | ✅ | `syncMerge`: Revision, 409, Zusammenführen je ID; die nicht übernommene Fassung bleibt als Konflikt auf dem Gerät (übernehmen oder als Datei sichern) (#4) |
| R2-10 | Schutz vor Datenverlust und Dubletten | 🟡 | Einträge je ID zusammengeführt; Dublettenprüfung bei Importen offen |
| R2-11 | Datenmigrationen | 🟡 | `normalize()` liest alte Daten; **kein** versioniertes Migrationsgerüst |
| R2-12 | IndexedDB evaluieren | ⬜ | localStorage-Grenze (~5 MB) beobachten |
| R2-14 | Wiederherstellen in der App (Fassungen ansehen, zurückholen) | ⬜ | API vorhanden, Oberfläche fehlt |
| R2-15 | Sicherung einlesen ohne Ersetzen (zusammenführen) | 🟡 | ersetzt weiter nach Rückfrage, sichert aber vorher automatisch den jetzigen Stand als Datei; Zusammenführen offen |
| R2-13 | Datenschutz, vollständiger Export | 🟡 | JSON-Sicherung, CSV je Tracker; Gesamt-Export aller Bereiche prüfen |

## Phase 3 – Oberfläche und Design

| ID | Aufgabe | Status | Nachweis / Lücke |
|---|---|---|---|
| R3-01 | Dashboard nach Referenzbildern | ✅ | Tageskarten, Fenster von unten (#14, #17) |
| R3-02 | Einklappbare Tageskarten | ✅ | |
| R3-03 | Individuelle Kartenanordnung, ein-/ausblenden | ✅ | „Karten anpassen“ |
| R3-04 | Karten hinzufügen/bearbeiten (eigene Tracker als Karte) | 🟡 | eigene Tracker werden Karten; Kartentyp-Editor offen |
| R3-05 | Wochenkalender und Datumsnavigation | 🟡 | Band oben, Wischen, ‹ ›; Vortag mit Morgen · Mittag · Abend zum Nachtragen (Einträge landen am gewählten Tag); Tageswechsel 04:00 abnehmen → #21 |
| R3-06 | Fortschrittsanzeige | ➖ | auf Wunsch des Eigentümers entfernt; „Tag abschließen“ zeigt offene Karten (FB-10) |
| R3-07 | Schnellaktionen und Favoriten | ✅ | Zwischendurch-Knöpfe, Körper-Favoriten |
| R3-08 | Einheitliches Designsystem | ✅ | [DESIGN.md](DESIGN.md): helles Design D-022, Richtungsregel D-021 (#18; Altstände in `archiv/DESIGN-alt.md`) |
| R3-09 | Icons und Typografie | ✅ | gezeichnete Symbole, Shantell Sans/Nunito (Eigentümer-Entscheidung) |
| R3-10 | Hell/Dunkel | ➖ | kein Dunkelmodus: seit D-022 gilt nur das helle Design (`data-theme="light"`); dunkel bleibt nur die 3D-Bühne. Geprüft werden helles Design, Druckansicht und 3D-Bühne |
| R3-11 | Mobile Bedienung | ✅ | Tab-Leiste, große Tippflächen, e2e auf 390 px |
| R3-12 | Barrierefreiheit | 🟡 | Rollen/Labels vorhanden; Kontrast im hellen Design per Browser-Test geprüft (`e2e/anzeige-*.spec.ts`); Audit Tastatur und reduzierte Bewegung offen |
| R3-13 | Lade-, Fehler-, Leerzustände | 🟡 | teilweise; systematische Prüfung offen |
| R3-14 | Automatische Oberflächentests | 🟡 | 14 Dateien mit 96 Playwright-Abläufen (390 px, Berliner Zeit, feste Uhr, Helfer `e2e/helpers.ts`), u. a. Sicherung einlesen und Einrichtung (V-53, V-54); je FB ein Ablauf als Ziel |

## Phase 4 – Universelles Tracking und Körper

| ID | Aufgabe | Status | Nachweis / Lücke |
|---|---|---|---|
| R4-01 | Körper: Vorder-/Rück-/Seitenansicht, drehbar, Zoom | ✅ | flach (4 Seiten) + 3D (drehen, zoomen, tippen) |
| R4-02 | Anatomische Figur mit Muskeln (BodyParts3D, CC BY 4.0) | ⬜ | Daten geladen; Muskeln nur im „is-a“-Satz vollständig; als eigenes Projekt planen |
| R4-03 | Detailansichten Kopf/Gesicht, Hand/Finger, Fuß/Zehen, Bauch | 🟡 | Regionen bis Finger/Zehen/Fußsohle; Gesichtsdetails offen |
| R4-04 | Punktuelle und flächige Markierung | 🟡 | Mehrfachauswahl von Regionen; Flächen/Ausstrahlung offen |
| R4-05 | Intensität 0–10, Charakter, Auslöser, Begleitsymptome | ✅ | BodyFlow |
| R4-06 | Dauer, Häufigkeit, Beginn/Ende | ⬜ | |
| R4-07 | Körperbezogene Fotos | ⬜ | braucht Speicher- und Exportkonzept |
| R4-08 | Heatmap und Zeitraffer | ✅ | Körper-Tab |
| R4-09 | Tracker-Baukasten, Eingabetypen, Skalen, Einheiten, Folgefragen | ✅ | `features/builder` |
| R4-10 | Ernährung (strukturiert, Mengen, Rezepte) | 🟡 | Freitext + Lebensmittelgruppen |
| R4-11 | Medikamentenverwaltung (Plan, Dosis, bestätigen) | ⬜ | heute nur Freitext mit Uhrzeit |
| R4-12 | Gewohnheiten und Ziele | 🟡 | generische Tracker; Ziele offen |
| R4-13 | Pacing / Belastung | ⬜ | |
| R4-14 | Spracheingabe | ✅ | lokaler Parser mit Vorschau |
| R4-15 | Check-in-Builder, mehrere Check-ins, flexible Zeiten | 🟡 | feste Momente; frei zusammenstellbar offen |
| R4-16 | Erinnerungen: wiederholt, Schlummern, Push | ✅ | |
| R4-17 | Ereignisbezogene Erinnerungen (nach dem Essen …) | 🟡 | Nachfrage nach dem Essen vorhanden |
| R4-18 | Homescreen-Schnellzugriff | 🟡 | PWA-Symbol; Shortcuts offen |

## Phase 5 – Auswertung

| ID | Aufgabe | Status | Nachweis / Lücke |
|---|---|---|---|
| R5-01 | Diagramm-Builder („+ Grafik“), Zeiträume 7/30/90 | ✅ | Trends-Seite samt Diagramm-Builder entfernt (Eigentümer 01.12.); Zeiträume 7/30/90 und feste Kurven jetzt im Verlauf (V2). Status bestätigt der Eigentümer |
| R5-02 | Vergleich beliebiger Messgrößen, Jahresverlauf, eigene Zeiträume | 🟡 | |
| R5-03 | Kalender-Heatmap | ⬜ | |
| R5-04 | Wirkungen (selber/nächster Tag), Fallzahlen, Unsicherheit | ✅ | Hinweis „Zusammenhang, keine Ursache“ |
| R5-05 | Korrelationsmatrix (Raster) | ✅ | Wirkungen → Raster |
| R5-06 | Zeitversatz über Stunden | ⬜ | |
| R5-07 | Datenqualität, fehlende Daten, Störfaktoren | 🟡 | Mindestzahl Tage; Störfaktoren offen |
| R5-08 | Experimente | ✅ | Ausprobieren |
| R5-09 | Arztbericht, PDF (Druck), CSV, JSON | 🟡 | Körperkarte im Bericht offen |
| R5-11 | Befunde (Laborwerte): eigener Reiter, ganzer Befund auf einmal, Text-Ergebnisse (z. B. „negativ“), Ampel zum Labor-Referenzbereich, weitere Bereiche mit Quelle (Leitlinie/Land/Arzt), Verlauf, Datei einlesen (ergänzt) und sichern | ✅ | `#/befunde`, `core/labs/labs.ts` mit Tests, D-012, D-013 |
| R5-13 | Tagesansicht 24 Stunden im Verlauf: Einträge, Schlaf und Aktivitäten zur Uhrzeit, Eintragen per Tipp auf eine Uhrzeit | ✅ | D-032; `core/diary/dayTimeline.ts` mit Unit-Tests, `e2e/tagesansicht.spec.ts` (390 und 375 px). Status bestätigt der Eigentümer |
| R5-14 | Aufklappen ohne Springen (D-033): angetippter Knopf bleibt stehen, neuer Inhalt beginnt im Bild, „Zurück“ führt an die alte Stelle | ✅ | AUSKLAPPEN-1 … 14; `app/keepInView.ts`, Router merkt Scrollpositionen; `core/__tests__/ausklappen.test.ts`, `e2e/ausklappen.spec.ts` (390 und 375 px, auch ohne Scroll-Anchoring). Status bestätigt der Eigentümer |
| R5-15 | Feinschliff Tagesansicht, Eintragen und Heute (Durchsicht TAG-1 … 10, EINTRAG-1 … 11, HEUTE-1 … 10): Öffnen beim Aufwachen, Uhrzeit beim Tagwechsel, Streifen nur bei echter Überlappung, Beenden mit Rückgängig, „Notiz speichern“, Angefangenes bleibt beim Wechseln | ✅ | Nachträge zu D-030, D-032, D-033; `core/diary/dayTimeline.ts`, `core/diary/drafts.ts`, `core/diary/complaintNotes.ts` mit Unit-Tests, `e2e/verbessern.spec.ts` (390 und 375 px). Status bestätigt der Eigentümer |
| R5-16 | Tagesansicht ziehen: Entwurf mit Länge, Verschieben, Dauer ziehen, Zeiten im Fenster, Rückgängig (D-034) | 🟡 | `core/diary/timelineDrag.ts` mit `core/__tests__/timelineDrag.test.ts`, `e2e/kalender.spec.ts` (390 und 375 px); #75, veröffentlicht 04.12. |
| R5-17 | Richtung umdrehen und schnelle Gewinne im Verlauf: jede Bewertung gut links (grün) → schlecht rechts (rot), Körper 0 … 10, Wirkungsbalken „besser“ nach links; Hinweis „Neu: gut links, schlecht rechts“ (3× oder [Verstanden]); Wort der Stufe nach dem Speichern; Wirkungen ohne Medikamente, Maßnahmen und (bei Bauch-Zielen) Toilette/Stuhl, Stempel „Hinweis, kein Beweis“; Verlauf mit 7 letzten Tagen und je einem Satz, „Am Körper“ darunter | 🟡 | D-035, D-036, D-037; Branch `claude/richtung`; `core/fields/levelLook.ts`, `core/analysis/impacts.ts`, `core/diary/daySentence.ts`, `core/diary/directionHint.ts`; Unit-Tests `levelLook`, `impacts`, `daySentence`, `wortliste`, `directionHint`; `e2e/richtung.spec.ts` (390 und 375 px). Status bestätigt der Eigentümer |
| R5-18 | FB-02 nachgebessert: Gefühle je Moment – der Abend zeigt und überschreibt nicht mehr die Gefühle vom Mittag (Rückmeldung 04.12.) | 🟡 | D-038; `core/diary/mood.ts` (`momentFeelings`, `momentFeelingsPatch`, `moodSummary`, `moodMomentAt`), Unit-Tests `moodFeelings.test.ts` (Fehler, alte Tagesliste, Zuordnung, Abgleich, Moment der Beschwerde) und `e2e/gefuehle.spec.ts` (390 + 375 px, Beschwerde am Abend/Nachmittag); Branch `claude/gefuehle-moment` |
| R5-19 | Vorbelegungen und Startwerte (D-039), Teil 1: Wecker startet beim Antippen bei 08:00 ohne „jetzt“ und abends direkt sichtbar (N1), „jetzt“ nur heute und zur passenden Tageszeit, nie in „Schlaf (letzte Nacht)“ (F1), Handy weggelegt abends jetzt, sonst eigener Wert bzw. 23:00 (N3), Startwert erst beim Tipp (Wischen setzt nichts), Messwerte: erstes +/− ab letztem eigenen bzw. typischem Wert, grauer Hinweis „zuletzt …“ (N5) | 🟡 | `core/fields/presets.ts` mit `presets.test.ts`, `e2e/vorbelegung.spec.ts` (390 px). Offen: F2–F5, N2, N4, N6, N7, K1–K5, Messfeld der Tageswerte-Karte, Bezugszeit beim Nachtragen in Moment-Karte und „Alles“; vor dem Merge auf dem iPhone prüfen, ob das Rad bei 08:00 öffnet |
| R5-20 | Vorbelegungen und Startwerte (D-039), Teil 2: Nachtragen ohne erfundene Uhrzeit, Ereignisse erst nach gewählter Uhrzeit speicherbar, Rückmeldung mit Datum, heute „um …“ mit Zukunftssperre (F2); keine geschätzte Aufwachzeit, Rad ab Wecker bzw. letzter Aufwachzeit, ✕ (F3); „Aufgestanden um“ ab Aufwachzeit + 10 (N4); Favoriten zur gewählten Zeit mit „Zeit ändern“, „Rückgängig“ und Nachfrage beim Doppeltipp (N6); Wecker vom Vorabend im Morgen (N2); Handy weggelegt aus „Schlaf (letzte Nacht)“ zählt zum Vortag, ein Tageseintrag meint nie zwei Nächte (F5); erster offener Moment beim Nachtragen (N7); Messwerte-Karte ab Startwert (N5) | 🟡 | `core/diary/when.ts`, `wake.ts`, `lastNight.ts`, `moments.ts` (`firstOpenMoment`) mit `vorbelegungTeil2.test.ts` und `lastNight.test.ts` (F5 zuerst als fehlschlagender Test); `e2e/vorbelegung.spec.ts` „Teil 2“ (390 und 375 px). Offen: F4, K1–K5, Bezugszeit in „Alles“ beim Nachtragen, Hinweis „Aufwachzeit fehlt“; Review-Nachträge: „Jetzt“ gilt beim Tipp auf Speichern (`whenSaveDate`), Finger-Tipp auf „um“ trifft das Feld (Hinweis behält Platz, `body.typing` erst nach dem Klick), kein „jetzt“ an Armband-Aufwachzeit – je mit fehlschlagendem Test zuerst; vor dem Merge auf dem iPhone prüfen |
| R5-21 | Vorbelegungen und Startwerte (D-039), K1–K5: Aktivität „bis …“ heute mit unberührtem Beginn = „gerade zu Ende“ (Beginn jetzt − letzte Dauer derselben Aktivität, sonst 30 Min, Ende = Beginn + Dauer), sonst Rad „bis“ ab Beginn + Dauer erst beim Tipp, heute nie nach jetzt; früherer Tag ohne vorbelegten Beginn (K1); Beschwerde von–bis: heute „jetzt · vor 30 Min · vor 1 Std · vor 2 Std“, Chip „hält noch an“ erst gewählt, wenn angetippt (von ohne bis ist jetzt gültig, ohne Dauer, angezeigt „ab …“), `fromWake` nur als Startwert, Räder ab der Uhrzeit des Eintrags, „Seit wann?“ beim Nachtragen „zur Eintragszeit · am Do 03.12. · am Vortag 02.12.“, „seit dem Aufwachen“ mit F3-Startwert (K2); Vorschläge in Listen-Feldern und Ein-Tipp-Favoriten zuerst ±3 Std um die Eintragszeit, dann nach Häufigkeit (K3); Ja/Nein als zwei Chips ohne Vorauswahl, „nein“ zählt als Antwort, alte false bleiben im Formular „nein“, Zusammenfassungen und Arztblatt zeigen false wie bisher nicht (K4); Befund-Datum und Versuchsstart leer bis „heute · gestern · Datum…“, keine Zukunft (K5) | 🟡 | `core/diary/activities.ts` (`untilPreset`, `lastActivityMinutes`), `rangeChips.ts`, `suggestions.ts` (`rankSuggestions`), `dayPick.ts`, `core/body/anamnesis.ts` (`onsetChoiceLabels`, `onsetTextAt`), `fieldTypes.ts` (`isAnswered`, `answeredFields`, `isOpenRange`) mit `untilPreset.test.ts`, `symptomTimeK2.test.ts`, `suggestions.test.ts`, `yesNoCompat.test.ts` (Kompatibilität alter Ja/Nein-Werte), `dayPick.test.ts`; `e2e/vorbelegung-k.spec.ts` (390 und 375 px, Finger-Tipps). Offen: Auswertung (Wirkungen, Erkenntnisse) vergleicht Ja-Tage weiter mit allen übrigen Tagen; „nein“ auf dem Arztblatt (Entscheidung des Eigentümers); vor dem Merge auf dem iPhone prüfen |
| R5-12 | Befunde: Einheiten umrechnen (mg/dl ↔ mmol/l), Text aus PDF/Portal einfügen | ⬜ | für Befunde aus anderen Ländern/Laboren |
| R5-10 | Optionale KI-Auswertung | 🟡 | die claude.ai-Vorschau ist entfernt (D-014), in der App gibt es keine KI-Auswertung; ausdrückliche Zustimmung nötig. Status bestätigt der Eigentümer |

## Phase 6 – Native Erweiterung

| ID | Aufgabe | Status | Nachweis / Lücke |
|---|---|---|---|
| R6-01 | PWA vs. nativ vergleichen (Capacitor-Entwurf #8, Expo) | 🟡 | [E-001](decisions/E-001-native-app.md) offen |
| R6-02 | Fachlogik von UI trennen | 🟡 | `src/core` ohne React; Anker der 3D-Figur nach `core` verschoben |
| R6-03 | HealthKit, Health Connect, Watch, Widgets | ⬜ | heute: Kurzbefehl → Health-Eingang, Zepp-Import |

## Phase 7 – Optionale Veröffentlichung

R7-01 bis R7-10 (Mehrbenutzer, Konten, Trennung der Daten, Kontolöschung, DSGVO, Medizinprodukterecht, Sprachen, Performance, App Store, Wartung): ⬜ alle offen. Sie beginnen erst nach einer Entscheidung des Eigentümers.

---

## Nächste empfohlene Aufgaben (Reihenfolge)

| # | ID | Aufgabe | Warum jetzt | Akzeptanzkriterien |
|---|---|---|---|---|
| 1 | ~~R1-05 / R2-06 (#20)~~ | ✅ erledigt: Staging und Restore-Probe | Voraussetzung für Restore-Test und gefahrlose Vorschau | Kriterien in #20: nur eigene Ressourcen, zwei Clients ohne Verlust/Dubletten, Backup und Restore mit synthetischen Daten |
| 2 | R1-08 (#23) | CI als Merge-Voraussetzung (Eigentümer stellt Branch-Schutz ein) | ohne Branch-Schutz lässt sich rot mergen | Kriterien in #23 |
| 3 | R2-07 (#22) | Feste Feld-Schlüssel (`FieldDef.key`) | Umbenennen darf keine Karte brechen | Vorlagen-Felder bekommen `key`; Karten suchen über `key`, Name als Rückfall; Migration setzt `key` für bestehende Tracker; Tests für Umbenennen |
| 4 | R2-05 | Wöchentlicher Export nach außen | Schutz auch bei Konto-Problemen | automatische JSON-Sicherung (z. B. Erinnerung + Download oder R2-Bucket); Wiederherstellen aus Datei getestet |
| 5 | R2-04 | Health-Eingang härten | Schnittstelle ist von außen erreichbar | Größenlimit, Typprüfung, Rate-Limit; Tests im Worker |
| 6 | R3-12 | Barrierefreiheits-Audit | | Kontrast AA, Tastaturbedienung, `prefers-reduced-motion`; Befunde als Aufgaben |
