import { useState } from 'react';
import { BodyViewer } from '../../components/BodyViewer';
import { Doodle } from '../../components/Doodle';
import { askConfirm } from '../../components/confirm';
import { COMPANIONS, QUALITIES, allFeatures } from '../../core/body/features';
import { BETTER, CAUSES, DAYTIMES, EPISODES, PATTERNS, WORSE, lastOnset, onsetFrom, onsetText, type OnsetChoice } from '../../core/body/anamnesis';
import { observationsOf } from '../../core/body/observations';
import { REGIONS, mirrorRegion } from '../../core/body/regions';
import { dayKey } from '../../core/model/dates';
import { isBelly, levelFromScore, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { BodyMapSvg } from '../../components/BodyMap';
import { BODY_MAPS } from '../../core/fields/bodyMaps';
import { TEMPLATES, trackerFromTemplate } from '../../core/fields/templates';
import { uid } from '../../core/model/id';
import type { BodyObservation, Entry, Onset } from '../../core/model/types';
import { useStore } from '../../state/store';
import { severityColor } from '../../components/fieldInputs';

type StepKey = 'where' | 'zone' | 'what' | 'strength' | 'quality' | 'onset' | 'course' | 'factors' | 'with' | 'note';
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

/**
 * Eine Beschwerde an einer Körperstelle Schritt für Schritt eintragen (B2, angelehnt an SOCRATES):
 * Wo → Was → Wie stark (0–10) → Wie fühlt es sich an → Seit wann/wie begonnen/wodurch → Verlauf →
 * schlimmer/besser → Ausstrahlung & Begleitbeschwerden → Notiz & Schub.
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
  const belly = regions.some(isBelly);
  const [view, setView] = useState<BodyView>(() => (initialRegions[0] ? viewsOf(initialRegions[0])[0] : 'front'));
  const f = features.find((x) => x.id === feature);

  // Solange die Art offen ist, zählt der längste Weg (mit „Wie fühlt es sich an?“) –
  // die Gesamtzahl kann dann nur noch kleiner werden, nie springen (Durchsicht).
  const steps: StepKey[] = ['where', ...(belly ? (['zone'] as StepKey[]) : []), ...(initialFeature ? [] : (['what'] as StepKey[])), ...(f?.graded !== false ? (['strength'] as StepKey[]) : []), ...(!feature || feature === 'schmerz' ? (['quality'] as StepKey[]) : []), 'onset', 'course', 'factors', 'with', 'note'];
  const [step, setStep] = useState<StepKey>(initialRegions.some(isBelly) ? 'zone' : initialRegions.length ? (initialFeature ? (f?.graded === false ? 'onset' : 'strength') : 'what') : 'where');
  const idx = Math.max(0, steps.indexOf(step));
  const go = (d: number) => setStep(steps[Math.min(steps.length - 1, Math.max(0, idx + d))]);
  const canSave = regions.length > 0 && !!feature;
  const canNext = step === 'where' ? regions.length > 0 : step === 'what' ? !!feature : true;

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

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const toggle2 = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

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
      if (onset) o.onset = onset;
      if (pattern) o.pattern = pattern;
      if (pattern === 'episodes' && episode) o.episode = episode;
      if (daytime.length) o.daytime = daytime;
      if (worse.length) o.worse = worse;
      if (better.length) o.better = better;
      const rad = radiates.filter((r) => r !== region);
      if (rad.length) o.radiates = rad;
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
    onset: 'Seit wann?',
    course: 'Wie verläuft es?',
    factors: 'Schlimmer oder besser?',
    with: 'Strahlt es aus? Und sonst?',
    note: 'Noch etwas dazu?',
  };

  return (
    <section className="card body-flow" data-dirty={regions.length || feature ? 'true' : undefined} aria-label="Beschwerde eintragen">
      <div className="bfl-head">
        <button type="button" className="btn ghost small" onClick={() => void cancel()}>Abbrechen</button>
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
          <BodyViewer view={view} selected={regions} onPick={(r) => toggle(regions, setRegions, r)} onViewChange={setView} />
          <p className="muted small center">{regions.length ? `Gewählt: ${regions.map(regionName).join(', ')}` : 'Tippe auf die Stelle – auch mehrere.'}</p>
        </>
      )}

      {step === 'zone' && (
        <div className="bfl-zone" style={{ '--zone-on': ZONE_COLOR } as React.CSSProperties}>
          <p className="muted small center">Wie auf dem Arztbogen: Blick von vorne, deine rechte Seite ist links im Bild. Tippe ein oder mehrere Felder an.</p>
          <BodyMapSvg kind="abdomen" selected={zones} color={ZONE_COLOR} onToggle={(z) => toggle(zones, setZones, z)} />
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
                setStep(x.graded ? 'strength' : 'onset');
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
            <span>{score === undefined ? 'bitte wählen' : SCORE_WORD(score)}</span>
            {/* Farbe über --c: im hellen Design als Fläche hinter dunkler Zahl (22-c-koerper.css) */}
            <b style={score ? ({ '--c': SCORE_COLOR(score) } as React.CSSProperties) : undefined}>{score ?? '–'}/10</b>
          </div>
          {/* wie überall: schlecht (stark) links, gut (keine) rechts */}
          <input type="range" dir="rtl" min={0} max={10} step={1} value={score ?? 0} aria-label="Stärke von 0 bis 10" onChange={(e) => setScore(Number(e.target.value))} className="bfl-range" />
          <div className="bfl-score-scale muted small">
            <span>sehr stark</span>
            <span>mittel</span>
            <span>keine</span>
          </div>
          <div className="bfl-score-nums">
            {Array.from({ length: 11 }, (_, i) => 10 - i).map((n) => (
              <button key={n} type="button" className={`sr-btn ${score === n ? 'on' : ''}`} style={{ '--c': SCORE_COLOR(n) } as React.CSSProperties} aria-pressed={score === n} onClick={() => setScore(n)}>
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

      {step === 'onset' && (
        <div className="bfl-block">
          <div className="chips" role="group" aria-label="Beginn">
            {prevOnset && (
              <button type="button" className={`chip ${choice === 'same' ? 'active' : ''}`} aria-pressed={choice === 'same'} onClick={() => setOnsetChoice('same')}>
                wie zuletzt: {onsetText({ ...prevOnset, mode: undefined }, ref)}
              </button>
            )}
            {([['now', 'gerade eben'], ['today', 'heute'], ['yesterday', 'gestern'], ['date', 'anderes Datum']] as [OnsetChoice, string][]).map(([k, label]) => (
              <button key={k} type="button" className={`chip ${choice === k ? 'active' : ''}`} aria-pressed={choice === k} onClick={() => setOnsetChoice(k)}>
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

          <h3 className="bfl-sub">Wie hat es angefangen?</h3>
          <div className="chips" role="group" aria-label="Wie angefangen">
            {([['sudden', 'plötzlich'], ['gradual', 'allmählich']] as const).map(([k, label]) => (
              <button key={k} type="button" className={`chip ${onsetMode === k ? 'active' : ''}`} aria-pressed={onsetMode === k} onClick={() => setOnsetMode(onsetMode === k ? undefined : k)}>
                {label}
              </button>
            ))}
          </div>

          <h3 className="bfl-sub">Wodurch, vermutlich?</h3>
          <ObservationOptions
            options={CAUSES} selected={why} onToggle={(value) => toggle(why, setWhy, value)}
            label="Anderer Anlass" placeholder="z. B. Umzugskartons getragen"
            draft={whyDraft} setDraft={setWhyDraft} add={() => { setWhy(withCustom(why, whyDraft)); setWhyDraft(''); }}
          />
        </div>
      )}

      {step === 'course' && (
        <div className="bfl-block">
          <div className="bfl-tiles">
            {PATTERNS.map((p) => (
              <button key={p.id} type="button" className={`bfl-tile ${pattern === p.id ? 'on' : ''}`} aria-pressed={pattern === p.id} onClick={() => setPattern(pattern === p.id ? undefined : p.id)}>
                {p.label}
              </button>
            ))}
          </div>
          {pattern === 'episodes' && (
            <>
              <h3 className="bfl-sub">Wie lange jeweils?</h3>
              <div className="chips" role="group" aria-label="Dauer je Episode">
                {EPISODES.map((x) => (
                  <button key={x.id} type="button" className={`chip ${episode === x.id ? 'active' : ''}`} aria-pressed={episode === x.id} onClick={() => setEpisode(episode === x.id ? undefined : x.id)}>
                    {x.label}
                  </button>
                ))}
              </div>
            </>
          )}
          <h3 className="bfl-sub">Wann am Tag?</h3>
          <div className="chips" role="group" aria-label="Tageszeit">
            {DAYTIMES.map((d) => (
              <button key={d} type="button" className={`chip ${daytime.includes(d) ? 'active' : ''}`} aria-pressed={daytime.includes(d)} onClick={() => toggle(daytime, setDaytime, d)}>
                {d}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'factors' && (
        <div className="bfl-block">
          <h3 className="bfl-sub">Schlimmer bei</h3>
          <div className="chips" role="group" aria-label="Schlimmer bei">
            {WORSE.map((w) => (
              <button key={w} type="button" className={`chip ${worse.includes(w) ? 'active' : ''}`} aria-pressed={worse.includes(w)} onClick={() => toggle(worse, setWorse, w)}>
                {w}
              </button>
            ))}
          </div>
          <h3 className="bfl-sub">Besser durch</h3>
          <div className="chips" role="group" aria-label="Besser durch">
            {BETTER.map((w) => (
              <button key={w} type="button" className={`chip ${better.includes(w) ? 'active' : ''}`} aria-pressed={better.includes(w)} onClick={() => setBetter(w === 'nichts hilft' ? (better.includes(w) ? [] : [w]) : toggle2(better.filter((x) => x !== 'nichts hilft'), w))}>
                {w}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'with' && (
        <div className="bfl-block">
          <h3 className="bfl-sub">Strahlt es aus – wohin?</h3>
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
          <h3 className="bfl-sub">Ist noch etwas da?</h3>
          <ObservationOptions
            options={COMPANIONS} selected={withs} onToggle={(value) => toggle(withs, setWiths, value)}
            label="Eigene Begleitbeschwerde" placeholder="z. B. Kribbeln in der Hand"
            draft={withDraft} setDraft={setWithDraft} add={() => { setWiths(withCustom(withs, withDraft)); setWithDraft(''); }}
          />
        </div>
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
              {step === 'where' || step === 'what' || (step === 'zone' && zones.length) || (step === 'strength' && score !== undefined) || (step === 'quality' && quality.length) || (step === 'onset' && (onset || onsetMode || why.length || whyDraft.trim())) || (step === 'course' && (pattern || daytime.length)) || (step === 'factors' && (worse.length || better.length)) || (step === 'with' && (radiates.length || withs.length || withDraft.trim())) ? 'Weiter' : 'Überspringen'}
            </button>
          </span>
        )}
      </div>
    </section>
  );
}
