// Prüfung vor `npm run deploy` (Produktion mit den echten Tagebuchdaten).
// Bricht ab, wenn der Arbeitsstand nicht sauber ist, nicht der Integrationsbranch ausgecheckt ist
// oder der lokale Stand vom bekannten Stand auf GitHub abweicht. Danach laufen die Unit-Tests.
// Staging (`npm run deploy:staging`) ist ausgenommen.
// Notschalter (bewusst und nur im Ausnahmefall): FORCE_DEPLOY=1 npm run deploy
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const INTEGRATION_BRANCH = 'claude/build-own-tracker-kev5yg';

/**
 * Gründe, die eine Veröffentlichung verhindern (leer = alles in Ordnung).
 * @param {{ branch: string, status: string, head: string, upstream: string | null }} s
 * @returns {string[]}
 */
export function deployBlockers(s) {
  const out = [];
  if (s.status.trim()) out.push('Der Arbeitsstand ist nicht sauber (git status zeigt Änderungen). Erst committen oder beiseitelegen.');
  if (s.branch !== INTEGRATION_BRANCH) out.push(`Ausgecheckt ist „${s.branch || '(kein Branch)'}“, veröffentlicht wird nur vom Integrationsbranch „${INTEGRATION_BRANCH}“.`);
  else if (!s.upstream) out.push(`Der Stand von origin/${INTEGRATION_BRANCH} ist lokal unbekannt. Erst „git fetch“.`);
  else if (s.upstream !== s.head) out.push(`Der lokale Stand weicht von origin/${INTEGRATION_BRANCH} ab. Erst „git pull“ bzw. den Merge abwarten.`);
  return out;
}

function git(cmd) {
  try {
    return execSync(`git ${cmd}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function main() {
  if (process.env.FORCE_DEPLOY === '1') {
    console.warn('FORCE_DEPLOY=1: Branch-, Arbeitsstand- und Testprüfung werden übersprungen.');
    return;
  }
  const blockers = deployBlockers({
    branch: git('rev-parse --abbrev-ref HEAD') ?? '',
    status: git('status --porcelain') ?? 'git status nicht lesbar',
    head: git('rev-parse HEAD') ?? '',
    upstream: git(`rev-parse --verify --quiet refs/remotes/origin/${INTEGRATION_BRANCH}`),
  });
  if (blockers.length) {
    console.error('Veröffentlichen abgebrochen:');
    for (const b of blockers) console.error(`  - ${b}`);
    console.error('Notschalter nur im Ausnahmefall: FORCE_DEPLOY=1 npm run deploy');
    process.exit(1);
  }
  console.log('Vor dem Veröffentlichen: Unit-Tests …');
  execSync('npm test', { stdio: 'inherit' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
