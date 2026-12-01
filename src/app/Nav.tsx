import { useEffect } from 'react';
import type { Route } from './router';

/**
 * Hauptnavigation: oben als Leiste (breite Bildschirme), unten als Tab-Leiste (Handy).
 * Vier feste Ziele. Eingetragen wird direkt auf „Heute“; Unterseiten haben oben einen Zurück-Knopf.
 */

type Tab = { key: string; href: string; label: string; icon: React.ReactNode; match: Route['name'][] };

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const TABS: Tab[] = [
  {
    key: 'dashboard',
    href: '#/',
    label: 'Heute',
    match: ['dashboard', 'now', 'entry'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
      </svg>
    ),
  },
  {
    key: 'data',
    href: '#/data',
    label: 'Verlauf',
    match: ['data'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M4 19.5h16" />
        <path d="M5.5 15.5l4-4.5 3.5 3 5.5-6.5" />
      </svg>
    ),
  },
  {
    key: 'body',
    href: '#/body',
    label: 'Körper',
    match: ['body'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="4.6" r="2.3" />
        <path d="M7 8.6h10M12 8.6v6.2M12 14.8l-3 6.4M12 14.8l3 6.4M7 8.6l-1.6 5.6M17 8.6l1.6 5.6" />
      </svg>
    ),
  },
  {
    key: 'trends',
    href: '#/trends',
    label: 'Trends',
    match: ['trends', 'impacts', 'try'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />
        <path d="M8 12.5h2l1.2-2 1.6 3.5 1.2-1.5h2" />
      </svg>
    ),
  },
  {
    key: 'labs',
    href: '#/befunde',
    label: 'Befunde',
    match: ['labs'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M9 3h6M10 3v6.2L5.2 17.6A2.3 2.3 0 0 0 7.2 21h9.6a2.3 2.3 0 0 0 2-3.4L14 9.2V3" />
        <path d="M7.4 14.5h9.2" />
      </svg>
    ),
  },
  {
    key: 'more',
    href: '#/settings',
    label: 'Mehr',
    match: ['settings', 'health', 'doctor', 'tracker', 'edit', 'new'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z" />
      </svg>
    ),
  },
];

export function TopNav({ route }: { route: Route }) {
  return (
    <nav aria-label="Hauptnavigation">
      {TABS.map((t) => (
        <a key={t.key} href={t.href} className={t.match.includes(route.name) ? 'active' : ''} aria-current={t.match.includes(route.name) ? 'page' : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}

export function TabBar({ route }: { route: Route }) {
  return (
    <nav className="tabbar no-print" aria-label="Hauptnavigation">
      {TABS.map((t) => {
        const active = t.match.includes(route.name);
        return (
          <a key={t.key} href={t.href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
            <span className="tab-icon" aria-hidden>{t.icon}</span>
            <span>{t.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

/**
 * Solange ein Textfeld den Fokus hat (Tastatur offen), wird die Tab-Leiste ausgeblendet –
 * so bleibt „Speichern“ direkt über der Tastatur erreichbar. Wieder eingeblendet wird erst
 * nach dem Tippen: Würde sich das Layout zwischen Drücken und Loslassen verschieben,
 * landete der Tipp (z. B. auf „Speichern“) neben dem Knopf.
 */
export function useTypingClass() {
  useEffect(() => {
    const isField = (el: Element | null) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
      return el.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file', 'color'].includes((el as HTMLInputElement).type);
    };
    let pointerDown = false;
    let timer = 0;
    const later = () => {
      if (pointerDown) {
        timer = window.setTimeout(later, 120);
        return;
      }
      if (!isField(document.activeElement)) document.body.classList.remove('typing');
    };
    const sync = () => {
      window.clearTimeout(timer);
      if (isField(document.activeElement)) document.body.classList.add('typing');
      else if (document.body.classList.contains('typing')) timer = window.setTimeout(later, 350);
    };
    const down = () => {
      pointerDown = true;
    };
    const up = () => {
      window.setTimeout(() => {
        pointerDown = false;
      }, 0);
    };
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', sync);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('focusin', sync);
      document.removeEventListener('focusout', sync);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
      document.body.classList.remove('typing');
    };
  }, []);
}
