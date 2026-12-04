import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { keepOnNextFrame, useKeepInView } from '../../app/keepInView';
import { BodyViewer } from '../../components/BodyViewer';
import { Doodle } from '../../components/Doodle';
import { askConfirm } from '../../components/confirm';
import { COMPANIONS, QUALITIES, allFeatures, kindColor } from '../../core/body/features';
import { BETTER, CAUSES, DAYTIMES, EPISODES, PATTERNS, WORSE, lastOnset, onsetFrom, onsetText, type OnsetChoice } from '../../core/body/anamnesis';
import { observationsOf } from '../../core/body/observations';
import { REGIONS, mirrorRegion } from '../../core/body/regions';
import { draftObservations, extraCount, firstStep, mainSteps, type BodyDraft, type MainStep } from '../../core/body/draft';
import { dayKey } from '../../core/model/dates';
import { isBelly, levelFromScore, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { BodyMapSvg } from '../../components/BodyMap';
import { BODY_MAPS } from '../../core/fields/bodyMaps';
import { TEMPLATES, trackerFromTemplate } from '../../core/fields/templates';
import { uid } from '../../core/model/id';
import type { BodyObservation, Entry, Onset } from '../../core/model/types';
import { useStore } from '../../state/store';
import { severityColor } from '../../components/fieldInputs';
import { mainTracker } from '../../core/diary/mainTracker';
import { NoteLine } from '../../components/NoteLine';

const SCORE_WORD = (n: number) => (n === 0 ? 'keine' : n <= 2 ? 'sehr leicht' : n <= 4 ? 'leicht' : n <= 6 ? 'mittel' : n <= 8 ? 'stark' : 'sehr stark');
/**
 * Farbe einer Stärke 0–10 – dieselbe wie auf der Figur und in „Häufigste Stellen“,
 * die nach der Stufe (levelFromScore, 0–3) färben. 0 = keine Beschwerde.
 */
const SCORE_COLOR = (n: number) => (n === 0 ? '#3bb5aa' : severityColor((levelFromScore(n) ?? 0) / 3));

/** Farbe der gewählten Felder in „Wo im Bauch?“ – auch für die Touch-Regel in 22-c-koerper.css */
const ZONE_COLOR = '#E8835F';

function withCustom(values: string[], draft: string): string[] {
  const clean = draft.trim();
  return clean && !values.some((value) => value.toLocaleLowerCase('de-DE') === clean.toLocaleLowerCase('de-DE'))
    ? [...values, clean]
    : values;
}

function ObservationOptions({ options, selected, onToggle, draft, setDraft, add, label, placeholder }: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
  draft: string;
  setDraft: (value: string) => void;
  add: () => void;
  label: string;
  placeholder: string;
}) {
  return (
    <div className="bfl-options">
      <div className="chips">
        {[...new Set([...options, ...selected])].map((value) => (
          <button key={value} type="button" className={`chip ${selected.includes(value) ? 'active' : ''}`} aria-pressed={selected.includes(value)} onClick={() => onToggle(value)}>
            {value}
          </button>
        ))}
      </div>
      <label className="field">
        <span>{label}</span>
        <input value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && draft.trim()) {
            e.preventDefault();
            add();
          }
        }} />
      </label>
      <button type="button" className="btn small" disabled={!draft.trim()} onClick={add}>Hinzufügen</button>
    </div>
  );
}

/** Ein Abschnitt unter „Mehr Angaben“: zu = eine Zeile mit dem, was schon gewählt ist. */
function MoreSection({ title, value, children }: { title: string; value?: string; children: React.ReactNode }) {
  return (
    <details className="bfl-sec">
      {/* AUSKLAPPEN-12 (D-033): der Abschnittskopf bleibt beim Auf- und Zuklappen unter dem Finger */}
      <summary
        onClick={(e) => {
          const sum = e.currentTarget;
          keepOnNextFrame(sum, () => (sum.parentElement instanceof HTMLDetailsElement && sum.parentElement.open ? sum.nextElementSibling : null));
        }}
      >
        <span>{title}</span>
        <small className="muted">{value || 'antippen'}</small>
      </summary>
      <div className="bfl-sec-body">{children}</div>
    </details>
  );
}

/**
 * D-028 Schritt 4: Eine Beschwerde am Körper in 3 Schritten – Wo (Tipp in der 3D-Figur, auch
 * Knochen oder Muskel) · Was · Wie stark (10 … 0, schlecht links, D-021) – dann „Speichern“.
 * Alles Weitere (Bauchfelder, Gefühl, seit wann, Verlauf, schlimmer/besser, Ausstrahlung,
 * Begleitbeschwerden, Schub) steht unter „＋ Mehr Angaben“ auf demselben Blatt. Die Notiz (D-031)
 * steht gleich unter der Stärke.
 * Gespeichert werden dieselben Felder wie im früheren Ablauf mit 8–9 Schritten.
 */
export function BodyFlow({
  regions: initialRegions = [],
  feature: initialFeature,
  onClose,
  onSaved,
  at,
}: {
  regions?: string[];
  feature?: string;
  onClose: () => void;
  onSaved?: (entry: Entry) => void;
  /** Zeitpunkt des Eintrags (Standard: jetzt) – z. B. Mittag eines vergangenen Tages */
  at?: string;
}) {
  const { data, dispatch } = useStore();
  const features = allFeatures(data.bodyFeatures);
  const [regions, setRegions] = useState<string[]>(initialRegions);
  const [feature, setFeature] = useState<string | undefined>(initialFeature);
  const [score, setScore] = useState<number | undefined>();
  const [quality, setQuality] = useState<string[]>([]);
  const [why, setWhy] = useState<string[]>([]);
  const [whyDraft, setWhyDraft] = useState('');
  const [withs, setWiths] = useState<string[]>([]);
  const ref = at ? new Date(at) : new Date();
  const prevOnset = feature && regions[0] ? lastOnset(observationsOf(data.trackers, data.entries), regions[0], feature, ref) : undefined;
  const [onsetChoice, setOnsetChoice] = useState<OnsetChoice | 'same' | undefined>();
  const [onsetDate, setOnsetDate] = useState('');
  const [onsetTime, setOnsetTime] = useState('');
  const [onsetApprox, setOnsetApprox] = useState(false);
  const [onsetMode, setOnsetMode] = useState<Onset['mode']>();
  const [pattern, setPattern] = useState<BodyObservation['pattern']>();
  const [episode, setEpisode] = useState<BodyObservation['episode']>();
  const [daytime, setDaytime] = useState<string[]>([]);
  const [worse, setWorse] = useState<string[]>([]);
  const [better, setBetter] = useState<string[]>([]);
  const [radiates, setRadiates] = useState<string[]>([]);
  // wie bisher: ein bekannter Beginn („wie zuletzt“) wird übernommen, auch ohne „Mehr Angaben“ zu öffnen
  const choice = onsetChoice ?? (prevOnset ? 'same' : undefined);
  const onset: Onset | undefined =
    choice === 'same' && prevOnset
      ? { ...prevOnset, ...(onsetMode ? { mode: onsetMode } : {}) }
      : choice && choice !== 'same'
        ? onsetFrom(choice, ref, { date: onsetDate, time: onsetTime, approx: onsetApprox, mode: onsetMode })
        : undefined;
  const [withDraft, setWithDraft] = useState('');
  const [note, setNote] = useState('');
  const [flare, setFlare] = useState(false);
  const [zones, setZones] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const keep = useKeepInView();
  const belly = regions.some(isBelly);
  const [view, setView] = useState<BodyView>(() => (initialRegions[0] ? viewsOf(initialRegions[0])[0] : 'front'));
  const f = features.find((x) => x.id === feature);

  const steps = mainSteps(f?.graded);
  const [step, setStep] = useState<MainStep>(() => firstStep(initialRegions.length > 0, !!initialFeature, features.find((x) => x.id === initialFeature)?.graded));
  const idx = Math.max(0, steps.indexOf(step));
  const last = idx === steps.length - 1;
  const go = (d: number) => setStep(steps[Math.min(steps.length - 1, Math.max(0, idx + d))]);
  const canSave = regions.length > 0 && !!feature;
  const canNext = step === 'where' ? regions.length > 0 : step === 'what' ? !!feature : true;

  const draft: BodyDraft = {
    score, quality, context: withCustom(why, whyDraft), onset, pattern, episode, daytime, worse, better, radiates,
    with: withCustom(withs, withDraft), note, zones,
  };
  // die Notiz steht nicht unter „Mehr Angaben“ (D-031) und zählt dort nicht mit
  const extras = extraCount({ ...draft, note: '' }, flare);

  // Hat die Person schon etwas eingegeben (mehr als die mitgegebene Stelle/Art)? Dann fragt „Abbrechen“ nach.
  const touched =
    regions.join('|') !== initialRegions.join('|') || feature !== initialFeature || score !== undefined ||
    [quality, why, withs, daytime, worse, better, radiates, zones].some((list) => list.length > 0) ||
    [whyDraft, withDraft, note, onsetDate, onsetTime].some((text) => text.trim() !== '') ||
    onsetChoice !== undefined || onsetApprox || onsetMode !== undefined || pattern !== undefined || episode !== undefined || flare;
  const cancel = async () => {
    if (touched && !(await askConfirm('Eingaben verwerfen?', { okLabel: 'Verwerfen', danger: true }))) return;
    onClose();
  };

  // Im Fenster (Heute › Beschwerden) gibt es nur einen Weg zum Schließen: ✕ – er fragt wie „Abbrechen“ nach.
  const sectionRef = useRef<HTMLElement>(null);
  const [inSheet, setInSheet] = useState(false);
  useLayoutEffect(() => setInSheet(!!sectionRef.current?.closest('.sheet')), []);
  const touchedRef = useRef(touched);
  touchedRef.current = touched;
  useEffect(() => {
    const layer = sectionRef.current?.closest('.sheet-layer');
    if (!layer) return;
    let bypass = false;
    const guard = (e: Event) => {
      if (bypass || !touchedRef.current || document.querySelector('.dialog-backdrop')) return;
      const closer = e instanceof KeyboardEvent
        ? (e.key === 'Escape' ? layer.querySelector<HTMLElement>('.sheet-x') : null)
        : (e.target as Element | null)?.closest?.<HTMLElement>('.sheet-x, .sheet-backdrop');
      if (!closer || !layer.contains(closer)) return;
      e.stopPropagation();
      e.preventDefault();
      void askConfirm('Eingaben verwerfen?', { okLabel: 'Verwerfen', danger: true }).then((ok) => {
        if (!ok) return;
        bypass = true;
        closer.click();
        bypass = false;
      });
    };
    document.addEventListener('click', guard, true);
    window.addEventListener('keydown', guard, true);
    return () => {
      document.removeEventListener('click', guard, true);
      window.removeEventListener('keydown', guard, true);
    };
  }, []);

  // Favoriten und eigene Merkmale gehören zu „Was ist dort?“ (vorher im Stellen-Fenster der 3D-Ansicht)
  const [newFeature, setNewFeature] = useState('');
  const favRegion = regions.length === 1 ? regions[0] : undefined;
  const isFav = (id: string) => !!favRegion && (data.bodyFavorites ?? []).some((x) => x.region === favRegion && x.feature === id);
  const addFeature = () => {
    const label = newFeature.trim();
    if (!label) return;
    const id = `eigen-${label.toLocaleLowerCase('de-DE').replace(/[^a-zäöüß0-9]+/g, '-')}`;
    if (!features.some((x) => x.id === id)) dispatch({ type: 'bodyFeature/add', id, label });
    setNewFeature('');
    setFeature(id);
    setStep('strength');
  };

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const toggle2 = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = () => {
    if (!canSave) return;
    let t = mainTracker(data.trackers);
    if (!t) {
      t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
      dispatch({ type: 'tracker/save', tracker: t });
    }
    const body = draftObservations(regions, feature!, f?.graded, draft);
    const entry: Entry = { id: uid(), trackerId: t.id, timestamp: at ?? new Date().toISOString(), values: {}, body, ...(flare ? { flare: true } : {}) };
    dispatch({ type: 'entry/save', entry });
    onSaved?.(entry);
    onClose();
  };

  const TITLE: Record<MainStep, string> = { where: 'Wo genau?', what: 'Was ist dort?', strength: 'Wie stark?' };

  return (
    <section ref={sectionRef} className={`card body-flow ${inSheet ? 'in-sheet' : ''}`} data-dirty={regions.length || feature ? 'true' : undefined} data-touched={touched ? 'true' : undefined} aria-label="Beschwerde eintragen">
      <div className="bfl-head">
        {!inSheet && <button type="button" className="btn ghost small" onClick={() => void cancel()}>Abbrechen</button>}
        <h2>{TITLE[step]}</h2>
        <span className="muted small">Schritt {idx + 1} von {steps.length}</span>
      </div>
      <div className="bfl-steps" aria-hidden>
        {steps.map((s, i) => (
          <i key={s} className={i <= idx ? 'on' : ''} />
        ))}
      </div>
      {(regions.length > 0 || feature) && step !== 'where' && (
        <p className="bfl-summary muted small">
          {regions.map(regionName).join(', ')}
          {f ? ` · ${f.label}` : ''}
          {score !== undefined ? ` · ${score}/10` : ''}
        </p>
      )}

      {step === 'where' && (
        <>
          <BodyViewer view={view} selected={regions} onPick={(r) => toggle(regions, setRegions, r)} onViewChange={setView} />
          <p className="muted small center">{regions.length ? `Gewählt: ${regions.map(regionName).join(', ')}` : 'Tippe auf die Stelle – auch mehrere. Unter „Muskeln“ und „Knochen“ einzeln.'}</p>
        </>
      )}

      {step === 'what' && (
        <>
          <div className="bfl-tiles">
            {features.map((x) => (
              <div key={x.id} className="bfl-tile-wrap">
                <button
                  type="button"
                  className={`bfl-tile ${feature === x.id ? 'on' : ''}`}
                  aria-pressed={feature === x.id}
                  style={{ '--cat': kindColor(x.id) } as React.CSSProperties}
                  onClick={() => {
                    setFeature(x.id);
                    if (x.graded !== false) setStep('strength');
                  }}
                >
                  {x.label}
                </button>
                {favRegion && (
                  <button
                    type="button"
                    className={`bfl-star rp-star ${isFav(x.id) ? 'on' : ''}`}
                    aria-label={`${x.label} als Favorit`}
                    aria-pressed={isFav(x.id)}
                    onClick={() => dispatch({ type: 'bodyFavorite/toggle', region: favRegion, feature: x.id })}
                  >
                    {isFav(x.id) ? '★' : '☆'}
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="rp-new bfl-new">
            <input
              value={newFeature}
              placeholder="Eigenes, z. B. Knacken"
              onChange={(e) => setNewFeature(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addFeature();
                }
              }}
              aria-label="Eigenes Merkmal"
            />
            <button type="button" className="btn small" disabled={!newFeature.trim()} onClick={addFeature}>＋ anlegen</button>
          </div>
        </>
      )}

      {step === 'strength' && (
        <div className="bfl-score">
          <div className="bfl-score-head">
            <span>{score === undefined ? 'bitte wählen' : SCORE_WORD(score)}</span>
            {/* Farbe über --c: im hellen Design als Fläche hinter dunkler Zahl (22-c-koerper.css) */}
            <b style={score ? ({ '--c': SCORE_COLOR(score) } as React.CSSProperties) : undefined}>{score ?? '–'}/10</b>
          </div>
          {/* wie überall: schlecht (stark) links, gut (keine) rechts (D-021). Smooth: die Worte stehen
              in den Tasten „10“ und „0“ selbst – so passen sie bei jedem Umbruch zur richtigen Zahl. */}
          <div className="bfl-score-nums" role="group" aria-label="Stärke von 10 bis 0">
            {Array.from({ length: 11 }, (_, i) => 10 - i).map((n) => (
              <button
                key={n}
                type="button"
                className={`sr-btn ${score === n ? 'on' : ''} ${n === 10 || n === 0 ? 'has-cap' : ''}`}
                style={{ '--c': SCORE_COLOR(n) } as React.CSSProperties}
                aria-pressed={score === n}
                aria-label={n === 10 ? '10 – sehr stark' : n === 0 ? '0 – keine' : undefined}
                data-cap={n === 10 ? 'sehr stark' : n === 0 ? 'keine' : undefined}
                onClick={() => setScore(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* D-031: eigene Worte gleich beim Wie stark – nicht erst unter „Mehr Angaben“ */}
      {last && canSave && (
        <NoteLine id="bfl-note" label={`Notiz zu ${regions.map(regionName).join(', ')}${f ? ` · ${f.label}` : ''}`} value={note} onChange={setNote} placeholder="In eigenen Worten, z. B. „beim Treppensteigen schlimmer“" />
      )}

      {last && canSave && (
        <button
          type="button"
          className="bfl-more-toggle"
          aria-expanded={more}
          onClick={(e) => {
            const btn = e.currentTarget;
            keep(btn, more ? undefined : { reveal: () => btn.nextElementSibling });
            setMore((m) => !m);
          }}
        >
          <span>
            {more ? '− Weniger Angaben' : '＋ Mehr Angaben'}
            {!more && <small className="muted"> (seit wann, Gefühl, schlimmer/besser …)</small>}
          </span>
          {extras > 0 && <span className="bfl-more-count">{extras}</span>}
        </button>
      )}

      {last && canSave && more && (
        <div className="bfl-more" aria-label="Mehr Angaben" role="group">
          {belly && (
            <MoreSection title="Wo im Bauch?" value={zones.length ? `Feld ${[...zones].sort().join(', ')}` : ''}>
            <div className="bfl-zone" style={{ '--zone-on': ZONE_COLOR } as React.CSSProperties}>
              <p className="muted small center">Wie auf dem Arztbogen: Blick von vorne, deine rechte Seite ist links im Bild.</p>
              <BodyMapSvg kind="abdomen" selected={zones} color={ZONE_COLOR} onToggle={(z) => toggle(zones, setZones, z)} />
              <ul className="bfl-zone-legend">
                {BODY_MAPS.abdomen.regions.map((r) => (
                  <li key={r.id} className={zones.includes(r.id) ? 'on' : ''}>
                    <b>{r.short}</b> {r.label}
                  </li>
                ))}
              </ul>
            </div>
            </MoreSection>
          )}

          {feature === 'schmerz' && (
            <MoreSection title="Wie fühlt es sich an?" value={quality.join(', ')}>
              <div className="chips" role="group" aria-label="Wie fühlt es sich an?">
                {QUALITIES.map((q) => (
                  <button key={q} type="button" className={`chip ${quality.includes(q) ? 'active' : ''}`} aria-pressed={quality.includes(q)} onClick={() => toggle(quality, setQuality, q)}>
                    {q}
                  </button>
                ))}
              </div>
            </MoreSection>
          )}

          <MoreSection title="Seit wann? Wodurch?" value={[onset ? onsetText(onset, ref) : '', ...draft.context!].filter(Boolean).join(' · ')}>
          <div className="chips" role="group" aria-label="Beginn">
            {prevOnset && (
              <button type="button" className={`chip ${choice === 'same' ? 'active' : ''}`} aria-pressed={choice === 'same'} onClick={() => setOnsetChoice('same')}>
                wie zuletzt: {onsetText({ ...prevOnset, mode: undefined }, ref)}
              </button>
            )}
            {([['now', 'gerade eben'], ['today', 'heute'], ['yesterday', 'gestern'], ['date', 'anderes Datum']] as [OnsetChoice, string][]).map(([k, label]) => (
              <button key={k} type="button" className={`chip ${choice === k ? 'active' : ''}`} aria-pressed={choice === k} onClick={() => setOnsetChoice(choice === k ? undefined : k)}>
                {label}
              </button>
            ))}
          </div>
          {choice === 'date' && (
            <label className="field">
              <span>Datum</span>
              <input type="date" max={dayKey(ref)} value={onsetDate} onChange={(e) => setOnsetDate(e.target.value)} />
            </label>
          )}
          {(choice === 'today' || choice === 'yesterday' || choice === 'date') && (
            <label className="field">
              <span>Uhrzeit <small className="muted">(wenn bekannt)</small></span>
              <input type="time" value={onsetTime} onChange={(e) => setOnsetTime(e.target.value)} />
            </label>
          )}
          {choice === 'date' && (
            <label className="check">
              <input type="checkbox" checked={onsetApprox} onChange={(e) => setOnsetApprox(e.target.checked)} /> ungefähr
            </label>
          )}
          {onset && <p className="bfl-hint">{onsetText(onset, ref)}</p>}
          <div className="chips" role="group" aria-label="Wie angefangen">
            {([['sudden', 'plötzlich'], ['gradual', 'allmählich']] as const).map(([k, label]) => (
              <button key={k} type="button" className={`chip ${onsetMode === k ? 'active' : ''}`} aria-pressed={onsetMode === k} onClick={() => setOnsetMode(onsetMode === k ? undefined : k)}>
                {label}
              </button>
            ))}
          </div>
          <h4 className="bfl-sub">Wodurch, vermutlich?</h4>
          <ObservationOptions
            options={CAUSES} selected={why} onToggle={(value) => toggle(why, setWhy, value)}
            label="Anderer Anlass" placeholder="z. B. Umzugskartons getragen"
            draft={whyDraft} setDraft={setWhyDraft} add={() => { setWhy(withCustom(why, whyDraft)); setWhyDraft(''); }}
          />
          </MoreSection>

          <MoreSection title="Wie verläuft es?" value={[PATTERNS.find((p) => p.id === pattern)?.label, pattern === 'episodes' ? EPISODES.find((x) => x.id === episode)?.label : '', ...daytime].filter(Boolean).join(', ')}>
          <div className="chips" role="group" aria-label="Verlauf">
            {PATTERNS.map((p) => (
              <button key={p.id} type="button" className={`chip ${pattern === p.id ? 'active' : ''}`} aria-pressed={pattern === p.id} onClick={() => setPattern(pattern === p.id ? undefined : p.id)}>
                {p.label}
              </button>
            ))}
          </div>
          {pattern === 'episodes' && (
            <div className="chips" role="group" aria-label="Dauer je Episode">
              {EPISODES.map((x) => (
                <button key={x.id} type="button" className={`chip ${episode === x.id ? 'active' : ''}`} aria-pressed={episode === x.id} onClick={() => setEpisode(episode === x.id ? undefined : x.id)}>
                  {x.label}
                </button>
              ))}
            </div>
          )}
          <div className="chips" role="group" aria-label="Tageszeit">
            {DAYTIMES.map((d) => (
              <button key={d} type="button" className={`chip ${daytime.includes(d) ? 'active' : ''}`} aria-pressed={daytime.includes(d)} onClick={() => toggle(daytime, setDaytime, d)}>
                {d}
              </button>
            ))}
          </div>
          </MoreSection>

          <MoreSection title="Schlimmer oder besser?" value={[worse.length ? `schlimmer: ${worse.join(', ')}` : '', better.length ? `besser: ${better.join(', ')}` : ''].filter(Boolean).join(' · ')}>
          <h4 className="bfl-sub">Schlimmer bei</h4>
          <div className="chips" role="group" aria-label="Schlimmer bei">
            {WORSE.map((w) => (
              <button key={w} type="button" className={`chip ${worse.includes(w) ? 'active' : ''}`} aria-pressed={worse.includes(w)} onClick={() => toggle(worse, setWorse, w)}>
                {w}
              </button>
            ))}
          </div>
          <h4 className="bfl-sub">Besser durch</h4>
          <div className="chips" role="group" aria-label="Besser durch">
            {BETTER.map((w) => (
              <button key={w} type="button" className={`chip ${better.includes(w) ? 'active' : ''}`} aria-pressed={better.includes(w)} onClick={() => setBetter(w === 'nichts hilft' ? (better.includes(w) ? [] : [w]) : toggle2(better.filter((x) => x !== 'nichts hilft'), w))}>
                {w}
              </button>
            ))}
          </div>
          </MoreSection>

          <MoreSection title="Strahlt es aus? Und sonst?" value={[...radiates.map(regionName), ...draft.with!].join(', ')}>
          <h4 className="bfl-sub">Strahlt es aus – wohin?</h4>
          <div className="chips" role="group" aria-label="Ausstrahlung">
            {regions.map(mirrorRegion).filter((r) => !regions.includes(r)).concat(radiates.filter((r) => !regions.map(mirrorRegion).includes(r))).map((r) => (
              <button key={r} type="button" className={`chip ${radiates.includes(r) ? 'active' : ''}`} aria-pressed={radiates.includes(r)} onClick={() => toggle(radiates, setRadiates, r)}>
                {regionName(r)}
              </button>
            ))}
          </div>
          <select aria-label="Ausstrahlung hinzufügen" value="" onChange={(e) => e.target.value && !radiates.includes(e.target.value) && setRadiates([...radiates, e.target.value])}>
            <option value="">{radiates.length ? '＋ weitere Stelle' : 'strahlt nicht aus / Stelle wählen'}</option>
            {[...REGIONS].filter((r) => !regions.includes(r.id)).sort((a, b) => a.label.localeCompare(b.label, 'de')).map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
          <h4 className="bfl-sub">Ist noch etwas da?</h4>
          <ObservationOptions
            options={COMPANIONS} selected={withs} onToggle={(value) => toggle(withs, setWiths, value)}
            label="Eigene Begleitbeschwerde" placeholder="z. B. Kribbeln in der Hand"
            draft={withDraft} setDraft={setWithDraft} add={() => { setWiths(withCustom(withs, withDraft)); setWithDraft(''); }}
          />
          </MoreSection>

          <MoreSection title="Schub" value={flare ? 'als Schub markiert' : ''}>
          <label className="bfl-flare">
            <span>
              <b>Als Schub markieren</b>
              <small className="muted">Schübe stehen hervorgehoben auf „Heute“ und im Blatt für den Arzt.</small>
            </span>
            <input type="checkbox" role="switch" checked={flare} onChange={(e) => setFlare(e.target.checked)} />
          </label>
          </MoreSection>
        </div>
      )}

      <div className="bfl-actions">
        {idx > 0 ? (
          <button type="button" className="btn bfl-step-back" onClick={() => go(-1)}>‹ Schritt zurück</button>
        ) : (
          <span />
        )}
        {last ? (
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            <Doodle name="check" size={18} /> Speichern
          </button>
        ) : (
          <button type="button" className="btn primary" disabled={!canNext} onClick={() => go(1)}>
            Weiter
          </button>
        )}
      </div>
    </section>
  );
}
