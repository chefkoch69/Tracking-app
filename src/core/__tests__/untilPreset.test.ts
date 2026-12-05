import { describe, expect, it } from 'vitest';
import { UNTIL_DEFAULT_MINUTES, lastActivityMinutes, untilPreset } from '../diary/activities';
import { formatClock } from '../model/dates';
import type { Entry } from '../model/types';

// K1 (D-039): Startwerte für „bis …“ bei Aktivitäten. Nur synthetische Daten.
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const act = (id: string, t: Date, name: string, minutes?: number, ongoing?: boolean): Entry => ({
  id,
  trackerId: 't',
  timestamp: t.toISOString(),
  values: {},
  activity: { name, ...(minutes ? { minutes } : {}), ...(ongoing ? { ongoing } : {}) },
});

describe('lastActivityMinutes (K1)', () => {
  const entries = [
    act('a', at(1, 10), 'Spazieren', 45),
    act('b', at(2, 10), 'spazieren ', 60),
    act('c', at(3, 10), 'Spazieren', undefined, true),
    act('d', at(4, 10), 'Yoga', 20),
    act('e', at(6, 10), 'Spazieren', 90),
  ];
  it('letzte Dauer derselben Aktivität vor dem Zeitpunkt, Groß/Klein egal, laufende zählen nicht', () => {
    expect(lastActivityMinutes(entries, 'Spazieren', at(5, 12))).toBe(60);
    expect(lastActivityMinutes(entries, 'Yoga', at(5, 12))).toBe(20);
  });
  it('spätere Einträge zählen nicht (Nachtragen)', () => {
    expect(lastActivityMinutes(entries, 'Spazieren', at(2, 9))).toBe(45);
  });
  it('ohne Namen oder ohne frühere Dauer: undefined', () => {
    expect(lastActivityMinutes(entries, '', at(5, 12))).toBeUndefined();
    expect(lastActivityMinutes(entries, 'Schwimmen', at(5, 12))).toBeUndefined();
  });
});

describe('untilPreset (K1)', () => {
  const day = '2026-12-05';
  const now = at(5, 15, 2);
  it('heute, Beginn unberührt: Beginn = jetzt − 30 Min (abgerundet wie die Dauer-Knöpfe), Ende = Beginn + 30 Min', () => {
    const r = untilPreset(day, now, { start: at(5, 15, 0), auto: true })!;
    // Review: Ende genau jetzt (15:02) hätte „= 32 Min“ ergeben – die Dauer bleibt genau die letzte Dauer
    expect(formatClock(r.start!)).toBe('14:30');
    expect(r.until).toBe('15:00');
    expect(UNTIL_DEFAULT_MINUTES).toBe(30);
  });
  it('heute, Beginn unberührt: mit der letzten Dauer derselben Aktivität (Ende nie nach jetzt)', () => {
    const r = untilPreset(day, now, { start: at(5, 15, 0), auto: true, minutes: 90 })!;
    expect(formatClock(r.start!)).toBe('13:30');
    expect(r.until).toBe('15:00');
    const r45 = untilPreset(day, at(5, 12, 32), { start: at(5, 12, 30), auto: true, minutes: 45 })!;
    expect([formatClock(r45.start!), r45.until]).toEqual(['11:45', '12:30']);
  });
  it('gewählter Beginn: kein neuer Beginn, „bis“ startet bei Beginn + Dauer', () => {
    const r = untilPreset(day, now, { start: at(5, 10, 0), auto: false, minutes: 45 })!;
    expect(r.start).toBeUndefined();
    expect(r.until).toBe('10:45');
    expect(untilPreset(day, now, { start: at(5, 10, 0), auto: false })!.until).toBe('10:30');
  });
  it('heute nie über jetzt hinaus: Ende jetzt – liegt der Beginn kaum zurück oder in der Zukunft, kein Startwert', () => {
    expect(untilPreset(day, now, { start: at(5, 14, 30), auto: false, minutes: 60 })!.until).toBe('15:02');
    // Review: 13:58 + 120 Min wäre 15:58 (Zukunft), 14:00 wäre „= 2 Min“ – das Rad bleibt ohne Startwert
    expect(untilPreset(day, at(5, 14, 0), { start: at(5, 13, 58), auto: false, minutes: 120 })).toBeNull();
    expect(untilPreset(day, now, { start: at(5, 15, 0), auto: false })).toBeNull();
    expect(untilPreset(day, now, { start: at(5, 16, 0), auto: false })).toBeNull();
  });
  it('früherer Tag: Beginn + Dauer, auch über jetzt hinaus (nie „jetzt“)', () => {
    const r = untilPreset('2026-12-03', now, { start: at(3, 21, 0), auto: false, minutes: 60 })!;
    expect(r).toEqual({ until: '22:00' });
  });
  it('heute kurz nach 04:00: Beginn vor dem Tagebuch-Tag → wie ohne „auto“ (und nicht in die Zukunft)', () => {
    const early = at(5, 4, 10);
    expect(untilPreset(day, early, { start: at(5, 4, 10), auto: true, minutes: 60 })).toBeNull();
    expect(untilPreset(day, early, { start: at(5, 4, 0), auto: true, minutes: 60 })).toEqual({ until: '04:10' });
  });
  it('ohne Beginn: null', () => {
    expect(untilPreset('2026-12-03', now, { start: null, auto: false })).toBeNull();
  });
});
