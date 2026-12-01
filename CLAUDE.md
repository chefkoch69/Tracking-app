@AGENTS.md

## Hinweise für Claude Code

- Gemeinsame Regeln stehen in `AGENTS.md`. Hier steht nur, was speziell für Claude gilt.
- Browser-Tests in der Cloud-Umgebung: `TRACKING_CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome npm run test:e2e -- --trace off`.
- Screenshots für den Eigentümer nur mit synthetischen Daten.
- Veröffentlichen (`npm run deploy`) nur nach ausdrücklicher Freigabe im Chat, zum Beispiel „#NN freigeben“.
