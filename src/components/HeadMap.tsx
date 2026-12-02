import { useRef, useState } from 'react';
import { BODY_MAPS } from '../core/fields/bodyMaps';

/**
 * Drehbarer Kopf: fünf gezeichnete Ansichten (vorne, rechts, hinten, links, oben), durch die man
 * tippt oder wischt. Jede Fläche ist eine Region; dieselbe Region kann in mehreren Ansichten
 * vorkommen (z. B. „Schläfe rechts“ vorne und rechts) und ist dann überall markiert.
 */

type View = 'vorne' | 'rechts' | 'hinten' | 'links' | 'oben';
// Hinten zuerst (dort sitzen die Beschwerden am häufigsten), dann einmal rundherum und von oben.
const VIEWS: { key: View; label: string }[] = [
  { key: 'hinten', label: 'Hinten' },
  { key: 'rechts', label: 'Rechts' },
  { key: 'vorne', label: 'Vorne' },
  { key: 'links', label: 'Links' },
  { key: 'oben', label: 'Oben' },
];
const VIEW_KEY = 'byot:head-view';
function startView(): View {
  try {
    const v = localStorage.getItem(VIEW_KEY) as View | null;
    if (v && VIEWS.some((x) => x.key === v)) return v;
  } catch {
    /* kein Speicher – egal */
  }
  return 'hinten';
}

/** Fläche: Rechteck (wird an der Kopfform abgeschnitten) mit kurzer Beschriftung; „\n“ teilt sie in zwei Zeilen. */
interface Area {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  t: string;
  lx?: number;
  ly?: number;
}

// Kopfform von vorne/hinten (200 × 230)
const HEAD = 'M100,12 C148,12 170,48 170,98 C170,134 162,160 148,182 C134,204 118,214 100,214 C82,214 66,204 52,182 C38,160 30,134 30,98 C30,48 52,12 100,12 Z';
// Profil, Gesicht nach rechts (Ansicht der rechten Kopfseite)
const PROFILE =
  'M92,14 C138,10 168,36 174,76 L176,90 C178,98 186,106 188,114 C189,118 184,120 180,120 L180,130 C182,136 178,140 176,142 L176,156 C174,172 160,182 144,184 L134,186 C128,196 128,210 130,224 L76,224 C78,206 72,192 62,182 C40,162 26,136 26,102 C26,50 52,18 92,14 Z';
// Von oben: Oval, Nase zeigt nach oben
const TOP = 'M100,30 C140,30 170,64 170,118 C170,170 140,206 100,206 C60,206 30,170 30,118 C30,64 60,30 100,30 Z';

const FRONT: Area[] = [
  { id: 'top-vr', x: 26, y: 8, w: 50, h: 36, t: 'oben', lx: 64, ly: 34 },
  { id: 'top-vm', x: 76, y: 8, w: 48, h: 36, t: 'oben', ly: 34 },
  { id: 'top-vl', x: 124, y: 8, w: 50, h: 36, t: 'oben', lx: 136, ly: 34 },
  { id: 'stirn-r', x: 26, y: 44, w: 50, h: 34, t: 'Stirn' },
  { id: 'stirn-m', x: 76, y: 44, w: 48, h: 34, t: 'Stirn' },
  { id: 'stirn-l', x: 124, y: 44, w: 50, h: 34, t: 'Stirn' },
  { id: 'schlaefe-r', x: 26, y: 78, w: 26, h: 34, t: 'Schl.', lx: 42, ly: 92 },
  { id: 'auge-r', x: 52, y: 78, w: 34, h: 34, t: 'Auge', ly: 106 },
  { id: 'nasenwurzel', x: 86, y: 78, w: 28, h: 34, t: 'Nase', ly: 84 },
  { id: 'auge-l', x: 114, y: 78, w: 34, h: 34, t: 'Auge', ly: 106 },
  { id: 'schlaefe-l', x: 148, y: 78, w: 26, h: 34, t: 'Schl.', lx: 158, ly: 92 },
  { id: 'wange-r', x: 26, y: 112, w: 74, h: 44, t: 'Wange', lx: 58, ly: 134 },
  { id: 'wange-l', x: 100, y: 112, w: 74, h: 44, t: 'Wange', lx: 142, ly: 134 },
  { id: 'kiefer-r', x: 26, y: 156, w: 74, h: 62, t: 'Kiefer', lx: 78, ly: 186 },
  { id: 'kiefer-l', x: 100, y: 156, w: 74, h: 62, t: 'Kiefer', lx: 122, ly: 186 },
];
const BACK: Area[] = [
  { id: 'top-hl', x: 26, y: 8, w: 50, h: 40, t: 'oben', lx: 64, ly: 36 },
  { id: 'top-hm', x: 76, y: 8, w: 48, h: 40, t: 'oben', ly: 36 },
  { id: 'top-hr', x: 124, y: 8, w: 50, h: 40, t: 'oben', lx: 136, ly: 36 },
  { id: 'hinterkopf-ol', x: 26, y: 48, w: 74, h: 62, t: 'Hinterkopf\noben', lx: 66 },
  { id: 'hinterkopf-or', x: 100, y: 48, w: 74, h: 62, t: 'Hinterkopf\noben', lx: 134 },
  { id: 'hinterkopf-l', x: 26, y: 110, w: 74, h: 106, t: 'Hinterkopf\nunten', lx: 68, ly: 150 },
  { id: 'hinterkopf-r', x: 100, y: 110, w: 74, h: 106, t: 'Hinterkopf\nunten', lx: 132, ly: 150 },
];
// Rechte Seite (Gesicht rechts im Bild). Die linke Seite ist das Spiegelbild.
const SIDE_R: Area[] = [
  { id: 'top-hr', x: 22, y: 6, w: 54, h: 42, t: 'oben\nhinten', lx: 63, ly: 40 },
  { id: 'top-r', x: 76, y: 6, w: 50, h: 42, t: 'oben', ly: 38 },
  { id: 'top-vr', x: 126, y: 6, w: 64, h: 42, t: 'oben\nvorne', lx: 140, ly: 38 },
  { id: 'hinterkopf-or', x: 22, y: 48, w: 54, h: 52, t: 'Hinterkopf', lx: 53 },
  { id: 'schlaefe-r', x: 76, y: 48, w: 58, h: 66, t: 'Schläfe', lx: 108, ly: 74 },
  { id: 'stirn-r', x: 134, y: 48, w: 56, h: 38, t: 'Stirn', lx: 156 },
  { id: 'hinterkopf-r', x: 22, y: 100, w: 54, h: 48, t: 'Hinterkopf', lx: 51 },
  { id: 'ohr-r', x: 76, y: 100, w: 40, h: 48, t: 'Ohr', lx: 96, ly: 144 },
  { id: 'auge-r', x: 134, y: 86, w: 56, h: 28, t: 'Auge', lx: 158, ly: 109 },
  { id: 'wange-r', x: 116, y: 114, w: 74, h: 34, t: 'Wange', lx: 150 },
  { id: 'nacken-r', x: 22, y: 148, w: 116, h: 80, t: 'Nacken', lx: 100, ly: 206 },
  { id: 'kiefer-r', x: 96, y: 148, w: 94, h: 44, t: 'Kiefer', lx: 148, ly: 170 },
];
const SIDE_L: Area[] = SIDE_R.map((a) => ({ ...a, id: a.id.replace(/-r$/, '-l').replace(/^top-(h|v)r$/, 'top-$1l').replace(/^top-r$/, 'top-l').replace(/^hinterkopf-or$/, 'hinterkopf-ol') }));
const TOP_AREAS: Area[] = [
  { id: 'top-vl', x: 26, y: 26, w: 51, h: 58, t: 'vorne', lx: 62, ly: 64 },
  { id: 'top-vm', x: 77, y: 26, w: 46, h: 58, t: 'vorne', ly: 64 },
  { id: 'top-vr', x: 123, y: 26, w: 51, h: 58, t: 'vorne', lx: 138, ly: 64 },
  { id: 'top-l', x: 26, y: 84, w: 51, h: 66, t: 'seitlich' },
  { id: 'scheitel', x: 77, y: 84, w: 46, h: 66, t: 'Scheitel' },
  { id: 'top-r', x: 123, y: 84, w: 51, h: 66, t: 'seitlich' },
  { id: 'top-hl', x: 26, y: 150, w: 51, h: 60, t: 'hinten', lx: 62, ly: 170 },
  { id: 'top-hm', x: 77, y: 150, w: 46, h: 60, t: 'hinten', ly: 170 },
  { id: 'top-hr', x: 123, y: 150, w: 51, h: 60, t: 'hinten', lx: 138, ly: 170 },
];

export function HeadMap({
  selected = [],
  intensity,
  color = 'var(--primary)',
  onToggle,
}: {
  selected?: string[];
  intensity?: Record<string, number>;
  color?: string;
  onToggle?: (id: string) => void;
}) {
  const [view, setViewState] = useState<View>(startView);
  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* egal */
    }
  };
  const touch = useRef<number | null>(null);
  const name = (id: string) => BODY_MAPS.head.regions.find((r) => r.id === id)?.label ?? id;
  const idx = VIEWS.findIndex((v) => v.key === view);
  const turn = (d: number) => setView(VIEWS[(idx + d + VIEWS.length) % VIEWS.length].key);

  const fillOf = (id: string) => {
    const on = selected.includes(id);
    const t = intensity?.[id];
    return { fill: on || t ? color : 'var(--surface)', fillOpacity: on ? 0.85 : t ? 0.15 + 0.8 * t : 1 };
  };
  const area = (a: Area, mirror = false) => (
    <g key={a.id + a.x}>
      <rect
        x={mirror ? 200 - a.x - a.w : a.x}
        y={a.y}
        width={a.w}
        height={a.h}
        {...fillOf(a.id)}
        className={`region ${selected.includes(a.id) ? 'on' : ''} ${onToggle ? 'clickable' : ''}`}
        onClick={onToggle ? () => onToggle(a.id) : undefined}
      />
      <title>{name(a.id)}</title>
    </g>
  );
  const label = (a: Area, mirror = false) => {
    const cx = a.lx ?? a.x + a.w / 2;
    return (
      <text
        key={`t-${a.id}-${a.x}`}
        x={mirror ? 200 - cx : cx}
        y={a.ly ?? a.y + a.h / 2}
        textAnchor="middle"
        dominantBaseline="middle"
        pointerEvents="none"
        className={`head-label ${selected.includes(a.id) ? 'on' : ''}`}
      >
        {a.t.includes('\n')
          ? a.t.split('\n').map((line, i, all) => (
              <tspan key={line} x={mirror ? 200 - cx : cx} dy={i === 0 ? `${-(all.length - 1) * 0.55}em` : '1.1em'}>
                {line}
              </tspan>
            ))
          : a.t}
      </text>
    );
  };
  const ear = (id: string, cx: number) => (
    <g key={`ear-${id}`}>
      <ellipse cx={cx} cy={112} rx={9} ry={19} {...fillOf(id)} className={`region ${selected.includes(id) ? 'on' : ''} ${onToggle ? 'clickable' : ''}`} onClick={onToggle ? () => onToggle(id) : undefined} />
      <title>{name(id)}</title>
    </g>
  );
  const inView = (list: Area[]) => list.some((a) => selected.includes(a.id));
  const viewHas: Record<View, boolean> = {
    vorne: inView(FRONT) || ['ohr-r', 'ohr-l'].some((x) => selected.includes(x)),
    rechts: inView(SIDE_R),
    hinten: inView(BACK) || ['nacken-l', 'nacken-r'].some((x) => selected.includes(x)),
    links: inView(SIDE_L),
    oben: inView(TOP_AREAS),
  };

  let drawing: React.ReactNode;
  if (view === 'vorne') {
    drawing = (
      <>
        <defs>
          <clipPath id="hm-front"><path d={HEAD} /></clipPath>
        </defs>
        {ear('ohr-r', 30)}
        {ear('ohr-l', 170)}
        <g clipPath="url(#hm-front)">{FRONT.map((a) => area(a))}</g>
        <path d={HEAD} className="outline" fill="none" />
        {/* Gesicht zur Orientierung */}
        <g className="face-lines" pointerEvents="none">
          <path d="M58,88 Q69,82 80,88" />
          <path d="M120,88 Q131,82 142,88" />
          <ellipse cx={69} cy={98} rx={8} ry={4} />
          <ellipse cx={131} cy={98} rx={8} ry={4} />
          <path d="M100,96 L95,138 Q100,142 105,138" />
          <path d="M86,168 Q100,176 114,168" />
        </g>
        {FRONT.map((a) => label(a))}
        <text x={14} y={20} className="map-caption">re</text>
        <text x={186} y={20} textAnchor="end" className="map-caption">li</text>
      </>
    );
  } else if (view === 'hinten') {
    drawing = (
      <>
        <defs>
          <clipPath id="hm-back"><path d={HEAD} /></clipPath>
        </defs>
        {ear('ohr-l', 30)}
        {ear('ohr-r', 170)}
        <g clipPath="url(#hm-back)">{BACK.map((a) => area(a))}</g>
        <path d={HEAD} className="outline" fill="none" />
        {/* Nacken */}
        {area({ id: 'nacken-l', x: 72, y: 200, w: 28, h: 28, t: 'Nacken' })}
        {area({ id: 'nacken-r', x: 100, y: 200, w: 28, h: 28, t: 'Nacken' })}
        <g className="face-lines" pointerEvents="none">
          <path d="M100,30 L100,200" strokeDasharray="2 4" />
        </g>
        {BACK.map((a) => label(a))}
        <text x={100} y={222} textAnchor="middle" pointerEvents="none" className="head-label">Nacken</text>
        <text x={14} y={20} className="map-caption">li</text>
        <text x={186} y={20} textAnchor="end" className="map-caption">re</text>
      </>
    );
  } else if (view === 'rechts' || view === 'links') {
    const mirror = view === 'links';
    const list = mirror ? SIDE_L : SIDE_R;
    drawing = (
      <>
        <defs>
          <clipPath id="hm-side"><path d={PROFILE} transform={mirror ? 'translate(200,0) scale(-1,1)' : undefined} /></clipPath>
        </defs>
        <g clipPath="url(#hm-side)">{list.map((a) => area(a, mirror))}</g>
        <g transform={mirror ? 'translate(200,0) scale(-1,1)' : undefined} pointerEvents="none">
          <path d={PROFILE} className="outline" fill="none" />
          <g className="face-lines">
            <path d="M92,104 C84,108 84,134 92,138 C100,140 106,132 104,120 C102,108 98,102 92,104 Z" />
            <path d="M150,92 Q160,88 170,92" />
            <ellipse cx={162} cy={100} rx={6} ry={3} />
          </g>
        </g>
        {list.map((a) => label(a, mirror))}
        <text x={mirror ? 14 : 186} y={20} textAnchor={mirror ? 'start' : 'end'} className="map-caption">vorne</text>
      </>
    );
  } else {
    drawing = (
      <>
        <defs>
          <clipPath id="hm-top"><path d={TOP} /></clipPath>
        </defs>
        <g clipPath="url(#hm-top)">{TOP_AREAS.map((a) => area(a))}</g>
        <path d={TOP} className="outline" fill="none" />
        <path d="M90,32 L100,18 L110,32" className="outline" fill="none" />
        <ellipse cx={29} cy={118} rx={5} ry={13} className="outline" fill="none" />
        <ellipse cx={171} cy={118} rx={5} ry={13} className="outline" fill="none" />
        {TOP_AREAS.map((a) => label(a))}
        <text x={100} y={12} textAnchor="middle" className="map-caption">vorne (Nase)</text>
        <text x={10} y={122} className="map-caption">li</text>
        <text x={190} y={122} textAnchor="end" className="map-caption">re</text>
      </>
    );
  }

  return (
    <div className="headmap">
      <div className="hm-views" role="tablist" aria-label="Kopf drehen">
        {VIEWS.map((v) => (
          <button key={v.key} type="button" role="tab" aria-selected={view === v.key} className={`hm-view ${view === v.key ? 'on' : ''}`} onClick={() => setView(v.key)}>
            {v.label}
            {viewHas[v.key] && <i className="hm-dot" aria-hidden />}
          </button>
        ))}
      </div>
      <div className="hm-stage">
        <button type="button" className="hm-turn" aria-label="Kopf nach links drehen" onClick={() => turn(-1)}>‹</button>
        <svg
          viewBox="0 0 200 230"
          role="group"
          aria-label={`Kopf ${view}`}
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touch.current === null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            touch.current = null;
            if (Math.abs(dx) > 40) turn(dx < 0 ? 1 : -1);
          }}
        >
          {drawing}
        </svg>
        <button type="button" className="hm-turn" aria-label="Kopf nach rechts drehen" onClick={() => turn(1)}>›</button>
      </div>
    </div>
  );
}
