# Gemeinsam an „Mein Befinden“ arbeiten

Die [README](README.md) beschreibt Entwicklung und Projektstruktur. Der [Projektkontext](PROJECT_CONTEXT.md) erklärt Datenmodell, Schnittstellen und Produktentscheidungen. Die [Claude-Einschätzung](ASSESSMENT_CLAUDE.md) liefert Hinweise für Folgeaufgaben. Prüfe ihre Befunde gegen den aktuellen Code.

## Arbeitsablauf

- Beginne jede Aufgabe auf einem eigenen Branch vom aktuellen GitHub-Standardbranch. Halte im Pull Request fest, was sich ändert und welche Prüfungen gelaufen sind.
- Koordiniere Aufgaben über GitHub-Issues oder Pull Requests. Wenn zwei Aufgaben dieselben Dateien oder Datenformate betreffen, stimme die Reihenfolge ab oder teile Umsetzung und Review auf.
- Nutze in Cloud-Aufgaben den vorhandenen Checkout. Lege einen Worktree nur auf ausdrücklichen Wunsch an.

## Entwicklung und Prüfungen

- Installiere die Abhängigkeiten mit `npm ci` und starte lokal mit `npm run dev`. Der Workflow ist mit Node.js 24 geprüft.
- Führe vor dem Review `npm test` und `npm run build` aus. Der Build enthält die TypeScript-Prüfung. Prüfe bei UI-Änderungen zusätzlich den betroffenen Ablauf im Browser.
- Verwende synthetische Tagebucheinträge für Tests und Screenshots. Halte persönliche Gesundheitsdaten und Zugangsdaten aus dem Repository und aus GitHub-Kommentaren heraus. Deployments erfolgen auf ausdrücklichen Auftrag.

## Wo Änderungen hingehören

- `src/core/` enthält fachliche Logik und Datentypen. Zugehörige Tests liegen in `src/core/__tests__/`.
- `src/features/` enthält die einzelnen App-Bereiche. Gemeinsam verwendete UI gehört in `src/components/`, der App-Rahmen in `src/app/`.
- `src/state/` verwaltet Zustand und Aktionen. Browser- und Cloud-Anbindungen liegen in `src/platform/`. Der Cloudflare-Worker wird aus `scripts/worker-template.js` gebaut.
- Prüfe bei Änderungen an Feldern, Speicherung oder Sync auch bestehende Einträge und gegebenenfalls parallele Änderungen. Das Überschreiben beim Sync ist laut Claude-Einschätzung der erste zu prüfende Punkt vor dem weiteren Ausbau der Tageskarten.

## Gemeinsamer Teststand

- Das Nutzerfeedback wird im Codex-Chat aufgenommen. Die ausführende KI überträgt Aufgaben und Review-Übergaben in den [KI-Kanal](project-docs/AI_CHANNEL.md) oder in den betroffenen Pull Request.
- Codex verantwortet Oberfläche, Bedienung und Browser-Regressionen. Claude verantwortet Sync, Speicher und Worker. Änderungen an gemeinsamen Formaten werden vor der Umsetzung abgestimmt.
- Der Integrations-PR sammelt die zur gemeinsamen Prüfung vorgesehenen UI-Änderungen. GitHub Actions baut ihn automatisch, führt Unit- und mobile Browser-Tests aus und legt den Web-Testbuild als Artefakt ab.
- Browser-Prüfung lokal: `npm run build`, dann `npx playwright install chromium` und `npm run test:e2e`. Ein vorhandenes Chromium lässt sich über `TRACKING_CHROMIUM_PATH` verwenden.
- Dateien und PR-Kommentare bleiben für beide Assistenten abrufbar. Eine laufende Claude-Sitzung liest den Kanal beim nächsten Abruf. Produktionsdeployment und Merge in den Standardbranch benötigen die Freigabe des Projekteigentümers.
