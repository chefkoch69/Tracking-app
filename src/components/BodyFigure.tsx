import { useId } from 'react';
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

/** Außenkontur und Orientierungslinien teilen sich die Koordinaten der Regionsflächen. */
const SIL_AXIAL = 'M100 9 C87 9 80 19 80 33 C80 45 85 53 91 57 L91 64 C86 72 69 69 57 78 C48 84 44 97 43 117 L43 151 C41 170 43 191 46 205 C41 213 41 227 45 241 Q48 250 53 246 Q59 249 60 237 L61 217 L58 204 C61 180 63 156 62 137 L64 105 C70 125 73 141 71 160 C69 174 67 189 70 204 C69 230 71 266 74 283 C72 310 75 344 78 372 C78 382 68 390 66 399 Q63 407 76 407 L86 407 Q96 407 95 399 L93 373 C95 346 97 312 97 286 C98 264 98 231 100 211 C102 231 102 264 103 286 C103 312 105 346 107 373 L105 399 Q104 407 114 407 L124 407 Q137 407 134 399 C132 390 122 382 122 372 C125 344 128 310 126 283 C129 266 131 230 130 204 C133 189 131 174 129 160 C127 141 130 125 136 105 L138 137 C137 156 139 180 142 204 L139 217 L140 237 Q141 249 147 246 Q152 250 155 241 C159 227 159 213 154 205 C157 191 159 170 157 151 L157 117 C156 97 152 84 143 78 C131 69 114 72 109 64 L109 57 C115 53 120 45 120 33 C120 19 113 9 100 9 Z';
const FRONT_LANDMARKS = 'M86 33 Q90 30 94 33 M106 33 Q110 30 114 33 M100 34 L98 42 L102 42 M96 48 Q100 50 104 48 M76 85 Q88 81 96 86 M104 86 Q112 81 124 85 M100 89 L100 121 M97 149 Q100 153 103 149 M78 174 Q90 181 100 193 Q110 181 122 174 M79 281 Q85 277 92 281 M108 281 Q115 277 121 281';
const BACK_LANDMARKS = 'M92 56 Q100 59 108 56 M100 74 C98 108 102 141 100 170 M73 87 Q78 103 92 113 M127 87 Q122 103 108 113 M76 157 Q87 154 94 160 M106 160 Q113 154 124 157 M76 187 Q90 199 99 193 M101 193 Q110 199 124 187 M79 284 Q85 288 92 284 M108 284 Q115 288 121 284';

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
const SIL_PROFILE = 'M100 10 C86 10 79 22 80 36 Q80 48 88 53 L87 65 C78 73 74 87 75 107 C76 131 79 151 75 165 C71 180 73 194 80 210 C77 239 80 264 83 286 C79 313 83 342 88 374 C86 385 79 394 81 402 Q85 407 105 406 L128 406 Q136 406 134 401 C130 394 119 391 112 381 C113 366 116 343 115 319 C114 307 117 296 118 285 C119 268 121 240 120 214 Q125 195 126 178 C130 165 124 152 123 139 C122 125 128 111 128 98 C128 81 121 73 112 68 L110 58 Q118 55 118 48 L121 43 L124 41 L120 34 C120 20 113 10 100 10 Z';
const PROFILE_LANDMARKS = 'M113 31 L118 32 M116 45 L119 45 M100 30 Q92 27 92 35 Q93 41 98 38 M85 73 C76 101 89 136 82 164 M108 80 Q121 85 123 97 M88 89 Q93 78 104 86 C109 103 105 132 105 150 C105 172 102 188 103 204 Q110 219 104 232 Q98 240 91 231 Q86 220 92 204 C89 181 88 164 89 150 Z M108 280 Q115 281 117 286 M90 379 Q102 384 111 380';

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
  longSides = false,
}: {
  view: BodyView;
  /** Farbe je Region (z. B. nach Stärke) */
  fills?: Record<string, { color: string; opacity: number }>;
  selected?: string | string[];
  onPick?: (region: string) => void;
  size?: 'normal' | 'small';
  /** Seiten ausgeschrieben („rechts“/„links“) statt „re“/„li“ – Arztansicht (D-022) */
  longSides?: boolean;
}) {
  const tone = useId();
  const sel = Array.isArray(selected) ? selected : selected ? [selected] : [];
  const side = view === 'right' || view === 'left';
  const flipSide = view === 'left' ? 'matrix(-1 0 0 1 200 0)' : undefined;
  return (
    <svg className={`body-figure ${size}`} viewBox="0 0 200 412" role="group" aria-label={VIEW_LABEL[view]}>
      <defs>
        <linearGradient id={tone} x2="100%" y2="0%">
          <stop stopColor="var(--surface-2)" />
          <stop offset="52%" stopColor="var(--surface)" />
          <stop offset="100%" stopColor="var(--surface-3)" />
        </linearGradient>
      </defs>
      <g aria-hidden="true" transform={flipSide} pointerEvents="none">
        <path d={side ? SIL_PROFILE : SIL_AXIAL} style={{ fill: `url(#${tone})`, stroke: 'var(--outline)', strokeWidth: 1.2, strokeLinejoin: 'round' }} />
        <path d={side ? PROFILE_LANDMARKS : view === 'front' ? FRONT_LANDMARKS : BACK_LANDMARKS} fill="none" stroke="var(--outline)" strokeWidth={1.05} strokeLinecap="round" />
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
          <text x={longSides ? 4 : 18} y={70} className="map-caption">{longSides ? (view === 'front' ? 'rechts' : 'links') : view === 'front' ? 're' : 'li'}</text>
          <text x={longSides ? 196 : 182} y={70} textAnchor="end" className="map-caption">{longSides ? (view === 'front' ? 'links' : 'rechts') : view === 'front' ? 'li' : 're'}</text>
        </>
      )}
    </svg>
  );
}
