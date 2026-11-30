# Gemeinsam an „Mein Befinden“ arbeiten

Die [README](README.md) beschreibt Entwicklung und Projektstruktur. Der [Projektkontext](PROJECT_CONTEXT.md) erklärt Datenmodell, Schnittstellen und Produktentscheidungen. Die [Claude-Einschätzung](ASSESSMENT_CLAUDE.md) liefert Hinweise für Folgeaufgaben. Prüfe ihre Befunde gegen den aktuellen Code.

## Einstieg und Arbeitsablauf

- Lies den [Projektkontext](PROJECT_CONTEXT.md) und den aktuellen [KI-Kanal](project-docs/AI_CHANNEL.md). [GitHub Issues](https://github.com/chefkoch69/Tracking-app/issues) sind die Aufgabenliste. Die Roadmap beschreibt Reihenfolge und Abhängigkeiten.
- Der stabile Integrationsbranch ist der GitHub-Standardbranch `claude/build-own-tracker-kev5yg`. Jede Aufgabe beginnt auf einem eigenen Feature-Branch vom aktuellen Stand. In parallel genutzten lokalen Checkouts separate Worktrees oder isolierte Umgebungen verwenden. In Codex Cloud ist die Aufgabe bereits isoliert. Nutze dort den vorhandenen Checkout.
- Übernimm vor Änderungen ein Issue und vermerke im KI-Kanal, welche Module du bearbeitest. Pro Aufgabe gibt es eine ausführende und eine prüfende KI. Der Review erfolgt im PR. Stimmt Änderungen in gemeinsamen Dateien und Datenformaten vorher ab.
- Halte Pull Requests klein und verwende die Issue- und PR-Vorlagen. Ein Issue enthält Ziel, Priorität, Zuständigkeit, Module, Abhängigkeiten, Akzeptanzkriterien und Prüfergebnisse.

## Entwicklung und Prüfungen

- Nutze Node.js 24 und installiere mit `npm ci`. Starte die lokale App mit `npm run dev`.
- Standard vor dem Review sind `npm run typecheck`, `npm test` und `npm run build`. Bei UI-Änderungen prüfe den betroffenen Ablauf mit `npm run test:e2e` oder gezielt im Browser. Bei Änderungen am Worker prüfe zusätzlich `npm run build:worker`.
- Nutze synthetische Daten für Tests, Screenshots, Logs und KI-Prompts. Zugangsdaten gehören in den zuständigen Secret-Speicher. Merge und Produktionsdeployment unterliegen der Freigabe des Projekteigentümers.

## Wo Änderungen hingehören

- `src/core/` enthält fachliche Logik und Datentypen. Zugehörige Tests liegen in `src/core/__tests__/`.
- `src/features/` enthält die einzelnen App-Bereiche. Gemeinsam verwendete UI gehört in `src/components/`, der App-Rahmen in `src/app/`.
- `src/state/` verwaltet Zustand und Aktionen. Browser- und Cloud-Anbindungen liegen in `src/platform/`. Der Cloudflare-Worker wird aus `scripts/worker-template.js` gebaut.
- Prüfe bei Änderungen an Feldern, Speicherung oder Sync auch bestehende Einträge und gegebenenfalls parallele Änderungen. Das Überschreiben beim Sync ist laut Claude-Einschätzung der erste zu prüfende Punkt vor dem weiteren Ausbau der Tageskarten.

## Review, Integration und Freigabe

- Für jede Aufgabe baut eine KI und die andere prüft. Korrekturen setzt die ausführende KI um. Reviews zu Datenintegrität und Sicherheit bleiben offen, bis die konkreten Blocker behoben sind.
- Höchstens ein offener PR pro KI und keine gestapelten PRs als Standard. Auf ausdrücklichen Auftrag kann ein unabhängiger PR parallel bereitgestellt werden. Vor dem Merge müssen die anwendbaren automatischen Prüfungen erfolgreich sein. Ein Cloudflare-Preview-Check wird separat vom App-Build und von der Live-Freigabe bewertet.
- Für Chromium lokal `npx playwright install chromium` ausführen oder `TRACKING_CHROMIUM_PATH` auf ein vorhandenes Chromium setzen. GitHub Actions führt Unit-Tests, Build und mobile Browserchecks aus und legt den Web-Build als Artefakt ab.
- Vor Änderungen an Datenformat oder Sync Altbestand, Offline-Verhalten, Konflikte und Rückfall testen. Aktualisiere das Issue mit Ergebnissen und die Roadmap bei geänderter Reihenfolge. Produktionsdaten und -bindungen bleiben für Entwicklungs- und Testumgebungen ausgeschlossen.
