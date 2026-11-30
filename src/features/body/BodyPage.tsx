import { useMemo, useState } from 'react';
import { BodyFigure } from '../../components/BodyFigure';
import { Doodle } from '../../components/Doodle';
import { CONTEXTS, LEVELS, allFeatures, featureLabel, levelName } from '../../core/body/features';
import { observationsOf, regionStats } from '../../core/body/observations';
import { mirrorRegion, regionById, regionName, type BodyView } from '../../core/body/regions';
import { addDays, formatClock, startOfDay } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { BodyObservation, Entry } from '../../core/model/types';
import { useStore } from '../../state/store';
import { TEMPLATES, trackerFromTemplate } from '../../core/fields/templates';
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
  const [view, setView] = useState<BodyView>(() => (initialRegion && regionById(initialRegion)?.views[0] === 'back' ? 'back' : 'front'));
  const [filter, setFilter] = useState<string | undefined>();
  const [range, setRange] = useState('30');
  const [region, setRegion] = useState<string | undefined>(initialRegion);
  const features = allFeatures(data.bodyFeatures);
  const obs = useMemo(() => observationsOf(data.trackers, data.entries), [data.trackers, data.entries]);
  const r = RANGES.find((x) => x.key === range)!;
  const since = r.days < 0 ? undefined : addDays(startOfDay(new Date()), -r.days);
  const stats = regionStats(obs, { feature: filter, since });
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

      {favs.length > 0 && (
        <section className="body-favs" aria-label="Favoriten">
          {favs.map((f) => (
            <button
              key={`${f.region}|${f.feature}`}
              type="button"
              className="cp-chip fav"
              onClick={() => {
                setRegion(f.region);
                setView(regionById(f.region)?.views.includes(view) ? view : regionById(f.region)?.views[0] ?? 'front');
              }}
            >
              ★ {regionName(f.region)} · {featureLabel(f.feature, data.bodyFeatures)}
            </button>
          ))}
        </section>
      )}

      <section className="card body-card">
        <div className="body-controls">
          <div className="seg small" role="tablist" aria-label="Ansicht">
            <button role="tab" aria-selected={view === 'front'} className={view === 'front' ? 'active' : ''} onClick={() => setView('front')}>Vorne</button>
            <button role="tab" aria-selected={view === 'back'} className={view === 'back' ? 'active' : ''} onClick={() => setView('back')}>Hinten</button>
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

      {region && <RegionPanel key={region} region={region} preset={region === initialRegion ? initialFeature : undefined} onChange={setRegion} onClose={() => setRegion(undefined)} />}
    </div>
  );
}

function RegionPanel({ region, preset, onChange, onClose }: { region: string; preset?: string; onChange: (r: string) => void; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const features = allFeatures(data.bodyFeatures);
  const [chosen, setChosen] = useState<Record<string, number | true>>(() => (preset ? { [preset]: true } : {}));
  const [context, setContext] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [newFeature, setNewFeature] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const tracker = data.trackers.find((t) => t.quick && !t.archived && !t.demo) ?? data.trackers.find((t) => !t.archived);
  const history = observationsOf(data.trackers, data.entries).filter((o) => o.region === region).slice(0, 12);
  const isFav = (f: string) => (data.bodyFavorites ?? []).some((x) => x.region === region && x.feature === f);
  const r = regionById(region);
  const other = mirrorRegion(region);

  const save = () => {
    if (!Object.keys(chosen).length) return;
    let t = tracker;
    if (!t) {
      t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
      dispatch({ type: 'tracker/save', tracker: t });
    }
    const body: BodyObservation[] = Object.entries(chosen).map(([feature, v]) => {
      const o: BodyObservation = { region, feature };
      if (typeof v === 'number') o.level = v;
      if (context.length) o.context = context;
      if (note.trim()) o.note = note.trim();
      return o;
    });
    const entry: Entry = { id: uid(), trackerId: t.id, timestamp: new Date().toISOString(), values: {}, body };
    dispatch({ type: 'entry/save', entry });
    setSaved(formatClock(new Date()));
    setChosen({});
    setContext([]);
    setNote('');
  };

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

      {saved && (
        <p className="info small">
          <Doodle name="check" size={18} /> Gespeichert um {saved}. Steht unten im Verlauf dieser Stelle.
        </p>
      )}

      <h3 className="rp-sub">Was ist hier?</h3>
      <div className="rp-features">
        {features.map((f) => {
          const v = chosen[f.id];
          return (
            <div key={f.id} className={`rp-feature ${v !== undefined ? 'on' : ''}`} style={{ '--cat': f.color } as React.CSSProperties}>
              <button
                type="button"
                className="rp-feature-btn"
                onClick={() =>
                  setChosen((s) => {
                    const c = { ...s };
                    if (c[f.id] !== undefined) delete c[f.id];
                    else c[f.id] = true;
                    return c;
                  })
                }
              >
                {f.label}
              </button>
              <button type="button" className={`rp-star ${isFav(f.id) ? 'on' : ''}`} aria-label={`${f.label} als Favorit`} onClick={() => dispatch({ type: 'bodyFavorite/toggle', region, feature: f.id })}>
                {isFav(f.id) ? '★' : '☆'}
              </button>
              {v !== undefined && f.graded && (
                <div className="rp-levels" role="radiogroup" aria-label={`${f.label}: wie stark?`}>
                  {LEVELS.map((l) => (
                    <button key={l.value} type="button" role="radio" aria-checked={v === l.value} className={`chip small ${v === l.value ? 'active' : ''}`} onClick={() => setChosen((s) => ({ ...s, [f.id]: v === l.value ? true : l.value }))}>
                      {l.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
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
            setChosen((s) => ({ ...s, [id]: true }));
            setNewFeature('');
          }}
        >
          ＋ hinzufügen
        </button>
      </div>

      {Object.keys(chosen).length > 0 && (
        <>
          <h3 className="rp-sub">Wann / wodurch?</h3>
          <div className="chips">
            {CONTEXTS.map((c) => (
              <button key={c} type="button" className={`chip small ${context.includes(c) ? 'active' : ''}`} onClick={() => setContext((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))}>
                {c}
              </button>
            ))}
          </div>
          <input className="rp-note" value={note} placeholder="Notiz (optional)" onChange={(e) => setNote(e.target.value)} aria-label="Notiz" />
          <button type="button" className="btn primary big" onClick={save}>
            Speichern
          </button>
        </>
      )}

      <h3 className="rp-sub">Verlauf hier</h3>
      {history.length ? (
        <ul className="rp-history">
          {history.map((o, i) => (
            <li key={`${o.entryId}-${o.feature}-${i}`}>
              <button type="button" className="linkish" onClick={() => tracker && navigate(`/t/${o.trackerId}/entry/${o.entryId}`)}>
                <b>{new Date(o.timestamp).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} {formatClock(new Date(o.timestamp))}</b> · {featureLabel(o.feature, data.bodyFeatures)}
                {o.level !== undefined && ` · ${levelName(o.level)}`}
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
