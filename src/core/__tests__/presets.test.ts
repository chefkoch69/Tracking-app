import { describe, expect, it } from 'vitest';
import { PRESETS, isLiveEntry, lastHint, nowAllowed, presetFor, recentChips, recentValues, roundClock, startFor } from '../fields/presets';
import type { Entry } from '../model/types';

// D-039 – Vorbelegungen und Startwerte. Nur synthetische Werte.
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const e = (id: string, ts: Date, values: Entry['values']): Entry => ({ id, trackerId: 't', timestamp: ts.toISOString(), values });

const alarm = PRESETS['wecker gestellt auf'];
const phone = PRESETS['handy weggelegt um'];
const bpTop = PRESETS['blutdruck oben'];

describe('presetFor: Zuordnung über den normalisierten Namen', () => {
  it('Groß/Klein und Leerzeichen am Rand sind egal', () => {
    expect(presetFor({ label: 'Wecker gestellt auf' })).toBe(alarm);
    expect(presetFor({ label: '  WECKER gestellt AUF ' })).toBe(alarm);
    expect(presetFor({ label: 'Blutdruck oben' })).toBe(bpTop);
    expect(presetFor({ label: 'Körpertemperatur' })?.start).toBe(36.8);
  });
  it('bewusst nicht: doppelte Leerzeichen oder Satzzeichen im Namen (wie fieldByLabel)', () => {
    expect(presetFor({ label: 'Wecker  gestellt auf' })).toBeUndefined();
    expect(presetFor({ label: 'Puls?' })).toBeUndefined();
  });
  it('unbekannte Felder haben keinen Startwert', () => {
    expect(presetFor({ label: 'Wasser (Gläser)' })).toBeUndefined();
    expect(presetFor({ label: 'Notiz' })).toBeUndefined();
  });
  it('typische Messwerte wie vereinbart', () => {
    const start = (l: string) => presetFor({ label: l })?.start;
    expect([start('Blutdruck oben'), start('Blutdruck unten'), start('Puls'), start('Körpertemperatur'), start('Sauerstoff'), start('Raumtemperatur'), start('Gewicht')]).toEqual([
      120, 80, 70, 36.8, 97, 21, 70,
    ]);
  });
});

describe('nowAllowed: „jetzt“ nur, wenn jetzt stimmen kann (F1)', () => {
  it('Handy weggelegt: heute 20–04 Uhr ja, morgens nein, früherer Tag nie', () => {
    expect(nowAllowed(phone, { isToday: true, hour: 21 })).toBe(true);
    expect(nowAllowed(phone, { isToday: true, hour: 1 })).toBe(true);
    expect(nowAllowed(phone, { isToday: true, hour: 7 })).toBe(false);
    expect(nowAllowed(phone, { isToday: true, hour: 19 })).toBe(false);
    expect(nowAllowed(phone, { isToday: false, hour: 21 })).toBe(false);
  });
  it('Wecker: nie', () => {
    for (const hour of [0, 7, 12, 21]) {
      expect(nowAllowed(alarm, { isToday: true, hour })).toBe(false);
      expect(nowAllowed(alarm, { isToday: false, hour })).toBe(false);
    }
  });
  it('Aufgestanden: heute nur 04–10 Uhr', () => {
    const up = presetFor({ label: 'Aufgestanden um' });
    expect(nowAllowed(up, { isToday: true, hour: 7 })).toBe(true);
    expect(nowAllowed(up, { isToday: true, hour: 11 })).toBe(false);
    expect(nowAllowed(up, { isToday: true, hour: 2 })).toBe(false);
    expect(nowAllowed(up, { isToday: false, hour: 7 })).toBe(false);
  });
  it('ohne Vorgabe (z. B. von/bis einer Beschwerde): nur heute', () => {
    expect(nowAllowed(undefined, { isToday: true, hour: 14 })).toBe(true);
    expect(nowAllowed(undefined, { isToday: false, hour: 14 })).toBe(false);
  });
});

describe('startFor: wo das Rad bzw. das erste + beginnt', () => {
  it('Wecker: immer 08:00 – heute, früherer Tag, mit und ohne eigene Werte (N1)', () => {
    expect(startFor(alarm, { isToday: true, now: at(4, 21, 45), recent: [] })).toBe('08:00');
    expect(startFor(alarm, { isToday: true, now: at(4, 21, 45), recent: ['06:30'] })).toBe('08:00');
    expect(startFor(alarm, { isToday: false, now: at(4, 21, 45), recent: ['06:30'] })).toBe('08:00');
  });
  it('Handy weggelegt: heute abends jetzt, sonst letzter Wert (5 Min gerundet), sonst 23:00 (N3)', () => {
    expect(startFor(phone, { isToday: true, now: at(4, 21, 45), recent: ['23:12'] })).toBe('21:45');
    expect(startFor(phone, { isToday: true, now: at(4, 7, 30), recent: ['23:12', '22:00'] })).toBe('23:10');
    expect(startFor(phone, { isToday: true, now: at(4, 7, 30), recent: [] })).toBe('23:00');
    expect(startFor(phone, { isToday: false, now: at(4, 21, 45), recent: ['00:28'] })).toBe('00:30');
    expect(startFor(phone, { isToday: false, now: at(4, 21, 45), recent: [] })).toBe('23:00');
  });
  it('Aufgestanden: Aufwachzeit + 10, sonst vor 10 Uhr jetzt, sonst letzter Wert, sonst 07:30', () => {
    const up = presetFor({ label: 'Aufgestanden um' })!;
    expect(startFor(up, { isToday: true, now: at(4, 11), recent: [], wake: '06:50' })).toBe('07:00');
    expect(startFor(up, { isToday: true, now: at(4, 8, 5), recent: ['07:40'] })).toBe('08:05');
    expect(startFor(up, { isToday: true, now: at(4, 11), recent: ['07:42'] })).toBe('07:40');
    expect(startFor(up, { isToday: false, now: at(4, 8), recent: [] })).toBe('07:30');
  });
  it('Messwerte: letzter eigener Wert, sonst typischer Wert (N5)', () => {
    expect(startFor(bpTop, { isToday: true, now: at(4, 9), recent: [131] })).toBe(131);
    expect(startFor(bpTop, { isToday: true, now: at(4, 9), recent: [] })).toBe(120);
    expect(startFor(bpTop, { isToday: false, now: at(4, 9), recent: [] })).toBe(120);
  });
  it('nie unter dem Minimum oder über dem Maximum des Felds', () => {
    expect(startFor(bpTop, { isToday: true, now: at(4, 9), recent: [], min: 130, max: 250 })).toBe(130);
    expect(startFor(bpTop, { isToday: true, now: at(4, 9), recent: [300], min: 50, max: 250 })).toBe(250);
    expect(startFor(presetFor({ label: 'Sauerstoff' })!, { isToday: true, now: at(4, 9), recent: [], min: 70, max: 95 })).toBe(95);
  });
  it('fremde Werte (Text statt Zahl/Uhrzeit) zählen nicht', () => {
    expect(startFor(phone, { isToday: false, now: at(4, 9), recent: ['spät'] })).toBe('23:00');
    expect(startFor(bpTop, { isToday: false, now: at(4, 9), recent: ['hoch'] })).toBe(120);
  });
});

describe('recentChips: „06:30 wie zuletzt“ nur aus eigenen Werten', () => {
  it('Wecker: höchstens zwei verschiedene, ohne Duplikate, nicht 08:00 doppelt', () => {
    expect(recentChips(alarm, ['06:30', '06:30', '08:00', '07:00', '05:45'])).toEqual(['06:30', '07:00']);
    expect(recentChips(alarm, ['08:00'])).toEqual([]);
    expect(recentChips(alarm, [])).toEqual([]);
  });
  it('Handy: Chips genau wie eingetragen (passt zu „zuletzt 23:12 Uhr“), nur das Rad startet gerundet', () => {
    expect(recentChips(phone, ['23:12', '23:12', '23:08', '22:31'])).toEqual(['23:12', '23:08']);
    expect(startFor(phone, { isToday: false, now: at(4, 21, 45), recent: ['23:12'] })).toBe('23:10');
  });
  it('Felder ohne Chips', () => {
    expect(recentChips(bpTop, [120, 130])).toEqual([]);
  });
});

describe('recentValues: eigene Werte vor dem Eintragszeitpunkt', () => {
  const entries = [
    e('c', at(3, 22), { w: '06:45' }),
    e('a', at(1, 22), { w: '06:30' }),
    e('b', at(2, 22), { w: '' }),
    e('d', at(4, 22), { w: '07:15' }),
  ];
  it('neueste zuerst, leere Werte zählen nicht, Reihenfolge der Einträge egal', () => {
    expect(recentValues(entries, 'w', at(4, 23)).map((r) => r.v)).toEqual(['07:15', '06:45', '06:30']);
  });
  it('beim Nachtragen keine späteren Werte', () => {
    expect(recentValues(entries, 'w', at(3, 12)).map((r) => r.v)).toEqual(['06:30']);
  });
  it('höchstens `days` Tage zurück', () => {
    expect(recentValues(entries, 'w', at(4, 23), 2).map((r) => r.v)).toEqual(['07:15', '06:45']);
  });
});

describe('lastHint: grauer Hinweis „zuletzt …“', () => {
  it('heute relativ, früherer Tag mit Datum', () => {
    expect(lastHint(72.4, at(3, 8), 'kg', { day: '2026-12-04', isToday: true })).toBe('zuletzt 72,4 kg · gestern');
    expect(lastHint(64, at(4, 8), 'bpm', { day: '2026-12-04', isToday: true })).toBe('zuletzt 64 bpm · heute');
    // nach Mitternacht gehört der Wert noch zum Vortag (Tagebuch-Tag ab 4 Uhr)
    expect(lastHint(64, at(4, 1), undefined, { day: '2026-12-04', isToday: true })).toBe('zuletzt 64 · gestern');
    expect(lastHint(72.4, at(1, 8), 'kg', { day: '2026-12-04', isToday: true })).toBe('zuletzt 72,4 kg · am 01.12.');
    expect(lastHint(72.4, at(2, 8), 'kg', { day: '2026-12-03', isToday: false })).toBe('zuletzt 72,4 kg · am 02.12.');
  });
});

describe('roundClock', () => {
  it('auf 5 Minuten, über Mitternacht', () => {
    expect(roundClock('23:12')).toBe('23:10');
    expect(roundClock('23:13')).toBe('23:15');
    expect(roundClock('23:58')).toBe('00:00');
    expect(roundClock('kaputt')).toBe('kaputt');
  });
});

describe('isLiveEntry: wird gerade für „jetzt“ eingetragen?', () => {
  const now = at(4, 21, 45);
  it('heute ohne feste Uhrzeit ja, früherer Tag nein', () => {
    expect(isLiveEntry(phone, { day: '2026-12-04', now })).toBe(true);
    expect(isLiveEntry(phone, { day: '2026-12-03', now })).toBe(false);
  });
  it('feste Uhrzeit aus der Tagesansicht (QuickAddSheet): nie, auch heute', () => {
    expect(isLiveEntry(phone, { day: '2026-12-04', now, clock: '21:45' })).toBe(false);
    expect(isLiveEntry(undefined, { day: '2026-12-04', now, clock: '14:15' })).toBe(false);
  });
  it('ausdrücklicher Zeitpunkt (Formular „Wann?“): nur nah an jetzt', () => {
    expect(isLiveEntry(phone, { day: '2026-12-04', now, at: at(4, 21, 40) })).toBe(true);
    expect(isLiveEntry(phone, { day: '2026-12-04', now, at: at(4, 8, 0) })).toBe(false);
    expect(isLiveEntry(phone, { day: '2026-12-03', now, at: at(3, 21, 45) })).toBe(false);
    expect(isLiveEntry(phone, { day: '2026-12-04', now, at: new Date('kaputt') })).toBe(true);
  });
  it('Schlaf-Karte „letzte Nacht“: Nachtfelder gehören zum Vorabend – um 21:45 und 00:30 kein „jetzt“ (F1)', () => {
    expect(isLiveEntry(phone, { day: '2026-12-04', now, nightOf: '2026-12-03' })).toBe(false);
    // 00:30 am 05.12. ist noch Tagebuch-Tag 04.12.; die letzte Nacht davon ist die vom 03.12.
    expect(isLiveEntry(phone, { day: '2026-12-04', now: at(5, 0, 30), nightOf: '2026-12-03' })).toBe(false);
    // „nächste Nacht“ (Abend heute) darf „jetzt“ haben
    expect(isLiveEntry(phone, { day: '2026-12-05', now, nightOf: '2026-12-04' })).toBe(true);
    // Felder, die nicht die Nacht beschreiben, bleiben beim angezeigten Tag
    expect(isLiveEntry(bpTop, { day: '2026-12-04', now, nightOf: '2026-12-03' })).toBe(true);
  });
  it('Handy in der Schlaf-Karte um 21:45: Start beim eigenen Wert bzw. 23:00, nicht jetzt', () => {
    const live = isLiveEntry(phone, { day: '2026-12-04', now, nightOf: '2026-12-03' });
    expect(startFor(phone, { isToday: live, now, recent: [] })).toBe('23:00');
    expect(startFor(phone, { isToday: live, now, recent: ['23:12'] })).toBe('23:10');
    expect(nowAllowed(phone, { isToday: live, hour: 21 })).toBe(false);
  });
});
