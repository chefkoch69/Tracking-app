import { describe, expect, it } from 'vitest';
import { onsetChoiceLabels, onsetFrom, onsetTextAt } from '../body/anamnesis';
import { rangeAgoChips, rangeWheelStart } from '../diary/rangeChips';

// K2 (D-039): Beschwerde „Seit wann?“ und von–bis – beim Nachtragen nichts von heute. Nur synthetische Daten.
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const NOW = at(5, 15, 0); // Samstag, 05.12.2026

describe('„Seit wann?“: Beschriftung der Chips (K2)', () => {
  it('heute: gerade eben · heute · gestern · Datum', () => {
    expect(onsetChoiceLabels(at(5, 14, 30), NOW).map(([, l]) => l)).toEqual(['gerade eben', 'heute', 'gestern', 'Datum']);
  });
  it('Nachtragen am Do 03.12.: zur Eintragszeit · am Do 03.12. · am Vortag 02.12. · Datum', () => {
    expect(onsetChoiceLabels(at(3, 21, 0), NOW)).toEqual([
      ['now', 'zur Eintragszeit'],
      ['today', 'am Do 03.12.'],
      ['yesterday', 'am Vortag 02.12.'],
      ['date', 'Datum'],
    ]);
  });
  it('Nachtragen über den Monatswechsel und vor 04:00 (Tagebuch-Tag)', () => {
    expect(onsetChoiceLabels(at(1, 2, 0), NOW).map(([, l]) => l)).toEqual(['zur Eintragszeit', 'am Mo 30.11.', 'am Vortag 29.11.', 'Datum']);
  });
  it('gespeichert wird wie bisher: „zur Eintragszeit“ = Tag und Uhrzeit des Eintrags, „am Vortag“ = Tag davor', () => {
    expect(onsetFrom('now', at(3, 21, 0))).toEqual({ date: '2026-12-03', time: '21:00' });
    expect(onsetFrom('yesterday', at(3, 21, 0))).toEqual({ date: '2026-12-02' });
  });
  it('Hinweis beim Nachtragen ohne „heute/gestern“', () => {
    expect(onsetTextAt({ date: '2026-12-03', time: '21:00' }, at(3, 21, 0), NOW)).toBe('seit Do 03.12. 21:00');
    expect(onsetTextAt({ date: '2026-12-02', mode: 'sudden' }, at(3, 21, 0), NOW)).toBe('seit Vortag 02.12., plötzlich');
    expect(onsetTextAt({ date: '2026-11-28' }, at(3, 21, 0), NOW)).toBe('seit 28.11. (5 Tage)');
    // heute wie bisher
    expect(onsetTextAt({ date: '2026-12-05', time: '14:00' }, at(5, 14, 30), NOW)).toBe('seit heute 14:00');
  });
});

describe('von–bis: Chips und Startwerte (K2)', () => {
  it('„von“ heute: vor 30 Min · vor 1 Std · vor 2 Std', () => {
    expect(rangeAgoChips(NOW)).toEqual([
      { label: 'vor 30 Min', clock: '14:30' },
      { label: 'vor 1 Std', clock: '14:00' },
      { label: 'vor 2 Std', clock: '13:00' },
    ]);
  });
  it('kurz nach 04:00 nur, was noch zum heutigen Tagebuch-Tag gehört', () => {
    expect(rangeAgoChips(at(5, 4, 40)).map((c) => c.label)).toEqual(['vor 30 Min']);
  });
  it('Räder starten bei der Uhrzeit des Eintrags; „bis“ nie vor „von“', () => {
    expect(rangeWheelStart('from', at(3, 21, 0))).toBe('21:00');
    expect(rangeWheelStart('to', at(3, 21, 0), '18:00')).toBe('21:00');
    expect(rangeWheelStart('to', at(3, 21, 0), '21:30')).toBe('22:00');
    // über Mitternacht: „von“ 23:00, Eintrag 00:30 → „bis“ beim Eintrag
    expect(rangeWheelStart('to', at(4, 0, 30), '23:00')).toBe('00:30');
  });
});
