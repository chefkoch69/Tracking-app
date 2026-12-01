import { describe, expect, it } from 'vitest';
import { entryTime } from '../diary/entryTime';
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
