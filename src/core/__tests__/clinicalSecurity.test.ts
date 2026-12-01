import { describe, expect, it } from 'vitest';
import { akteAvailable, idleExpired, IDLE_LOCK_MS, memoryAccessLog } from '../clinical/security';

describe('Arztansicht: Freigabe-Schalter (HT-11)', () => {
  it('lokal und im Test-Build erreichbar, auf Staging erreichbar', () => {
    expect(akteAvailable({ dev: true, worker: false })).toBe(true);
    expect(akteAvailable({ dev: false, worker: false })).toBe(true);
    expect(akteAvailable({ dev: false, worker: true, stage: 'staging' })).toBe(true);
  });
  it('im Produktions-Build ohne Freigabe nicht erreichbar', () => {
    expect(akteAvailable({ dev: false, worker: true })).toBe(false);
    expect(akteAvailable({ dev: false, worker: true, stage: 'production' })).toBe(false);
  });
});

describe('Sperre nach Inaktivität', () => {
  it('5 Minuten ohne Eingabe → gesperrt', () => {
    expect(IDLE_LOCK_MS).toBe(300000);
    const t0 = Date.UTC(2026, 11, 1, 10);
    expect(idleExpired(t0, t0 + 4 * 60000 + 59000)).toBe(false);
    expect(idleExpired(t0, t0 + 5 * 60000)).toBe(true);
  });
});

describe('Zugriffsprotokoll (Schnittstelle)', () => {
  it('nimmt Öffnen und Export auf, nur im Arbeitsspeicher, begrenzt', () => {
    const log = memoryAccessLog(2);
    log.record({ at: '2026-12-01T10:00:00Z', action: 'open', patientRef: 'demo:markus', actor: 'demo' });
    log.record({ at: '2026-12-01T10:01:00Z', action: 'print', patientRef: 'demo:markus', actor: 'demo' });
    log.record({ at: '2026-12-01T10:02:00Z', action: 'copy-text', patientRef: 'demo:markus', actor: 'demo' });
    expect(log.list().map((e) => e.action)).toEqual(['print', 'copy-text']);
  });
});
