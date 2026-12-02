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
| D-016 | 01.12. | **Nacht-Design** nach der Vorlage des Eigentümers: dunkles Blau, türkise Akzente, klare Schrift (Nunito) statt Handschrift, immer dunkel (kein heller Modus; Export und Druck bleiben hell). „Heute“ beginnt mit einer Übersicht: Körpervorschau, Tageswerte, vier Kacheln, Beschwerdeliste, zwei große Knöpfe. Eintragen läuft weiter über die bestehenden Abläufe | Wunsch des Eigentümers (01.12.); ersetzt D-006 | ersetzt durch D-022 |
| D-017 | 01.12. | **Vorgeschichte (K1b):** eigene Liste `history` mit ungefährem Datum (Jahr/Monat/Tag, „ca.“), Quelle (eigene Angabe · Ärztin/Arzt · Dokument) und „ärztlich bestätigt“ als getrennte Kennzeichen an jedem Ereignis; Ereignisse ohne Körperstelle nur in der Zeitachse. Schlüsselbein/Schulterblatt = Stelle „Schulter“ (wie die 3D-Knochen); eine eigene Region erst mit 2D-Form und 3D-Anker | Masterplan (Etappe 2, Tor G1), Wunsch des Eigentümers | gilt |
| D-018 | 01.12. | **Fünf Reiter** Heute · Verlauf · Körper · Arzt · Mehr; „Mehr“ ersetzt „Einstellungen“ und bündelt Befunde, Vorgeschichte, Armband, Wirkungen, Ausprobieren und Einstellungen. Alte Adressen (`/settings`, `/arzt`, `/befunde`) bleiben gültig | Bauplan 1.1, Rückmeldung 01.12. („Platz für 5“) | gilt |
| D-019 | 01.12. | **Flache Körperkarte (K2):** Formen aus der freien Bibliothek „body-muscles“ (Apache-2.0, Lizenz und NOTICE im Ordner `src/components/bodymap/`, Nennung auf der Lizenz-Seite) statt Eigenbau; vorne und hinten nebeneinander wie auf dem Schmerzbogen. Gespeichert werden weiter nur unsere Region-IDs | Rückmeldung 01.12. („2D gefällt mir gar nicht“), Recherche freie Bausteine | gilt |
| D-020 | 01.12. | **Dokumente (K1c) im vorhandenen Cloudflare-KV** (Möglichkeit A): 0 € bis 1 GB, nur nach Anmeldung, nur Fotos/PDF ≤ 10 MB. Hinweis an den Eigentümer: KV hält Kopien auch außerhalb der EU vor; Wechsel auf R2 mit EU-Bindung später möglich | Erklärung nach Masterplan 0.4, Auswahl des Eigentümers | gilt |
| D-021 | 02.12. | **Eine Richtung für jede Bewertung:** links schlecht (rot), rechts gut (grün) – beim Befinden (Stimmung, Schlaf, Energie) „sehr schlecht … sehr gut“, bei Beschwerden „stark … keine“, auch die Stärke 0–10 beim Körper (10 links, 0 rechts). Nur die Darstellung, gespeicherte Werte bleiben gleich | Rückmeldung 02.12. („Nase zu umgedreht“, „Bewertung rückwärts“), Auswahl des Eigentümers | gilt |
| D-022 | 02.12. | **Helles Design** nach dem Bild des Eigentümers: helle Fläche, weiße Karten, blau-violettes Kopfband mit Verlauf, Datum mittig mit runden Pfeilen, dunkelblaue Schrift, Handschrift-Überschriften. `<html data-theme="light">` schaltet das Nacht-Design ab; neue Bausteine bekommen helle Werte für die `--n-*`-Farben (`20-hell.css`). Nur die 3D-Bühne bleibt dunkel. Ersetzt D-016 | Rückmeldung 02.12. („sieht sehr schlecht aus“, Bild: „diese Richtung“) | gilt |
| D-023 | 02.12. | **Drei Entscheidungen nach der Durchsicht:** (1) Stimmung Mittag und Abend getrennt (`DayNote.moodMidday`, `moodEvening`, optional); der Tageswert `mood` ist der Abend, sonst der Mittag. (2) Stärkste Beschwerde-Stufe heißt überall „stark“ (gespeicherte Beschriftung „schwer“ wird beim Laden umbenannt, Werte bleiben). (3) „Kalte Hände/Füße“ nicht mehr als Begleitbeschwerde am Körper; Kälte erfasst das Tagebuch. Dazu: Tinnitus „eher im Kopf“ mit Seite | Antworten des Eigentümers 02.12. | gilt |
| D-024 | 02.12. | **Nur ein Nutzer:** Mein Befinden ist ein Tagebuch für genau einen Nutzer (den Eigentümer). Mehrbenutzer, Plattform, App-Store und Etappen 4–5 des Masterplans sind eingefroren. In der App, in Texten und Beispielen stehen nur seine eigenen Daten; Tests nutzen allgemeine synthetische Daten | Antwort des Eigentümers 02.12. | gilt |

## Offene Abwägungen

- [E-001 Native Apps](decisions/E-001-native-app.md)
- [E-002 Aufbau von „Heute“](decisions/E-002-heute.md) – weitgehend umgesetzt (#14, #17)
- [E-004 Funktionen aus Vorbildern](decisions/E-004-funktionen-aus-vorbildern.md) – B, C, D, E umgesetzt (#17, Stufe 2)
