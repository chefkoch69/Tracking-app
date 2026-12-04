import { describe, expect, it } from 'vitest';
import { healthFacts, shortDay, sleepClock } from '../diary/healthDays';
import { scaleWord } from '../fields/scaleWord';
import { TEMPLATES, trackerFromTemplate } from '../fields/templates';

// Nur synthetische Testdaten.
describe('MEHR-6: Armband-Tage lesbar', () => {
  it('Schlaf als h:mm statt Dezimalstunden', () => {
    expect(sleepClock(6.32)).toBe('6:19 h');
    expect(sleepClock(8.27)).toBe('8:16 h');
    expect(sleepClock(6.488)).toBe('6:29 h');
    expect(sleepClock(7.999)).toBe('8:00 h');
  });
  it('kurzes Datum ohne Jahr', () => {
    expect(shortDay('2026-12-04')).toBe('Fr 4.12.');
  });
  it('nur vorhandene Werte, feste Reihenfolge', () => {
    expect(healthFacts({ date: '2026-12-04', sleepHours: 6.32, steps: 4512, source: 'health' }).map((f) => `${f.label} ${f.value}`)).toEqual(['Schlaf 6:19 h', 'Schritte 4.512']);
  });
});

describe('MEHR-5: Skalenwerte als Wort', () => {
  const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
  const belly = t.fields.find((f) => f.label === 'Bauchschmerz')!;
  it('Beschwerden: keine/leicht/mittel/stark, Zwischenwerte in Worten', () => {
    expect([0, 1, 2, 3].map((v) => scaleWord(belly, v))).toEqual(['keine', 'leicht', 'mittel', 'stark']);
    expect(scaleWord(belly, 0.5)).toBe('sehr leicht');
  });
  it('kein Skalenfeld: leer', () => {
    const text = t.fields.find((f) => f.type === 'text')!;
    expect(scaleWord(text, 'x')).toBe('');
  });
});
