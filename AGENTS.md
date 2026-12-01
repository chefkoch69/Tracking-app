# Gemeinsam an „Mein Befinden“ arbeiten

Verbindliche Regeln für alle KI-Entwickler (Claude Code, Codex, ChatGPT) und Menschen im Projekt.
Bei Widersprüchen gilt diese Datei vor anderen Dokumenten. Ausgenommen sind ausdrückliche Anweisungen des Eigentümers.

## Dokumente

| Dokument | Inhalt |
|---|---|
| [project-docs/PRODUCT.md](project-docs/PRODUCT.md) | Ziel, Zielgruppe, Grundsätze, Wegweiser |
| [project-docs/MASTERPLAN.md](project-docs/MASTERPLAN.md) | **Richtung: fünf Etappen, Tore, Verantwortungsstufen, Leitplanken** |
| [project-docs/NEUSTART.md](project-docs/NEUSTART.md) | **Bauplan Etappe 2: Reiter, jede Seite im Detail, Daten, Reihenfolge** |
| [project-docs/UEBERSICHT.md](project-docs/UEBERSICHT.md) | **zuerst lesen: was die App braucht, Stand jeder Funktion, Entscheidungen, nächste Schritte** |
| [project-docs/ROADMAP.md](project-docs/ROADMAP.md) | Phasen 1–7, Status je Aufgabe (R-IDs), nächste Aufgaben mit Akzeptanzkriterien |
| [project-docs/ARCHITECTURE.md](project-docs/ARCHITECTURE.md) | Module, Datenmodell, stabile IDs, Umgebungen, Sicherheit |
| [project-docs/DECISIONS.md](project-docs/DECISIONS.md) | Entscheidungen (D-xxx) und offene Abwägungen |
| [project-docs/DESIGN.md](project-docs/DESIGN.md) | Verbindliches Aussehen |
| [project-docs/RESTORE.md](project-docs/RESTORE.md) | Sicherung, Wiederherstellung, Staging |
| [project-docs/AI_CHANNEL.md](project-docs/AI_CHANNEL.md) | Nachrichten zwischen den KIs |
| [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) | ausführliche Einarbeitung (Datenmodell, Schnittstellen) |
| [README.md](README.md) | Bedienkonzept, Start, Veröffentlichen |

Projektdokumente gehören nach `project-docs/`, **nicht** nach `docs/`. `docs/` ist die GitHub-Pages-Ausgabe und wird beim Build geleert (D-001).

## Arbeitsablauf

1. **Stand prüfen:** Vor jeder Aufgabe im Code und in der [Roadmap](project-docs/ROADMAP.md) nachsehen, was schon existiert. Vorhandenes erweitern, nicht neu bauen.
2. **Aufgabe festhalten:** nur Schritte aus „Als Nächstes“ in der [Übersicht](project-docs/UEBERSICHT.md); als GitHub-Issue (Vorlage „Aufgabe“) mit Schritt-ID (z. B. E1) oder R-ID, Ziel, Modul, Abhängigkeiten und Akzeptanzkriterien. Vor dem Start im [KI-Kanal](project-docs/AI_CHANNEL.md) oder im Issue eintragen, wer sie übernimmt.
3. **Branch:** je Aufgabe ein eigener Branch vom Integrationsbranch `claude/build-own-tracker-kev5yg` (GitHub-Standardbranch). Namensschema `claude/<kurz>` bzw. `codex/<kurz>`.
4. **Kleine Commits**, Titel mit ID (z. B. „R2-07: …“, „FB-06: …“).
5. **Pull Request** mit der PR-Vorlage: was sich ändert, Daten/Formate, Prüfungen, was der Eigentümer auf dem Handy sehen soll.
6. **Review** durch die andere KI, danach die **Freigabe des Eigentümers** für Merge und Veröffentlichung.
7. **Roadmap aktualisieren:** Status und Nachweis der erledigten Aufgabe nachtragen.

Arbeiten mehrere KIs gleichzeitig, nutzt jede eine eigene Umgebung (eigene Cloud-Sitzung oder Git-Worktree). Zwei offene Aufgaben dürfen nicht dieselben zentralen Dateien ändern (`core/model/types.ts`, `state/store.tsx`, `core/model/syncMerge.ts`, `scripts/worker-template.js`, `features/today/DayCards.tsx`). Wer eine davon braucht, stimmt die Reihenfolge vorher ab.

## Zusammenarbeit zweier KIs

- **Eine KI baut, die andere prüft.** Wer prüft, kommentiert nur im PR und baut keine eigene Lösung für denselben Punkt. Die Korrektur macht der Autor. Rollen derzeit: Claude baut, Codex/ChatGPT prüft und bringt Ideen ein. Der Eigentümer kann das jederzeit ändern.
- **Höchstens ein offener PR je KI.** Kein PR baut auf einem ungemergten PR auf.
- **Erst mergen, dann Neues.** Ein PR ist erst fertig, wenn er im Integrationsbranch ist.
- **Prüfrunden begrenzen:** bei Oberfläche eine Runde, bei Daten und Sicherheit so viele wie nötig, aber nur echte Blocker.
- Nutzerfeedback aus einem Chat überträgt die ausführende KI in ein Issue, in den KI-Kanal oder in den PR.

## „Fertig“ heißt (Akzeptanzkriterien für jede Aufgabe)

- [ ] Die in der Aufgabe genannten Akzeptanzkriterien sind erfüllt und im PR einzeln abgehakt.
- [ ] `npm run typecheck`, `npm test` und `npm run build` sind grün. Neue Fachlogik hat Unit-Tests in `src/core/__tests__/`.
- [ ] Bei Oberflächenänderungen gibt es einen Playwright-Ablauf in `e2e/` (mobile Ansicht 390 px) oder eine begründete Ausnahme. Der Ablauf ist im Browser geprüft.
- [ ] Bestehende Daten bleiben lesbar. Neue Felder sind optional. Wer ein Format ändert, schreibt einen Migrationstest.
- [ ] Gespeicherte IDs bleiben stabil (Regionen, Merkmale, Felder, siehe D-003).
- [ ] Hell- und Dunkelmodus sowie große Tippflächen sind geprüft.
- [ ] Die Roadmap ist aktualisiert, Entscheidungen stehen in DECISIONS.md.

## Entwicklung und Prüfungen

```
npm ci              # Abhängigkeiten (Node.js 24)
npm run dev         # lokal starten
npm run typecheck   # TypeScript
npm test            # Vitest (Fachlogik)
npm run build       # Typecheck + Produktionsbuild
npm run test:e2e    # Playwright, mobile Ansicht; vorhandenes Chromium über TRACKING_CHROMIUM_PATH
```

GitHub Actions (`.github/workflows/checks.yml`) führt bei jedem PR Typecheck, Unit-Tests, Build und Browser-Tests aus und legt den Test-Build als Artefakt ab. Ein PR mit roten Prüfungen wird nicht gemergt. Die fremde Prüfung „Workers Builds: tracking-app“ gehört nicht zu diesem Projekt und wird ignoriert.

## Wo Änderungen hingehören

- `src/core/`: Fachlogik und Datentypen, **ohne React und ohne Browser-APIs**. Dazu Tests in `src/core/__tests__/`.
- `src/features/`: App-Bereiche. Gemeinsame UI liegt in `src/components/`, der App-Rahmen in `src/app/`.
- `src/state/`: Zustand und Aktionen. `src/platform/`: Speicher, Sync, Push, Health, Wetter.
- `scripts/worker-template.js`: Cloudflare-Worker (Anmeldung, D1-Daten, Push).
- Details stehen in [ARCHITECTURE.md](project-docs/ARCHITECTURE.md).

## Umgebungen und Veröffentlichung

- **Development:** lokal, Daten nur im Browser.
- **Staging:** Worker `mein-befinden-staging` mit eigener D1/KV, nur synthetische Daten. `npm run deploy:staging` ohne Freigabe erlaubt. Wiederherstellungs-Probe: [RESTORE.md](project-docs/RESTORE.md).
- **Production:** Worker `mein-befinden`. Veröffentlichen (`npm run deploy`) und Merge in den Integrationsbranch **nur mit ausdrücklicher Freigabe des Eigentümers**. Keine Änderungen an produktiven Datenbanken ohne Freigabe.

## Datenschutz (höchste Priorität)

- Keine echten Gesundheitsdaten in GitHub, Tests, Logs, Screenshots oder KI-Prompts. Es gibt nur synthetische Testdaten.
- Keine Zugangsdaten im Repository oder in Kommentaren. Geheimnisse liegen nur als Cloudflare-Secrets.
- Sicherheitsprobleme und Risiken für Datenverlust gehen jeder anderen Aufgabe vor.
- Zusammenhänge werden nie als Ursache oder Diagnose dargestellt (D-009).

Alte Planungstexte liegen in `project-docs/archiv/` und gelten nicht mehr.
