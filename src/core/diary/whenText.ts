import { fmtLevel, polarityOf, scaleLevels } from '../fields/fieldTypes';
import { addDays, dayKey, diaryDay, formatClock, parseDayKey } from '../model/dates';
import type { FieldDef } from '../model/types';
import { symptomWord } from './feedback';

/**
 * Kurze Zeitangaben für „zuletzt …“ (HEUTE-9): der Tag zählt ab 4 Uhr (Tagebuch-Tag).
 * `refDay` ist der Tag, für den gerade eingetragen wird (heute oder ein nachgetragener Tag).
 */

/** „heute“, „gestern“ oder „Mo., 30.11.“ */
export function dayWord(t: Date, refDay: string): string {
  const k = diaryDay(t);
  if (k === refDay) return 'heute';
  if (k === dayKey(addDays(parseDayKey(refDay), -1))) return 'gestern';
  return t.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

/** „12:30“ am selben Tag, sonst „gestern 12:30“ oder „Mo., 30.11. 12:30“. */
export function whenText(t: Date, refDay: string): string {
  const d = dayWord(t, refDay);
  return d === 'heute' ? formatClock(t) : `${d} ${formatClock(t)}`;
}

/** Ein Wert als Wort wie auf den Tasten („keine“, „leicht“, „gut“); Zahlen mit Einheit. */
export function valueWord(f: FieldDef, v: number): string {
  if (f.type !== 'scale') return `${fmtLevel(v)}${f.config.unit ? ` ${f.config.unit}` : ''}`;
  if (polarityOf(f) === 'higher-worse') return symptomWord(f, v);
  return scaleLevels(f.config).find((x) => x.value === v)?.label?.trim() || fmtLevel(v);
}
