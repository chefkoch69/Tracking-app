import { useEffect, useState } from 'react';

export type Route =
  | { name: 'dashboard'; day?: string }
  | { name: 'new' }
  | { name: 'edit'; id: string }
  | { name: 'tracker'; id: string; view?: string }
  | { name: 'entry'; id: string; entryId?: string; date?: string }
  | { name: 'data' }
  | { name: 'now'; talk?: boolean; moment?: string; at?: string }
  | { name: 'try' }
  | { name: 'body'; region?: string; feature?: string; past?: boolean }
  | { name: 'doctor' }
  | { name: 'akte'; tab?: string; mode?: string }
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
  if (parts[0] === 'data') return params.get('d') ? { name: 'dashboard', day: params.get('d')! } : { name: 'data' };
  if (parts[0] === 'now') return { name: 'now', talk: parts[1] === 'talk', moment: params.get('m') ?? undefined, at: params.get('at') ?? undefined };
  if (parts[0] === 'try') return { name: 'try' };
  if (parts[0] === 'body') return { name: 'body', region: params.get('r') ?? undefined, feature: params.get('f') ?? undefined, past: params.get('v') === 'vorgeschichte' || undefined };
  // Arztansicht (Ärzteportal, nur Demo-Daten): #/arzt/akte[/reiter]?m=seit|fach
  if (parts[0] === 'arzt' && parts[1] === 'akte') return { name: 'akte', tab: parts[2], mode: params.get('m') ?? undefined };
  if (parts[0] === 'arzt') return { name: 'doctor' };
  if (parts[0] === 'befunde') return { name: 'labs' };
  if (parts[0] === 'wirkungen') return { name: 'impacts' };
  // „Trends“ gibt es nicht mehr (Rückmeldung 01.12.): alte Links führen zum Verlauf.
  if (parts[0] === 'trends') return { name: 'data' };
  if (parts[0] === 'health') return { name: 'health', payload: params.get('data') ?? undefined };
  if (parts[0] === 'settings') return { name: 'settings', sub: parts[1] };
  // N1: „Mehr“ ist die frühere Einstellungs-Seite; Unterseiten bleiben unter /settings/… erreichbar.
  if (parts[0] === 'mehr') return parts[1] === 'befunde' ? { name: 'labs' } : { name: 'settings', sub: parts[1] };
  if (parts[0] === 't' && parts[1]) {
    if (parts[2] === 'edit') return { name: 'edit', id: parts[1] };
    if (parts[2] === 'entry') return { name: 'entry', id: parts[1], entryId: parts[3], date: params.get('d') ?? undefined };
    return { name: 'tracker', id: parts[1], view: parts[2] };
  }
  return { name: 'dashboard', day: /^\d{4}-\d{2}-\d{2}$/.test(params.get('d') ?? '') ? params.get('d')! : undefined };
}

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
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
