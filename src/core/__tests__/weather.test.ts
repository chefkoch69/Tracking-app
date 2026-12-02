import { describe, expect, it } from 'vitest';
import { parseWeather, roundCoord, weatherPastDays } from '../../platform/weather';

describe('Wetter', () => {
  it('Tageswerte + Luftdruck-Änderung', () => {
    const hours = (day: string) => Array.from({ length: 24 }, (_, h) => `${day}T${String(h).padStart(2, '0')}:00`);
    const w = parseWeather({
      daily: { time: ['2026-11-01', '2026-11-02'], temperature_2m_max: [8, 2], temperature_2m_min: [1, -3], precipitation_sum: [0, 5.2] },
      hourly: {
        time: [...hours('2026-11-01'), ...hours('2026-11-02')],
        pressure_msl: [...Array(24).fill(1020), ...Array(24).fill(1012)],
        relative_humidity_2m: [...Array(24).fill(70), ...Array(24).fill(90)],
      },
    });
    expect(w['2026-11-02']).toMatchObject({ tmax: 2, tmin: -3, precip: 5.2, pressure: 1012, pressureDelta: -8, humidity: 90 });
    expect(w['2026-11-01'].pressureDelta).toBeUndefined();
  });
  it('Ort wird gerundet', () => {
    expect(roundCoord(48.20849)).toBe(48.2);
  });
  it('Hintergrund-Abruf füllt Lücken nach einer Pause (7 bis 92 Tage)', () => {
    const now = new Date(2026, 10, 20, 10, 0);
    expect(weatherPastDays(undefined, now)).toBe(92);
    expect(weatherPastDays({}, now)).toBe(92);
    expect(weatherPastDays({ '2026-11-19': { date: '2026-11-19' } }, now)).toBe(7);
    expect(weatherPastDays({ '2026-11-01': { date: '2026-11-01' }, '2026-11-06': { date: '2026-11-06' } }, now)).toBe(15);
    expect(weatherPastDays({ '2025-01-01': { date: '2025-01-01' } }, now)).toBe(92);
  });
});
