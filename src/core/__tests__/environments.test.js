import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** D-005 / #20: Staging darf nie Produktionsressourcen verwenden. */
const cfg = JSON.parse(
  readFileSync('wrangler.jsonc', 'utf8')
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n'),
);

describe('Umgebungen getrennt', () => {
  const st = cfg.env.staging;
  it('Staging hat eigenen Namen, eigene Datenbank und eigenen Speicher', () => {
    expect(st.name).not.toBe(cfg.name);
    expect(st.d1_databases[0].database_id).not.toBe(cfg.d1_databases[0].database_id);
    expect(st.d1_databases[0].database_name).not.toBe(cfg.d1_databases[0].database_name);
    expect(st.kv_namespaces[0].id).not.toBe(cfg.kv_namespaces[0].id);
  });
  it('Staging verschickt keine Erinnerungen und ist als Staging gekennzeichnet', () => {
    expect(st.triggers.crons).toEqual([]);
    expect(st.vars.APP_ENV).toBe('staging');
    expect(st.vars.VAPID_PUBLIC).toBeUndefined();
  });
});
