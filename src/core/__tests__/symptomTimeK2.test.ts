import { describe, expect, it } from 'vitest';
import { detailParts, onsetChoiceLabels, onsetFrom, onsetTextAt } from '../body/anamnesis';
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
    // Review: „seit Mi 02.12.“ (Wochentag wie im Chip) statt „seit Vortag 02.12.“
    expect(onsetTextAt({ date: '2026-12-02', mode: 'sudden' }, at(3, 21, 0), NOW)).toBe('seit Mi 02.12., plötzlich');
    expect(onsetTextAt({ date: '2026-11-28' }, at(3, 21, 0), NOW)).toBe('seit 28.11. (5 Tage)');
    // heute wie bisher
    expect(onsetTextAt({ date: '2026-12-05', time: '14:00' }, at(5, 14, 30), NOW)).toBe('seit heute 14:00');
  });
});

describe('Zusammenfassung der Angaben beim Nachtragen (Review K2)', () => {
  it('Karte und Tagesansicht: mit `now` beim Nachtragen Datum statt „seit gestern“, heute wie bisher', () => {
    const d = { onset: { date: '2026-12-03' } };
    // 05.12. für den 04.12. nachgetragen: nicht „seit gestern“ (läse sich wie 04.12.)
    expect(detailParts(d, at(4, 21, 45), NOW)).toEqual(['seit Do 03.12.']);
    expect(detailParts(d, at(4, 21, 45))).toEqual(['seit gestern']);
    expect(detailParts({ onset: { date: '2026-12-04' } }, at(5, 14, 0), NOW)).toEqual(['seit gestern']);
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
  it('heute nie in der Zukunft (Review): „von jetzt“ → „bis“ ohne Startwert; sonst wie bisher', () => {
    const now = at(5, 14, 0);
    expect(rangeWheelStart('to', now, '14:00', now)).toBeUndefined();
    expect(rangeWheelStart('to', now, '13:50', now)).toBe('14:00');
    expect(rangeWheelStart('to', now, '13:00', now)).toBe('14:00');
    // gewählter Zeitpunkt vor 1 Std, „von“ 13:20 → „bis“ 13:50 liegt nicht in der Zukunft
    expect(rangeWheelStart('to', at(5, 13, 0), '13:20', now)).toBe('13:50');
    // Nachtragen (früherer Tag): unverändert
    expect(rangeWheelStart('to', at(3, 21, 0), '21:30', now)).toBe('22:00');
  });
  it('kurz vor 04:00 kein Sprung über die Tagesgrenze (Codex #81): „bis“ nie nach 03:59 und heute nie in der Zukunft', () => {
    const now = at(6, 3, 50); // gehört zum Tagebuch-Tag 05.12.
    expect(rangeWheelStart('to', now, '03:50', now)).toBeUndefined();
    expect(rangeWheelStart('to', now, '03:40', now)).toBe('03:50');
    // Nachtragen: „von“ 03:45 → „bis“ höchstens 03:59, nicht 04:15 (gehörte zum nächsten Tag)
    expect(rangeWheelStart('to', at(3, 3, 0), '03:45', now)).toBe('03:59');
  });
});
