import type { WeatherDay } from '../core/model/types';
import { dayKey, parseDayKey } from '../core/model/dates';

/**
 * Wetter über Open-Meteo (kostenlos, ohne Anmeldung). Gesendet werden nur die auf
 * eine Nachkommastelle gerundeten Koordinaten (~10 km genau) – sonst nichts.
 */

export const roundCoord = (x: number) => Math.round(x * 10) / 10;

interface Hourly {
  time: string[];
  pressure_msl: (number | null)[];
  relative_humidity_2m: (number | null)[];
}
interface Daily {
  time: string[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum: (number | null)[];
}

/** Wandelt die Antwort in Tageswerte um (Druck/Feuchte als Tagesmittel, Druckänderung zum Vortag). */
export function parseWeather(json: { hourly?: Hourly; daily?: Daily }): Record<string, WeatherDay> {
  const out: Record<string, WeatherDay> = {};
  const d = json.daily;
  if (d) {
    d.time.forEach((date, i) => {
      const w: WeatherDay = { date };
      if (d.temperature_2m_max[i] != null) w.tmax = d.temperature_2m_max[i]!;
      if (d.temperature_2m_min[i] != null) w.tmin = d.temperature_2m_min[i]!;
      if (d.precipitation_sum[i] != null) w.precip = d.precipitation_sum[i]!;
      out[date] = w;
    });
  }
  const h = json.hourly;
  if (h) {
    const acc = new Map<string, { p: number[]; rh: number[] }>();
    h.time.forEach((t, i) => {
      const day = t.slice(0, 10);
      const a = acc.get(day) ?? { p: [], rh: [] };
      if (h.pressure_msl[i] != null) a.p.push(h.pressure_msl[i]!);
      if (h.relative_humidity_2m[i] != null) a.rh.push(h.relative_humidity_2m[i]!);
      acc.set(day, a);
    });
    const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    for (const [day, a] of acc) {
      const w = (out[day] ??= { date: day });
      if (a.p.length >= 12) w.pressure = Math.round(avg(a.p) * 10) / 10;
      if (a.rh.length >= 12) w.humidity = Math.round(avg(a.rh));
    }
  }
  const days = Object.keys(out).sort();
  days.forEach((k, i) => {
    const prev = out[days[i - 1]];
    if (i > 0 && prev?.pressure !== undefined && out[k].pressure !== undefined) out[k].pressureDelta = Math.round((out[k].pressure! - prev.pressure) * 10) / 10;
  });
  return out;
}

/**
 * Wie viele vergangene Tage der Hintergrund-Abruf holen soll: ohne gespeichertes Wetter 92,
 * sonst ab dem letzten gespeicherten Tag (mindestens 7, höchstens 92) – so bleiben nach einer
 * längeren Pause keine Lücken.
 */
export function weatherPastDays(weather: Record<string, WeatherDay> | undefined, now = new Date()): number {
  const days = Object.keys(weather ?? {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
  const last = days[days.length - 1];
  if (!last) return 92;
  const since = Math.round((parseDayKey(dayKey(now)).getTime() - parseDayKey(last).getTime()) / 86_400_000);
  return Math.max(7, Math.min(92, since + 1));
}

/** Lädt die letzten `pastDays` Tage und heute. */
export async function fetchWeather(lat: number, lon: number, pastDays = 92): Promise<Record<string, WeatherDay>> {
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  u.searchParams.set('latitude', String(roundCoord(lat)));
  u.searchParams.set('longitude', String(roundCoord(lon)));
  u.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_sum');
  u.searchParams.set('hourly', 'pressure_msl,relative_humidity_2m');
  u.searchParams.set('past_days', String(Math.min(92, pastDays)));
  u.searchParams.set('forecast_days', '1');
  u.searchParams.set('timezone', 'auto');
  const r = await fetch(u.toString());
  if (!r.ok) throw new Error(`Wetter nicht erreichbar (${r.status})`);
  return parseWeather(await r.json());
}

/** Ort per Name suchen (z. B. „Wien“). */
export async function findPlace(name: string): Promise<{ lat: number; lon: number; name: string } | null> {
  const u = new URL('https://geocoding-api.open-meteo.com/v1/search');
  u.searchParams.set('name', name);
  u.searchParams.set('count', '1');
  u.searchParams.set('language', 'de');
  const r = await fetch(u.toString());
  if (!r.ok) return null;
  const j = (await r.json()) as { results?: { latitude: number; longitude: number; name: string; country?: string }[] };
  const x = j.results?.[0];
  return x ? { lat: roundCoord(x.latitude), lon: roundCoord(x.longitude), name: [x.name, x.country].filter(Boolean).join(', ') } : null;
}

/** Ort über das Handy (fragt einmal um Erlaubnis), gerundet. */
export function locateMe(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Ortung nicht verfügbar'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: roundCoord(p.coords.latitude), lon: roundCoord(p.coords.longitude) }),
      () => reject(new Error('Ortung nicht erlaubt')),
      { maximumAge: 3600_000, timeout: 15_000, enableHighAccuracy: false },
    );
  });
}
