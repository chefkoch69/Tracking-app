import { describe, expect, it } from 'vitest';
import { aggregationOf, fieldSpec, formatShort, formatValue, validateValues, valueFitsField } from '../fields/fieldTypes';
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

describe('valueFitsField: welche diktierten Werte übernommen werden (V-33)', () => {
  it('Skala: nur vorhandene Stufen, auch halbe Schritte', () => {
    const f = field('scale', { min: 0, max: 3 });
    expect(valueFitsField(f, 2)).toBe(true);
    expect(valueFitsField(f, 4)).toBe(false);
    expect(valueFitsField(f, 1.5)).toBe(false);
    expect(valueFitsField(f, '2')).toBe(false);
    const half = field('scale', { levels: [0, 0.5, 1, 1.5, 2].map((value) => ({ value, label: '' })) });
    expect(valueFitsField(half, 1.5)).toBe(true);
    expect(valueFitsField(half, 1.25)).toBe(false);
  });

  it('Auswahl und Mehrfachauswahl: nur bekannte Optionen', () => {
    const one = field('select', { options: ['links', 'rechts'] });
    expect(valueFitsField(one, 'links')).toBe(true);
    expect(valueFitsField(one, 'oben')).toBe(false);
    expect(valueFitsField(field('select'), 'links')).toBe(false);
    const many = field('multiselect', { options: ['A', 'B'] });
    expect(valueFitsField(many, ['A', 'B'])).toBe(true);
    expect(valueFitsField(many, ['A', 'C'])).toBe(false);
    expect(valueFitsField(many, [])).toBe(false);
    expect(valueFitsField(many, 'A')).toBe(false);
  });

  it('Uhrzeit: nur gültiges HH:MM', () => {
    const f = field('time');
    expect(valueFitsField(f, '07:05')).toBe(true);
    expect(valueFitsField(f, '23:59')).toBe(true);
    expect(valueFitsField(f, '7:5')).toBe(false);
    expect(valueFitsField(f, '7:05')).toBe(false);
    expect(valueFitsField(f, '24:00')).toBe(false);
    expect(valueFitsField(f, '12:60')).toBe(false);
    expect(valueFitsField(f, 730)).toBe(false);
  });

  it('Zahl und Messwert: innerhalb von min/max, keine Nicht-Zahlen', () => {
    const f = field('measurement', { min: 30, max: 45, step: 0.1 });
    expect(valueFitsField(f, 36.5)).toBe(true);
    expect(valueFitsField(f, 30)).toBe(true);
    expect(valueFitsField(f, 45)).toBe(true);
    expect(valueFitsField(f, 29.9)).toBe(false);
    expect(valueFitsField(f, 45.1)).toBe(false);
    expect(valueFitsField(f, Number.NaN)).toBe(false);
    expect(valueFitsField(f, '36')).toBe(false);
    expect(valueFitsField(field('number'), 12)).toBe(true);
  });

  it('Text und Körperstellen: alles außer leer', () => {
    expect(valueFitsField(field('text'), 'Testtext')).toBe(true);
    expect(valueFitsField(field('text'), '')).toBe(false);
    expect(valueFitsField(field('bodymap'), ['knee-l'])).toBe(true);
    expect(valueFitsField(field('bodymap'), [])).toBe(false);
  });

  it('andere und unbekannte Feldtypen nehmen nichts an', () => {
    expect(valueFitsField(field('checkbox'), true)).toBe(false);
    expect(valueFitsField(field('hologram'), 'x')).toBe(false);
  });
});
