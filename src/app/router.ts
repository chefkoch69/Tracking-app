import { startTransition, useEffect, useLayoutEffect, useState } from 'react';
import { restoreScroll } from './keepInView';

export type Route =
  | { name: 'dashboard'; day?: string }
  | { name: 'new' }
  | { name: 'edit'; id: string }
  | { name: 'tracker'; id: string; view?: string }
  | { name: 'entry'; id: string; entryId?: string; date?: string }
  | { name: 'data'; sub?: 'tage' | 'tag'; day?: string; entry?: string }
  | { name: 'now'; talk?: boolean; moment?: string; at?: string }
  | { name: 'try' }
  | { name: 'body'; region?: string; feature?: string }
  | { name: 'doctor'; sheet?: boolean }
  | { name: 'labs' }
  | { name: 'impacts' }
  | { name: 'health'; payload?: string }
  | { name: 'settings'; sub?: string };

export function parseRoute(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter(Boolean);
  if (parts[0] === 'new') return { name: 'new' };
  // E2: ein Tag aus dem Verlauf öffnet „Heute“ an diesem Tag (Mein Tag); alte Links /data?d= ebenso.
  // D-028: „Verlauf“ ist der zweite Reiter; #/verlauf ist ein lesbarer Name für #/data.
  if (parts[0] === 'data' || parts[0] === 'verlauf') {
    // D-032: 24-Stunden-Ansicht eines Tages (#/verlauf/tag?d=…&e=…) – vor der alten ?d=-Regel prüfen
    if (parts[1] === 'tag') {
      const d = params.get('d');
      const e = params.get('e');
      return { name: 'data', sub: 'tag', ...(d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? { day: d } : {}), ...(e ? { entry: e } : {}) };
    }
    return params.get('d') ? { name: 'dashboard', day: params.get('d')! } : parts[1] === 'tage' ? { name: 'data', sub: 'tage' } : { name: 'data' };
  }
  if (parts[0] === 'now') return { name: 'now', talk: parts[1] === 'talk', moment: params.get('m') ?? undefined, at: params.get('at') ?? undefined };
  if (parts[0] === 'try') return { name: 'try' };
  // D-028: 3D-Ansicht (aus Verlauf › Am Körper); alte Links (#/body?v=vorgeschichte) öffnen sie einfach.
  if (parts[0] === 'body' || parts[0] === 'koerper') return { name: 'body', region: params.get('r') ?? undefined, feature: params.get('f') ?? undefined };
  // D-028: der Arzttermin liegt unter „Mehr“ (#/mehr/arzt); alte Links #/arzt und #/doctor führen dorthin.
  if (parts[0] === 'arzt' || parts[0] === 'doctor') return doctorRoute(parts[1]);
  if (parts[0] === 'befunde') return { name: 'labs' };
  if (parts[0] === 'wirkungen') return { name: 'impacts' };
  // „Trends“ gibt es nicht mehr (Rückmeldung 01.12.): alte Links führen zum Verlauf.
  if (parts[0] === 'trends') return { name: 'data' };
  if (parts[0] === 'health') return { name: 'health', payload: params.get('data') ?? undefined };
  if (parts[0] === 'settings') return { name: 'settings', sub: parts[1] };
  // N1: „Mehr“ ist die frühere Einstellungs-Seite; Unterseiten bleiben unter /settings/… erreichbar.
  if (parts[0] === 'mehr') {
    if (parts[1] === 'befunde') return { name: 'labs' };
    if (parts[1] === 'arzt') return doctorRoute(parts[2]);
    return { name: 'settings', sub: parts[1] };
  }
  if (parts[0] === 't' && parts[1]) {
    if (parts[2] === 'edit') return { name: 'edit', id: parts[1] };
    if (parts[2] === 'entry') return { name: 'entry', id: parts[1], entryId: parts[3], date: params.get('d') ?? undefined };
    return { name: 'tracker', id: parts[1], view: parts[2] };
  }
  return { name: 'dashboard', day: /^\d{4}-\d{2}-\d{2}$/.test(params.get('d') ?? '') ? params.get('d')! : undefined };
}

/** D-032: Pfad der 24-Stunden-Ansicht eines Tages (optional mit einem Eintrag, der hervorgehoben wird). */
export const dayViewPath = (day: string, entryId?: string) => `/verlauf/tag?d=${day}${entryId ? `&e=${encodeURIComponent(entryId)}` : ''}`;

/** Arzttermin; mit „blatt“ das Blatt für den Arzt (Zeitraum, Drucken, Teilen). */
function doctorRoute(sub: string | undefined): Route {
  return sub === 'blatt' ? { name: 'doctor', sheet: true } : { name: 'doctor' };
}

/** Wo der Arzttermin liegt (D-028). */
export const DOCTOR_PATH = '/mehr/arzt';

export function navigate(path: string) {
  remember();
  window.location.hash = path;
}

/**
 * Adresse ersetzen statt eine neue Seite anzulegen (z. B. Tag wechseln): „Zurück“ führt dann weiter
 * dorthin, woher man kam, und die Liste der besuchten Seiten bleibt richtig.
 */
export function replacePath(path: string) {
  if (norm(window.location.hash) === norm(`#${path}`)) return;
  replacing = true;
  window.location.replace(`#${path}`);
}

/* ---------- Besuchte Seiten und ihre Scrollposition (AUSKLAPPEN-1) ---------- */

/** '', '#', '#/' sind dieselbe Seite (Heute). */
const norm = (hash: string) => hash.replace(/^#\/?/, '');
/** Besuchte Seiten seit dem Start der App – damit „Zurück“ weiß, ob es ein Zurück gibt. */
const visited: string[] = [typeof window === 'undefined' ? '' : norm(window.location.hash)];
/** Zuletzt gesehene Scrollposition je besuchter Seite (gleiche Reihenfolge wie `visited`). */
const positions: number[] = [0];
let replacing = false;
/** Zwischen Seitenwechsel und wiederhergestellter Position zählt Scrollen nicht für die neue Seite. */
let settling = false;
/** Ziel für die nächste Seite: gemerkte Position beim Zurückgehen, sonst oben. */
let target: { y: number; back: boolean } = { y: 0, back: false };

/**
 * HEUTE-3: zuletzt gesehene Position je Reiter-Startseite (Heute, Mehr) – auch wenn man sie über eine Unterseite
 * und einen anderen Reiter verlässt, führt ihr Reiter wieder dorthin. Verlauf merkt sich seine Stelle selbst
 * (viewMemory), ein anderer Tag (?d=) zählt nicht.
 */
const ROOTS: Record<string, string> = { '': '', settings: 'settings', mehr: 'settings' };
const rootOf = (h: string): string | undefined => (h.includes('?') ? undefined : ROOTS[h]);
const rootY: Record<string, number> = {};

function remember() {
  if (settling || typeof window === 'undefined') return;
  positions[positions.length - 1] = window.scrollY;
  const root = rootOf(visited[visited.length - 1]);
  if (root !== undefined) rootY[root] = window.scrollY;
}

function track(hash: string): 'back' | 'forward' | 'same' {
  const h = norm(hash);
  if (replacing) {
    replacing = false;
    visited[visited.length - 1] = h;
    positions[positions.length - 1] = 0;
    return 'forward';
  }
  if (visited.length > 1 && visited[visited.length - 2] === h) {
    visited.pop();
    positions.pop();
    return 'back';
  }
  if (visited[visited.length - 1] !== h) {
    visited.push(h);
    positions.push(0);
    return 'forward';
  }
  return 'same';
}

if (typeof window !== 'undefined') {
  // Die App stellt Positionen selbst wieder her – sonst rollt der Browser beim Zurück auf eine Seite,
  // die noch gar nicht steht, und die App danach wieder nach oben („man ist irgendwo“).
  try {
    window.history.scrollRestoration = 'manual';
  } catch {
    /* ältere Browser */
  }
  window.addEventListener('scroll', remember, { passive: true });
}

/** Kam man gerade per „Zurück“ auf diese Seite? Dann stellt der Router die alte Position wieder her. */
export function cameBack(): boolean {
  return target.back;
}

/** Zurück zur vorherigen Seite – oder zur übergeordneten, wenn die App hier gestartet wurde. */
export function goBack(fallback: string) {
  remember();
  if (visited.length > 1) window.history.back();
  else navigate(fallback);
}

/** Gibt es eine vorherige Seite in der App (für einen „‹ Zurück“-Knopf)? */
export function canGoBack(): boolean {
  return visited.length > 1;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => {
      const wasReplace = replacing;
      const move = track(window.location.hash);
      if (move !== 'same') {
        const root = rootOf(visited[visited.length - 1]);
        target =
          move === 'back'
            ? { y: positions[positions.length - 1] ?? 0, back: true }
            : !wasReplace && root !== undefined && rootY[root]
              ? { y: rootY[root], back: true }
              : { y: 0, back: false };
        settling = true;
      }
      // Smooth (MEHR-2): als Übergang – die bisherige Seite bleibt stehen, bis eine nachgeladene Seite
      // bereit ist, statt ~300 ms eine leere Seite („Lädt …“) zu zeigen.
      startTransition(() => setRoute(parseRoute(window.location.hash)));
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // erst wenn die neue Seite steht: vorwärts nach oben, zurück an die gemerkte Stelle
  // (sonst springt die alte Seite kurz nach oben)
  useLayoutEffect(() => {
    const { y } = target;
    if (y > 0) {
      restoreScroll(y, () => {
        settling = false;
      });
    } else {
      window.scrollTo(0, 0);
      settling = false;
    }
  }, [route]);
  return route;
}
