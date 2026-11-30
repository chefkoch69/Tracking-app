import { useState } from 'react';
import { useStore } from '../../state/store';
import { fetchWeather, findPlace, locateMe } from '../../platform/weather';

/** Wetter einschalten: Ort per Handy oder per Name. Danach lädt die App das Wetter selbst. */
export function WeatherCard() {
  const { data, dispatch } = useStore();
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loc = data.weatherLoc;
  const days = Object.keys(data.weather ?? {}).length;

  const use = async (l: { lat: number; lon: number; name?: string }) => {
    setBusy(true);
    setMsg(null);
    try {
      const w = await fetchWeather(l.lat, l.lon, 92);
      dispatch({ type: 'meta/patch', patch: { weatherLoc: l, weather: { ...(data.weather ?? {}), ...w } } });
      try {
        localStorage.setItem('byot:weather-fetched', String(Date.now()));
      } catch {
        /* egal */
      }
      setMsg(`Wetter für ${Object.keys(w).length} Tage geladen.`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card weather-card">
      <h2>Wetter</h2>
      <p className="muted small">
        Luftdruck, Temperatur, Regen und Luftfeuchte – automatisch für jeden Tag. So siehst du unter „Wirkungen“, ob z. B. fallender Luftdruck mit Kopfweh zusammenhängt. Gesendet wird nur dein ungefährer Ort (auf ~10 km gerundet) an Open-Meteo, sonst nichts.
      </p>
      {loc ? (
        <p>
          <b>Ort:</b> {loc.name ?? `${loc.lat}, ${loc.lon}`} · {days} Tage gespeichert
        </p>
      ) : null}
      <div className="inline wrap">
        <button type="button" className="btn" disabled={busy} onClick={async () => {
          try {
            await use(await locateMe());
          } catch (e) {
            setMsg(`${(e as Error).message} – gib stattdessen deinen Ort ein.`);
          }
        }}>
          📍 Meinen Ort verwenden
        </button>
        {loc && (
          <button type="button" className="btn ghost" onClick={() => dispatch({ type: 'meta/patch', patch: { weatherLoc: null } })}>
            Ausschalten
          </button>
        )}
      </div>
      <form
        className="inline wrap"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setBusy(true);
          const p = await findPlace(name.trim()).catch(() => null);
          setBusy(false);
          if (!p) return setMsg('Ort nicht gefunden.');
          await use(p);
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="oder Ort eingeben, z. B. Wien" aria-label="Ort" />
        <button className="btn" disabled={busy || !name.trim()}>Suchen</button>
      </form>
      {msg && <p className="info small">{msg}</p>}
    </section>
  );
}
