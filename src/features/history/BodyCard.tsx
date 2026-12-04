import { useMemo, useState } from 'react';
import { BodyViewer } from '../../components/BodyViewer';
import { severityColor } from '../../components/fieldInputs';
import { featureLabel } from '../../core/body/features';
import { observationsOf, ownTrackers, periodFrom, regionDays } from '../../core/body/observations';
import { regionName, viewsOf } from '../../core/body/regions';
import type { VerlaufRange } from '../../core/analysis/verlauf';
import { useStore } from '../../state/store';

/** So viele Stellen stehen unter der Figur, der Rest in der 3D-Ansicht. */
const SHOWN = 5;

/**
 * D-028 Schritt 4 – „Am Körper“ im Verlauf: kleine 3D-Vorschau mit den Stellen des Zeitraums
 * (Farbe = stärkste Stufe), darunter die Stellen mit der Zahl der Tage. Ein Tipp öffnet die
 * 3D-Ansicht (Ebenen Körper/Muskeln/Knochen, Zoom, Fuß-Nahaufnahme) – mit der Stelle gewählt.
 * Nur gezählt, keine Ursachen (D-009).
 */
export function BodyCard({ end, length, range, onOpen }: { end: string; length: number; range: VerlaufRange; /** navigiert und merkt die Scrollposition des Verlaufs */ onOpen: (path: string) => void }) {
  const { data } = useStore();
  const obs = useMemo(() => observationsOf(ownTrackers(data.trackers), data.entries), [data.trackers, data.entries]);
  const list = useMemo(() => regionDays(obs, periodFrom(end, length), end), [obs, end, length]);
  const fills = useMemo(
    () => Object.fromEntries(list.map((r) => [r.region, { color: severityColor(r.max / 3), opacity: 0.35 + 0.6 * Math.min(1, r.max / 3) }])),
    [list],
  );
  // Vorne oder hinten: dort, wo die häufigste Stelle zu sehen ist
  const [side, setSide] = useState<'front' | 'back' | undefined>();
  const view = side ?? (list[0] && !viewsOf(list[0].region).includes('front') ? 'back' : 'front');
  const span = length === 28 ? '4 Wochen' : '3 Monaten';
  const open = (region?: string) => onOpen(`/body${region || range !== '4w' ? `?${new URLSearchParams({ ...(region ? { r: region } : {}), ...(range !== '4w' ? { z: range } : {}) })}` : ''}`);
  const shown = list.slice(0, SHOWN);

  return (
    <section className="card vl-body" aria-label="Am Körper">
      <div className="section-head">
        <h2>Am Körper</h2>
        {list.length > 0 && <small className="muted">Tage je Stelle</small>}
      </div>
      {list.length === 0 ? (
        <p className="muted">Keine Stelle am Körper in den letzten {span}.</p>
      ) : (
        <>
          <div className="vl-body-fig">
            <BodyViewer preview view={view} fills={fills} />
            <div className="seg small vl-body-side" role="tablist" aria-label="Seite">
              {(['front', 'back'] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => setSide(v)}>
                  {v === 'front' ? 'Vorne' : 'Hinten'}
                </button>
              ))}
            </div>
          </div>
          <ul className="vl-body-list">
            {shown.map((r) => (
              <li key={r.region}>
                <button type="button" onClick={() => open(r.region)} aria-label={`${regionName(r.region)}: an ${r.days} ${r.days === 1 ? 'Tag' : 'Tagen'}`}>
                  <i style={{ background: severityColor(r.max / 3) }} aria-hidden />
                  <span className="vl-body-name">
                    {regionName(r.region)}
                    <small className="muted">
                      {r.features.map((f) => featureLabel(f, data.bodyFeatures)).join(', ')}
                      {r.onlyDerived ? ' · aus „Heute“' : ''}
                    </small>
                  </span>
                  <b>{r.days} {r.days === 1 ? 'Tag' : 'Tage'}</b>
                  <span aria-hidden className="vl-body-chev">›</span>
                </button>
              </li>
            ))}
          </ul>
          {list.length > shown.length && <p className="vl-note-small">und {list.length - shown.length} weitere in der 3D-Ansicht</p>}
        </>
      )}
      <button type="button" className="btn primary vl-body-open" onClick={() => open()}>
        3D-Ansicht öffnen
      </button>
    </section>
  );
}
