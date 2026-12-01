import { useState } from 'react';
import { BodyViewer } from '../../components/BodyViewer';
import { Doodle } from '../../components/Doodle';
import { COMPANIONS, CONTEXTS, QUALITIES, TRIGGERS, allFeatures } from '../../core/body/features';
import { isBelly, levelFromScore, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { BodyMapSvg } from '../../components/BodyMap';
import { BODY_MAPS } from '../../core/fields/bodyMaps';
import { TEMPLATES, trackerFromTemplate } from '../../core/fields/templates';
import { uid } from '../../core/model/id';
import type { BodyObservation, Entry } from '../../core/model/types';
import { useStore } from '../../state/store';
import { severityColor } from '../../components/fieldInputs';

type StepKey = 'where' | 'zone' | 'what' | 'strength' | 'quality' | 'why' | 'with' | 'note';
const VIEWS: { key: BodyView; label: string }[] = [
  { key: 'front', label: 'Vorne' },
  { key: 'back', label: 'Hinten' },
  { key: 'right', label: 'Rechts' },
  { key: 'left', label: 'Links' },
];
const SCORE_WORD = (n: number) => (n === 0 ? 'keine' : n <= 2 ? 'sehr leicht' : n <= 4 ? 'leicht' : n <= 6 ? 'mittel' : n <= 8 ? 'stark' : 'sehr stark');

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

/**
 * Eine Beschwerde an einer Körperstelle Schritt für Schritt eintragen:
 * Wo → Was → Wie stark (0–10) → Wie fühlt es sich an → Wann/wodurch → Was noch → Notiz & Schub.
 * Jeder Schritt lässt sich überspringen; „Speichern“ geht ab Schritt 2 jederzeit.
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
  const [withDraft, setWithDraft] = useState('');
  const [note, setNote] = useState('');
  const [flare, setFlare] = useState(false);
  const [zones, setZones] = useState<string[]>([]);
  const belly = regions.some(isBelly);
  const [view, setView] = useState<BodyView>(() => (initialRegions[0] ? viewsOf(initialRegions[0])[0] : 'front'));
  const f = features.find((x) => x.id === feature);

  const steps: StepKey[] = ['where', ...(belly ? (['zone'] as StepKey[]) : []), ...(initialFeature ? [] : (['what'] as StepKey[])), ...(f?.graded !== false ? (['strength'] as StepKey[]) : []), ...(feature === 'schmerz' ? (['quality'] as StepKey[]) : []), 'why', 'with', 'note'];
  const [step, setStep] = useState<StepKey>(initialRegions.some(isBelly) ? 'zone' : initialRegions.length ? (initialFeature ? (f?.graded === false ? 'why' : 'strength') : 'what') : 'where');
  const idx = Math.max(0, steps.indexOf(step));
  const go = (d: number) => setStep(steps[Math.min(steps.length - 1, Math.max(0, idx + d))]);
  const canSave = regions.length > 0 && !!feature;
  const canNext = step === 'where' ? regions.length > 0 : step === 'what' ? !!feature : true;

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = () => {
    if (!canSave) return;
    let t = data.trackers.find((x) => x.quick && !x.archived && !x.demo) ?? data.trackers.find((x) => !x.archived);
    if (!t) {
      t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
      dispatch({ type: 'tracker/save', tracker: t });
    }
    const context = withCustom(why, whyDraft);
    const companions = withCustom(withs, withDraft);
    const body: BodyObservation[] = regions.map((region) => {
      const o: BodyObservation = { region, feature: feature! };
      if (score !== undefined && f?.graded !== false) {
        o.score = score;
        const l = levelFromScore(score);
        if (l !== undefined) o.level = l;
      }
      if (quality.length) o.quality = quality;
      if (context.length) o.context = context;
      if (companions.length) o.with = companions;
      if (note.trim()) o.note = note.trim();
      if (isBelly(region) && zones.length) o.zones = [...zones].sort();
      return o;
    });
    const entry: Entry = { id: uid(), trackerId: t.id, timestamp: at ?? new Date().toISOString(), values: {}, body, ...(flare ? { flare: true } : {}) };
    dispatch({ type: 'entry/save', entry });
    onSaved?.(entry);
    onClose();
  };

  const TITLE: Record<StepKey, string> = {
    where: 'Wo genau?',
    zone: 'Wo im Bauch?',
    what: 'Was ist dort?',
    strength: 'Wie stark?',
    quality: 'Wie fühlt es sich an?',
    why: 'Wann oder wodurch?',
    with: 'Ist noch etwas anderes da?',
    note: 'Noch etwas dazu?',
  };

  return (
    <section className="card body-flow" data-dirty={regions.length || feature ? 'true' : undefined} aria-label="Beschwerde eintragen">
      <div className="bfl-head">
        <button type="button" className="btn ghost small" onClick={onClose}>Abbrechen</button>
        <h2>{TITLE[step]}</h2>
        <span className="muted small">{idx + 1}/{steps.length}</span>
      </div>
      <div className="bfl-progress" aria-hidden>
        <i style={{ width: `${((idx + 1) / steps.length) * 100}%` }} />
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
          <div className="seg small bfl-views" role="tablist" aria-label="Ansicht">
            {VIEWS.map((v) => (
              <button key={v.key} role="tab" aria-selected={view === v.key} className={view === v.key ? 'active' : ''} onClick={() => setView(v.key)}>
                {v.label}
              </button>
            ))}
          </div>
          <BodyViewer view={view} selected={regions} onPick={(r) => toggle(regions, setRegions, r)} />
          <p className="muted small center">{regions.length ? `Gewählt: ${regions.map(regionName).join(', ')}` : 'Tippe auf die Stelle – auch mehrere.'}</p>
        </>
      )}

      {step === 'zone' && (
        <div className="bfl-zone">
          <p className="muted small center">Wie auf dem Arztbogen: Blick von vorne, deine rechte Seite ist links im Bild. Tippe ein oder mehrere Felder an.</p>
          <BodyMapSvg kind="abdomen" selected={zones} color="#E8835F" onToggle={(z) => toggle(zones, setZones, z)} />
          <ul className="bfl-zone-legend">
            {BODY_MAPS.abdomen.regions.map((r) => (
              <li key={r.id} className={zones.includes(r.id) ? 'on' : ''}>
                <b>{r.short}</b> {r.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === 'what' && (
        <div className="bfl-tiles">
          {features.map((x) => (
            <button
              key={x.id}
              type="button"
              className={`bfl-tile ${feature === x.id ? 'on' : ''}`}
              style={{ '--cat': x.color } as React.CSSProperties}
              onClick={() => {
                setFeature(x.id);
                setStep(x.graded ? 'strength' : 'why');
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}

      {step === 'strength' && (
        <div className="bfl-score">
          <div className="bfl-score-head">
            <span>{SCORE_WORD(score ?? 0)}</span>
            <b style={{ color: score ? severityColor(score / 10) : undefined }}>{score ?? '–'}/10</b>
          </div>
          <input type="range" min={0} max={10} step={1} value={score ?? 0} aria-label="Stärke von 0 bis 10" onChange={(e) => setScore(Number(e.target.value))} className="bfl-range" />
          <div className="bfl-score-scale muted small">
            <span>keine</span>
            <span>mittel</span>
            <span>sehr stark</span>
          </div>
          <div className="bfl-score-nums">
            {Array.from({ length: 11 }, (_, n) => (
              <button key={n} type="button" className={`sr-btn ${score === n ? 'on' : ''}`} style={{ '--c': n === 0 ? '#3bb5aa' : severityColor(n / 10) } as React.CSSProperties} aria-pressed={score === n} onClick={() => setScore(n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'quality' && (
        <div className="bfl-tiles">
          {QUALITIES.map((q) => (
            <button key={q} type="button" className={`bfl-tile ${quality.includes(q) ? 'on' : ''}`} onClick={() => toggle(quality, setQuality, q)}>
              {q}
            </button>
          ))}
        </div>
      )}

      {step === 'why' && (
        <ObservationOptions
          options={[...CONTEXTS, ...TRIGGERS]} selected={why} onToggle={(value) => toggle(why, setWhy, value)}
          label="Eigener Umstand oder Auslöser" placeholder="z. B. im Sitzen bei Büroarbeit"
          draft={whyDraft} setDraft={setWhyDraft} add={() => { setWhy(withCustom(why, whyDraft)); setWhyDraft(''); }}
        />
      )}

      {step === 'with' && (
        <ObservationOptions
          options={COMPANIONS} selected={withs} onToggle={(value) => toggle(withs, setWiths, value)}
          label="Eigene Begleitbeschwerde" placeholder="z. B. Kribbeln in der Hand"
          draft={withDraft} setDraft={setWithDraft} add={() => { setWiths(withCustom(withs, withDraft)); setWithDraft(''); }}
        />
      )}

      {step === 'note' && (
        <>
          <textarea className="bfl-note" rows={3} value={note} placeholder="Optional, z. B. „beim Treppensteigen schlimmer“" onChange={(e) => setNote(e.target.value)} aria-label="Notiz" />
          <label className="bfl-flare">
            <span>
              <b>Als Schub markieren</b>
              <small className="muted">Schübe stehen hervorgehoben auf „Heute“ und im Arztbericht.</small>
            </span>
            <input type="checkbox" role="switch" checked={flare} onChange={(e) => setFlare(e.target.checked)} />
          </label>
        </>
      )}

      <div className="bfl-actions">
        {idx > 0 ? (
          <button type="button" className="btn" onClick={() => go(-1)}>Zurück</button>
        ) : (
          <span />
        )}
        {step === 'note' ? (
          <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
            <Doodle name="check" size={18} /> Speichern
          </button>
        ) : (
          <span className="inline">
            {canSave && step !== 'where' && step !== 'what' && (
              <button type="button" className="btn ghost" onClick={save}>Speichern</button>
            )}
            <button type="button" className="btn primary" disabled={!canNext} onClick={() => go(1)}>
              {step === 'where' || step === 'what' || (step === 'zone' && zones.length) || (step === 'strength' && score !== undefined) || (step === 'quality' && quality.length) || (step === 'why' && (why.length || whyDraft.trim())) || (step === 'with' && (withs.length || withDraft.trim())) ? 'Weiter' : 'Überspringen'}
            </button>
          </span>
        )}
      </div>
    </section>
  );
}
