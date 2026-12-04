import { startTransition, useEffect, useLayoutEffect, useState } from 'react';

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
  window.location.hash = path;
}

/** Besuchte Seiten seit dem Start der App – damit „Zurück“ weiß, ob es ein Zurück gibt. */
const visited: string[] = [typeof window === 'undefined' ? '' : window.location.hash];
function track(hash: string) {
  if (visited.length > 1 && visited[visited.length - 2] === hash) visited.pop();
  else if (visited[visited.length - 1] !== hash) visited.push(hash);
}

/** Zurück zur vorherigen Seite – oder zur übergeordneten, wenn die App hier gestartet wurde. */
export function goBack(fallback: string) {
  if (visited.length > 1) window.history.back();
  else navigate(fallback);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => {
      track(window.location.hash);
      // Smooth (MEHR-2): als Übergang – die bisherige Seite bleibt stehen, bis eine nachgeladene Seite
      // bereit ist, statt ~300 ms eine leere Seite („Lädt …“) zu zeigen.
      startTransition(() => setRoute(parseRoute(window.location.hash)));
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // erst nach oben, wenn die neue Seite steht – sonst springt die alte Seite kurz nach oben
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);
  return route;
}
