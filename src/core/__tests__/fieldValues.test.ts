import { describe, expect, it } from 'vitest';
import { aggregationOf, fieldSpec, formatShort, formatValue, validateValues } from '../fields/fieldTypes';
import type { FieldDef, FieldType } from '../model/types';

/** Synthetische Felder – keine echten Gesundheitsdaten. */
const field = (type: string, config: FieldDef['config'] = {}): FieldDef => ({ id: `f-${type}`, label: 'Testfeld', type: type as FieldType, required: false, config });

describe('Unbekannter Feldtyp: nur lesbarer Rückfall (V-32)', () => {
  const f = field('hologram');

  it('wirft nicht und zeigt den Wert als Text', () => {
    expect(() => fieldSpec(f)).not.toThrow();
    expect(formatValue(f, 'grün')).toBe('grün');
    expect(formatValue(f, 2.5)).toBe('2,5');
    expect(formatValue(f, true)).toBe('Ja');
    expect(formatValue(f, ['a', 'b'])).toBe('a, b');
    expect(formatValue(f, { from: '08:00', to: '09:00' })).toBe('08:00–09:00');
    expect(formatValue(f, null)).toBe('–');
    expect(formatShort(f, 'grün')).toBe('grün');
  });

  it('geht in keine Auswertung ein und blockiert kein Speichern', () => {
    const spec = fieldSpec(f);
    expect(spec.numeric).toBe(false);
    expect(spec.categorical).toBe(false);
    expect(spec.toNumber(f, 7)).toBeNull();
    expect(spec.categories(f, 'x')).toEqual([]);
    expect(aggregationOf(f)).toBe('count');
    expect(validateValues([f], { [f.id]: 'irgendwas' })).toEqual({});
  });

  it('auch Namen wie „toString“ führen nicht in eingebaute Eigenschaften', () => {
    expect(fieldSpec(field('toString')).label).toBe('Unbekanntes Feld');
  });

  it('bekannte Typen bleiben unverändert', () => {
    expect(fieldSpec(field('number')).type).toBe('number');
    expect(formatValue(field('number', { unit: 'kg' }), 70)).toBe('70 kg');
  });
});
