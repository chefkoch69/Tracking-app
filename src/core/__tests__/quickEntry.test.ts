import { describe, expect, it } from 'vitest';
import { lastValueBefore } from '../diary/quickEntry';
import type { Entry } from '../model/types';

// Nur synthetische Werte.
const at = (d: number, h: number) => new Date(2026, 11, d, h, 0).toISOString();
const e = (id: string, ts: string, values: Entry['values']): Entry => ({ id, trackerId: 't', timestamp: ts, values });

describe('„zuletzt …“ beim Eintragen und Nachtragen', () => {
  const entries = [
    e('a', at(1, 7), { nase: 1 }),
    e('b', at(2, 9), { nase: 2, schlaf: 4 }),
    e('c', at(2, 13), { bauch: 0.5 }),
  ];
  it('heute: der letzte Wert davor', () => {
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 16))?.v).toBe(2);
    expect(lastValueBefore(entries, 'bauch', new Date(2026, 11, 2, 16))?.v).toBe(0.5);
  });
  it('Vortag nachtragen: keine Werte aus späteren Stunden oder Tagen', () => {
    const ref = new Date(2026, 11, 1, 8);
    expect(lastValueBefore(entries, 'nase', ref)).toEqual({ v: 1, t: new Date(at(1, 7)) });
    expect(lastValueBefore(entries, 'schlaf', ref)).toBeNull();
    expect(lastValueBefore(entries, 'bauch', ref)).toBeNull();
  });
  it('höchstens 24 Stunden zurück; der Zeitpunkt selbst zählt nicht (Ändern eines Eintrags)', () => {
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 6))?.v).toBe(1);
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 8))).toBeNull();
    expect(lastValueBefore(entries, 'nase', new Date(2026, 11, 2, 6), 12)).toBeNull();
    expect(lastValueBefore(entries, 'schlaf', new Date(at(2, 9)))).toBeNull();
    expect(lastValueBefore(entries, 'nase', new Date(at(2, 13)))?.v).toBe(2);
  });
});
