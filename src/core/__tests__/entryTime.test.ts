import { describe, expect, it } from 'vitest';
import { entryTime, isCurrentDiaryDay, resolveEntryDay } from '../diary/entryTime';
import { diaryDay } from '../model/dates';

describe('Zeitpunkt beim Nachtragen (FB-01)', () => {
  const now = new Date(2026, 11, 1, 15, 30);
  it('heute: jetzt bzw. vor x Minuten', () => {
    expect(entryTime(diaryDay(now), 'midday', 0, now).getTime()).toBe(now.getTime());
    expect(entryTime(null, undefined, 30, now).getTime()).toBe(now.getTime() - 30 * 60000);
  });
  it('Vortag: übliche Uhrzeit des Moments, Tag bleibt erhalten', () => {
    const t = entryTime('2026-11-30', 'morning', 0, now);
    expect([t.getFullYear(), t.getMonth(), t.getDate(), t.getHours()]).toEqual([2026, 10, 30, 8]);
    expect(diaryDay(entryTime('2026-11-30', 'evening', 0, now))).toBe('2026-11-30');
    expect(entryTime('2026-11-30', 'meal', 0, now).getHours()).toBe(12);
  });
});

describe('Tag beim Eintragen (ein gemeinsamer Kontext, V-41)', () => {
  it('ohne gewählten Tag gilt der Tagebuch-Tag: 03:00 gehört zum Vortag', () => {
    expect(resolveEntryDay(null, new Date(2026, 11, 2, 3, 0))).toBe('2026-12-01');
    expect(resolveEntryDay(undefined, new Date(2026, 11, 2, 4, 0))).toBe('2026-12-02');
  });
  it('ein gewählter Tag bleibt', () => {
    expect(resolveEntryDay('2026-11-28', new Date(2026, 11, 2, 3, 0))).toBe('2026-11-28');
  });
});

describe('Nachfrage-Hinweis nur für heute (Review D-025)', () => {
  const now = new Date(2026, 11, 2, 13, 0);
  it('heute ja, beim Nachtragen eines früheren Tags nein', () => {
    expect(isCurrentDiaryDay(entryTime(null, 'midday', 0, now), now)).toBe(true);
    expect(isCurrentDiaryDay(entryTime('2026-12-01', 'midday', 0, now).toISOString(), now)).toBe(false);
  });
  it('folgt dem Tagebuch-Tag: 02:30 nachts zählt noch zum Vortag', () => {
    const night = new Date(2026, 11, 3, 2, 30);
    expect(isCurrentDiaryDay(new Date(2026, 11, 2, 21, 0), night)).toBe(true);
    expect(isCurrentDiaryDay(new Date(2026, 11, 3, 5, 0), new Date(2026, 11, 3, 3, 0))).toBe(false);
  });
});

describe('Feste Uhrzeit beim Eintragen (D-032, für die Tagesansicht)', () => {
  const now = new Date(2026, 11, 4, 15, 30);
  it('14:15 an einem früheren Tag', () => {
    const t = entryTime('2026-12-01', 'meal', 0, now, '14:15');
    expect([t.getFullYear(), t.getMonth(), t.getDate(), t.getHours(), t.getMinutes()]).toEqual([2026, 11, 1, 14, 15]);
  });
  it('01:30 gehört zum nächsten Kalendertag, aber zum gewählten Tagebuch-Tag', () => {
    const t = entryTime('2026-12-01', undefined, 0, now, '01:30');
    expect([t.getDate(), t.getHours(), t.getMinutes()]).toEqual([2, 1, 30]);
    expect(diaryDay(t)).toBe('2026-12-01');
  });
  it('heute mit Uhrzeit: die Uhrzeit gilt, nicht jetzt', () => {
    const t = entryTime(null, 'symptom', 0, now, '09:05');
    expect([t.getDate(), t.getHours(), t.getMinutes()]).toEqual([4, 9, 5]);
    expect(entryTime(diaryDay(now), undefined, 0, now, '09:05').getTime()).toBe(t.getTime());
  });
  it('ungültige Uhrzeit wird ignoriert', () => {
    expect(entryTime(null, undefined, 0, now, '25:00').getTime()).toBe(now.getTime());
  });
});
