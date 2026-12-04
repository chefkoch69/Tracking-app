import { describe, expect, it } from 'vitest';
import { momentsByDay, type ComplaintMoment } from '../analysis/verlauf';

const m = (day: string, clock: string, level = 1): ComplaintMoment => ({ entryId: `${day}-${clock}`, day, timestamp: `${day}T${clock}:00`, level, text: 'leicht' });

describe('AUSKLAPPEN-10: Einträge einer Beschwerde nach Tag', () => {
  const list = [m('2026-12-04', '15:10'), m('2026-12-04', '09:00'), m('2026-12-02', '20:00'), m('2026-11-30', '08:00'), m('2026-11-30', '07:00')];

  it('gruppiert nach Tag und behält die Reihenfolge (neueste zuerst)', () => {
    const { days, moreDays } = momentsByDay(list);
    expect(days.map(([d, ms]) => [d, ms.map((x) => x.timestamp.slice(11, 16))])).toEqual([
      ['2026-12-04', ['15:10', '09:00']],
      ['2026-12-02', ['20:00']],
      ['2026-11-30', ['08:00', '07:00']],
    ]);
    expect(moreDays).toBe(0);
  });

  it('zeigt höchstens maxDays Tage und zählt den Rest', () => {
    const { days, moreDays } = momentsByDay(list, 2);
    expect(days.map(([d]) => d)).toEqual(['2026-12-04', '2026-12-02']);
    expect(moreDays).toBe(1);
  });

  it('leere Liste und 0 Tage', () => {
    expect(momentsByDay([])).toEqual({ days: [], moreDays: 0 });
    expect(momentsByDay(list, 0)).toEqual({ days: [], moreDays: 3 });
  });
});
