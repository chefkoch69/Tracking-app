import { useRef, useState } from 'react';
import { parseZeppExport } from '../../core/diary/zeppImport';
import { useStore } from '../../state/store';
import { readCsvFromZip } from '../../platform/zipRead';

/** Zepp-Export (Zip) auswählen → Schlaf, Aufwachzeit, Schritte, Ruhepuls übernehmen. */
export function ZeppImport() {
  const { dispatch } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const files = file.name.toLowerCase().endsWith('.csv') ? [{ name: file.name, text: await file.text() }] : await readCsvFromZip(file, password.trim() || undefined);
      const r = parseZeppExport(files);
      if (!r.days.length) {
        setMsg({ ok: false, text: 'In der Datei habe ich keine Schlaf- oder Schrittdaten gefunden.' });
      } else {
        dispatch({ type: 'health/upsert', days: r.days });
        const from = r.days[0].date.split('-').reverse().join('.');
        const to = r.days[r.days.length - 1].date.split('-').reverse().join('.');
        setMsg({ ok: true, text: `Übernommen: ${r.sleepNights} Nächte Schlaf und ${r.stepDays} Tage Schritte (${from} – ${to}). Du siehst sie im Verlauf und unter „Was auffällt“.` });
        setFile(null);
        setPassword('');
      }
    } catch (e) {
      const m = String((e as Error)?.message ?? e);
      setMsg({
        ok: false,
        text: /password|encrypted/i.test(m)
          ? 'Die Datei ist mit einem Passwort geschützt. Bitte das Passwort aus der Zepp-App eingeben (oder es stimmt nicht).'
          : 'Die Datei ließ sich nicht öffnen. Ist es die Zip-Datei aus dem Zepp-Export?',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card zepp-import">
      <h2>Zepp-Export übernehmen</h2>
      <p className="muted">
        Schlaf, Aufwachzeit, Schritte und Ruhepuls aller Tage auf einmal – aus der Zip-Datei, die die Zepp-App exportiert. Die Datei
        wird nur hier auf deinem Gerät geöffnet.
      </p>
      <ol className="sg-steps small">
        <li>
          Zepp-App → <b>Profil</b> → <b>Einstellungen</b> → <b>Datenschutz / Konto</b> → <b>Daten exportieren</b>. Das Passwort
          für die Datei notieren.
        </li>
        <li>Die Zip-Datei in „Dateien“ sichern, dann hier auswählen.</li>
      </ol>
      <input ref={fileRef} type="file" accept=".zip,.csv,application/zip" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <button className="btn" onClick={() => fileRef.current?.click()}>
        {file ? `📄 ${file.name}` : 'Zip-Datei auswählen'}
      </button>
      {file && (
        <>
          <label className="field" htmlFor="zepp-pw">
            <span>Passwort der Datei (falls es eines gibt)</span>
            <input id="zepp-pw" type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button className="btn primary big" disabled={busy} onClick={run}>
            {busy ? 'Wird gelesen …' : 'Übernehmen'}
          </button>
        </>
      )}
      {msg && <p className={msg.ok ? 'info' : 'error'}>{msg.text}</p>}
    </section>
  );
}
