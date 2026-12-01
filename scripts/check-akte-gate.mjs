// Schutzschranke (D-019): Im Produktions-Build darf die Arztansicht (Demo) nicht enthalten sein.
// Läuft in `npm run deploy` nach dem Build und bricht ab, wenn ein AkteRoute-Baustein auftaucht.
import { existsSync, readdirSync } from 'node:fs';

const dir = 'dist/assets';
const found = existsSync(dir) ? readdirSync(dir).filter((f) => /^AkteRoute-/.test(f)) : [];
if (found.length) {
  console.error(`Abbruch: Arztansicht im Produktions-Build gefunden (${found.join(', ')}). Erst mit Freigabe (HT-24, Tor G5).`);
  process.exit(1);
}
console.log('Arztansicht nicht im Build – gut.');
