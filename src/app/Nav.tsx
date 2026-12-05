import { useEffect } from 'react';
import type { Route } from './router';

/**
 * Hauptnavigation: oben als Leiste (breite Bildschirme), unten als Tab-Leiste (Handy).
 * D-028: drei feste Ziele – Heute · Verlauf · Mehr. Der Arzttermin liegt unter „Mehr“, der Körper
 * (3D-Ansicht) im Verlauf.
 * Eingetragen wird direkt auf „Heute“; Unterseiten haben oben einen Zurück-Knopf.
 */

type Tab = { key: string; href: string; label: string; icon: React.ReactNode; match: Route['name'][] };

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const TABS: Tab[] = [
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
    // die 3D-Ansicht (#/body) gehört zum Verlauf
    match: ['data', 'body'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M4 19.5h16" />
        <path d="M5.5 15.5l4-4.5 3.5 3 5.5-6.5" />
      </svg>
    ),
  },
  {
    key: 'more',
    href: '#/mehr',
    label: 'Mehr',
    match: ['settings', 'health', 'labs', 'tracker', 'edit', 'new', 'try', 'doctor'],
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="5.5" cy="12" r="1.6" />
        <circle cx="12" cy="12" r="1.6" />
        <circle cx="18.5" cy="12" r="1.6" />
      </svg>
    ),
  },
];

/**
 * Smooth: „Wirkungen“ erreicht man aus dem Verlauf und aus „Ausprobieren“ (unter Mehr). Die Leiste
 * bleibt beim Reiter, von dem man kam – direkt geöffnet gilt „Mehr“ (dort steht Wirkungen in der Liste).
 */
const SHARED: Partial<Record<Route['name'], string>> = { impacts: 'more' };
let lastTab: string | undefined;

function activeTab(route: Route): string | undefined {
  const own = TABS.find((t) => t.match.includes(route.name))?.key;
  if (own) {
    lastTab = own;
    return own;
  }
  const fallback = SHARED[route.name];
  if (!fallback) return undefined;
  return lastTab === 'data' || lastTab === 'more' ? lastTab : fallback;
}

export function TopNav({ route }: { route: Route }) {
  const current = activeTab(route);
  return (
    <nav aria-label="Hauptnavigation">
      {TABS.map((t) => (
        <a key={t.key} href={t.href} className={current === t.key ? 'active' : ''} aria-current={current === t.key ? 'page' : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}

export function TabBar({ route }: { route: Route }) {
  const current = activeTab(route);
  return (
    <nav className="tabbar no-print" aria-label="Hauptnavigation">
      {TABS.map((t) => {
        const active = current === t.key;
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
 * so bleibt „Speichern“ direkt über der Tastatur erreichbar. Ausgeblendet wird erst nach dem Klick
 * des Tipps, wieder eingeblendet erst nach dem Tippen: Würde sich das Layout zwischen Drücken und
 * Klick verschieben, landete der Tipp (z. B. auf „Speichern“ oder „um“) neben dem Feld.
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
    // Eingeblendet erst nach dem Klick: Ein Finger-Tipp setzt den Fokus, bevor der Browser den Klick zustellt –
    // verschöbe die Klasse das Layout schon dazwischen, träfe der Klick ein anderes Element (Review D-039:
    // Tipp auf „um“ in der Speichern-Leiste). Ein Takt später reicht, die Tastatur braucht ohnehin länger.
    const add = () => {
      if (isField(document.activeElement)) document.body.classList.add('typing');
    };
    const sync = () => {
      window.clearTimeout(timer);
      if (isField(document.activeElement)) timer = window.setTimeout(add, 0);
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
