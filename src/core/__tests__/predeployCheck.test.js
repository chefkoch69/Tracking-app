import { describe, expect, it } from 'vitest';
import { deployBlockers, INTEGRATION_BRANCH } from '../../../scripts/predeploy-check.mjs';

/** V-20: Produktion nur vom sauberen Integrationsbranch, der mit GitHub übereinstimmt. */
describe('Prüfung vor dem Veröffentlichen', () => {
  const ok = { branch: INTEGRATION_BRANCH, status: '', head: 'abc', upstream: 'abc' };
  it('sauberer Integrationsbranch auf dem Stand von GitHub: keine Einwände', () => {
    expect(deployBlockers(ok)).toEqual([]);
  });
  it('geänderte oder neue Dateien verhindern das Veröffentlichen', () => {
    expect(deployBlockers({ ...ok, status: ' M src/app/App.tsx\n?? neu.txt\n' })).toHaveLength(1);
  });
  it('ein anderer Branch verhindert das Veröffentlichen', () => {
    const b = deployBlockers({ ...ok, branch: 'claude/irgendwas' });
    expect(b).toHaveLength(1);
    expect(b[0]).toContain('claude/irgendwas');
  });
  it('abweichender oder unbekannter Stand von origin verhindert das Veröffentlichen', () => {
    expect(deployBlockers({ ...ok, upstream: 'def' })).toHaveLength(1);
    expect(deployBlockers({ ...ok, upstream: null })).toHaveLength(1);
  });
  it('mehrere Gründe werden alle genannt', () => {
    expect(deployBlockers({ branch: 'HEAD', status: 'M x', head: 'a', upstream: null })).toHaveLength(2);
  });
});
