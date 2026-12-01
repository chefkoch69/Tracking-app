# Neustart der Oberfläche – Plan (Stand 01.12.2026)

> **Zuerst lesen.** Der Eigentümer möchte eine klare Grundstruktur und danach jeden Punkt der Reihe nach.
> Dieser Plan gilt vor älteren Abschnitten in `UEBERSICHT.md` „Als Nächstes“.

## 1. Was bleibt (Fundament – nicht neu bauen)

| Teil | Wo | Warum behalten |
|---|---|---|
| Datenmodell, Speicher, Abgleich (Sync), Sicherungen | `src/core/model/*`, `src/state/*`, `src/platform/*` | funktioniert, getestet, echte Daten hängen daran |
| Worker: Anmeldung, D1, KV, 3D-Modelle aus KV, CSP | `scripts/worker-template.js`, `build-worker.mjs`, `upload-static.mjs` | live und abgesichert |
| Fachlogik (Auswertungen, Kurven, Arzt-Seite, Befunde) | `src/core/analysis/*`, `src/core/diary/*`, `src/core/labs/*` | Unit-Tests vorhanden |
| 3D-Körper (Oberfläche, Knochen, Muskeln) | `src/components/Body3D.tsx`, `src/assets/*.glb` | Modelle von Codex, live in KV |
| Eingabe-Abläufe | `QuickCheck`, `BodyFlow` (mit Bauch-Schema 1–6), Tageskarten | bewährt |

## 2. Neue Grundstruktur (Ziel)

**Fünf Reiter unten, gleich breit:** Heute · Verlauf · Körper · Arzt · Mehr

| Reiter | Inhalt (nur das) |
|---|---|
| **Heute** | Eine Datumszeile (‹ ›) · Schlaf / Energie / Beschwerden als Kacheln · „Eintragen“ (Morgen, Mittag, Abend, Zwischendurch) · Beschwerdeliste des Tages · „Mein Tag“. Nichts doppelt, kein Wochenstreifen. |
| **Verlauf** | Kurven (Befinden, Beschwerden, Schlaf) · Tage als Zeilen · Monat · später lebendiger (V2) |
| **Körper** | 3D-Körper · umschalten **Jetzt** (Beschwerden) / **Vorgeschichte** (z. B. Schlüsselbeinbruch 2018, mit Befunden, MRT, Arztbriefen an der Körperstelle) · „Beschwerde eintragen“ |
| **Arzt** | Bericht auf einer Seite (fertig) · Fragen für den Termin · später: Daten gezielt für die Ärztin/den Arzt freigeben |
| **Mehr** | Befunde (Labor, ausgewertet) · Einstellungen · Armband/Fitness (später) · Daten & Sicherung |

**Design:** das dunkle Design (Nacht-Blau, Türkis, D-016) bleibt. Grün-Weiß (#55) wurde verworfen.
Ziel: **eine** Stil-Datei statt 20 übereinanderliegender Schichten.

## 3. Reihenfolge (eins nach dem anderen, jeweils fertig machen)

| Schritt | Was | Fertig, wenn … |
|---|---|---|
| **S0** | **Grundstruktur:** 5 Reiter (Heute · Verlauf · Körper · Arzt · Mehr), vorhandene Seiten zuordnen, Befunde und Einstellungen unter „Mehr“; Stil-Dateien zu einer zusammenführen (Aussehen bleibt gleich) | alle Seiten erreichbar, Tab-Leiste gleich breit, Browser-Tests grün |
| S1 | **Heute** endgültig nach Abschnitt 2 | Eigentümer sagt „passt“ |
| S2 | **Körper:** 3D sicher sichtbar (Ladefehler wird angezeigt), Jetzt / Vorgeschichte, Dokumente an Körperstellen | Vorgeschichte mit Dokument anlegbar |
| S3 | **Mehr → Befunde:** zwei Befunde nebeneinander (z. B. Mai/Nov), besser/schlechter, außerhalb der Labor-Referenz markiert, eigene Kommentare | Befunde Mai + Nov lesbar verglichen |
| S4 | **Verlauf** lebendiger | Eigentümer sagt „passt“ |
| S5 | **Arzt-Freigabe** (Zeitraum, nur lesen, läuft ab) – zuerst Sicherheitskonzept | Konzept freigegeben, dann gebaut |
| S6 | **Armband/Fitness** (z. B. Amazfit): Schlaf und Fitness übernehmen | Machbarkeit geklärt |

Vor jedem Schritt mit sichtbarer Änderung: **erst ein Entwurf (Bild mit Testdaten), dann bauen.**

## 4. Rückmeldungen des Eigentümers, die immer gelten

- Datum nur **einmal** zeigen; nichts doppelt.
- Ein Ort zum Eintragen; eine Skala; einfache Smileys bleiben.
- Ein Tag mit Einträgen, aber ohne eine Beschwerde, zählt als **0**.
- Keine halben Sachen: lieber weniger, dafür fertig.
- Bauchweh: Lokalisationsschema 1–6 wie auf dem Arztbogen (erledigt, B1).
- Daten in der Cloud; echte Gesundheitsdaten nie ins Repository (D-013).

## 5. Ablauf

- **Eine KI baut** (derzeit Claude); Codex prüft nur und ändert in dieser Zeit keine Oberflächen-Dateien.
- Höchstens ein offener PR. Merge und Veröffentlichung nach „#NN freigeben“ des Eigentümers.
- Jede Änderung: Typecheck, Unit-Tests, Build, Browser-Tests (390 px), Staging, Bild für den Eigentümer.

## 6. Offener Stand beim Neustart

- **#56** (offen): Tab-Leiste gleich breit; 3D startet wieder in 3D und zeigt Ladefehler sichtbar. Wartet auf „#56 freigeben“.
- **Befunde Mai + Nov 2026:** Datei liegt beim Eigentümer (nicht im Repository); Einlesen unter Einstellungen → Befunde → Datei einlesen.
- Eigentümer-Aufgaben: GitHub Pages abschalten, Cloudflare-Git-Verknüpfung „tracking-app“ trennen, alte PRs #24, #16, #45, #50 schließen.
