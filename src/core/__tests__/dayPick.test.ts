import { describe, expect, it } from 'vitest';
import { DAY_CHOICES, choiceOfDay, dayBefore, dayOfChoice } from '../diary/dayPick';

// K5 (D-039): Datum der Blutabnahme und Start eines Versuchs – leer, bis man wählt. Nur synthetische Daten.
const TODAY = '2026-12-01';

describe('dayPick (K5)', () => {
  it('Chips: heute · gestern · Datum…', () => {
    expect(DAY_CHOICES.map((c) => c.label)).toEqual(['heute', 'gestern', 'Datum…']);
  });
  it('heute und gestern (über den Monatswechsel)', () => {
    expect(dayOfChoice('today', TODAY)).toBe('2026-12-01');
    expect(dayOfChoice('yesterday', TODAY)).toBe('2026-11-30');
    expect(dayBefore('2026-01-01')).toBe('2025-12-31');
  });
  it('„Datum…“: nur ein gültiges Datum, nie in der Zukunft', () => {
    expect(dayOfChoice('date', TODAY, '2025-03-01')).toBe('2025-03-01');
    expect(dayOfChoice('date', TODAY, '2026-12-01')).toBe('2026-12-01');
    expect(dayOfChoice('date', TODAY, '2026-12-02')).toBeUndefined();
    expect(dayOfChoice('date', TODAY, '')).toBeUndefined();
    expect(dayOfChoice('date', TODAY, '1.12.2026')).toBeUndefined();
  });
  it('ohne Wahl kein Tag – nichts wird still auf heute gesetzt', () => {
    expect(dayOfChoice(undefined, TODAY)).toBeUndefined();
  });
  it('gespeicherter Tag → Chip', () => {
    expect(choiceOfDay(undefined, TODAY)).toBeUndefined();
    expect(choiceOfDay('2026-12-01', TODAY)).toBe('today');
    expect(choiceOfDay('2026-11-30', TODAY)).toBe('yesterday');
    expect(choiceOfDay('2026-10-03', TODAY)).toBe('date');
  });
});
