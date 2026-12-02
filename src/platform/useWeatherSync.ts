import { useEffect, useRef } from 'react';
import { useStore } from '../state/store';
import { useSyncStatus } from './cloudSync';
import { fetchWeather, weatherPastDays } from './weather';

const KEY = 'byot:weather-fetched';
const EVERY_MS = 6 * 3600 * 1000;

/** Merkt sich, wann das Wetter zuletzt geladen wurde (einzige Stelle, die den Zeitstempel schreibt). */
export function markWeatherFetched(at = Date.now()) {
  try {
    localStorage.setItem(KEY, String(at));
  } catch {
    /* egal */
  }
}

function lastWeatherFetch(): number {
  try {
    return Number(localStorage.getItem(KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/**
 * Holt das Wetter im Hintergrund (höchstens alle 6 Stunden), sobald ein Ort gewählt ist.
 * Erst, wenn der Abgleich mit dem Online-Speicher steht – und beim Übernehmen wird mit dem
 * dann aktuellen Wetter zusammengeführt, nicht mit dem Stand beim Start.
 */
export function useWeatherSync() {
  const { data, dispatch } = useStore();
  const sync = useSyncStatus();
  // Einmal bereit, bleibt bereit: jede Speicherung wechselt kurz auf „saving“.
  const readyOnce = useRef(false);
  if (sync.status === 'synced' || sync.status === 'local') readyOnce.current = true;
  const ready = readyOnce.current;
  const weatherRef = useRef(data.weather);
  weatherRef.current = data.weather;
  // nur die Koordinaten zählen – ein neues Objekt mit gleichem Ort löst keinen Abruf aus
  const lat = data.weatherLoc?.lat;
  const lon = data.weatherLoc?.lon;
  useEffect(() => {
    if (lat === undefined || lon === undefined || !ready) return;
    const have = Object.keys(weatherRef.current ?? {}).length;
    if (Date.now() - lastWeatherFetch() < EVERY_MS && have) return;
    let cancelled = false;
    fetchWeather(lat, lon, weatherPastDays(weatherRef.current))
      .then((w) => {
        if (cancelled) return;
        dispatch({ type: 'meta/patch', patch: { weather: { ...(weatherRef.current ?? {}), ...w } } });
        markWeatherFetched();
      })
      .catch(() => {
        /* offline – beim nächsten Öffnen wieder */
      });
    return () => {
      cancelled = true;
    };
  }, [lat, lon, ready, dispatch]);
}
