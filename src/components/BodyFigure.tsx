import type { BodyView } from '../core/body/regions';
import { regionName } from '../core/body/regions';

/**
 * Menschliche Figur von vorne oder hinten, aus einzelnen antippbaren Flächen.
 * Vorne: links im Bild = deine rechte Seite. Hinten: links im Bild = deine linke Seite.
 * „A“ steht für die linke Bildhälfte, „B“ für die rechte – je Ansicht auf r/l abgebildet.
 */

type Shape = { id: string; kind: 'rect' | 'ellipse'; a: number[]; rx?: number };
const R = (id: string, x: number, y: number, w: number, h: number, rx = 6): Shape => ({ id, kind: 'rect', a: [x, y, w, h], rx });
const E = (id: string, cx: number, cy: number, rx: number, ry: number): Shape => ({ id, kind: 'ellipse', a: [cx, cy, rx, ry] });
/** Spiegelt eine Form auf die rechte Bildhälfte (Mitte x = 100). */
const mirror = (s: Shape, id: string): Shape =>
  s.kind === 'rect' ? { ...s, id, a: [200 - s.a[0] - s.a[2], s.a[1], s.a[2], s.a[3]] } : { ...s, id, a: [200 - s.a[0], s.a[1], s.a[2], s.a[3]] };

// Paarige Formen für die linke Bildhälfte (A); B entsteht durch Spiegeln.
const ARM_A: Shape[] = [
  E('schulter-A', 66, 84, 16, 11),
  R('oberarm-A', 44, 92, 17, 54, 8),
  E('ellenbogen-A', 52, 150, 8.5, 7),
  R('unterarm-A', 44, 156, 16, 46, 8),
  R('handgelenk-A', 45, 202, 14, 8, 4),
  E('hand-A', 52, 220, 9, 11),
  R('finger-A', 45, 230, 14, 15, 6),
];
const FRONT_A: Shape[] = [
  ...ARM_A,
  R('brust-A', 72, 76, 28, 40, 10),
  R('bauchseite-A', 70, 116, 14, 56, 6),
  R('huefte-A', 70, 172, 20, 24, 8),
  R('leiste-A', 90, 172, 10, 24, 4),
  R('oberschenkel-A', 72, 196, 26, 78, 12),
  E('knie-A', 85, 284, 13, 11),
  R('schienbein-A', 75, 294, 20, 76, 9),
  E('knoechel-A', 85, 374, 10, 6),
  E('fuss-A', 82, 389, 14, 8),
  E('zehen-A', 78, 401, 12, 5),
];
const BACK_A: Shape[] = [
  ...ARM_A,
  R('ruecken-oben-A', 72, 76, 28, 34, 10),
  R('ruecken-mitte-A', 72, 110, 28, 30, 6),
  R('ruecken-unten-A', 72, 140, 28, 32, 6),
  R('gesaess-A', 72, 172, 28, 36, 13),
  R('oberschenkel-A', 72, 208, 26, 66, 12),
  E('kniekehle-A', 85, 284, 12, 10),
  R('wade-A', 75, 294, 20, 76, 9),
  E('knoechel-A', 85, 374, 10, 6),
  E('ferse-A', 85, 389, 11, 8),
  E('fusssohle-A', 85, 403, 12, 5),
];
const FRONT_MID: Shape[] = [E('kopf', 100, 34, 20, 24), R('hals', 91, 56, 18, 16, 6), R('oberbauch', 84, 116, 32, 28, 6), R('unterbauch', 84, 144, 32, 28, 6)];
const BACK_MID: Shape[] = [E('kopf', 100, 34, 20, 24), R('nacken', 91, 56, 18, 16, 6), R('kreuzbein', 92, 168, 16, 18, 6)];

function shapesFor(view: BodyView): Shape[] {
  // vorne: A = rechte Körperseite; hinten: A = linke Körperseite
  const [a, b] = view === 'front' ? ['-r', '-l'] : ['-l', '-r'];
  const side = view === 'front' ? FRONT_A : BACK_A;
  const mid = view === 'front' ? FRONT_MID : BACK_MID;
  const left = side.map((s) => ({ ...s, id: s.id.replace('-A', a) }));
  const right = side.map((s) => mirror(s, s.id.replace('-A', b)));
  // Kreuzbein liegt über dem Gesäß → zuletzt zeichnen
  return view === 'front' ? [...mid, ...left, ...right] : [...left, ...right, ...mid];
}

export function BodyFigure({
  view,
  fills = {},
  selected,
  onPick,
  size = 'normal',
}: {
  view: BodyView;
  /** Farbe je Region (z. B. nach Stärke) */
  fills?: Record<string, { color: string; opacity: number }>;
  selected?: string | string[];
  onPick?: (region: string) => void;
  size?: 'normal' | 'small';
}) {
  const sel = Array.isArray(selected) ? selected : selected ? [selected] : [];
  return (
    <svg className={`body-figure ${size}`} viewBox="0 0 200 412" role="group" aria-label={view === 'front' ? 'Körper von vorne' : 'Körper von hinten'}>
      {shapesFor(view).map((s) => {
        const f = fills[s.id];
        const props = {
          className: `bf-region ${sel.includes(s.id) ? 'on' : ''} ${f ? 'has' : ''} ${onPick ? 'clickable' : ''}`,
          fill: f ? f.color : 'var(--surface)',
          fillOpacity: f ? f.opacity : 1,
          onClick: onPick ? () => onPick(s.id) : undefined,
        };
        return (
          <g key={s.id}>
            {s.kind === 'rect' ? <rect x={s.a[0]} y={s.a[1]} width={s.a[2]} height={s.a[3]} rx={s.rx} {...props} /> : <ellipse cx={s.a[0]} cy={s.a[1]} rx={s.a[2]} ry={s.a[3]} {...props} />}
            <title>{regionName(s.id)}</title>
          </g>
        );
      })}
      <text x={18} y={70} className="map-caption">{view === 'front' ? 're' : 'li'}</text>
      <text x={182} y={70} textAnchor="end" className="map-caption">{view === 'front' ? 'li' : 're'}</text>
    </svg>
  );
}
