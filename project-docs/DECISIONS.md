# Entscheidungen – Mein Befinden

Kurze Architektur- und Produktentscheidungen. Neue Einträge kommen ans Ende. Eine Entscheidung wird nicht gelöscht, sondern durch eine neue ersetzt („ersetzt durch D-…“).
Größere Abwägungen mit Optionen liegen als eigene Datei in [`decisions/`](decisions/).

| ID | Datum | Entscheidung | Begründung | Status |
|---|---|---|---|---|
| D-001 | 30.11. | Projektdokumente liegen in `project-docs/`, **nicht** in `docs/` | `docs/` war die GitHub-Pages-Ausgabe (seit D-014 entfernt); der Name bleibt für Projektdokumente gesperrt | gilt |
| D-002 | 30.11. | Modularer Monolith, kein Frameworkwechsel | eine Person, ein Worker; Module über Ordner und Importregeln trennen | gilt |
| D-003 | 30.11. | Stabile IDs: Körperregionen und -merkmale werden nie umbenannt; Felder bekommen feste Schlüssel (R2-07) | gespeicherte Beobachtungen verweisen auf IDs; Test `stableIds.test.ts` | gilt |
| D-004 | 30.11. | Integrationsbranch = GitHub-Standardbranch `claude/build-own-tracker-kev5yg` | Produktion wird nur von dort und nur mit Freigabe veröffentlicht | gilt |
| D-005 | 30.11. | Umgebungen Dev (lokal) · Staging (eigener Worker, eigene D1/KV) · Production | getrennte Daten und Zugangsdaten; Staging nur mit synthetischen Daten | umgesetzt (#20) |
| D-006 | 30.11. | Design: Schrift, Farben und Symbole wie vor dem Umbau; Bausteine (Fenster von unten, Tasten mit Kante) bleiben | Entscheidung des Eigentümers nach Vergleich | ersetzt durch D-016 |
| D-007 | 30.11. | Neue Datenfelder sind optional; alte Daten bleiben ohne Migration lesbar (`normalize`) | kein Datenverlust beim Update | gilt |
| D-008 | 30.11. | Stimmung 1–10 (`moodScore`), daneben weiter `mood` 1–5 für Auswertungen | Abwärtskompatibilität | gilt |
| D-009 | 30.11. | Zusammenhänge werden nie als Ursache oder Diagnose dargestellt | Sicherheit, Medizinprodukterecht | gilt |
| D-010 | 30.11. | 3D-Figur mit three.js, nachgeladen; flache Figur bleibt als Rückfall | Ladezeit, Geräte ohne WebGL | gilt |
| D-011 | 30.11. | Anatomie-Modell nur aus BodyParts3D (CC BY 4.0, mit Quellenangabe); Z-Anatomy (CC BY-SA) nur zum Vergleich | Lizenz | gilt (R4-02), ergänzt durch D-015 |
| D-012 | 01.12. | Befunde: maßgeblich ist der Referenzbereich **des Labors** (vom Befund). Weitere Bereiche (Leitlinie, Land, Arzt) werden je Wert **mit Quelle** ergänzt und getrennt bewertet; die App hinterlegt keine eigenen Grenzwerte ohne Quelle | Grenzwerte hängen von Methode, Labor und Land ab; falsche feste Werte wären gefährlicher als keine | gilt |
| D-013 | 01.12. | Echte Befunde nie ins Repository: Einlesen über eine Befund-Datei (`mein-befinden/befunde`), die nur beim Eigentümer liegt; Einlesen ergänzt, ersetzt nie | Datenschutz, kein Datenverlust | gilt |
| D-014 | 01.12. | Nur noch **eine** App: die Cloudflare-Version. GitHub Pages (`docs/`) und die claude.ai-Vorschau samt „Arztzettel mit Claude“ sind entfernt | eine zweite, veraltete App mit nur lokalen Daten führte zu Verwechslung; der Arztzettel ging in der echten App nicht (Zustimmung des Eigentümers) | gilt |
| D-015 | 01.12. | Anatomie-Modelle dürfen auch aus Écorché (CC BY-SA 4.0) stammen, mit Quellenangabe auf der Lizenzseite in der App; ergänzt D-011 | Knochen- und Muskelebene für den 3D-Körper (#45); Freigabe des Eigentümers | gilt |
| D-016 | 01.12. | **Nacht-Design** nach der Vorlage des Eigentümers: dunkles Blau, türkise Akzente, klare Schrift (Nunito) statt Handschrift, immer dunkel (kein heller Modus; Export und Druck bleiben hell). „Heute“ beginnt mit einer Übersicht: Körpervorschau, Tageswerte, vier Kacheln, Beschwerdeliste, zwei große Knöpfe. Eintragen läuft weiter über die bestehenden Abläufe | Wunsch des Eigentümers (01.12.); ersetzt D-006 | gilt |
| D-017 | 01.12. | **Vorgeschichte (K1b):** eigene Liste `history` mit ungefährem Datum (Jahr/Monat/Tag, „ca.“), Quelle (eigene Angabe · Ärztin/Arzt · Dokument) und „ärztlich bestätigt“ als getrennte Kennzeichen an jedem Ereignis; Ereignisse ohne Körperstelle nur in der Zeitachse. Schlüsselbein/Schulterblatt = Stelle „Schulter“ (wie die 3D-Knochen); eine eigene Region erst mit 2D-Form und 3D-Anker | Masterplan (Etappe 2, Tor G1), Wunsch des Eigentümers | gilt |
| D-018 | 01.12. | **Fünf Reiter** Heute · Verlauf · Körper · Arzt · Mehr; „Mehr“ ersetzt „Einstellungen“ und bündelt Befunde, Vorgeschichte, Armband, Wirkungen, Ausprobieren und Einstellungen. Alte Adressen (`/settings`, `/arzt`, `/befunde`) bleiben gültig | Bauplan 1.1, Rückmeldung 01.12. („Platz für 5“) | gilt |
| D-019 | 01.12. | **Arztansicht** (`#/arzt/akte`) in derselben App (D-002), **nur lesen**, nur synthetische Demo-Patienten (HT-10/HT-11), bis HT-24 und Tor G5 erreicht sind. Erreichbar lokal, im Test-Build und auf Staging (`VITE_STAGE=staging`), im Produktions-Build nicht (`akteAvailable`, Test) | Auftrag des Eigentümers „Arztansicht“; Stufe 10 erst nach G5 | gilt |
| D-020 | 01.12. | **Dreizustand und Herkunft:** neue optionale Angaben `AppData.clinical` (Allergien, Implantate, Medikation, Verfügungen, Dokumente, Therapien, Termine, Vitalwerte …). „Keine“ ist eine eigene Angabe mit Datum (`…None`); fehlt beides, heißt es „nicht erfasst“. Jede Angabe trägt `ClinicalOrigin` (Patientenangabe · Dokument · ärztlich bestätigt · Gerät mit Name und Validierung). Beim Sync ist `clinical` eine Einheit (die andere Fassung bleibt als Konflikt) | Sicherheit: „nicht erfasst“ darf nie wie „keine“ aussehen; D-007 | gilt |
| D-021 | 01.12. | **Ungenaue Daten:** `FuzzyDate` kennt zusätzlich `phase` (Kindheit, Jugend, Erwachsenenalter) und `unknown`; nie auf ein Datum gerundet. Ohne Jahr stehen Ereignisse in der Zeitachse unter „ohne Jahresangabe“ | Masterplan-Leitplanke „ungefähr bleibt ungefähr“ | gilt |
| D-022 | 01.12. | **Seiten ausgeschrieben** wie auf der Patientenseite: „Knie links“ (Regionsname), nie „li“/„re“ oder nur Bild; die Körperfigur der Arztansicht beschriftet „rechts“/„links“ aus Sicht der Person | gleiche Begriffe in beiden Ansichten; Adjektivformen („linkes Knie“) wären je Wort zu pflegen und fehleranfällig | gilt |
| D-023 | 01.12. | Arztansicht zeigt den Körper **nur in 2D**; 3D bleibt der Patientenseite vorbehalten und kann später als Schalter folgen | Klinik-PCs oft ohne Grafikkarte (Tor G4); keine Einstellung im Browser-Speicher | gilt |
| D-024 | 01.12. | Arztansicht im **Browser nur im Arbeitsspeicher**: kein localStorage/sessionStorage/IndexedDB, Service Worker speichert den Akte-Baustein nicht, Sperre nach 5 Minuten, Zugriffsprotokoll als Schnittstelle (`AccessLog`, Speicherung mit HT-24) | geteilte Rechner in Klinik und Praxis | gilt |
| D-025 | 01.12. | Auftrag „Arztansicht“ mit acht Paketen kommt als **ein PR mit je einem Commit pro Paket** | AGENTS.md: höchstens ein offener PR je KI, kein PR auf ungemergtem PR; #57 (B2) ist bereits offen – die B2-Felder werden bis zum Merge tolerant gelesen (`ObservationAnamnesis`) | gilt |

## Offene Abwägungen

- [E-001 Native Apps](decisions/E-001-native-app.md)
- [E-002 Aufbau von „Heute“](decisions/E-002-heute.md) – weitgehend umgesetzt (#14, #17)
- [E-004 Funktionen aus Vorbildern](decisions/E-004-funktionen-aus-vorbildern.md) – B, C, D, E umgesetzt (#17, Stufe 2)
