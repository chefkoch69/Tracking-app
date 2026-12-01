---
name: warn-production-deploy
enabled: true
event: bash
pattern: npm\s+run\s+deploy(\s|$|;|&)
action: warn
---

**Veröffentlichung in Production!**

`npm run deploy` nur mit ausdrücklicher Freigabe des Eigentümers im Chat (z. B. „#NN freigeben“), siehe AGENTS.md.
Ohne Freigabe: abbrechen und `npm run deploy:staging` nutzen.
