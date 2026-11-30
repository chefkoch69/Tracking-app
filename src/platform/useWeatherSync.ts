import { useEffect } from 'react';
import { useStore } from '../state/store';
import { fetchWeather } from './weather';

const KEY = 'byot:weather-fetched';
const EVERY_MS = 6 * 3600 * 1000;

/** Holt das Wetter im Hintergrund (höchstens alle 6 Stunden), sobald ein Ort gewählt ist. */
export function useWeatherSync() {
  const { data, dispatch } = useStore();
  const loc = data.weatherLoc;
  useEffect(() => {
    if (!loc) return;
    let last = 0;
    try {
      last = Number(localStorage.getItem(KEY) ?? 0);
    } catch {
      /* egal */
    }
    if (Date.now() - last < EVERY_MS && Object.keys(data.weather ?? {}).length) return;
    let cancelled = false;
    fetchWeather(loc.lat, loc.lon, Object.keys(data.weather ?? {}).length ? 7 : 92)
      .then((w) => {
        if (cancelled) return;
        dispatch({ type: 'meta/patch', patch: { weather: { ...(data.weather ?? {}), ...w } } });
        try {
          localStorage.setItem(KEY, String(Date.now()));
        } catch {
          /* egal */
        }
      })
      .catch(() => {
        /* offline – beim nächsten Öffnen wieder */
      });
    return () => {
      cancelled = true;
    };
    // nur bei Ortswechsel neu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc?.lat, loc?.lon]);
}
