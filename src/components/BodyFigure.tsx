import { Fragment } from 'react';
import type { BodyView } from '../core/body/regions';
import { regionName } from '../core/body/regions';
import { HOTSPOTS, flatFills, flatRegionOf, regionOfMuscle } from '../core/body/muscleMap';
import { MUSCLE_PATHS } from './bodymap/paths';

/**
 * K2 – flache Körperkarte wie auf einem ärztlichen Schmerzbogen: Vorder- und Rückseite nebeneinander.
 * Formen aus „body-muscles“ (Apache-2.0, siehe ./bodymap). Jede Fläche gehört zu einer stabilen Region
 * (core/body/muscleMap.ts); kleine Stellen (Handgelenk, Knöchel, Kreuzbein …) sind Tipp-Punkte.
 * Vorne: links im Bild = deine rechte Seite. Hinten: links im Bild = deine linke Seite.
 */

type Side = 'front' | 'back';

/** Flächen je Seite und Region, in der Reihenfolge der Vorlage. */
const GROUPS: Record<Side, { region: string; paths: string[] }[]> = (() => {
  const out: Record<Side, { region: string; paths: string[] }[]> = { front: [], back: [] };
  for (const [id, side, d] of MUSCLE_PATHS) {
    const region = regionOfMuscle(id);
    if (!region) continue;
    const list = out[side];
    const g = list.find((x) => x.region === region);
    if (g) g.paths.push(d);
    else list.push({ region, paths: [d] });
  }
  return out;
})();
const DECOR = MUSCLE_PATHS.filter(([id]) => regionOfMuscle(id) === null);

const BOX: Record<Side, string> = { front: '-1 -5 37 99', back: '36 -5 37 99' };

export function BodyFigure({
  view,
  sides,
  fills = {},
  selected,
  onPick,
  size = 'normal',
}: {
  /** Nur noch für die Beschriftung; die flache Karte zeigt vorne und hinten zusammen. */
  view?: BodyView;
  /** Welche Seiten gezeigt werden (Standard: beide). */
  sides?: Side[];
  /** Farbe je Region (z. B. nach Stärke) */
  fills?: Record<string, { color: string; opacity: number }>;
  selected?: string | string[];
  onPick?: (region: string) => void;
  size?: 'normal' | 'small';
}) {
  // feine Fußstellen (Zehen einzeln, Achillessehne …) erscheinen bei ihrer Grund-Region
  const sel = (Array.isArray(selected) ? selected : selected ? [selected] : []).map(flatRegionOf);
  const drawn = flatFills(fills);
  const show: Side[] = sides ?? (view === 'back' && size === 'small' ? ['back'] : view === 'front' && size === 'small' ? ['front'] : ['front', 'back']);
  const interactive = (region: string) =>
    onPick
      ? {
          role: 'button' as const,
          tabIndex: 0,
          'aria-label': regionName(region),
          'aria-pressed': sel.includes(region),
          onClick: () => onPick(region),
          onKeyDown: (event: React.KeyboardEvent<SVGElement>) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onPick(region);
            }
          },
        }
      : {};
  const look = (region: string) => {
    const f = drawn[region];
    const on = sel.includes(region);
    return {
      className: `bf-region ${on ? 'on' : ''} ${f ? 'has' : ''} ${onPick ? 'clickable' : ''}`,
      style: f ? ({ '--bf': f.color, '--bf-o': 0.55 + 0.45 * f.opacity } as React.CSSProperties) : undefined,
    };
  };

  return (
    <div className={`body-figure ${size} sides-${show.length}`} role="group" aria-label={show.length === 2 ? 'Körper von vorne und hinten' : show[0] === 'front' ? 'Körper von vorne' : 'Körper von hinten'}>
      {show.map((side) => (
        <svg key={side} className="bf-side" viewBox={BOX[side]} aria-label={side === 'front' ? 'vorne' : 'hinten'} role="img">
          <text className="bf-caption" x={side === 'front' ? 17.5 : 54.5} y={-1.5} textAnchor="middle">
            {side === 'front' ? 'Vorne' : 'Hinten'}
          </text>
          <text className="bf-lr" x={side === 'front' ? 1 : 38} y={8} textAnchor="start">
            {side === 'front' ? 'R' : 'L'}
          </text>
          <text className="bf-lr" x={side === 'front' ? 34 : 71} y={8} textAnchor="end">
            {side === 'front' ? 'L' : 'R'}
          </text>
          {DECOR.filter(([, s]) => s === side).map(([id, , d]) => (
            <path key={id} d={d} className="bf-decor" aria-hidden />
          ))}
          {GROUPS[side].map((g) => (
            <g key={g.region} {...look(g.region)} {...interactive(g.region)}>
              {g.paths.map((d, i) => (
                <path key={i} d={d} />
              ))}
              <title>{regionName(g.region)}</title>
            </g>
          ))}
          {HOTSPOTS.filter((h) => h.side === side).map((h) => (
            <Fragment key={`${h.region}-${side}`}>
              <g {...look(h.region)} {...interactive(h.region)} data-spot="">
                {/* größere, unsichtbare Trefferfläche für den Finger */}
                <circle className="bf-hit" cx={h.x} cy={h.y} r={Math.max(2.4, h.r * 1.8)} />
                <circle cx={h.x} cy={h.y} r={h.r} />
                <title>{regionName(h.region)}</title>
              </g>
            </Fragment>
          ))}
        </svg>
      ))}
    </div>
  );
}
