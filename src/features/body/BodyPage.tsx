import { useEffect, useMemo, useState } from 'react';
import { BodyViewer } from '../../components/BodyViewer';
import { Doodle } from '../../components/Doodle';
import { askConfirm } from '../../components/confirm';
import { allFeatures, featureLabel, levelName } from '../../core/body/features';
import { observationsOf, ownTrackers, periodFrom, regionStats, topRegions, weekWindow, wholeBodyCold, type Observation } from '../../core/body/observations';
import { mirrorRegion, regionById, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { BodyFlow } from './BodyFlow';
import { observationDetails } from '../../core/body/anamnesis';
import { HistoryTab } from './HistoryTab';
import { diaryDay, formatClock, parseDayKey } from '../../core/model/dates';
import type { Entry } from '../../core/model/types';
import { useStore } from '../../state/store';
import { navigate } from '../../app/router';
import { severityColor } from '../../components/fieldInputs';

const RANGES = [
  { key: 'heute', label: 'Heute', days: 0 },
  { key: '7', label: '7 T', days: 7 },
  { key: '30', label: '30 T', days: 30 },
  { key: '180', label: '6 Mon.', days: 180 },
  { key: 'alle', label: 'Alles', days: -1 },
];
const WEEKS = 12;

/** Stelle und Zeitraum stehen in der Adresse – „Zurück“ aus einem Eintrag landet wieder hier. */
const hashParam = (k: string) => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get(k);
const shortDate = (day: string) => parseDayKey(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

/**
 * K1a – Körper › Jetzt | Vorgeschichte.
 * Jetzt: Figur von vorne/hinten. Farbige Stellen = dort wurde im gewählten Zeitraum etwas
 * dokumentiert (Farbe = stärkste Stufe). Antippen öffnet die Stelle: neu eintragen, Favoriten,
 * Verlauf. Enthält auch, was im Tagebuch steht (kalte Zehen, Kopf, Bauch).
 */
export function BodyPage({ region: initialRegion, feature: initialFeature, past }: { region?: string; feature?: string; past?: boolean }) {
  const { data } = useStore();
  const [mode, setMode] = useState<'now' | 'past'>(past ? 'past' : 'now');
  const switchMode = (m: 'now' | 'past') => {
    setMode(m);
    window.history.replaceState(null, '', m === 'past' ? '#/body?v=vorgeschichte' : '#/body');
  };
  const [view, setView] = useState<BodyView>(() => (initialRegion ? viewsOf(initialRegion)[0] : 'front'));
  const [filter, setFilter] = useState<string | undefined>();
  const [range, setRange] = useState(() => RANGES.find((x) => x.key === hashParam('z'))?.key ?? '30');
  const [region, setRegion] = useState<string | undefined>(initialRegion && !initialFeature ? initialRegion : undefined);
  const pickRegion = (id: string) => {
    setRegion(id);
    setView((current) => viewsOf(id).includes(current) ? current : viewsOf(id)[0]);
  };
  const [flow, setFlow] = useState<{ regions: string[]; feature?: string } | null>(initialRegion && initialFeature ? { regions: [initialRegion], feature: initialFeature } : null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const features = allFeatures(data.bodyFeatures);
  const obs = useMemo(() => observationsOf(ownTrackers(data.trackers), data.entries), [data.trackers, data.entries]);
  const r = RANGES.find((x) => x.key === range)!;
  // Zeiträume zählen Tagebuch-Tage (ab 4 Uhr) wie „Heute“ und der Verlauf: „7 T“ = heute und die 6 Tage davor
  const today = diaryDay(new Date());
  // Zeitraffer: Woche für Woche über die letzten 12 Wochen, die letzte endet heute
  const [play, setPlay] = useState<number | null>(null);
  useEffect(() => {
    if (play === null) return;
    const t = window.setTimeout(() => setPlay((p) => (p === null || p >= WEEKS - 1 ? null : p + 1)), 1100);
    return () => window.clearTimeout(t);
  }, [play]);
  const week = play !== null ? weekWindow(today, play, WEEKS) : null;
  const periodLabel = week ? `Woche ab ${shortDate(week.from)}` : r.label;
  const period = week ?? { from: r.days < 0 ? undefined : periodFrom(today, r.days) };
  const stats = regionStats(obs, { feature: filter, ...period });
  // „Wo kalt? → ganzer Körper“ hat keine Stelle auf der Figur – darum als Hinweis darunter
  const coldAll = !filter || filter === 'kaelte' ? wholeBodyCold(ownTrackers(data.trackers), data.entries, period) : 0;
  // Farbe immer = Stärke (wie in der Legende); der Filter „Art“ bestimmt nur, welche Stellen leuchten
  const fills = Object.fromEntries(Object.entries(stats).map(([id, s]) => [id, { color: severityColor(s.max / 3), opacity: 0.35 + 0.6 * Math.min(1, s.max / 3) }]));
  const ranked = topRegions(stats);
  const top = ranked.slice(0, 5);
  const favs = data.bodyFavorites ?? [];
  useEffect(() => {
    if (mode !== 'now' || flow) return;
    const q = new URLSearchParams();
    if (region) q.set('r', region);
    if (range !== '30') q.set('z', range);
    const next = `#/body${q.toString() ? `?${q}` : ''}`;
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }, [mode, flow, region, range]);

  const total = Object.values(stats).reduce((n, s) => n + s.count, 0);

  return (
    <div className="page body-page">
      <header className="page-head body-head">
        <h1>Körper</h1>
        <div className="seg small" role="tablist" aria-label="Körper-Ansicht">
          <button role="tab" aria-selected={mode === 'now'} className={mode === 'now' ? 'active' : ''} onClick={() => switchMode('now')}>Jetzt</button>
          <button role="tab" aria-selected={mode === 'past'} className={mode === 'past' ? 'active' : ''} onClick={() => switchMode('past')}>Vorgeschichte</button>
        </div>
      </header>

      {mode === 'past' ? (
        <HistoryTab />
      ) : flow ? (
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
        <>
          <section className="card body-card">
            <div className="body-stage">
              <BodyViewer view={view} fills={fills} selected={region} onPick={pickRegion} onViewChange={setView} />
              <p className="body-selection" aria-live="polite">{region ? regionName(region) : 'Stelle antippen'}</p>
              <p className="body-lit" aria-live="polite">
                <b>Leuchtet ({periodLabel}):</b>{' '}
                {Object.keys(stats).length
                  ? Object.entries(stats)
                      .sort((a, b) => b[1].max - a[1].max || b[1].count - a[1].count)
                      .map(([id]) => regionName(id))
                      .join(', ')
                  : 'nichts – in diesem Zeitraum ist keine Körperstelle eingetragen'}
              </p>
              {coldAll > 0 && <p className="body-cold-all">Dazu: ganzer Körper kalt ({coldAll}×, aus dem Tagebuch)</p>}
              {savedAt && (
                <p className="info small body-saved" role="status">
                  <Doodle name="check" size={18} /> Gespeichert um {savedAt}.
                </p>
              )}
              {region && (
                <button type="button" className="btn primary body-region-add" onClick={() => setFlow({ regions: [region] })}>
                  Beschwerde hier eintragen
                </button>
              )}
            </div>
            <div className="chips body-range" role="group" aria-label="Zeitraum">
              {RANGES.map((x) => (
                <button key={x.key} type="button" className={`chip small ${play === null && range === x.key ? 'active' : ''}`} aria-pressed={play === null && range === x.key} onClick={() => { setPlay(null); setRange(x.key); }}>
                  {x.label}
                </button>
              ))}
            </div>
            <div className="body-tools">
              <label className="body-filter">
                <span>Art</span>
                <select value={filter ?? ''} onChange={(e) => setFilter(e.target.value || undefined)}>
                  <option value="">Alle Beschwerden</option>
                  {features.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </label>
              <div className="body-play">
                {play !== null ? (
                  <>
                    <div className="bp-track" aria-hidden>
                      <i style={{ width: `${((play + 1) / WEEKS) * 100}%` }} />
                    </div>
                    <small>{periodLabel}</small>
                    <button type="button" className="btn ghost small" onClick={() => setPlay(null)}>■ Stopp</button>
                  </>
                ) : (
                  <button type="button" className="btn ghost small" onClick={() => setPlay(0)}>▶ Zeitraffer 12 Wochen</button>
                )}
              </div>
            </div>
          </section>

          {region && <RegionPanel key={region} region={region} onChange={pickRegion} onClose={() => setRegion(undefined)} onAdd={(feature) => setFlow({ regions: [region], feature })} />}

          {/* mit gewählter Stelle trägt man über „Beschwerde hier eintragen“ oder das Stellen-Fenster ein */}
          {!region && (
            <button type="button" className="btn primary big body-add" onClick={() => setFlow({ regions: [] })}>
              ＋ Beschwerde eintragen
            </button>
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

          <section className="card body-top" aria-label="Häufigste Stellen">
            <h2>Häufigste Stellen <small className="muted">· {periodLabel}</small></h2>
            {top.length ? (
              <ol className="body-top-list">
                {top.map(([id, s]) => (
                  <li key={id}>
                    <button type="button" className="body-top-row" onClick={() => pickRegion(id)}>
                      <i style={{ background: severityColor(s.max / 3) }} aria-hidden />
                      <span>{regionName(id)}</span>
                      <b>{s.count}×</b>
                      <span className="bar" aria-hidden><span style={{ width: `${Math.round((s.count / Math.max(1, top[0][1].count)) * 100)}%` }} /></span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">Im Zeitraum „{periodLabel}“ ist keine Körperstelle eingetragen. Tippe auf eine Stelle oder auf „Beschwerde eintragen“.</p>
            )}
            {ranked.length > top.length && <p className="muted small body-more">und {ranked.length - top.length} weitere – alle stehen unter der Figur bei „Leuchtet“.</p>}
            {total > 0 && <p className="muted small body-note">Farbe = stärkste eingetragene Stufe an der Stelle.</p>}
          </section>
        </>
      )}
    </div>
  );
}

function RegionPanel({ region, onChange, onClose, onAdd }: { region: string; onChange: (r: string) => void; onClose: () => void; onAdd: (feature?: string) => void }) {
  const { data, dispatch } = useStore();
  const features = allFeatures(data.bodyFeatures);
  const [newFeature, setNewFeature] = useState('');
  const history = observationsOf(ownTrackers(data.trackers), data.entries).filter((o) => o.region === region).slice(0, 12);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const when = (o: Observation) => `${new Date(o.timestamp).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} ${formatClock(new Date(o.timestamp))}`;
  /** Eine Angabe am Körper löschen – nur diese Stelle; der Eintrag verschwindet, wenn nichts mehr darin steht. */
  const remove = async (o: Observation) => {
    const e = data.entries.find((x) => x.id === o.entryId);
    if (!e?.body || o.index === undefined) return;
    if (!(await askConfirm(`„${regionName(o.region)} · ${featureLabel(o.feature, data.bodyFeatures)}“ vom ${when(o)} löschen?`, { okLabel: 'Löschen' }))) return;
    const body = e.body.filter((_, j) => j !== o.index);
    if (!body.length && !Object.keys(e.values ?? {}).length) dispatch({ type: 'entry/delete', id: e.id });
    else {
      const next: Entry = { ...e, body };
      if (!body.length) delete next.body;
      dispatch({ type: 'entry/save', entry: next });
    }
    setOpenRow(null);
  };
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
          {history.map((o, i) => {
            const key = `${o.entryId}-${o.feature}-${i}`;
            const text = (
              <>
                <b>{when(o)}</b> · {featureLabel(o.feature, data.bodyFeatures)}
                {o.score !== undefined ? ` · ${o.score}/10` : o.level !== undefined ? ` · ${levelName(o.level)}` : ''}
                {observationDetails(o, new Date(o.timestamp)).map((x) => ` · ${x}`).join('')}
              </>
            );
            return (
              <li key={key}>
                {o.derived ? (
                  // steht im Tagebuch → dort ansehen und ändern
                  <button type="button" className="linkish" onClick={() => navigate(`/t/${o.trackerId}/entry/${o.entryId}`)}>
                    {text}
                    <small className="muted"> (aus dem Tagebuch)</small>
                  </button>
                ) : (
                  // am Körper eingetragen → hier bleiben (das Tagebuch-Formular zeigt Körperstellen nicht)
                  <>
                    <button type="button" className="linkish" aria-expanded={openRow === key} onClick={() => setOpenRow(openRow === key ? null : key)}>
                      {text}
                    </button>
                    {openRow === key && (
                      <button type="button" className="btn ghost small danger" onClick={() => void remove(o)}>
                        Angabe löschen
                      </button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted small">Hier ist noch nichts eingetragen.</p>
      )}
    </section>
  );
}
