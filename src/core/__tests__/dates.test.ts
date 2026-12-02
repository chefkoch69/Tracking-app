import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, atMinutes, dayKey, diaryDay, entryDay, formatTime, parseDayKey, parseTime, weekKey } from '../model/dates';

/**
 * V-30: Datumsfunktionen in der Zeitzone des Eigentümers, mit Sommerzeit und Jahreswechsel.
 * In UTC (CI-Standard) wären Umstellungsnächte unsichtbar – deshalb setzt diese Datei die Zone selbst.
 * 2026: Sommerzeit ab So 29.03. (02:00 → 03:00), Winterzeit ab So 25.10. (03:00 → 02:00).
 */
const prevTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Berlin';
});
afterAll(() => {
  if (prevTz === undefined) delete process.env.TZ;
  else process.env.TZ = prevTz;
});

const local = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);

describe('Zeitzone', () => {
  it('die Tests laufen wirklich mit Sommer- und Winterzeit', () => {
    expect(local(2026, 1, 15).getTimezoneOffset()).toBe(-60);
    expect(local(2026, 7, 15).getTimezoneOffset()).toBe(-120);
  });
});

describe('diaryDay (Tagesgrenze 4 Uhr)', () => {
  it('03:59 gehört zum Vortag, 04:00 zum neuen Tag', () => {
    expect(diaryDay(local(2026, 3, 28, 3, 59))).toBe('2026-03-27');
    expect(diaryDay(local(2026, 3, 28, 4, 0))).toBe('2026-03-28');
  });
  it('nach Mitternacht am 1. Januar zählt noch zum alten Jahr', () => {
    expect(diaryDay(local(2027, 1, 1, 0, 30))).toBe('2026-12-31');
    expect(entryDay(local(2027, 1, 1, 0, 30).toISOString())).toBe('2026-12-31');
  });
  it('Nacht der Sommerzeit-Umstellung: 03:30 (direkt nach dem Sprung) zählt zum Vortag, 04:00 nicht', () => {
    expect(diaryDay(new Date('2026-03-29T01:30:00Z'))).toBe('2026-03-28'); // 03:30 Sommerzeit
    expect(diaryDay(new Date('2026-03-29T02:00:00Z'))).toBe('2026-03-29'); // 04:00 Sommerzeit
    // am Folgetag fällt „Vortag 02:30“ in die übersprungene Stunde – der Tag bleibt trotzdem richtig
    expect(diaryDay(local(2026, 3, 30, 2, 30))).toBe('2026-03-29');
  });
  it('Nacht der Winterzeit-Umstellung: beide 02:30 gehören zum Vortag, 04:00 zum neuen Tag', () => {
    expect(diaryDay(new Date('2026-10-25T00:30:00Z'))).toBe('2026-10-24'); // 02:30 Sommerzeit
    expect(diaryDay(new Date('2026-10-25T01:30:00Z'))).toBe('2026-10-24'); // 02:30 Winterzeit
    expect(diaryDay(new Date('2026-10-25T02:59:00Z'))).toBe('2026-10-24'); // 03:59 Winterzeit
    expect(diaryDay(new Date('2026-10-25T03:00:00Z'))).toBe('2026-10-25'); // 04:00 Winterzeit
  });
});

describe('weekKey (ISO-Woche)', () => {
  it('Jahreswechsel in ein Jahr mit 53 Wochen (2026)', () => {
    expect(weekKey(local(2025, 12, 28))).toBe('2025-W52');
    expect(weekKey(local(2025, 12, 29))).toBe('2026-W01');
    expect(weekKey(local(2026, 1, 1))).toBe('2026-W01');
    expect(weekKey(local(2026, 12, 31, 23, 59))).toBe('2026-W53');
    expect(weekKey(local(2027, 1, 1, 0, 30))).toBe('2026-W53');
    expect(weekKey(local(2027, 1, 3, 23, 59))).toBe('2026-W53');
    expect(weekKey(local(2027, 1, 4, 0, 0))).toBe('2027-W01');
  });
  it('weitere Jahreswechsel', () => {
    expect(weekKey(local(2020, 12, 31))).toBe('2020-W53');
    expect(weekKey(local(2021, 1, 3))).toBe('2020-W53');
    expect(weekKey(local(2024, 12, 30))).toBe('2025-W01');
    expect(weekKey(local(2023, 1, 1))).toBe('2022-W52');
  });
  it('kurz nach Mitternacht zählt der lokale Tag, nicht der UTC-Tag', () => {
    // Mo 04.01.2027 00:30 in Berlin ist in UTC noch Sonntag – trotzdem die neue Woche
    expect(weekKey(local(2027, 1, 4, 0, 30))).toBe('2027-W01');
    expect(weekKey(local(2026, 3, 30, 0, 30))).toBe('2026-W14');
    expect(weekKey(local(2026, 3, 29, 23, 30))).toBe('2026-W13');
  });
});

describe('addDays, parseDayKey, dayKey', () => {
  it('über die Umstellungen bleibt die Uhrzeit gleich (23 bzw. 25 Stunden)', () => {
    const a = addDays(local(2026, 3, 28, 12), 1);
    expect([dayKey(a), a.getHours()]).toEqual(['2026-03-29', 12]);
    expect(a.getTime() - local(2026, 3, 28, 12).getTime()).toBe(23 * 3600_000);
    const b = addDays(local(2026, 10, 24, 12), 1);
    expect([dayKey(b), b.getHours()]).toEqual(['2026-10-25', 12]);
    expect(b.getTime() - local(2026, 10, 24, 12).getTime()).toBe(25 * 3600_000);
  });
  it('über Monats- und Jahresgrenzen, auch rückwärts', () => {
    expect(dayKey(addDays(local(2027, 1, 1), -1))).toBe('2026-12-31');
    expect(dayKey(addDays(local(2026, 12, 31), 1))).toBe('2027-01-01');
    expect(dayKey(addDays(local(2026, 2, 28), 1))).toBe('2026-03-01');
    expect(dayKey(addDays(local(2028, 2, 28), 1))).toBe('2028-02-29');
  });
  it('jeder Tag eines Jahres: parseDayKey ↔ dayKey und lückenlose Folge (auch an den Umstellungstagen)', () => {
    let d = parseDayKey('2026-01-01');
    const seen: string[] = [];
    for (let i = 0; i < 365; i++) {
      const k = dayKey(d);
      expect(dayKey(parseDayKey(k))).toBe(k);
      expect(parseDayKey(k).getHours()).toBe(0);
      seen.push(k);
      d = addDays(d, 1);
    }
    expect(new Set(seen).size).toBe(365);
    expect(seen[0]).toBe('2026-01-01');
    expect(seen[364]).toBe('2026-12-31');
    expect(dayKey(d)).toBe('2027-01-01');
  });
});

describe('atMinutes (Minuten ab Tagesbeginn)', () => {
  it('an normalen Tagen genau die Uhrzeit', () => {
    const t = atMinutes(local(2026, 3, 28, 17), parseTime('02:30'));
    expect([t.getHours(), t.getMinutes(), dayKey(t)]).toEqual([2, 30, '2026-03-28']);
  });
  it('Sommerzeit-Tag: 02:30 gibt es nicht – es wird 03:30 (festgehalten)', () => {
    const t = atMinutes(local(2026, 3, 29), parseTime('02:30'));
    expect([t.getHours(), t.getMinutes(), dayKey(t)]).toEqual([3, 30, '2026-03-29']);
    const four = atMinutes(local(2026, 3, 29), parseTime('04:00'));
    expect([four.getHours(), four.getMinutes()]).toEqual([4, 0]);
  });
  it('Winterzeit-Tag: 02:30 gibt es zweimal – es gilt die erste (Sommerzeit), spätere Zeiten stimmen', () => {
    expect(atMinutes(local(2026, 10, 25), parseTime('02:30')).toISOString()).toBe('2026-10-25T00:30:00.000Z');
    const t = atMinutes(local(2026, 10, 25), parseTime('20:00'));
    expect([t.getHours(), t.getMinutes()]).toEqual([20, 0]);
  });
});

describe('parseTime / formatTime', () => {
  it('rechnet hin und zurück und bricht nach 24 Uhr um', () => {
    expect(parseTime('07:05')).toBe(425);
    expect(parseTime('')).toBe(0);
    expect(formatTime(425)).toBe('07:05');
    expect(formatTime(24 * 60 + 60)).toBe('01:00');
  });
});
