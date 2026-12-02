# Produkt – Mein Befinden

## Ziel

Eine **universelle, individuell konfigurierbare Health-Tracking-App** mit einem gemeinsamen technischen Kern.
Heute ist sie ein persönliches Körper- und Befindens-Tagebuch für einen Nutzer mit chronischen Beschwerden. Sie bleibt ein Tagebuch für genau diesen einen Nutzer; eine Öffnung für andere ist eingefroren (D-024).

1. **Erfassen** in Sekunden: Karten, Bild-Kacheln, Körper antippen, Sprache, Daten von Armband und Health.
2. **Verstehen:** Verläufe, Wirkungen, Experimente, immer mit Fallzahl und Unsicherheit.
3. **Mitteilen:** ein Arztbericht mit eigenen Fragen und Laborwerten.

## Für wen

- **Primär:** der Eigentümer. Er hat oft wenig Energie und ist nicht technisch versiert. Daraus folgen große Tippflächen, wenige Schritte, deutsche Sprache und ein ruhiges Design.
- **Nur er (D-024):** Die App ist ein Tagebuch für genau einen Nutzer. Eine Öffnung für andere Menschen (Mehrbenutzer, Plattform, App-Store, Phase 7 der [Roadmap](ROADMAP.md)) ist eingefroren ([DECISIONS.md](DECISIONS.md), D-024).

## Grundsätze

- **Erfassen vor Auswerten.** Wenn das Eintragen nervt, gibt es nichts auszuwerten.
- **Ein Weg pro Aufgabe.** Keine doppelten Eingaben in verschiedenen Varianten.
- **Daten gehören dem Nutzer.** Eigene Cloudflare-Instanz, vollständiger Export, keine Werbung, keine Weitergabe.
- **Keine Diagnosen.** Zusammenhänge sind Beobachtungen, keine Ursachen. Es gibt keine Dosierungs- oder Therapievorschläge.
- **Nichts geht verloren.** Jede Änderung am Datenmodell liest alte Daten weiter.

## Wo steht was

| Frage | Dokument |
|---|---|
| Was kann die App, was fehlt, was kommt? | [UEBERSICHT.md](UEBERSICHT.md) |
| Was ist erledigt, was kommt als Nächstes? | [ROADMAP.md](ROADMAP.md) |
| Wie ist der Code aufgebaut? | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Warum wurde etwas so entschieden? | [DECISIONS.md](DECISIONS.md) |
| Wie sieht es aus? | [DESIGN.md](DESIGN.md) |
| Wie arbeiten die KIs zusammen? | [AGENTS.md](../AGENTS.md), [KI-Kanal](AI_CHANNEL.md) |

Frühere Planungstexte (Produktspezifikation, Funktionsplan, Einschätzung) liegen im [Archiv](archiv/) und gelten nicht mehr. Den Stand pflegt die [Übersicht](UEBERSICHT.md).
