import { useEffect, useMemo, useRef, useState } from 'react';
import { BodyViewer } from '../../components/BodyViewer';
import { Doodle } from '../../components/Doodle';
import { askConfirm } from '../../components/confirm';
import { allFeatures, featureLabel, levelName } from '../../core/body/features';
import { observationsOf, ownTrackers, periodFrom, wholeBodyCold, type Observation } from '../../core/body/observations';
import { mirrorRegion, regionById, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { BodyFlow } from './BodyFlow';
import { observationDetails } from '../../core/body/anamnesis';
import { VERLAUF_RANGES, type VerlaufRange } from '../../core/analysis/verlauf';
import { diaryDay, formatClock } from '../../core/model/dates';
import type { Entry } from '../../core/model/types';
import { useStore } from '../../state/store';
import { navigate } from '../../app/router';
import { KIND_GROUPS, kindFillsOf, regionKindDays } from '../../core/body/kindGroups';

const RANGE_LABEL: Record<VerlaufRange, string> = { '4w': '4 Wochen', '3m': '3 Monate' };

/** Stelle und Zeitraum stehen in der Adresse – „Zurück“ aus einem Eintrag landet wieder hier. */
const hashParam = (k: string) => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get(k);
/** Zeitraum wie im Verlauf; ältere Adressen (z=30, z=alle …) beginnen mit 4 Wochen. */
/** Gleiche Adresse mit „flow=1“ – der Schritt „Eintragen“ im Browser-Verlauf. */
const flowHash = () => {
  const q = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  q.set('flow', '1');
  return `#/body?${q}`;
};
const rangeOf = (z: string | null): VerlaufRange => (z && z in VERLAUF_RANGES ? (z as VerlaufRange) : '4w');

/**
 * D-028 Schritt 4 – 3D-Ansicht (aus Verlauf › Am Körper, kein eigener Reiter mehr).
 * Ebenen Körper/Muskeln/Knochen/Beides, Ansichten, Zoom und Fuß-Nahaufnahmen bleiben. Ein Tipp
 * auf eine Stelle, einen Muskel oder Knochen wählt die Stelle: dort eintragen (Wo · Was · Wie
 * stark), Favoriten, Verlauf hier. Farbige Stellen = im Zeitraum eingetragen (Farbe = stärkste Stufe).
 */
export function BodyPage({ region: initialRegion, feature: initialFeature }: { region?: string; feature?: string }) {
  const { data } = useStore();
  const [view, setView] = useState<BodyView>(() => (initialRegion ? viewsOf(initialRegion)[0] : 'front'));
  // Smooth: Art aus Verlauf › Am Körper (?a=kaelte, ?a=beschwerden …) – Merkmal oder Gruppe
  const [filter, setFilter] = useState<string | undefined>(() => hashParam('a') ?? undefined);
  const [range, setRange] = useState<VerlaufRange>(() => rangeOf(hashParam('z')));
  const [region, setRegion] = useState<string | undefined>(initialRegion && !initialFeature ? initialRegion : undefined);
  const pickRegion = (id: string) => {
    setRegion(id);
    setView((current) => viewsOf(id).includes(current) ? current : viewsOf(id)[0]);
  };
  const [flow, setFlow] = useState<{ regions: string[]; feature?: string } | null>(initialRegion && initialFeature ? { regions: [initialRegion], feature: initialFeature } : null);
  // Smooth: Das Eintragen bekommt einen eigenen Schritt im Browser-Verlauf (…&flow=1). „Zurück“ oben
  // und die Wisch-Geste schließen dann nur das Eintragen (mit Nachfrage bei Eingaben), nicht die Seite.
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const ignorePop = useRef(false);
  const openFlow = (f: { regions: string[]; feature?: string }) => {
    setFlow(f);
    if (hashParam('flow') !== '1') window.history.pushState(null, '', flowHash());
  };
  const closeFlow = () => {
    setFlow(null);
    if (hashParam('flow') === '1') {
      ignorePop.current = true;
      window.history.back();
    }
  };
  useEffect(() => {
    const onPop = () => {
      if (ignorePop.current) {
        ignorePop.current = false;
        return;
      }
      if (!flowRef.current || hashParam('flow') === '1') return;
      if (document.querySelector('.body-flow[data-touched="true"]')) {
        // erst nachfragen: der Schritt kommt zurück, bis die Person „Verwerfen“ wählt
        window.history.pushState(null, '', flowHash());
        void askConfirm('Eintrag verwerfen?', { okLabel: 'Verwerfen', danger: true }).then((ok) => ok && closeFlow());
        return;
      }
      setFlow(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // closeFlow liest nur Refs und die Adresse
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const features = allFeatures(data.bodyFeatures);
  const obs = useMemo(() => observationsOf(ownTrackers(data.trackers), data.entries), [data.trackers, data.entries]);
  // Zeiträume zählen Tagebuch-Tage (ab 4 Uhr) wie der Verlauf
  const today = diaryDay(new Date());
  const period = { from: periodFrom(today, VERLAUF_RANGES[range]), to: today };
  // „Wo kalt? → ganzer Körper“ hat keine Stelle auf der Figur – darum als Hinweis darunter
  const coldAll = !filter || filter === 'kaelte' ? wholeBodyCold(ownTrackers(data.trackers), data.entries, period) : 0;
  // Smooth: Farbe = Art (Kälte türkis, Schmerz rosa – wie beim Eintragen), Deckkraft = stärkste Stufe
  const fills = kindFillsOf(regionKindDays(obs, period.from, period.to, filter), data.bodyFeatures);
  useEffect(() => {
    if (flow) return;
    const q = new URLSearchParams();
    if (region) q.set('r', region);
    if (range !== '4w') q.set('z', range);
    if (filter) q.set('a', filter);
    const next = `#/body${q.toString() ? `?${q}` : ''}`;
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }, [flow, region, range, filter]);

  return (
    <div className="page body-page">
      {flow ? (
        <BodyFlow
          regions={flow.regions}
          feature={flow.feature}
          onClose={closeFlow}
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
            <div className="body-tools">
              <div className="seg small" role="tablist" aria-label="Zeitraum">
                {(Object.keys(VERLAUF_RANGES) as VerlaufRange[]).map((r) => (
                  <button key={r} type="button" role="tab" aria-selected={range === r} className={range === r ? 'active' : ''} onClick={() => setRange(r)}>
                    {RANGE_LABEL[r]}
                  </button>
                ))}
              </div>
              <label className="body-filter">
                <select aria-label="Art" value={filter ?? ''} onChange={(e) => setFilter(e.target.value || undefined)}>
                  <option value="">Alle Arten</option>
                  {KIND_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.id === 'beschwerden' ? 'Alle Beschwerden' : g.label}</option>)}
                  <optgroup label="Einzeln">
                    {features.filter((f) => f.id !== 'kaelte').map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </optgroup>
                </select>
              </label>
            </div>
            <div className="body-stage">
              <BodyViewer view={view} fills={fills} selected={region} onPick={pickRegion} onViewChange={setView} />
              <p className="body-selection" aria-live="polite">{region ? regionName(region) : 'Stelle, Muskel oder Knochen antippen'}</p>
              {coldAll > 0 && <p className="body-cold-all">Dazu: ganzer Körper kalt ({coldAll}×, aus dem Tagebuch)</p>}
              {savedAt && (
                <p className="info small body-saved" role="status">
                  <Doodle name="check" size={18} /> Gespeichert um {savedAt}.
                </p>
              )}
              {region && (
                <button type="button" className="btn primary body-region-add" onClick={() => openFlow({ regions: [region] })}>
                  Beschwerde hier eintragen
                </button>
              )}
            </div>
            <p className="muted small body-note">Farbe = Art (Kälte türkis), kräftiger = stärker · letzte {range === '4w' ? '4 Wochen' : '3 Monate'}.</p>
          </section>

          {region && <RegionPanel key={region} region={region} onChange={pickRegion} onClose={() => setRegion(undefined)} onAdd={(feature) => openFlow({ regions: [region], feature })} />}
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
        <input value={newFeature} placeholder="Eigenes, z. B. Knacken" onChange={(e) => setNewFeature(e.target.value)} aria-label="Eigenes Merkmal" />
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
