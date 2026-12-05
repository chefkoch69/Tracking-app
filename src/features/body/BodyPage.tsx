import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BodyViewer } from '../../components/BodyViewer';
import { Doodle } from '../../components/Doodle';
import { Sheet } from '../../components/Sheet';
import { askConfirm } from '../../components/confirm';
import { KIND_SHORT, featureLabel, kindColor, levelName } from '../../core/body/features';
import {
  kindFills,
  kindSummary,
  observationLevel,
  observationsOf,
  ownTrackers,
  periodFrom,
  regionKinds,
  wholeBodyColdDays,
  type Observation,
} from '../../core/body/observations';
import { mirrorRegion, regionById, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { BodyFlow } from './BodyFlow';
import { observationDetails } from '../../core/body/anamnesis';
import { VERLAUF_RANGES, type VerlaufRange } from '../../core/analysis/verlauf';
import { diaryDay, formatClock } from '../../core/model/dates';
import type { Entry } from '../../core/model/types';
import { useStore } from '../../state/store';
import { navigate } from '../../app/router';
import { severityColor } from '../../components/fieldInputs';

const RANGE_LABEL: Record<VerlaufRange, string> = { '4w': '4 Wochen', '3m': '3 Monate' };
/** Rand der Figur bei „ganzer Körper kalt“ (Art Kälte gewählt) */
const COLD_RIM = '#8fe3ff';
/** Arten mit weniger Tagen stehen gesammelt unter „Weitere“ */
const MIN_DAYS = 2;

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

type KindFilter = 'all' | 'weitere' | string;
const days = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`;

/**
 * D-028 Schritt 4 – 3D-Ansicht (aus Verlauf › Am Körper). Smooth: oben die Arten (Alle · Schmerz ·
 * Kälte …) – jede Art hat ihre eigene Farbe, die Stärke zeigt sich als Größe und Deckkraft des
 * Flecks (D-029). Ein Tipp auf eine Stelle öffnet unten ein kleines Fenster: was dort war, die
 * letzten Einträge und „Neu eintragen“; die Figur bleibt darüber sichtbar und bedienbar.
 */
export function BodyPage({ region: initialRegion, feature: initialFeature }: { region?: string; feature?: string }) {
  const { data } = useStore();
  const [view, setView] = useState<BodyView>(() => (initialRegion ? viewsOf(initialRegion)[0] : 'front'));
  // Art aus Verlauf › Am Körper (?a=kaelte …); die Gruppe „beschwerden“ zeigt alle Arten
  const [kind, setKind] = useState<KindFilter>(() => {
    const a = hashParam('a');
    return !a || a === 'beschwerden' ? 'all' : a;
  });
  const [range, setRange] = useState<VerlaufRange>(() => rangeOf(hashParam('z')));
  const [region, setRegion] = useState<string | undefined>(initialRegion && !initialFeature ? initialRegion : undefined);
  /** Stelle aus einer Liste oder einem Knopf: Figur dorthin drehen, falls die Stelle von hier nicht zu sehen ist */
  const chooseRegion = (id: string) => {
    setRegion(id);
    setView((current) => (viewsOf(id).includes(current) ? current : viewsOf(id)[0]));
  };
  // jeder Tipp auf die Figur zählt: so rückt auch eine schon gewählte Stelle wieder über das Fenster
  const [taps, setTaps] = useState(0);
  const pickOnFigure = (id: string) => {
    setRegion(id);
    setTaps((n) => n + 1);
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
  const trackers = useMemo(() => ownTrackers(data.trackers), [data.trackers]);
  const obs = useMemo(() => observationsOf(trackers, data.entries), [trackers, data.entries]);
  // Zeiträume zählen Tagebuch-Tage (ab 4 Uhr) wie der Verlauf
  const today = diaryDay(new Date());
  const from = periodFrom(today, VERLAUF_RANGES[range]);
  const period = useMemo(() => ({ from, to: today }), [from, today]);
  // „Wo kalt? → ganzer Körper“ hat keine Stelle auf der Figur – zählt zur Art Kälte (Rand der Figur eisblau)
  const coldDays = useMemo(() => wholeBodyColdDays(trackers, data.entries, period), [trackers, data.entries, period]);
  const summary = useMemo(() => kindSummary(obs, period, coldDays), [obs, period, coldDays]);
  const main = summary.filter((k) => k.days >= MIN_DAYS);
  const rest = summary.filter((k) => k.days < MIN_DAYS);
  // Eine Art ohne Daten im Zeitraum lässt sich nicht wählen; nach einem Zeitraum-Wechsel zurück auf „Alle“
  const filter: KindFilter = kind === 'weitere' ? (rest.length ? kind : 'all') : main.some((k) => k.feature === kind) ? kind : 'all';
  const shownKinds = filter === 'all' ? undefined : filter === 'weitere' ? rest.map((k) => k.feature) : [filter];
  const fills = useMemo(() => kindFills(regionKinds(obs, period, shownKinds)), [obs, period, shownKinds?.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = filter === 'all' ? summary : filter === 'weitere' ? rest : summary.filter((k) => k.feature === filter);
  const coldRim = filter === 'kaelte' && (summary.find((k) => k.feature === 'kaelte')?.wholeBody ?? 0) > 0 ? COLD_RIM : undefined;
  const label = (feature: string) => KIND_SHORT[feature] ?? featureLabel(feature, data.bodyFeatures);
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (flow) return;
    const q = new URLSearchParams();
    if (region) q.set('r', region);
    if (range !== '4w') q.set('z', range);
    if (filter !== 'all') q.set('a', filter);
    const next = `#/body${q.toString() ? `?${q}` : ''}`;
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }, [flow, region, range, filter]);

  const legend = (
    <p className="body-legend" aria-live="polite">
      {chosen.length === 0 ? (
        <span className="muted">Keine Stelle in den letzten {range === '4w' ? '4 Wochen' : '3 Monaten'}.</span>
      ) : (
        <>
          {chosen.map((k) => (
            <span key={k.feature} className="body-legend-item">
              <i style={{ background: kindColor(k.feature) }} aria-hidden />
              {label(k.feature)} {days(k.days)}
              {k.wholeBody > 0 && <small> ({k.wholeBody}× ganzer Körper)</small>}
            </span>
          ))}
          <span className="body-legend-size muted">größer = stärker</span>
        </>
      )}
    </p>
  );

  return (
    <div className="page body-page" ref={pageRef}>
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
          <section className="card body-card body3d-card">
            {/* Wunsch: in der 3D-Ansicht zwischen Beschwerden, Kälte usw. unterscheiden */}
            <div className="body-kinds" role="tablist" aria-label="Art">
              <KindTab id="all" current={filter} onSelect={setKind}>Alle</KindTab>
              {main.map((k) => (
                <KindTab key={k.feature} id={k.feature} current={filter} onSelect={setKind} color={kindColor(k.feature)}>
                  {label(k.feature)}
                </KindTab>
              ))}
              {rest.length > 0 && (
                <KindTab id="weitere" current={filter} onSelect={setKind} color={rest.length === 1 ? kindColor(rest[0].feature) : undefined}>
                  Weitere
                </KindTab>
              )}
            </div>
            <div className="body-tools">
              <div className="seg small" role="tablist" aria-label="Zeitraum">
                {(Object.keys(VERLAUF_RANGES) as VerlaufRange[]).map((r) => (
                  <button key={r} type="button" role="tab" aria-selected={range === r} className={range === r ? 'active' : ''} onClick={() => setRange(r)}>
                    {RANGE_LABEL[r]}
                  </button>
                ))}
              </div>
            </div>
            <div className="body-stage">
              <BodyViewer view={view} fills={fills} selected={region} onPick={pickOnFigure} onViewChange={setView} rimTint={coldRim} legend={legend} />
              {savedAt && (
                <p className="info small body-saved" role="status">
                  <Doodle name="check" size={18} /> Gespeichert um {savedAt}.
                </p>
              )}
            </div>
          </section>

          {region && (
            <RegionSheet
              key={region}
              region={region}
              obs={obs}
              period={period}
              pageRef={pageRef}
              taps={taps}
              onChange={chooseRegion}
              onClose={() => setRegion(undefined)}
              onAdd={() => openFlow({ regions: [region], feature: filter !== 'all' && filter !== 'weitere' ? filter : undefined })}
            />
          )}
        </>
      )}
    </div>
  );
}

function KindTab({ id, current, onSelect, color, children }: { id: KindFilter; current: KindFilter; onSelect: (k: KindFilter) => void; color?: string; children: React.ReactNode }) {
  const on = current === id;
  return (
    <button type="button" role="tab" aria-selected={on} className={on ? 'active' : ''} onClick={() => onSelect(id)}>
      {color && <i style={{ background: color }} aria-hidden />}
      {children}
    </button>
  );
}

/** Zeit einer Angabe: „3.12. 08:30“ */
const when = (o: Observation) => `${new Date(o.timestamp).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} ${formatClock(new Date(o.timestamp))}`;

/** Eine Angabe am Körper: Datum · Art · Stärke · Einzelheiten. Tagebuch-Angaben öffnen den Eintrag, eigene lassen sich löschen. */
function HistoryRow({ o, open, onToggle, onRemove }: { o: Observation; open: boolean; onToggle: () => void; onRemove: () => void }) {
  const { data } = useStore();
  const level = observationLevel(o);
  const strength = o.score !== undefined ? `${o.score}/10` : o.level !== undefined ? levelName(o.level) : undefined;
  const details = observationDetails(o, new Date(o.timestamp), new Date());
  const text = (
    <>
      <span className="rs-when">{when(o)}</span>
      <span className="rs-kind">
        <i style={{ background: kindColor(o.feature) }} aria-hidden />
        {featureLabel(o.feature, data.bodyFeatures)}
      </span>
      {strength && (
        // Stärke-Farbe wie überall (D-035): grün = keine … rot = stark
        <b className="rs-strength" style={{ '--c': level !== undefined ? severityColor(level / 3) : undefined } as React.CSSProperties}>{strength}</b>
      )}
      {details.length > 0 && <small className="rs-details">{details.join(' · ')}</small>}
      {o.derived && <small className="rs-details muted">aus dem Tagebuch</small>}
    </>
  );
  return (
    <li>
      {o.derived ? (
        // steht im Tagebuch → dort ansehen und ändern
        <button type="button" className="rs-row" onClick={() => navigate(`/t/${o.trackerId}/entry/${o.entryId}`)}>{text}</button>
      ) : (
        // am Körper eingetragen → hier bleiben (das Tagebuch-Formular zeigt Körperstellen nicht)
        <>
          <button type="button" className="rs-row" aria-expanded={open} onClick={onToggle}>{text}</button>
          {open && (
            <button type="button" className="btn ghost small danger" onClick={onRemove}>
              Angabe löschen
            </button>
          )}
        </>
      )}
    </li>
  );
}

/**
 * Kleines Fenster unten nach einem Tipp auf eine Stelle (Smooth): die Figur bleibt darüber sichtbar
 * und bedienbar. Arten mit Tagen im Zeitraum, die letzten drei Einträge, „Neu eintragen“ und
 * hinter einem Link alle Einträge hier (dort auch „Angabe löschen“).
 */
function RegionSheet({ region, obs, period, pageRef, taps, onChange, onClose, onAdd }: {
  region: string;
  /** zählt jeden Tipp auf die Figur – auch ein erneuter Tipp auf dieselbe Stelle schiebt sie wieder über das Fenster */
  taps: number;
  obs: Observation[];
  period: { from: string; to: string };
  pageRef: React.RefObject<HTMLDivElement | null>;
  onChange: (r: string) => void;
  onClose: () => void;
  onAdd: () => void;
}) {
  const { data, dispatch } = useStore();
  const history = useMemo(() => obs.filter((o) => o.region === region), [obs, region]);
  const kinds = useMemo(() => regionKinds(history, period)[region] ?? [], [history, period, region]);
  const [all, setAll] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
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
  const r = regionById(region);
  const other = mirrorRegion(region);
  const rows = all ? history : history.slice(0, 3);
  const key = (o: Observation) => `${o.entryId}-${o.feature}-${o.index ?? 'd'}`;

  // Platz unter der Seite für das Fenster, und die Figur so weit hochschieben, dass die Stelle darüber sichtbar bleibt.
  // Nur schieben, wenn die gewählte Stelle sonst unter dem Fenster läge – sonst bleibt die Figur ruhig stehen.
  // Sofort (vor dem Zeichnen) und jedes Mal, wenn sich die Höhe des Fensters ändert: so gibt es kein
  // spätes Nachrücken, das einen Tipp auf die Figur ins Leere schickt.
  const sheetRef = useRef<HTMLDivElement>(null);
  /** Platz unter der Seite in Höhe des Fensters – sonst lässt sich die Figur nicht weit genug hochschieben. */
  const pad = useCallback((sheet: HTMLElement) => {
    const page = pageRef.current;
    const value = `${sheet.offsetHeight}px`;
    if (page && page.style.getPropertyValue('--region-sheet-h') !== value) page.style.setProperty('--region-sheet-h', value);
  }, [pageRef]);
  // „offen“, bis die Stelle einmal gefunden und (falls nötig) hochgeschoben wurde – das Schild der 3D-Figur
  // erscheint auf langsamen Geräten erst einige Bilder nach dem Tipp
  const pending = useRef(true);
  const reveal = useCallback(() => {
    if (!pending.current) return;
    const sheet = sheetRef.current?.closest('.sheet');
    const spot = pageRef.current?.querySelector('.body3d-label:not([hidden]), .body-figure .bf-region.on');
    if (!(sheet instanceof HTMLElement) || !spot || !sheet.offsetHeight) return;
    const box = spot.getBoundingClientRect();
    if (!box.height) return;
    pad(sheet);
    const limit = window.innerHeight - sheet.offsetHeight - 12;
    const delta = box.bottom + 40 - limit;
    if (delta > 1) window.scrollBy({ top: delta, behavior: 'auto' });
    // erst fertig, wenn die Stelle wirklich über dem Fenster steht (die Seite war evtl. noch zu kurz)
    pending.current = spot.getBoundingClientRect().bottom + 40 - limit > 2;
  }, [pageRef, pad]);
  useLayoutEffect(() => {
    const page = pageRef.current;
    const sheet = sheetRef.current?.closest('.sheet');
    if (!page || !(sheet instanceof HTMLElement)) return;
    let height = -1;
    const apply = () => {
      if (sheet.offsetHeight === height) return;
      height = sheet.offsetHeight;
      pad(sheet);
      pending.current = true;
      reveal();
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(sheet);
    return () => {
      ro.disconnect();
      page.style.removeProperty('--region-sheet-h');
    };
  }, [pageRef, pad, reveal]);
  // neue Stelle (Tipp, ⇄ links/rechts): sobald ihr Schild steht, prüfen – höchstens 2 s lang,
  // damit späteres Drehen der Figur die Seite nicht mehr verschiebt
  useEffect(() => {
    pending.current = true;
    const mo = new MutationObserver(reveal);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    const id = requestAnimationFrame(reveal);
    const stop = window.setTimeout(() => {
      mo.disconnect();
      pending.current = false;
    }, 2000);
    return () => {
      mo.disconnect();
      cancelAnimationFrame(id);
      window.clearTimeout(stop);
    };
  }, [reveal, region, taps]);

  return (
    <Sheet
      title={regionName(region)}
      onClose={onClose}
      modal={false}
      hideFoot
      className="region-sheet"
      head={other !== region ? (
        <button type="button" className="btn ghost small rs-mirror" onClick={() => onChange(other)}>
          ⇄ {r?.side === 'r' ? 'links' : 'rechts'}
        </button>
      ) : undefined}
    >
      <div ref={sheetRef} className="rs-body">
        {(region === 'kopf' || region === 'oberbauch' || region === 'unterbauch') && (
          <p className="muted small">
            Genaue Stellen am {region === 'kopf' ? 'Kopf' : 'Bauch'} trägst du auf „Heute“ bei {region === 'kopf' ? '„Kopf“' : '„Bauch“'} ein – sie erscheinen hier automatisch.
          </p>
        )}
        {kinds.length > 0 ? (
          <ul className="rs-kinds" aria-label="Im Zeitraum">
            {kinds.map((k) => (
              <li key={k.feature}>
                <i style={{ background: kindColor(k.feature) }} aria-hidden />
                {KIND_SHORT[k.feature] ?? featureLabel(k.feature, data.bodyFeatures)} · {days(k.days)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small rs-empty">Im Zeitraum nichts eingetragen.</p>
        )}
        {rows.length > 0 ? (
          <ul className={`rs-history ${all ? 'rp-history' : ''}`} aria-label={all ? 'Alle Einträge hier' : 'Letzte Einträge hier'}>
            {rows.map((o) => (
              <HistoryRow key={key(o)} o={o} open={openRow === key(o)} onToggle={() => setOpenRow(openRow === key(o) ? null : key(o))} onRemove={() => void remove(o)} />
            ))}
          </ul>
        ) : (
          <p className="muted small">Hier ist noch nichts eingetragen.</p>
        )}
        <div className="rs-actions">
          <button type="button" className="btn primary rs-add" onClick={onAdd}>＋ Neu eintragen</button>
          {history.length > 3 && (
            <button type="button" className="linkish rs-all" aria-expanded={all} onClick={() => setAll((a) => !a)}>
              {all ? 'Nur die letzten drei' : `Alle Einträge hier (${history.length})`}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
