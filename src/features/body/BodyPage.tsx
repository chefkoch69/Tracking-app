import { useEffect, useMemo, useState } from 'react';
import { BodyFigure } from '../../components/BodyFigure';
import { Doodle } from '../../components/Doodle';
import { allFeatures, featureLabel, levelName } from '../../core/body/features';
import { observationsOf, regionStats } from '../../core/body/observations';
import { mirrorRegion, regionById, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { BodyFlow } from './BodyFlow';
import { addDays, formatClock, startOfDay } from '../../core/model/dates';
import { useStore } from '../../state/store';
import { navigate } from '../../app/router';
import { severityColor } from '../../components/fieldInputs';

const RANGES = [
  { key: 'heute', label: 'Heute', days: 0 },
  { key: '7', label: '7 Tage', days: 7 },
  { key: '30', label: '30 Tage', days: 30 },
  { key: '180', label: '6 Monate', days: 180 },
  { key: 'alle', label: 'Alles', days: -1 },
];

/**
 * Körperkarte: Figur von vorne/hinten. Farbige Stellen = dort wurde im gewählten Zeitraum etwas
 * dokumentiert (Farbe = stärkste Stufe). Antippen öffnet die Stelle: neu eintragen, Favoriten,
 * Verlauf. Enthält auch, was im Tagebuch steht (kalte Zehen, Kopf, Bauch).
 */
export function BodyPage({ region: initialRegion, feature: initialFeature }: { region?: string; feature?: string }) {
  const { data } = useStore();
  const [view, setView] = useState<BodyView>(() => (initialRegion ? viewsOf(initialRegion)[0] : 'front'));
  const [filter, setFilter] = useState<string | undefined>();
  const [range, setRange] = useState('30');
  const [region, setRegion] = useState<string | undefined>(initialRegion && !initialFeature ? initialRegion : undefined);
  const [flow, setFlow] = useState<{ regions: string[]; feature?: string } | null>(initialRegion && initialFeature ? { regions: [initialRegion], feature: initialFeature } : null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const features = allFeatures(data.bodyFeatures);
  const obs = useMemo(() => observationsOf(data.trackers, data.entries), [data.trackers, data.entries]);
  const r = RANGES.find((x) => x.key === range)!;
  const since = r.days < 0 ? undefined : addDays(startOfDay(new Date()), -r.days);
  // Zeitraffer: Woche für Woche über die letzten 12 Wochen
  const [play, setPlay] = useState<number | null>(null);
  const WEEKS = 12;
  const weekStart = (i: number) => addDays(startOfDay(new Date()), -7 * (WEEKS - i));
  useEffect(() => {
    if (play === null) return;
    const t = window.setTimeout(() => setPlay((p) => (p === null || p >= WEEKS - 1 ? null : p + 1)), 1100);
    return () => window.clearTimeout(t);
  }, [play]);
  const stats = play !== null ? regionStats(obs, { feature: filter, since: weekStart(play), until: addDays(weekStart(play), 7) }) : regionStats(obs, { feature: filter, since });
  const fills = Object.fromEntries(
    Object.entries(stats).map(([id, s]) => [id, { color: filter ? features.find((f) => f.id === filter)?.color ?? severityColor(s.max / 3) : severityColor(s.max / 3), opacity: 0.35 + 0.6 * Math.min(1, s.max / 3) }]),
  );
  const top = Object.entries(stats).sort((a, b) => b[1].count - a[1].count).slice(0, 8);
  const favs = data.bodyFavorites ?? [];

  return (
    <div className="page body-page">
      <header className="page-head">
        <h1>Körper</h1>
      </header>

      {flow ? (
        <BodyFlow
          regions={flow.regions}
          feature={flow.feature}
          onClose={() => setFlow(null)}
          onSaved={(e) => {
            setSavedAt(formatClock(new Date(e.timestamp)));
            const r0 = e.body?.[0]?.region;
            setRegion(r0);
            if (r0) setView(viewsOf(r0)[0]);
          }}
        />
      ) : (
        <button type="button" className="btn primary big body-add" onClick={() => setFlow({ regions: region ? [region] : [] })}>
          ＋ Beschwerde eintragen
        </button>
      )}
      {savedAt && !flow && (
        <p className="info small">
          <Doodle name="check" size={18} /> Gespeichert um {savedAt}.
        </p>
      )}

      {favs.length > 0 && (
        <section className="body-favs" aria-label="Favoriten">
          {favs.map((f) => (
            <button
              key={`${f.region}|${f.feature}`}
              type="button"
              className="cp-chip fav"
              onClick={() => {
                setFlow({ regions: [f.region], feature: f.feature });
                setView(viewsOf(f.region).includes(view) ? view : viewsOf(f.region)[0]);
              }}
            >
              ★ {regionName(f.region)} · {featureLabel(f.feature, data.bodyFeatures)}
            </button>
          ))}
        </section>
      )}

      {!flow && (
      <section className="card body-card">
        <div className="body-controls">
          <div className="seg small" role="tablist" aria-label="Ansicht">
            <button role="tab" aria-selected={view === 'front'} className={view === 'front' ? 'active' : ''} onClick={() => setView('front')}>Vorne</button>
            <button role="tab" aria-selected={view === 'back'} className={view === 'back' ? 'active' : ''} onClick={() => setView('back')}>Hinten</button>
            <button role="tab" aria-selected={view === 'right'} className={view === 'right' ? 'active' : ''} onClick={() => setView('right')}>Re</button>
            <button role="tab" aria-selected={view === 'left'} className={view === 'left' ? 'active' : ''} onClick={() => setView('left')}>Li</button>
          </div>
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Zeitraum">
            {RANGES.map((x) => (
              <option key={x.key} value={x.key}>{x.label}</option>
            ))}
          </select>
        </div>
        <div className="body-filters" role="group" aria-label="Was anzeigen?">
          <button type="button" className={`chip small ${!filter ? 'active' : ''}`} onClick={() => setFilter(undefined)}>Alles</button>
          {features.map((f) => (
            <button key={f.id} type="button" className={`chip small ${filter === f.id ? 'active' : ''}`} onClick={() => setFilter(filter === f.id ? undefined : f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <BodyFigure view={view} fills={fills} selected={region} onPick={setRegion} />
        <div className="body-play">
          {play !== null ? (
            <>
              <div className="bp-track" aria-hidden>
                <i style={{ width: `${((play + 1) / WEEKS) * 100}%` }} />
              </div>
              <small>
                Woche ab {weekStart(play).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}
              </small>
              <button type="button" className="btn ghost small" onClick={() => setPlay(null)}>■ Stopp</button>
            </>
          ) : (
            <button type="button" className="btn ghost small" onClick={() => setPlay(0)}>▶ Zeitraffer: 12 Wochen</button>
          )}
        </div>
        <p className="muted small body-note">Farbig = im Zeitraum dokumentiert (je kräftiger, desto stärker). Weiß heißt nur „nichts eingetragen“, nicht „beschwerdefrei“.</p>
        {region === undefined && top.length > 0 && (
          <div className="body-top">
            <small className="muted">Am häufigsten:</small>
            <div className="chips">
              {top.map(([id, s]) => (
                <button key={id} type="button" className="chip small" onClick={() => setRegion(id)}>
                  {regionName(id)} · {s.count}×
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
      )}

      {region && !flow && <RegionPanel key={region} region={region} onChange={setRegion} onClose={() => setRegion(undefined)} onAdd={(feature) => setFlow({ regions: [region], feature })} />}
    </div>
  );
}

function RegionPanel({ region, onChange, onClose, onAdd }: { region: string; onChange: (r: string) => void; onClose: () => void; onAdd: (feature?: string) => void }) {
  const { data, dispatch } = useStore();
  const features = allFeatures(data.bodyFeatures);
  const [newFeature, setNewFeature] = useState('');
  const history = observationsOf(data.trackers, data.entries).filter((o) => o.region === region).slice(0, 12);
  const isFav = (f: string) => (data.bodyFavorites ?? []).some((x) => x.region === region && x.feature === f);
  const r = regionById(region);
  const other = mirrorRegion(region);

  return (
    <section className="card region-panel">
      <div className="rp-head">
        <h2>{regionName(region)}</h2>
        <span className="inline">
          {other !== region && (
            <button type="button" className="btn ghost small" onClick={() => onChange(other)}>
              ⇄ {r?.side === 'r' ? 'links' : 'rechts'}
            </button>
          )}
          <button type="button" className="btn ghost small icon-btn" aria-label="Schließen" onClick={onClose}>✕</button>
        </span>
      </div>
      {(region === 'kopf' || region === 'oberbauch' || region === 'unterbauch') && (
        <p className="muted small">
          Genaue Stellen am {region === 'kopf' ? 'Kopf' : 'Bauch'} trägst du auf „Heute“ bei {region === 'kopf' ? '„Kopf“' : '„Bauch“'} ein – sie erscheinen hier automatisch.
        </p>
      )}

      <h3 className="rp-sub">Eintragen</h3>
      <div className="rp-features">
        {features.map((f) => (
          <div key={f.id} className="rp-feature" style={{ '--cat': f.color } as React.CSSProperties}>
            <button type="button" className="rp-feature-btn" onClick={() => onAdd(f.id)}>
              {f.label}
            </button>
            <button type="button" className={`rp-star ${isFav(f.id) ? 'on' : ''}`} aria-label={`${f.label} als Favorit`} onClick={() => dispatch({ type: 'bodyFavorite/toggle', region, feature: f.id })}>
              {isFav(f.id) ? '★' : '☆'}
            </button>
          </div>
        ))}
      </div>
      <div className="rp-new">
        <input value={newFeature} placeholder="Eigenes Merkmal, z. B. Knacken" onChange={(e) => setNewFeature(e.target.value)} aria-label="Eigenes Merkmal" />
        <button
          type="button"
          className="btn small"
          disabled={!newFeature.trim()}
          onClick={() => {
            const label = newFeature.trim();
            const id = `eigen-${label.toLocaleLowerCase('de-DE').replace(/[^a-zäöüß0-9]+/g, '-')}`;
            dispatch({ type: 'bodyFeature/add', id, label });
            setNewFeature('');
            onAdd(id);
          }}
        >
          ＋ anlegen
        </button>
      </div>

      <h3 className="rp-sub">Verlauf hier</h3>
      {history.length ? (
        <ul className="rp-history">
          {history.map((o, i) => (
            <li key={`${o.entryId}-${o.feature}-${i}`}>
              <button type="button" className="linkish" onClick={() => navigate(`/t/${o.trackerId}/entry/${o.entryId}`)}>
                <b>{new Date(o.timestamp).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} {formatClock(new Date(o.timestamp))}</b> · {featureLabel(o.feature, data.bodyFeatures)}
                {o.score !== undefined ? ` · ${o.score}/10` : o.level !== undefined ? ` · ${levelName(o.level)}` : ''}
                {o.quality?.length ? ` · ${o.quality.join(', ')}` : ''}
                {o.context?.length ? ` · ${o.context.join(', ')}` : ''}
                {o.derived && <small className="muted"> (aus dem Tagebuch)</small>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Hier ist noch nichts eingetragen.</p>
      )}
    </section>
  );
}
