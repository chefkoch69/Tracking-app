import type { ReactNode } from 'react';
import { BODY_MAPS } from '../core/fields/bodyMaps';
import type { BodyMapKind } from '../core/model/types';

/**
 * Interaktives Lokalisationsschema. Wird für die Eingabe (Regionen antippen)
 * und für Auswertungen (Häufigkeit als Einfärbung) verwendet.
 */
interface Props {
  kind: BodyMapKind;
  selected?: string[];
  /** 0..1 je Region – für Häufigkeits-Heatmaps. */
  intensity?: Record<string, number>;
  color?: string;
  onToggle?: (id: string) => void;
  size?: 'normal' | 'small';
}

type Shape = { id: string; el: (p: ShapeProps) => ReactNode; label?: [number, number] };
type ShapeProps = { fill: string; fillOpacity: number; className: string; onClick?: () => void };

const ABDOMEN_OUTLINE = 'M44,18 Q110,2 176,18 Q192,70 190,120 Q196,196 168,232 L52,232 Q24,196 30,120 Q28,70 44,18 Z';

const ABDOMEN: Shape[] = [
  { id: '2', label: [56, 84], el: (p) => <rect x={0} y={0} width={110} height={124} {...p} /> },
  { id: '3', label: [164, 84], el: (p) => <rect x={110} y={0} width={110} height={124} {...p} /> },
  { id: '4', label: [60, 192], el: (p) => <rect x={0} y={124} width={110} height={120} {...p} /> },
  { id: '5', label: [160, 192], el: (p) => <rect x={110} y={124} width={110} height={120} {...p} /> },
  { id: '1', label: [110, 54], el: (p) => <path d="M68,10 H152 V58 A42,42 0 0 1 68,58 Z" {...p} /> },
  { id: '6', label: [110, 154], el: (p) => <circle cx={110} cy={150} r={38} {...p} /> },
];

const r = (x: number, y: number, w: number, h: number, rx: number) => (p: ShapeProps) => (
  <rect x={x} y={y} width={w} height={h} rx={rx} {...p} />
);
const e = (cx: number, cy: number, rx: number, ry: number) => (p: ShapeProps) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} {...p} />
);

const BODY: Shape[] = [
  { id: 'head', el: e(100, 36, 23, 27) },
  { id: 'neck', el: r(90, 62, 20, 18, 5) },
  { id: 'arm-r', el: r(37, 98, 22, 98, 11) },
  { id: 'arm-l', el: r(141, 98, 22, 98, 11) },
  { id: 'hand-r', el: e(47, 210, 11, 15) },
  { id: 'hand-l', el: e(153, 210, 11, 15) },
  { id: 'shoulder-r', el: e(62, 92, 20, 13) },
  { id: 'shoulder-l', el: e(138, 92, 20, 13) },
  { id: 'chest', el: r(68, 82, 64, 56, 14) },
  { id: 'belly', el: r(70, 140, 60, 46, 10) },
  { id: 'pelvis', el: r(68, 188, 64, 36, 16) },
  { id: 'thigh-r', el: r(70, 226, 28, 80, 13) },
  { id: 'thigh-l', el: r(102, 226, 28, 80, 13) },
  { id: 'knee-r', el: e(84, 316, 14, 11) },
  { id: 'knee-l', el: e(116, 316, 14, 11) },
  { id: 'leg-r', el: r(73, 328, 22, 54, 10) },
  { id: 'leg-l', el: r(105, 328, 22, 54, 10) },
  { id: 'foot-r', el: e(82, 390, 15, 8) },
  { id: 'foot-l', el: e(118, 390, 15, 8) },
];

// Kopf: links von vorne, rechts von hinten.
// Vorne: links im Bild = deine rechte Seite. Hinten: links im Bild = deine linke Seite.
const HEAD_FRONT_CLIP = 'M60,12 C88,12 104,36 104,66 C104,98 86,124 60,124 C34,124 16,98 16,66 C16,36 32,12 60,12 Z';
const HEAD_BACK_CLIP = 'M180,12 C208,12 224,36 224,66 C224,98 206,124 180,124 C154,124 136,98 136,66 C136,36 152,12 180,12 Z';
const HEAD_FRONT: Shape[] = [
  { id: 'stirn-r', el: r(10, 6, 39, 34, 0), label: [40, 31] },
  { id: 'stirn-m', el: r(49, 6, 22, 34, 0), label: [60, 25] },
  { id: 'stirn-l', el: r(71, 6, 39, 34, 0), label: [80, 31] },
  { id: 'wange-r', el: r(10, 62, 50, 30, 0), label: [40, 79] },
  { id: 'wange-l', el: r(60, 62, 50, 30, 0), label: [80, 79] },
  { id: 'kiefer-r', el: r(10, 92, 50, 40, 0), label: [44, 106] },
  { id: 'kiefer-l', el: r(60, 92, 50, 40, 0), label: [76, 106] },
  { id: 'schlaefe-r', el: r(10, 40, 20, 26, 0), label: [24, 53] },
  { id: 'schlaefe-l', el: r(90, 40, 20, 26, 0), label: [96, 53] },
  { id: 'auge-r', el: r(30, 40, 22, 22, 0), label: [41, 51] },
  { id: 'nasenwurzel', el: r(52, 40, 16, 22, 0), label: [60, 51] },
  { id: 'auge-l', el: r(68, 40, 22, 22, 0), label: [79, 51] },
];
const HEAD_BACK: Shape[] = [
  { id: 'hinterkopf-ol', el: r(130, 6, 50, 64, 0), label: [160, 46] },
  { id: 'hinterkopf-or', el: r(180, 6, 50, 64, 0), label: [200, 46] },
  { id: 'hinterkopf-l', el: r(130, 70, 50, 62, 0), label: [160, 94] },
  { id: 'hinterkopf-r', el: r(180, 70, 50, 62, 0), label: [200, 94] },
];
// Von oben: Gesicht zeigt nach oben, links im Bild = deine linke Seite.
const HEAD_TOP_CLIP = 'M120,182 C152,182 178,204 178,234 C178,264 152,286 120,286 C88,286 62,264 62,234 C62,204 88,182 120,182 Z';
const HEAD_TOP: Shape[] = [
  { id: 'top-vl', el: r(60, 180, 41, 35, 0), label: [90, 206] },
  { id: 'top-vm', el: r(101, 180, 38, 35, 0), label: [120, 200] },
  { id: 'top-vr', el: r(139, 180, 41, 35, 0), label: [150, 206] },
  { id: 'top-l', el: r(60, 215, 41, 38, 0), label: [82, 234] },
  { id: 'scheitel', el: r(101, 215, 38, 38, 0), label: [120, 234] },
  { id: 'top-r', el: r(139, 215, 41, 38, 0), label: [158, 234] },
  { id: 'top-hl', el: r(60, 253, 41, 35, 0), label: [90, 264] },
  { id: 'top-hm', el: r(101, 253, 38, 35, 0), label: [120, 270] },
  { id: 'top-hr', el: r(139, 253, 41, 35, 0), label: [150, 264] },
];
const HEAD_TEXT: Record<string, string> = {
  'stirn-r': 'Stirn', 'stirn-m': 'Stirn', 'stirn-l': 'Stirn', 'schlaefe-r': 'Schl.', 'schlaefe-l': 'Schl.', 'auge-r': 'Auge', nasenwurzel: 'Nase',
  'auge-l': 'Auge', 'wange-r': 'Wange', 'wange-l': 'Wange', 'kiefer-r': 'Kiefer', 'kiefer-l': 'Kiefer', scheitel: 'Scheitel',
  'hinterkopf-ol': 'oben', 'hinterkopf-or': 'oben', 'hinterkopf-l': 'unten', 'hinterkopf-r': 'unten',
  'top-vl': 'vorne', 'top-vm': 'vorne', 'top-vr': 'vorne', 'top-l': 'seitl.', 'top-r': 'seitl.',
  'top-hl': 'hinten', 'top-hm': 'hinten', 'top-hr': 'hinten',
};

export function BodyMapSvg({ kind, selected = [], intensity, color = 'var(--primary)', onToggle, size = 'normal' }: Props) {
  const regions = BODY_MAPS[kind].regions;
  const name = (id: string) => regions.find((x) => x.id === id)?.label ?? id;
  const shapes = kind === 'abdomen' ? ABDOMEN : kind === 'head' ? [...HEAD_FRONT, ...HEAD_BACK, ...HEAD_TOP] : BODY;

  const props = (id: string): ShapeProps => {
    const on = selected.includes(id);
    const t = intensity?.[id];
    return {
      fill: on || t ? color : 'var(--surface)',
      fillOpacity: on ? 0.85 : t ? 0.15 + 0.8 * t : 1,
      className: `region ${on ? 'on' : ''} ${onToggle ? 'clickable' : ''}`,
      onClick: onToggle ? () => onToggle(id) : undefined,
    };
  };

  const body = shapes.map((s) => (
    <g key={s.id}>
      {s.el(props(s.id))}
      <title>{name(s.id)}</title>
    </g>
  ));

  return (
    <div className={`bodymap ${size}`}>
      {kind === 'abdomen' ? (
        <svg viewBox="0 0 220 244" role="group" aria-label="Lokalisationsschema Bauch">
          <defs>
            <clipPath id="abdomen-clip">
              <path d={ABDOMEN_OUTLINE} />
            </clipPath>
          </defs>
          <g clipPath="url(#abdomen-clip)">{body}</g>
          <path d={ABDOMEN_OUTLINE} fill="none" className="outline" />
          <circle cx={110} cy={166} r={2.5} className="navel" />
          {ABDOMEN.map((s) => (
            <text key={s.id} x={s.label![0]} y={s.label![1]} className={`region-num ${selected.includes(s.id) ? 'on' : ''}`} textAnchor="middle" dominantBaseline="middle" pointerEvents="none">
              {s.id}
            </text>
          ))}
        </svg>
      ) : kind === 'head' ? (
        <svg viewBox="0 0 240 300" role="group" aria-label="Kopf von vorne, von hinten und von oben">
          <defs>
            <clipPath id="head-front-clip"><path d={HEAD_FRONT_CLIP} /></clipPath>
            <clipPath id="head-back-clip"><path d={HEAD_BACK_CLIP} /></clipPath>
            <clipPath id="head-top-clip"><path d={HEAD_TOP_CLIP} /></clipPath>
          </defs>
          <g clipPath="url(#head-front-clip)">{body.slice(0, HEAD_FRONT.length)}</g>
          <g clipPath="url(#head-back-clip)">{body.slice(HEAD_FRONT.length, HEAD_FRONT.length + HEAD_BACK.length)}</g>
          <g clipPath="url(#head-top-clip)">{body.slice(HEAD_FRONT.length + HEAD_BACK.length)}</g>
          <path d={HEAD_FRONT_CLIP} fill="none" className="outline" />
          <path d={HEAD_BACK_CLIP} fill="none" className="outline" />
          <path d={HEAD_TOP_CLIP} fill="none" className="outline" />
          {/* Nase (oben = vorne) und Ohren in der Ansicht von oben */}
          <path d="M112,183 L120,172 L128,183" fill="none" className="outline" />
          <ellipse cx={60} cy={234} rx={4} ry={9} className="outline" fill="none" />
          <ellipse cx={180} cy={234} rx={4} ry={9} className="outline" fill="none" />
          <g>
            <rect x={160} y={124} width={20} height={24} rx={6} {...props('nacken-l')} />
            <title>{name('nacken-l')}</title>
          </g>
          <g>
            <rect x={180} y={124} width={20} height={24} rx={6} {...props('nacken-r')} />
            <title>{name('nacken-r')}</title>
          </g>
          {[...HEAD_FRONT, ...HEAD_BACK, ...HEAD_TOP].map((sh) => (
            <text key={`t-${sh.id}`} x={sh.label![0]} y={sh.label![1]} textAnchor="middle" dominantBaseline="middle" pointerEvents="none" className={`head-label ${selected.includes(sh.id) ? 'on' : ''}`}>
              {HEAD_TEXT[sh.id]}
            </text>
          ))}
          <text x={14} y={20} textAnchor="middle" className="map-caption">re</text>
          <text x={106} y={20} textAnchor="middle" className="map-caption">li</text>
          <text x={134} y={20} textAnchor="middle" className="map-caption">li</text>
          <text x={226} y={20} textAnchor="middle" className="map-caption">re</text>
          <text x={46} y={236} textAnchor="middle" className="map-caption">li</text>
          <text x={194} y={236} textAnchor="middle" className="map-caption">re</text>
          <ellipse cx={14} cy={70} rx={5} ry={11} className="outline" fill="none" />
          <ellipse cx={106} cy={70} rx={5} ry={11} className="outline" fill="none" />
          <text x={60} y={150} textAnchor="middle" className="map-caption">vorne</text>
          <text x={180} y={162} textAnchor="middle" className="map-caption">hinten</text>
          <text x={120} y={298} textAnchor="middle" className="map-caption">von oben</text>
          <text x={212} y={138} textAnchor="start" className="head-label">Nacken</text>
        </svg>
      ) : (
        <svg viewBox="0 0 200 404" role="group" aria-label="Lokalisationsschema Körper">
          {body}
        </svg>
      )}
      {kind === 'head' && onToggle && selected.length > 0 && (
        <small className="bodymap-chosen">Gewählt: {selected.map(name).join(', ')}</small>
      )}
      <small className="bodymap-hint muted">{kind === 'head' ? 'Antippen, wo es weh tut · „re“/„li“ = deine rechte/linke Seite' : 'Ansicht von vorne · links im Bild = deine rechte Seite'}</small>
    </div>
  );
}
