import { useEffect, useState } from 'react';
import { askConfirm } from '../../components/confirm';

interface Session {
  created?: string;
  seen?: string;
  device?: string;
}

/** Kurzer, verständlicher Gerätename aus dem Browser-Kennzeichen. */
function deviceName(ua = ''): string {
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows-PC';
  return 'Gerät';
}
const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: '2-digit' }) : '–');

/**
 * Angemeldete Geräte (T-003): Liste und „Auf allen Geräten abmelden“ – z. B. wenn ein Handy
 * verloren ging. Danach muss man sich überall neu anmelden, auch hier.
 */
export function SessionsCard() {
  const [list, setList] = useState<Session[] | null>(null);
  useEffect(() => {
    fetch('/api/sessions', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => setList(b?.sessions ?? null))
      .catch(() => setList(null));
  }, []);
  if (!list) return null;
  return (
    <div className="sessions-card">
      <h3>Angemeldete Geräte</h3>
      <ul className="db-status">
        {list.map((s, i) => (
          <li key={i}>
            <span>{deviceName(s.device)}</span>
            <b>seit {when(s.created)} · zuletzt {when(s.seen)}</b>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn small"
        onClick={async () => {
          if (!(await askConfirm('Auf allen Geräten abmelden? Du musst dich danach überall – auch hier – mit deinem Passwort neu anmelden. Deine Daten bleiben erhalten.', { okLabel: 'Überall abmelden' }))) return;
          await fetch('/api/sessions', { method: 'DELETE', credentials: 'same-origin' }).catch(() => undefined);
          window.location.href = '/login';
        }}
      >
        Auf allen Geräten abmelden
      </button>
    </div>
  );
}
