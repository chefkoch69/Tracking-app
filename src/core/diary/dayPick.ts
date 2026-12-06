import { addDays, dayKey, parseDayKey } from '../model/dates';

/**
 * K5 (D-039 (1), (4)) – ein Datum wählen statt still „heute“ einzutragen: „heute · gestern · Datum…“.
 * Befund („Datum der Blutabnahme“) und Start eines Versuchs stehen leer, bis man wählt. Ein Datum in der Zukunft
 * gibt es nicht (Blutabnahme und Versuchsbeginn liegen nie in der Zukunft – Geplantes steht auf der Liste).
 */
export type DayChoice = 'today' | 'yesterday' | 'date';

export const DAY_CHOICES: { key: DayChoice; label: string }[] = [
  { key: 'today', label: 'heute' },
  { key: 'yesterday', label: 'gestern' },
  { key: 'date', label: 'Datum…' },
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Der Tag vor `day` („YYYY-MM-DD“). */
export const dayBefore = (day: string): string => dayKey(addDays(parseDayKey(day), -1));

/**
 * Tag zur Wahl: heute, gestern, bei „Datum…“ das eingegebene Datum – nie nach `today` (Zukunft gesperrt).
 * Ohne gültige Wahl: undefined (dann wird nichts gespeichert).
 */
export function dayOfChoice(choice: DayChoice | undefined, today: string, picked?: string): string | undefined {
  if (choice === 'today') return today;
  if (choice === 'yesterday') return dayBefore(today);
  if (choice === 'date' && picked && DAY.test(picked) && picked <= today) return picked;
  return undefined;
}

/** Welcher Chip zu einem gespeicherten Tag gehört (leer: keiner). */
export function choiceOfDay(day: string | undefined, today: string): DayChoice | undefined {
  if (!day) return undefined;
  if (day === today) return 'today';
  if (day === dayBefore(today)) return 'yesterday';
  return 'date';
}
