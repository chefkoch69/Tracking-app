import { useMemo, useState } from 'react';
import { BodyFigure } from '../../../components/BodyFigure';
import { regionName, viewsOf, type BodyView } from '../../../core/body/regions';
import type { ClinicalItem } from '../../../core/clinical/items';
import type { ClinicalSummary } from '../../../core/clinical/summary';
import { Curve } from './Charts';
import { ItemList, Panel } from './ui';

/**
 * Körper (2D, D-023): „Jetzt“ = Stellen mit Beschwerden der letzten 30 Tage, „Vorgeschichte“ = Stellen mit
 * früheren Ereignissen, Implantaten, Dokumenten. Klick auf eine Stelle zeigt alles dieser Stelle über die Zeit.
 * Seiten stehen immer ausgeschrieben dabei; die Liste darunter macht alles ohne Figur erreichbar.
 */

export type BodyLayer = 'jetzt' | 'vorgeschichte';

const PAST_KINDS = new Set(['injury', 'surgery', 'implant', 'document', 'condition', 'exam', 'treatment', 'therapy', 'stay']);

export function BodyPanel({ s, region, onRegion, highlight, layerDefault = 'jetzt' }: { s: ClinicalSummary; region?: string; onRegion: (r: string | undefined) => void; highlight?: string[]; layerDefault?: BodyLayer }) {
  const [layer, setLayer] = useState<BodyLayer>(layerDefault);
  const [view, setView] = useState<BodyView>('front');
  const now = useMemo(() => {
    const out: Record<string, number> = {};
    for (const c of s.complaints) {
      const recent = c.series.slice(-30).filter((p) => (p.value ?? 0) > 0);
      if (recent.length) out[c.region] = Math.max(out[c.region] ?? 0, recent.length);
    }
    return out;
  }, [s]);
  const past = useMemo(() => {
    const out: Record<string, ClinicalItem[]> = {};
    for (const i of s.items) if (PAST_KINDS.has(i.kind)) for (const r of i.regions) (out[r] ??= []).push(i);
    return out;
  }, [s]);
  const marked = layer === 'jetzt' ? Object.keys(now) : Object.keys(past);
  const fills: Record<string, { color: string; opacity: number }> = {};
  for (const r of marked) fills[r] = layer === 'jetzt' ? { color: 'var(--ak-now)', opacity: Math.min(0.85, 0.35 + now[r] / 40) } : { color: 'var(--ak-past)', opacity: 0.7 };
  for (const r of highlight ?? []) if (!fills[r]) fills[r] = { color: 'var(--ak-hl)', opacity: 0.35 };
  const list = [...new Set(marked)].sort((a, b) => regionName(a).localeCompare(regionName(b), 'de'));
  const hidden = list.filter((r) => !viewsOf(r).includes(view));

  return (
    <Panel
      title="Körper"
      id="ak-body"
      actions={
        <div className="ak-seg" role="tablist" aria-label="Ebene">
          {(['jetzt', 'vorgeschichte'] as const).map((l) => (
            <button key={l} type="button" role="tab" aria-selected={layer === l} className={layer === l ? 'on' : ''} onClick={() => setLayer(l)}>
              {l === 'jetzt' ? 'Jetzt' : 'Vorgeschichte'}
            </button>
          ))}
        </div>
      }
    >
      <div className="ak-body">
        <div className="ak-figure">
          <div className="ak-seg small" role="group" aria-label="Ansicht">
            {(['front', 'back'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                {v === 'front' ? 'von vorne' : 'von hinten'}
              </button>
            ))}
          </div>
          <BodyFigure view={view} fills={fills} selected={region} onPick={(r) => onRegion(r === region ? undefined : r)} longSides />
          <p className="ak-hint">{view === 'front' ? 'Ansicht von vorne: die rechte Körperseite ist links im Bild.' : 'Ansicht von hinten: die linke Körperseite ist links im Bild.'}</p>
          {hidden.length > 0 && <p className="ak-hint">Auf der anderen Ansicht: {hidden.map(regionName).join(', ')}</p>}
        </div>
        <div className="ak-region-list">
          <h3>{layer === 'jetzt' ? 'Stellen mit Beschwerden (30 Tage)' : 'Stellen mit Vorgeschichte'}</h3>
          {list.length ? (
            <ul aria-label={layer === 'jetzt' ? 'Stellen mit Beschwerden' : 'Stellen mit Vorgeschichte'}>
              {list.map((r) => (
                <li key={r}>
                  <button type="button" className={`ak-region-btn ${region === r ? 'on' : ''}`} aria-pressed={region === r} onClick={() => onRegion(region === r ? undefined : r)}>
                    <span className="ak-dot" style={{ background: layer === 'jetzt' ? 'var(--ak-now)' : 'var(--ak-past)' }} aria-hidden="true" />
                    {regionName(r)}
                    <small>{layer === 'jetzt' ? `${now[r]} Tage` : `${past[r].length} Einträge`}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ak-empty">{layer === 'jetzt' ? 'keine Beschwerden mit Körperstelle in den letzten 30 Tagen eingetragen' : 'keine Vorgeschichte mit Körperstelle erfasst'}</p>
          )}
        </div>
      </div>
      {region && <RegionDetail s={s} region={region} onClose={() => onRegion(undefined)} />}
    </Panel>
  );
}

/** Alles zu einer Körperstelle über die Zeit: Beschwerden mit Kurve, Vorgeschichte, Implantate, Therapien, Dokumente. */
export function RegionDetail({ s, region, onClose }: { s: ClinicalSummary; region: string; onClose: () => void }) {
  const items = s.items.filter((i) => i.regions.includes(region) && i.kind !== 'complaint');
  const complaints = s.complaints.filter((c) => c.region === region);
  return (
    <section className="ak-region-detail" aria-label={`Körperstelle: ${regionName(region)}`} tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })}>
      <div className="ak-sheet-band">Demo – erfundene Daten</div>
      <div className="ak-panel-head">
        <h3>{regionName(region)}</h3>
        <button type="button" className="ak-btn small" onClick={onClose}>Schließen</button>
      </div>
      {complaints.length > 0 && (
        <div className="ak-rd-complaints">
          {complaints.map((c) => (
            <div key={c.key} className="ak-rd-complaint">
              <div>
                <b>{c.featureText}</b> · {c.days} Tage mit Angabe · {c.avgText}, höchstens {c.maxText}
                {c.onsetText ? ` · ${c.onsetText}` : ''} <span className="ak-prov patient">Patientenangabe (Tagebuch)</span>
              </div>
              <Curve points={c.series} max={c.scale === 'score' ? 10 : 3} label={`${c.featureText} ${c.regionText}, letzte ${c.series.length} Tage`} />
            </div>
          ))}
        </div>
      )}
      <ItemList items={items} empty="keine früheren Ereignisse an dieser Stelle erfasst" label={`Einträge ${regionName(region)}`} />
    </section>
  );
}
