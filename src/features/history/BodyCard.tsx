import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BodyViewer, preloadBody3D } from '../../components/BodyViewer';
import { featureLabel } from '../../core/body/features';
import { featureColor, groupLabel, groupsWithData, kindFillsOf, regionKindDays, strengthAlpha, type KindGroup, type RegionKindRow } from '../../core/body/kindGroups';
import { observationsOf, ownTrackers, periodFrom } from '../../core/body/observations';
import { regionName, viewsOf } from '../../core/body/regions';
import type { VerlaufRange } from '../../core/analysis/verlauf';
import { useStore } from '../../state/store';

/** So viele Stellen stehen unter der Figur (je Art bei „Alle“), der Rest in der 3D-Ansicht. */
const SHOWN = 5;
const SHOWN_PER_GROUP = 3;

type Kind = 'alle' | KindGroup;

/**
 * Lädt die Figur erst, wenn die Karte in die Nähe des Bildschirms kommt – und dann in einer
 * ruhigen Pause des Browsers. So stockt das Öffnen des Verlaufs nicht (3D-Teil und Modell sind groß).
 */
function useNearViewport<T extends Element>(margin = '300px'): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    let idle: number | undefined;
    const io = new IntersectionObserver(
      (list) => {
        if (!list.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
        idle = ric ? ric(() => setNear(true), { timeout: 600 }) : window.setTimeout(() => setNear(true), 60);
      },
      { rootMargin: `${margin} 0px` },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      if (idle !== undefined) (cic ? cic(idle) : window.clearTimeout(idle));
    };
  }, [margin, near]);
  return [ref, near];
}

/**
 * D-028 Schritt 4 – „Am Körper“ im Verlauf: kleine 3D-Vorschau mit den Stellen des Zeitraums,
 * darunter die Stellen mit der Zahl der Tage. Smooth: Arten getrennt – Alle · Beschwerden · Kälte ·
 * Haut/Verletzung. Farbe = Art (Kälte türkis wie beim Eintragen), Stärke = Deckkraft. Ein Tipp
 * öffnet die 3D-Ansicht mit Stelle und Art gewählt. Nur gezählt, keine Ursachen (D-009).
 */
export function BodyCard({ end, length, range, onOpen }: { end: string; length: number; range: VerlaufRange; /** navigiert und merkt die Scrollposition des Verlaufs */ onOpen: (path: string) => void }) {
  const { data } = useStore();
  const custom = data.bodyFeatures;
  const obs = useMemo(() => observationsOf(ownTrackers(data.trackers), data.entries), [data.trackers, data.entries]);
  const from = periodFrom(end, length);
  const all = useMemo(() => regionKindDays(obs, from, end), [obs, from, end]);
  const groups = groupsWithData(all);
  const [picked, setPicked] = useState<Kind>('alle');
  // eine Art ohne Einträge im Zeitraum (nach dem Wechsel 3 Monate → 4 Wochen) fällt auf „Alle“ zurück
  const kind: Kind = picked !== 'alle' && groups.includes(picked) ? picked : 'alle';
  const rows = useMemo(() => (kind === 'alle' ? all : all.filter((r) => r.group === kind)), [all, kind]);
  const fills = useMemo(() => kindFillsOf(rows, custom), [rows, custom]);
  const features = useMemo(() => [...new Set(rows.map((r) => r.feature))], [rows]);
  // Vorne oder hinten: dort, wo die häufigste Stelle zu sehen ist
  const [side, setSide] = useState<'front' | 'back' | undefined>();
  const view = side ?? (rows[0] && !viewsOf(rows[0].region).includes('front') ? 'back' : 'front');
  const span = length === 28 ? '4 Wochen' : '3 Monaten';
  const [figRef, near] = useNearViewport<HTMLDivElement>();
  // 3D-Ansicht vorladen, sobald die Karte in der Nähe ist: „3D-Ansicht öffnen“ zeigt die Figur dann sofort
  useEffect(() => {
    if (near) preloadBody3D();
  }, [near]);
  const open = (region?: string, a: string = kind) => {
    const q = new URLSearchParams({ ...(region ? { r: region } : {}), ...(range !== '4w' ? { z: range } : {}), ...(a !== 'alle' ? { a } : {}) });
    onOpen(`/body${q.toString() ? `?${q}` : ''}`);
  };
  const sections: { group?: KindGroup; rows: RegionKindRow[]; shown: RegionKindRow[] }[] =
    kind === 'alle' && groups.length > 1
      ? groups.map((g) => {
          const list = all.filter((r) => r.group === g);
          return { group: g, rows: list, shown: list.slice(0, SHOWN_PER_GROUP) };
        })
      : [{ rows, shown: rows.slice(0, SHOWN) }];
  const hidden = sections.reduce((n, s) => n + s.rows.length - s.shown.length, 0);

  return (
    <section className="card vl-body" aria-label="Am Körper">
      <div className="section-head">
        <h2>Am Körper</h2>
        {all.length > 0 && <small className="muted">Tage je Stelle</small>}
      </div>
      {all.length === 0 ? (
        <p className="muted">Keine Stelle am Körper in den letzten {span}.</p>
      ) : (
        <>
          {groups.length > 1 && (
            <div className="seg small vl-body-kinds" role="tablist" aria-label="Art">
              {(['alle', ...groups] as Kind[]).map((g) => (
                <button key={g} type="button" role="tab" aria-selected={kind === g} aria-label={g === 'alle' ? 'Alle' : groupLabel(g)} className={kind === g ? 'active' : ''} onClick={() => setPicked(g)}>
                  {/* kurz, damit alle vier bei 375 px in eine Zeile passen; der volle Name steht im Untertitel */}
                  {g === 'alle' ? 'Alle' : g === 'haut' ? 'Haut' : groupLabel(g)}
                </button>
              ))}
            </div>
          )}
          <div className="vl-body-fig" ref={figRef}>
            {near ? <BodyViewer preview view={view} fills={fills} /> : <div className="vl-body-ph" aria-hidden />}
            <div className="seg small vl-body-side" role="tablist" aria-label="Seite">
              {(['front', 'back'] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => setSide(v)}>
                  {v === 'front' ? 'Vorne' : 'Hinten'}
                </button>
              ))}
            </div>
          </div>
          <p className="vl-body-legend" aria-label="Farben">
            {features.slice(0, 4).map((f) => (
              <span key={f}>
                <i style={{ background: featureColor(f, custom) }} aria-hidden />
                {featureLabel(f, custom)}
              </span>
            ))}
            {features.length > 4 && <span>+{features.length - 4}</span>}
            <small>kräftiger = stärker</small>
          </p>
          {sections.map((s) => (
            <div key={s.group ?? kind} className="vl-body-group">
              {s.group && <h3 className="vl-body-sub">{groupLabel(s.group)}</h3>}
              <ul className="vl-body-list" aria-label={s.group ? groupLabel(s.group) : 'Stellen'}>
                {s.shown.map((r) => (
                  <li key={`${r.region}|${r.feature}`}>
                    <button
                      type="button"
                      onClick={() => open(r.region, kind === 'alle' && groups.length > 1 ? r.group : kind)}
                      aria-label={`${regionName(r.region)} · ${featureLabel(r.feature, custom)}: an ${r.days} ${r.days === 1 ? 'Tag' : 'Tagen'}`}
                    >
                      <i style={{ background: featureColor(r.feature, custom), opacity: strengthAlpha(r.max) } as CSSProperties} aria-hidden />
                      <span className="vl-body-name">
                        {regionName(r.region)}
                        <small className="muted">
                          {featureLabel(r.feature, custom)}
                          {r.onlyDerived ? ' · aus „Heute“' : ''}
                        </small>
                      </span>
                      <b>{r.days} {r.days === 1 ? 'Tag' : 'Tage'}</b>
                      <span aria-hidden className="vl-body-chev">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {hidden > 0 && <p className="vl-note-small">und {hidden} weitere in der 3D-Ansicht</p>}
        </>
      )}
      <button type="button" className="btn primary vl-body-open" onClick={() => open()}>
        3D-Ansicht öffnen
      </button>
    </section>
  );
}
