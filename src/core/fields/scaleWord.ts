import type { FieldDef, FieldValue } from '../model/types';
import { fmtLevel, polarityOf, scaleLevels } from './fieldTypes';
import { levelLooks } from './levelLook';

/** Übliche Wörter für Beschwerde-Stufen zwischen den Tasten (z. B. 0,5 aus älteren Einträgen). */
const BETWEEN: Record<string, string> = { '0.5': 'sehr leicht', '1.5': 'leicht–mittel', '2.5': 'mittel–stark' };

/**
 * Ein Skalenwert als Wort, wie auf den Tasten (MEHR-5): Beschwerden „keine/leicht/mittel/stark“,
 * eigene Stufen-Namen des Felds; ohne Namen die Zahl. Nicht-Skalen: leer.
 */
export function scaleWord(field: FieldDef, value: FieldValue | undefined): string {
  if (field.type !== 'scale' || typeof value !== 'number') return '';
  const pol = polarityOf(field);
  const look = levelLooks(scaleLevels(field.config), pol).find((l) => l.value === value);
  if (look?.label && look.label !== String(value)) return look.label;
  if (pol === 'higher-worse' && BETWEEN[String(value)]) return BETWEEN[String(value)];
  return fmtLevel(value);
}
