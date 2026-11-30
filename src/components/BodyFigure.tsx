import type { BodyView } from '../core/body/regions';
import { regionName } from '../core/body/regions';

/**
 * Menschliche Figur von vorne, hinten, rechts und links.
 * Unten liegt eine weiche Silhouette, darüber die antippbaren Flächen (unsichtbar, bis etwas
 * eingetragen oder gewählt ist). Gelenke erscheinen als kleine Ringe – leicht zu treffen.
 * Vorne: links im Bild = deine rechte Seite. Hinten: links im Bild = deine linke Seite.
 * Rechts: du siehst deine rechte Seite, das Gesicht schaut nach rechts.
 */

type Shape = { id: string; kind: 'rect' | 'ellipse'; a: number[]; rx?: number };
const R = (id: string, x: number, y: number, w: number, h: number, rx = 6): Shape => ({ id, kind: 'rect', a: [x, y, w, h], rx });
const E = (id: string, cx: number, cy: number, rx: number, ry: number): Shape => ({ id, kind: 'ellipse', a: [cx, cy, rx, ry] });
/** Spiegelt eine Form an der Bildmitte (x = 100). */
const mirror = (s: Shape, id: string): Shape =>
  s.kind === 'rect' ? { ...s, id, a: [200 - s.a[0] - s.a[2], s.a[1], s.a[2], s.a[3]] } : { ...s, id, a: [200 - s.a[0], s.a[1], s.a[2], s.a[3]] };

const JOINTS = ['schulter', 'ellenbogen', 'handgelenk', 'knie', 'kniekehle', 'knoechel'];
const isJoint = (id: string) => JOINTS.includes(id.replace(/-(r|l|A)$/, ''));

// ---------- vorne / hinten ----------
const ARM_A: Shape[] = [
  R('oberarm-A', 44, 92, 17, 54, 8),
  R('unterarm-A', 44, 156, 16, 46, 8),
  E('hand-A', 52, 220, 9, 11),
  R('finger-A', 45, 230, 14, 15, 6),
  E('schulter-A', 64, 84, 9, 9),
  E('ellenbogen-A', 52, 151, 7, 7),
  E('handgelenk-A', 52, 205, 6, 6),
];
const FRONT_A: Shape[] = [
  R('brust-A', 72, 76, 28, 40, 10),
  R('bauchseite-A', 70, 116, 14, 56, 6),
  R('huefte-A', 70, 172, 20, 24, 8),
  R('leiste-A', 90, 172, 10, 24, 4),
  R('oberschenkel-A', 72, 196, 26, 78, 12),
  R('schienbein-A', 75, 294, 20, 76, 9),
  E('fuss-A', 82, 389, 13, 8),
  E('zehen-A', 77, 401, 11, 5),
  ...ARM_A,
  E('knie-A', 85, 284, 9, 9),
  E('knoechel-A', 85, 375, 6, 6),
];
const BACK_A: Shape[] = [
  R('ruecken-oben-A', 72, 76, 28, 34, 10),
  R('ruecken-mitte-A', 72, 110, 28, 30, 6),
  R('ruecken-unten-A', 72, 140, 28, 32, 6),
  R('gesaess-A', 72, 172, 28, 36, 13),
  R('oberschenkel-A', 72, 208, 26, 66, 12),
  R('wade-A', 75, 294, 20, 76, 9),
  E('ferse-A', 85, 390, 10, 8),
  E('fusssohle-A', 84, 403, 11, 5),
  ...ARM_A,
  E('kniekehle-A', 85, 284, 9, 9),
  E('knoechel-A', 85, 375, 6, 6),
];
const FRONT_MID: Shape[] = [E('kopf', 100, 34, 20, 24), R('hals', 91, 56, 18, 16, 6), R('oberbauch', 84, 116, 32, 28, 6), R('unterbauch', 84, 144, 32, 28, 6)];
const BACK_MID: Shape[] = [E('kopf', 100, 34, 20, 24), R('nacken', 91, 56, 18, 16, 6), R('kreuzbein', 92, 168, 16, 18, 6)];

/** Silhouette vorne/hinten (linke Bildhälfte; die rechte wird gespiegelt). */
const SIL_HALF = [
  // Rumpf mit Schulter
  'M100,66 L91,66 C82,70 62,72 54,80 C49,86 60,96 68,102 C70,130 70,160 70,172 C70,184 71,194 72,200 L100,200 Z',
  // Arm
  'M54,80 C44,84 43,96 43,112 L43,150 C43,170 44,188 45,206 C41,216 41,234 46,246 C50,251 57,250 59,244 C62,232 61,216 59,206 C60,188 61,170 61,150 L62,104 C60,94 58,86 54,80 Z',
  // Bein
  'M72,196 C70,230 71,262 73,284 C73,312 75,342 77,372 C73,384 64,396 65,404 C69,409 89,409 93,402 C95,392 95,382 94,372 C96,342 98,312 98,286 C99,252 100,224 100,200 Z',
];

// ---------- Seite (Gesicht schaut nach rechts; „S“ = gezeigte Seite) ----------
const SIDE_S: Shape[] = [
  R('ruecken-oben-S', 76, 74, 22, 32, 10),
  R('ruecken-mitte-S', 76, 106, 22, 30, 6),
  R('ruecken-unten-S', 76, 136, 22, 34, 6),
  R('brust-S', 104, 74, 22, 42, 10),
  R('bauchseite-S', 104, 116, 22, 54, 8),
  R('gesaess-S', 74, 170, 28, 36, 14),
  R('huefte-S', 102, 170, 24, 32, 10),
  R('oberschenkel-S', 80, 206, 40, 70, 14),
  R('wade-S', 82, 296, 18, 74, 9),
  R('schienbein-S', 100, 296, 16, 74, 8),
  E('ferse-S', 88, 393, 9, 8),
  E('fuss-S', 108, 395, 16, 8),
  E('zehen-S', 127, 399, 7, 5),
  R('oberarm-S', 89, 92, 15, 54, 8),
  R('unterarm-S', 90, 156, 14, 44, 8),
  E('hand-S', 97, 220, 8, 11),
  E('schulter-S', 96, 84, 9, 9),
  E('ellenbogen-S', 97, 151, 7, 7),
  E('handgelenk-S', 97, 205, 6, 6),
  E('kniekehle-S', 88, 286, 7, 8),
  E('knie-S', 112, 286, 8, 9),
  E('knoechel-S', 100, 377, 6, 6),
];
const SIDE_MID: Shape[] = [E('kopf', 100, 34, 19, 23), R('nacken', 88, 55, 11, 15, 5), R('hals', 99, 55, 12, 15, 5)];
const SIL_SIDE = [
  'M88,54 L112,54 L112,70 C122,72 128,80 128,96 L127,170 C128,186 126,200 120,208 L80,208 C72,200 72,186 74,170 L74,96 C74,80 78,72 88,70 Z',
  'M80,204 L120,204 C122,236 118,262 116,286 C118,318 116,346 112,378 C120,388 134,394 134,402 C130,407 100,407 82,404 C78,396 82,386 88,378 C84,346 80,318 82,286 C80,262 78,236 80,204 Z',
  'M88,84 C92,78 102,78 105,86 L104,150 C104,172 103,190 102,206 C106,216 106,232 101,236 C96,238 90,234 89,226 C88,214 90,208 92,204 C90,188 89,170 89,150 Z',
  // Nase/Gesicht angedeutet
  'M117,30 C121,34 121,38 118,40 Z',
];

function shapesFor(view: BodyView): Shape[] {
  if (view === 'right' || view === 'left') {
    const side = view === 'right' ? '-r' : '-l';
    const shapes = [...SIDE_S.map((s) => ({ ...s, id: s.id.replace('-S', side) })), ...SIDE_MID];
    // Gesicht nach rechts – für links spiegeln
    return view === 'right' ? shapes : shapes.map((s) => mirror(s, s.id));
  }
  // vorne: A = rechte Körperseite; hinten: A = linke Körperseite
  const [a, b] = view === 'front' ? ['-r', '-l'] : ['-l', '-r'];
  const side = view === 'front' ? FRONT_A : BACK_A;
  const mid = view === 'front' ? FRONT_MID : BACK_MID;
  const left = side.map((s) => ({ ...s, id: s.id.replace('-A', a) }));
  const right = side.map((s) => mirror(s, s.id.replace('-A', b)));
  const joints = [...left, ...right].filter((s) => isJoint(s.id));
  const flat = [...left, ...right].filter((s) => !isJoint(s.id));
  return [...mid.filter((m) => m.id !== 'kreuzbein'), ...flat, ...mid.filter((m) => m.id === 'kreuzbein'), ...joints];
}

const VIEW_LABEL: Record<BodyView, string> = { front: 'Körper von vorne', back: 'Körper von hinten', right: 'rechte Körperseite', left: 'linke Körperseite' };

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
  const side = view === 'right' || view === 'left';
  const flipSide = view === 'left' ? 'matrix(-1 0 0 1 200 0)' : undefined;
  return (
    <svg className={`body-figure ${size}`} viewBox="0 0 200 412" role="group" aria-label={VIEW_LABEL[view]}>
      <g className="bf-sil" aria-hidden>
        {side ? (
          <g transform={flipSide}>
            <ellipse cx={100} cy={34} rx={19} ry={23} />
            {SIL_SIDE.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        ) : (
          <>
            <ellipse cx={100} cy={34} rx={20} ry={24} />
            <rect x={91} y={54} width={18} height={18} rx={6} />
            {SIL_HALF.map((d, i) => (
              <g key={i}>
                <path d={d} />
                <path d={d} transform="matrix(-1 0 0 1 200 0)" />
              </g>
            ))}
          </>
        )}
      </g>
      {shapesFor(view).map((s) => {
        const f = fills[s.id];
        const on = sel.includes(s.id);
        const joint = isJoint(s.id);
        const props = {
          className: `bf-region ${on ? 'on' : ''} ${f ? 'has' : ''} ${joint ? 'joint' : ''} ${onPick ? 'clickable' : ''}`,
          fill: f ? f.color : on ? 'var(--accent)' : joint ? 'var(--surface)' : 'transparent',
          fillOpacity: f ? f.opacity : on ? 0.35 : 1,
          ...(onPick && {
            role: 'button',
            tabIndex: 0,
            'aria-label': regionName(s.id),
            'aria-pressed': on,
            onClick: () => onPick(s.id),
            onKeyDown: (event: React.KeyboardEvent<SVGElement>) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onPick(s.id);
              }
            },
          }),
        };
        return (
          <g key={s.id}>
            {s.kind === 'rect' ? <rect x={s.a[0]} y={s.a[1]} width={s.a[2]} height={s.a[3]} rx={s.rx} {...props} /> : <ellipse cx={s.a[0]} cy={s.a[1]} rx={s.a[2]} ry={s.a[3]} {...props} />}
            <title>{regionName(s.id)}</title>
          </g>
        );
      })}
      {side ? (
        <text x={view === 'right' ? 182 : 18} y={70} textAnchor={view === 'right' ? 'end' : 'start'} className="map-caption">vorne</text>
      ) : (
        <>
          <text x={18} y={70} className="map-caption">{view === 'front' ? 're' : 'li'}</text>
          <text x={182} y={70} textAnchor="end" className="map-caption">{view === 'front' ? 'li' : 're'}</text>
        </>
      )}
    </svg>
  );
}
