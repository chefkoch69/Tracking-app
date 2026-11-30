import { describe, expect, it } from 'vitest';
import { healthWithManual } from '../analysis/manualHealth';

describe('Schlafdauer von Hand (FB-06)', () => {
  it('ergänzt fehlende Armband-Werte, überschreibt vorhandene nicht', () => {
    const h = healthWithManual(
      { '2026-11-29': { date: '2026-11-29', sleepHours: 6.5, steps: 4000, source: 'health' } },
      { '2026-11-29': { sleepHours: 8 }, '2026-11-30': { sleepHours: 7.5 } },
    );
    expect(h['2026-11-29'].sleepHours).toBe(6.5);
    expect(h['2026-11-29'].steps).toBe(4000);
    expect(h['2026-11-30']).toEqual({ date: '2026-11-30', sleepHours: 7.5, source: 'manual' });
  });
});
