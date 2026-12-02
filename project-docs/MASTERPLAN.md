# MASTERPLAN – vom Tagebuch „Mein Befinden“ zum Human Health Twin

Stand: 01.12.2026 · Eigentümer: Projekteigentümer · Ablage im Repo: `project-docs/MASTERPLAN.md`

Dieser Plan gibt die **Richtung und die großen Etappen** vor. Er ersetzt keine bestehende Regel:

| Frage | Maßgeblich |
|---|---|
| Wie arbeiten wir (Branch, PR, Review, „Fertig“)? | `AGENTS.md` – gilt vor diesem Plan |
| Was ist die **nächste** Aufgabe? | `project-docs/UEBERSICHT.md` → „Als Nächstes“ |
| Wie sieht jede Seite der App im Detail aus (Etappe 2)? | `project-docs/NEUSTART.md` (Bauplan) |
| Wohin soll es langfristig gehen, in welcher Reihenfolge, mit welchen Toren? | **dieser Plan** |
| Vision, Markt, Recht, Finanzierung | Notion „Human Health Twin HQ“ (Wissenszentrale) |

> **Eingefroren (D-024, Antwort des Eigentümers 02.12.):** Mein Befinden ist ein Tagebuch für genau einen Nutzer. Mehrbenutzer, Plattform, App-Store sowie Etappe 4 und 5 werden nicht verfolgt.

Aufbau nach fünf Etappen: **Idee → Getting Real → Building → Feinschliff → Distribution.** Jede Etappe hat ein Ziel, Aufgaben, Verbote und ein Tor. Die nächste Etappe beginnt erst, wenn das Tor erreicht ist.

---

## 0. So benutzt Claude Code diesen Plan

Zu Beginn jeder Sitzung:

1. `AGENTS.md`, `project-docs/UEBERSICHT.md` (Abschnitt 4) und diesen Plan lesen.
2. Feststellen, in welcher Etappe das Projekt steht (Abschnitt 3, Spalte „Tor“).
3. **Genau eine** Aufgabe aus „Als Nächstes“ übernehmen. Gibt es dort nichts, aus der aktuellen Etappe einen Vorschlag machen und auf Freigabe warten.
4. Vor jedem **neuen Infrastrukturschritt** (neuer Dienst, Datenbank, Store-Konto, Domain, Secret, Bezahlung) dem Eigentümer in drei bis fünf einfachen Sätzen erklären: was, warum, Kosten, Risiko, Alternativen. Erst nach Zustimmung ausführen.
   *Grund:* Der Eigentümer will jeden Schritt einmal verstehen, bevor er ihn delegiert.
5. Am Ende der Sitzung: Roadmap/Übersicht aktualisieren und eine Zeile im KI-Kanal schreiben (Ergebnis, offene Punkte, nächster Schritt).

---

## 1. Nordstern und Leitplanken

**Nordstern:** Eine lebenslange, patientenzentrierte Gesundheitsakte. Der Körper ist die Landkarte, die Zeitachse ist das Gedächtnis. Eine Ärztin oder ein Arzt soll die relevante Vorgeschichte in einer kurzen Konsultation finden.

Der Nutzen für den Patienten entsteht auch ohne Arzt.

Zwei Vorhaben teilen ein gemeinsames fachliches Datenmodell:

- **HHT Personal:** die bestehende App „Mein Befinden“ für den Alltag.
- **HHT Platform:** später der klinische Zugang im Browser, für Ärzte und Einrichtungen.

**Leitplanken (gelten in jeder Etappe):**

- Keine Diagnosen und keine Kausalität. Zusammenhänge heißen Zusammenhänge (D-009).
- Patientenangabe, ärztlich bestätigter Befund und Vermutung sind immer sichtbar getrennt (Herkunft/Provenance).
- **Keine echten Gesundheitsdaten** in Git, Notion, Figma, Screenshots, Tests oder KI-Prompts. Entwicklung, Staging und Demo arbeiten nur mit synthetischen Daten. Das Repo ist öffentlich.
- Keine erfundenen Daten. Ein ungefähres Datum wird als ungefähr gespeichert (Genauigkeit: Tag, Monat, Jahr oder „ca.“).
- 3D ist eine Ansicht der Akte, keine Simulation. Die 2D-Ansicht funktioniert immer (D-010).
- Bestehende Daten bleiben lesbar, neue Felder sind optional, IDs sind stabil (D-003, D-007).
- Veröffentlicht wird nur nach ausdrücklicher Freigabe im Chat („#NN freigeben“).

---

## 2. Ist-Stand: Die Bausteine sind schon da

| Baustein | Bei uns | Bemerkung |
|---|---|---|
| Code | GitHub `chefkoch69/Tracking-app`, Integrationsbranch `claude/build-own-tracker-kev5yg` | öffentlich |
| Laufzeit (Runtime) | Cloudflare Worker `mein-befinden` (Prod) und `mein-befinden-staging` | Deploy per Wrangler |
| Datenbank | Cloudflare D1 (`docs`, `doc_versions`) und KV `DATA` | Client: `localStorage` mit Sync |
| Qualität | Typecheck, Vitest, Playwright, CI auf PRs | Branch-Schutz noch offen (R1-08) |
| App-Form | Web-App (PWA), auf dem iPhone-Homescreen installierbar | keine native App |
| Schon gebaut | Check-ins, Beschwerden, Sprache, Körperkarte 2D/3D, Wirkungen, Arztbericht auf einer Seite, Laborwerte, Apple-Health-Kurzbefehl, Zepp-Import, Nacht-Design | siehe `UEBERSICHT.md` |

**Folgerung:** Wir stehen am Ende von „Getting Real“. Für **eine** Person funktioniert die App. Die große Lücke zum Human Health Twin ist nicht die Technik, sondern:

1. die lebenslange **Vorgeschichte** (alte Verletzungen, Operationen, Befunde an der Körperstelle);
2. das **gemeinsame Ereignismodell** (HealthEvent) mit Zeitgenauigkeit und Herkunft;
3. die **Arztsicht**;
4. alles, was **andere Menschen als Nutzer** erst möglich macht: Recht, Sicherheit, Konten.

---

## 3. Die fünf Etappen

### Stufen der Verantwortung

| Stufe | Wer nutzt die App? | Welche Daten sind erlaubt? |
|---|---|---|
| 1 – für mich | nur der Eigentümer, eigene Instanz | eigene echte Daten (nur in Prod, nie im Repo) |
| 10 – für Testpersonen | wenige eingeladene Personen | **nur synthetische Daten**, bis Tor G5 erreicht ist |
| 100 – für die Öffentlichkeit | Beta / Store | echte Daten nur nach G5 (Recht, Sicherheit, Verträge) |
| 1000 – gegen Geld / klinisch | zahlende Nutzer, Ärzte, Einrichtungen | zusätzlich G6, Medizinprodukterecht und Verträge |

Wer eine Stufe überspringt, riskiert Daten anderer Menschen. Claude Code weist darauf hin, wenn eine Aufgabe eine höhere Stufe voraussetzt, als erreicht ist.

---

### Etappe 1 – Idee ✅ (im Wesentlichen erledigt)

**Ziel:** Das Problem ist klar und der Eigentümer nutzt die Lösung selbst.

- Problem: Beschwerden, Alltag und Vorgeschichte sind verstreut. Beim Arzttermin fehlt der Überblick.
- Beweis aus Eigennutzung: Die App wird täglich verwendet, die Rückmeldungen vom 01.12. sind eingearbeitet.

**Offen (keine Code-Aufgabe, nur unterstützen):** 10 bis 20 Problemgespräche mit Patienten und Ärzten (Notion 10, Phase 1). Claude Code kann einen Gesprächsleitfaden entwerfen und die Ergebnisse später in Akzeptanzkriterien übersetzen.

**Tor:** Eigennutzung über mehrere Wochen stabil, mindestens 5 Gespräche geführt.

---

### Etappe 2 – Getting Real: die persönliche App fertig machen (Stufe 1)

**Ziel:** „Mein Befinden“ ist für den Eigentümer vollständig und robust, **inklusive Vorgeschichte am Körper**. Das ist der Kern von HHT Personal.

**Aufgaben in dieser Reihenfolge (IDs aus Übersicht und Roadmap):**

1. **H2** Heute aufräumen.
2. **K1 Mein Körper mit „Jetzt“ und „Vorgeschichte“.** Das ist der wichtigste Schritt Richtung Human Health Twin. Den Plan zuerst mit dem Eigentümer abstimmen. Fachlich gilt:
   - Ein historisches Ereignis hat Typ, Körperstelle und Seite (optional), Beginn und Ende mit **Genauigkeit**, Status, Quelle und Verifikation (synthetisches Beispiel: „Knieverletzung, ca. 2010, Quelle Patient, nicht ärztlich bestätigt“).
   - Nicht lokalisierbare Ereignisse erscheinen nur auf der Zeitachse.
   - Befunde und Dokumente werden verknüpft, nicht kopiert (D-013).
3. **N1** Fünf Reiter, danach **V2** Verlauf.
4. **Sicherheitsnetz** aus der Roadmap: R1-08 (CI als Merge-Bedingung), R2-07 (feste Feld-Schlüssel), R2-05 (wöchentlicher Export nach außen), R2-04 (Health-Eingang härten).

**Nicht tun:** Mehrbenutzer, Konten für andere, Store, Bezahlung. Keinen Frameworkwechsel (D-002).

**Tor G1:** Ein Eintrag erscheint korrekt in Zeitachse **und** Körperkarte. Das gilt auch für eine alte Verletzung mit ungefährem Datum, ein Symptom ohne Körperstelle und die Angabe der Quelle. Dazu gibt es Unit- und Browser-Tests. Export und Wiederherstellung sind mit synthetischen Daten getestet.

---

### Etappe 3 – Building: vom Tagebuch zur Gesundheitsakte (Stufe 1 → 10)

**Ziel:** Das gemeinsame Datenmodell steht. Ein Arzt-Demonstrator mit synthetischen Fällen zeigt den Nutzen.

**3a · Datenmodell HealthEvent (additiv, ohne Bruch)**

- Das Modell „Datenmodell V2“ aus Notion (Seite 15) auf das bestehende Modell abbilden, **zuerst als Entscheidungsvorlage** in `DECISIONS.md`. Die Bausteine:
  - **HealthEvent** als Index über allen Einträgen;
  - typisierte Details: Condition, Observation, Procedure, Activity, Treatment, Medication, Document;
  - **EventTime** (Beginn, Ende, Genauigkeit, Zeitzone, dokumentiert am);
  - **Provenance** (Quelle, Autorrolle, Verifikation);
  - **BodyLocation** mit stabiler ID, optionalem Terminologiecode und Modellversion;
  - typisierte **EventRelation** ohne automatische Kausalität;
  - versionierte **TrackerDefinition**.
- Umsetzung in kleinen Schritten mit Migrationstests. Alte Tagebuchdaten bleiben lesbar (D-007). `core/model/types.ts` ist zentral: die Reihenfolge vorher im KI-Kanal abstimmen.
- FHIR, SNOMED CT und ICD nur als Felder und Optionen vorbereiten. Keine Integration.

**3b · Arzt-Demonstrator (nur synthetisch)**

- Eine Browseransicht in der **Staging-Umgebung** mit 3 bis 5 synthetischen Patientenfällen (`core/model/demo.ts` erweitern).
- Inhalt: Körperkarte, Zeitachse, aktive Beschwerden, relevante Vorgeschichte, Filter nach Region, Zeit und Typ, Herkunft sichtbar.
- Arztbericht (C1) mit **Vorschau und Auswahl**, was freigegeben wird.
- Gut sichtbar mit „Demo, keine echten Daten“ gekennzeichnet.

**3c · Native App: entscheiden, nicht einfach bauen (E-001)**

- Für HealthKit, Watch und Widgets braucht es eine native Hülle. Claude Code erstellt eine Vergleichsvorlage:
  - PWA beibehalten;
  - Capacitor-Hülle um die bestehende Web-App (Entwurf #8);
  - eigene Swift-App mit Xcode (wie im Blitztext-Weg).
- Kriterien: Aufwand für eine Person, HealthKit-Zugriff, Wiederverwendung von `src/core`, Wartung, Store-Prüfung.
- Erster Schritt danach, falls gewünscht: die App **per Kabel/Xcode auf das eigene iPhone** spielen (Stufe 1, kein Store).

**Nicht tun:** echte Onlinefreigabe an Ärzte (A1), Krankenhaus-Schnittstellen, Versicherungsfunktionen, KI-Diagnosen.

**Tore:**

- **G2:** Eine Testperson in der Arztrolle findet im synthetischen Fall die relevante Vorgeschichte, ohne falsche Zuordnung.
- **G3:** Der Bericht ist mit Vorschau und Auswahl exportierbar.
- **G4:** Die Browserdemo funktioniert auch ohne GPU (2D).

---

### Etappe 4 – Feinschliff: mit anderen Menschen testen (Stufe 10)

> **Eingefroren (D-024).**

**Ziel:** Die App funktioniert nicht nur für den Erbauer. Ab hier entscheidet der Eigentümer als Produktmanager, was besser werden soll. „Mach einfach“ reicht nicht mehr.

**Aufgaben:**

- **Usability-Tests** mit 5 bis 8 Personen (Patienten- und Arztrolle), nur mit synthetischen Fällen. Claude Code bereitet Aufgaben und Messgrößen vor (Suchzeit, Fehler, SUS, siehe Notion 14) und wertet die Ergebnisse aus. Danach entstehen daraus Issues.
- **Leistung** (Ziele aus Notion 15, auf definierter Hardware zu messen):
  - LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1;
  - schneller Eintrag ≤ 15 s;
  - 3D ≥ 30 FPS, sonst 2D.
- **Barrierefreiheit** R3-12: Kontrast AA, Tastaturbedienung, beschriftete Statusfarben.
- **Threat Model** schreiben und in Tests umsetzen:
  - falscher Patient, IDOR und Mandantenleck;
  - gestohlener Schlüssel, unberechtigte Freigabe;
  - Schadsoftware-Upload, Datenverlust;
  - falsche anatomische Zuordnung, KI-Halluzination.
- **Mehrbenutzer-Grundlage (R7-01 bis R7-04)** nur als Entscheidungsvorlage: Konten und Anmeldung (OIDC/MFA), serverseitige Mandantentrennung, Kontolöschung. Dazu gehört die Frage, ob D1/Workers für Gesundheitsdaten mehrerer Personen genügen oder ob ein anderer Speicher nötig ist. **Kein Umbau ohne Entscheidung.**
- **Repo-Frage:** Vor echten Fremddaten das Repository auf privat umstellen oder bewusst öffentlich lassen. Das entscheidet der Eigentümer.

**Tor G5 (vor dem ersten echten Fremdnutzer):**

- Rechtsgrundlagen nach Art. 6 und 9 DSGVO;
- Datenschutz-Folgenabschätzung, soweit nötig;
- Auftragsverarbeitungsverträge, Hosting und Datentransfers;
- Datenschutzerklärung, Löschung und Export;
- Incident-Plan und Sicherheitsprüfung;
- Zweckbestimmung (MDR-Einordnung) fachlich geprüft.

Claude Code liefert dafür Checklisten und technische Nachweise, **keine Rechtsberatung**.

---

### Etappe 5 – Distribution: veröffentlichen und pflegen (Stufe 100 → 1000)

> **Eingefroren (D-024).**

**Ziel:** Die App erreicht Menschen und wird verlässlich gepflegt. Das ist die schwerste Etappe.

**Aufgaben:**

- **Apple-Weg** (falls native):
  - Entwicklerkonto. Für eine Gesundheits-App voraussichtlich als **Firma** mit D-U-N-S-Nummer, weil Apple Apps aus regulierten Bereichen wie Gesundheit von einer juristischen Person erwartet. Das gegen die aktuellen App Review Guidelines prüfen.
  - Danach **TestFlight** als geschlossene Beta: Berechtigungen, Mikrofon- und Health-Texte, Feedback. Erst danach der App Store.
- **Web-Weg:** Die Beta bleibt im Browser (Cloudflare), Einladung per Link, keine Store-Prüfung nötig.
- **Landingpage:** einfache statische Seite (eigener Worker oder Pages), ohne Tracking und ohne echte Daten in Screenshots.
- **Update-Routine:** Fehler, dann Issue, dann Branch und PR mit Test, dann Staging, dann Freigabe, dann Prod. Für den Store zusätzlich der Build-Upload. Ein Rückrollplan ist dokumentiert.
- **Store-Pflichten** (Notion 17): Datenschutzangaben, Kontolöschung in der App, Altersgruppe, Supportkontakt, keine Gesundheitsdaten für Werbung.
- **Gemeinschaft:** Rückmeldekanal, öffentliches Änderungsprotokoll. Ob das Projekt Open Source bleibt (Lizenz, Beiträge), entscheidet der Eigentümer.

**Tor G6:** Nachfrage und Zahlungsbereitschaft sind belegt, bevor größere Finanzierung, klinischer Pilot oder Bezahlmodell beginnen.

---

## 4. Begriffe, auf dieses Projekt bezogen

| Begriff | Hier |
|---|---|
| Repo | GitHub `chefkoch69/Tracking-app`: nur Code und Doku, nie personenbezogene Daten |
| Runtime | Cloudflare Worker: hält die App online und liefert sie aus |
| Datenbank | Cloudflare D1 und KV: hier liegen die Daten der Nutzer |
| main / Integrationsbranch | `claude/build-own-tracker-kev5yg`: der „Baumstamm“, nie direkt darauf arbeiten |
| Branch / Worktree | ein „Ast“ je Aufgabe (`claude/<kurz>`) |
| PR | Vorschlag, einen Ast in den Stamm zu übernehmen. Die andere KI prüft, der Eigentümer gibt frei |
| CI | automatische Prüfung jedes PRs (Typecheck, Tests, Build, Playwright) |
| Merge | den geprüften Ast in den Stamm übernehmen |
| Staging | Test-Worker mit eigener Datenbank, nur synthetische Daten |
| TestFlight | Apples Beta-Kanal: Testpersonen melden sich an, keine volle Store-Prüfung |

---

## 5. Widersprüche, die der Eigentümer entscheiden muss

| # | Widerspruch | Vorschlag |
|---|---|---|
| W1 | **Rollen:** Notion 15 sagt „Codex implementiert, Claude reviewt“, `AGENTS.md` sagt „Claude baut, Codex prüft“ | `AGENTS.md` gilt (gelebte Praxis); Notion angleichen |
| W2 | **Repository:** Notion empfiehlt privat, das Repo ist öffentlich | bis Stufe 10 öffentlich lassen; vor echten Fremddaten neu entscheiden (Etappe 4) |
| W3 | **Tech-Stack:** Notion nennt Next.js und PostgreSQL als Kandidaten, das Repo läuft auf React/Vite, Cloudflare Worker und D1 (D-002) | beim bestehenden Stack bleiben; erst bei Mehrbenutzer (R7) neu prüfen |
| W4 | **Name:** „Mein Befinden“ (App) und „Human Health Twin“ (Arbeitsname Plattform) | App-Name bleibt vorerst; Markenprüfung vor Etappe 5 |
| W5 | **2D vor 3D** (Notion) und 3D schon live (A5) | kein Konflikt: 3D bleibt, 2D ist Pflicht-Rückfall |
| W6 | **Native App** (E-001 offen) | Entscheidung in Etappe 3c |

Entscheidungen kommen mit Datum, Alternativen und Begründung nach `DECISIONS.md` und ins Notion-Entscheidungsregister.

---

## 6. Startauftrag für Claude Code (zum Einfügen)

```
Lies AGENTS.md, project-docs/UEBERSICHT.md und project-docs/MASTERPLAN.md.
Sag mir in maximal 8 Zeilen:
1. In welcher Etappe stehen wir laut Masterplan, und welches Tor fehlt noch?
2. Welche Aufgabe aus „Als Nächstes“ ist dran?
3. Dein Plan dafür: betroffene Dateien, Akzeptanzkriterien, Tests.
4. Ob die Aufgabe eine höhere Verantwortungsstufe berührt als erreicht.
Warte dann auf mein „los“. Arbeite in einem eigenen Branch und öffne einen PR.
Nichts veröffentlichen ohne „#NN freigeben“.
```
