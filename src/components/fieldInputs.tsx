import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { useEntryAt, useEntryClock, useEntryDay } from './entryContext';
import { useEntryMoment, useRecentValues, useWakeStart } from './entryPreset';
import { clockOf, lastHint, nowAllowed, presetFor, recentChips, startFor } from '../core/fields/presets';
import { BODY_MAPS } from '../core/fields/bodyMaps';
import { rangeAgoChips, rangeWheelStart } from '../core/diary/rangeChips';
import { rankSuggestions, suggestionHistory } from '../core/diary/suggestions';
import { diaryDay } from '../core/model/dates';
import { AGGREGATION_LABELS, FIELD_TYPES, fmtLevel, formatDuration, isTimeRange, itemName, listItems, rangeMinutes, scaleLevels, withLevels, polarityOf } from '../core/fields/fieldTypes';
import { useDragReorder } from '../features/builder/useDragReorder';
import { foodGroupsOfList, isFoodField } from '../core/analysis/foodGroups';
import type { Aggregation, BodyMapKind, FieldConfig, FieldDef, FieldType, FieldValue, Polarity, ScaleLevel } from '../core/model/types';
import { BodyMapSvg } from './BodyMap';
import { LevelButtons } from './LevelButtons';

/** Ampelfarbe für einen Schweregrad 0 (gut) … 1 (schlecht). */
/** Stärke 0 … 1 → Salbei → Senf → Terrakotta (sanft statt Ampel). */
export function severityColor(t: number): string {
  const stops = [
    [129, 178, 154], // #81B29A
    [233, 180, 76], // #E9B44C
    [217, 100, 74], // #D9644A
  ];
  const x = Math.max(0, Math.min(1, t)) * 2;
  const i = Math.min(1, Math.floor(x));
  const f = x - i;
  const [a, b] = [stops[i], stops[i + 1]];
  // mit Kommas: versteht auch die 3D-Figur (THREE.Color), nicht nur CSS
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(', ')})`;
}

/**
 * UI-Hälfte der Feldtyp-Registry: Eingabe-Komponente und
 * Konfigurations-Editor je Feldtyp. `Record<FieldType, …>` erzwingt,
 * dass jeder Baustein beides besitzt.
 */

interface InputProps {
  field: FieldDef;
  value: FieldValue;
  onChange: (v: FieldValue) => void;
  id: string;
}

interface ConfigProps {
  config: FieldConfig;
  onChange: (patch: Partial<FieldConfig>) => void;
}

function NumberInput({ field, value, onChange, id }: InputProps) {
  const { min, max, step, unit } = field.config;
  const num = typeof value === 'number' ? value : null;
  // D-039: das erste +/− beginnt beim eigenen letzten Wert (vor dem Eintragszeitpunkt), sonst beim typischen Wert
  const preset = presetFor(field);
  const at = useEntryMoment(preset);
  const recent = useRecentValues(preset ? field.id : undefined, at.ref);
  const last = recent.find((r) => typeof r.v === 'number');
  const start = preset ? startFor(preset, { isToday: at.isToday, now: at.now, recent: recent.map((r) => r.v), min, max }) : undefined;
  const bump = (d: number) => {
    const s = step ?? 1;
    const base = num ?? (typeof start === 'number' ? start : min ?? 0);
    let n = Math.round((base + d * s) * 1000) / 1000;
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    onChange(n);
  };
  return (
    <>
    <div className="number-input">
      <button type="button" className="btn ghost" onClick={() => bump(-1)} aria-label="weniger">−</button>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step ?? 'any'}
        value={num ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      />
      <button type="button" className="btn ghost" onClick={() => bump(1)} aria-label="mehr">+</button>
      {unit && <span className="unit">{unit}</span>}
    </div>
      {/* nur ein grauer Hinweis, kein Wert: gespeichert wird erst, was man tippt */}
      {preset && num === null && last && (
        <small className="muted number-last">{lastHint(last.v as number, last.t, unit, at)}</small>
      )}
    </>
  );
}

function ScaleInput({ field, value, onChange, id }: InputProps) {
  return (
    <LevelButtons
      id={id}
      label={field.label}
      levels={scaleLevels(field.config)}
      polarity={polarityOf(field)}
      value={typeof value === 'number' ? value : undefined}
      onChange={(v) => onChange(v ?? null)}
    />
  );
}

/**
 * Zeitraum von–bis (Beschwerde), K2 (D-039):
 * - heute „jetzt“ und für „von“ „vor 30 Min · vor 1 Std · vor 2 Std“; beim Nachtragen nichts davon.
 * - Ein Tipp auf ein leeres Rad setzt die Uhrzeit des Eintrags (beim Nachtragen also nicht jetzt), „bis“ nie vor „von“.
 * - „hält noch an“: „bis“ bleibt leer – so wird es gespeichert. Der Chip ist erst gewählt, wenn man ihn antippt (ein nur
 *   gesetztes „von“ sieht nicht wie eine Antwort zu „bis“ aus, D-039 (9)); heute liegt der Startwert von „bis“ nie nach jetzt.
 * - „seit dem Aufwachen“ fragt die Aufwachzeit mit dem Startwert aus F3 (Wecker vom Vorabend, letzte Aufwachzeit, 07:00).
 *   Felder mit `fromWake`: das Rad „von“ startet bei der Aufwachzeit – nur Startwert, nichts vorausgefüllt (D-039 (1)).
 */
function TimeRangeInput({ field, value, onChange, id }: InputProps) {
  const v = isTimeRange(value) ? value : { from: '', to: '' };
  const now = () => clockOf(new Date());
  // D-039: „jetzt“ und „vor …“ nur am heutigen Tag – beim Nachtragen wären es falsche Uhrzeiten
  const at = useEntryMoment();
  const showNow = nowAllowed(undefined, at);
  const ago = showNow ? rangeAgoChips(new Date()) : [];
  /** „hält noch an“ angetippt – oder beim Öffnen schon so gespeichert (Bearbeiten) */
  const [ongoingTap, setOngoingTap] = useState(() => !!v.from && !v.to);
  const ongoing = ongoingTap && !!v.from && !v.to;
  // „Speichern und weiter“ leert das Formular, ohne das Feld neu aufzubauen: ohne „von“ gilt auch „hält noch an“ nicht mehr
  useEffect(() => {
    if (!v.from) setOngoingTap(false);
  }, [v.from]);
  const d = rangeMinutes(v);
  const { data, dispatch } = useStore();
  const day = useEntryDay();
  const wake = data.health?.[day]?.wake;
  const [askWake, setAskWake] = useState(false);
  // F3: dasselbe Rad wie „Wann bist du aufgewacht?“ – Wecker vom Vorabend, letzte Aufwachzeit, sonst 07:00
  const wakeStart = useWakeStart(day);
  const [wakeDraft, setWakeDraft] = useState('');
  const useWake = () => {
    if (wake) onChange({ ...v, from: wake });
    else {
      setWakeDraft(wakeStart());
      setAskWake(true);
    }
  };
  return (
    <div className="timerange-wrap">
    <div className="timerange" id={id}>
      <div className="tr-part" role="group" aria-label="von">
        <small aria-hidden>von</small>
        <span className="inline">
          <TapTimeInput label="von" value={v.from} onChange={(x) => onChange({ ...v, from: x })} start={() => (field.config.fromWake && wake ? wake : rangeWheelStart('from', at.ref))} clearLabel="Beginn entfernen" />
        </span>
        {showNow && (
          <span className="chips tr-chips">
            <button type="button" className="chip small" onClick={() => onChange({ ...v, from: now() })}>jetzt</button>
            {ago.map((c) => (
              <button key={c.label} type="button" className={`chip small ${v.from === c.clock ? 'active' : ''}`} onClick={() => onChange({ ...v, from: c.clock })}>
                {c.label}
              </button>
            ))}
          </span>
        )}
      </div>
      <div className="tr-part" role="group" aria-label="bis">
        <small aria-hidden>bis</small>
        <span className="inline">
          <TapTimeInput label="bis" value={v.to} onChange={(x) => onChange({ ...v, to: x })} start={() => rangeWheelStart('to', at.ref, v.from, new Date())} clearLabel="Ende entfernen" />
        </span>
        {(showNow || v.from) && (
          <span className="chips tr-chips">
            {showNow && <button type="button" className="chip small" onClick={() => onChange({ ...v, to: now() })}>jetzt</button>}
            {v.from && (
              <button
                type="button"
                className={`chip small ${ongoing ? 'active' : ''}`}
                aria-pressed={ongoing}
                onClick={() => {
                  // zweiter Tipp nimmt die Wahl zurück (gespeichert ist es dasselbe: „bis“ leer)
                  setOngoingTap(!ongoing);
                  if (!ongoing) onChange({ ...v, to: '' });
                }}
              >
                hält noch an
              </button>
            )}
          </span>
        )}
      </div>
      {d !== null && <span className="pill">Dauer {formatDuration(d)}</span>}
    </div>
      <div className="inline">
        <button type="button" className={`chip small ${wake && v.from === wake ? 'active' : ''}`} onClick={useWake}>
          ☀ seit dem Aufwachen{wake ? ` (${wake})` : ''}
        </button>
        {askWake && !wake && (
          <span className="inline wake-ask">
            <label htmlFor={`${id}-wake`} className="muted small">Wann bist du aufgewacht?</label>
            <input id={`${id}-wake`} type="time" value={wakeDraft} onChange={(e) => setWakeDraft(e.target.value)} />
            <button
              type="button"
              className="btn small primary"
              disabled={!wakeDraft}
              onClick={() => {
                dispatch({ type: 'health/upsert', days: [{ date: day, wake: wakeDraft, source: 'manual' }] });
                onChange({ ...v, from: wakeDraft });
                setAskWake(false);
              }}
            >
              Übernehmen
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

function BodyMapInput({ field, value, onChange, id }: InputProps) {
  const kind = field.config.bodyMap ?? 'abdomen';
  const sel = Array.isArray(value) ? value : [];
  const toggle = (r: string) => onChange(sel.includes(r) ? sel.filter((x) => x !== r) : [...sel, r]);
  return (
    <div className="bodymap-input" id={id}>
      <BodyMapSvg kind={kind} selected={sel} onToggle={toggle} color="var(--accent)" />
      <div className="chips">
        {BODY_MAPS[kind].regions
          .filter((r) => (kind === 'head' ? r.chip || (r.legacy && sel.includes(r.id)) : !r.legacy))
          .map((r) => (
          <button key={r.id} type="button" aria-pressed={sel.includes(r.id)} className={`chip small ${sel.includes(r.id) ? 'active' : ''}`} onClick={() => toggle(r.id)}>
            {kind === 'abdomen' ? `${r.id} · ` : ''}
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Uhrzeit – z. B. „Handy weggelegt um“ oder „Wecker gestellt auf“ (D-039).
 * - Ein **Tipp** auf das leere Feld setzt den Startwert (Wecker 08:00, Handy abends jetzt, sonst der eigene
 *   letzte Wert): iOS öffnet das Rad bei diesem Wert und setzt beim Öffnen ohnehin eine Uhrzeit. Der Wert
 *   ist danach sichtbar eingetragen und mit ✕ entfernbar. Ohne Tipp wird nichts gesetzt.
 *   Gesetzt wird beim Loslassen (pointerup), nicht beim Aufsetzen: Beginnt mit dem Finger ein Wischen,
 *   folgt nur pointercancel und das Feld bleibt leer. Auf iOS kommt pointerup vor dem Fokus, das Rad
 *   öffnet also beim Startwert. Ohne Zeiger (Bildschirmleser, Tastatur-Enter) setzt `click`, mit der
 *   Tastatur ↑/↓. Fokus allein setzt nichts – auch nicht, wenn die App ein Feld selbst fokussiert.
 * - „jetzt“ nur, wenn es stimmen kann: heute und zur passenden Tageszeit, nie beim Nachtragen, nie beim
 *   Wecker, nie in der Schlaf-Karte für die letzte Nacht.
 * - Chips „06:30 wie zuletzt“ nur aus eigenen Werten, genau wie eingetragen.
 */
function TimeInput({ field, value, onChange, id }: InputProps) {
  const v = typeof value === 'string' ? value : '';
  const preset = presetFor(field);
  const at = useEntryMoment(preset);
  const { data } = useStore();
  const recent = useRecentValues(preset ? field.id : undefined, at.ref);
  const showNow = nowAllowed(preset, at);
  const chips = preset ? recentChips(preset, recent.map((r) => r.v)) : [];
  const start = () => {
    if (!preset) return undefined;
    const s = startFor(preset, { isToday: at.isToday, now: new Date(), recent: recent.map((r) => r.v), wake: data.health?.[at.day]?.wake });
    return typeof s === 'string' ? s : undefined;
  };
  return (
    <div className="time-input">
      <TapTimeInput id={id} value={v} onChange={onChange} start={start} />
      {showNow && (
        <button type="button" className="chip small" onClick={() => onChange(clockOf(new Date()))}>jetzt</button>
      )}
      {chips.map((c) => (
        <button key={c} type="button" className={`chip small ${v === c ? 'active' : ''}`} aria-pressed={v === c} onClick={() => onChange(String(c))}>
          {c} wie zuletzt
        </button>
      ))}
    </div>
  );
}

/**
 * Uhrzeitfeld nach D-039 (1): Ein **Tipp** auf das leere Feld setzt den Startwert (`start()`), sichtbar und mit ✕
 * entfernbar. Gesetzt wird beim Loslassen (pointerup); Wischen (pointercancel) und Fokus allein setzen nichts.
 * Ohne Zeiger (Bildschirmleser, Enter) setzt `click`, mit der Tastatur ↑/↓. Gemeinsam für Feld-Uhrzeiten,
 * Aufwachzeit (F3), Aufstehzeit (N4) und „um …“ in der Speichern-Leiste (F2).
 */
export function TapTimeInput({
  id,
  value,
  onChange,
  start,
  label,
  clearLabel = 'Uhrzeit entfernen',
  clearable = true,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  /** Startwert beim ersten Tipp auf das leere Feld (undefined = nichts setzen) */
  start?: () => string | undefined;
  /** Name für Bildschirmleser, wenn kein <label> auf das Feld zeigt */
  label?: string;
  clearLabel?: string;
  /** ✕ zeigen (z. B. nicht bei einem Wert vom Armband) */
  clearable?: boolean;
}) {
  /** Zeiger liegt auf dem Feld (pointerdown ohne pointercancel) */
  const down = useRef(false);
  /** Startwert schon gesetzt – click nach pointerup setzt nicht ein zweites Mal */
  const began = useRef(false);
  const begin = () => {
    if (value || !start || began.current) return false;
    const s = start();
    if (!s) return false;
    began.current = true;
    onChange(s);
    return true;
  };
  return (
    <>
      <input
        id={id}
        type="time"
        aria-label={label}
        value={value}
        onPointerDown={(e) => {
          down.current = true;
          began.current = false;
          // Fokus kann das Layout verschieben (Tastatur, body.typing) – das Loslassen gehört trotzdem zu diesem Feld
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ohne Capture: click setzt den Startwert */
          }
        }}
        onPointerCancel={() => {
          down.current = false;
        }}
        onPointerUp={() => {
          if (down.current) begin();
          down.current = false;
        }}
        onClick={() => {
          begin();
        }}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && begin()) e.preventDefault();
        }}
        onChange={(e) => {
          if (!e.target.value) began.current = false;
          onChange(e.target.value);
        }}
      />
      {/* ✕ direkt neben der Uhrzeit: ein angetippter Startwert ist sofort wieder entfernbar */}
      {value && clearable && (
        <button
          type="button"
          className="chip small time-clear"
          onClick={() => {
            began.current = false;
            onChange('');
          }}
          aria-label={clearLabel}
        >
          ✕
        </button>
      )}
    </>
  );
}

function TextInput({ field, value, onChange, id }: InputProps) {
  const v = typeof value === 'string' ? value : '';
  if (field.config.multiline) return <textarea id={id} rows={3} value={v} onChange={(e) => onChange(e.target.value)} />;
  if (!field.config.splitList) return <input id={id} type="text" value={v} onChange={(e) => onChange(e.target.value)} />;
  return <ListTextInput field={field} value={v} onChange={onChange} id={id} />;
}

/**
 * Liste (z. B. Essen, Trinken, Medikamente): frühere Einträge als Ein-Tipp-Vorschläge. K3 (D-039): zuerst, was es um
 * diese Uhrzeit (±3 Std des Eintragszeitpunkts) schon gab, dann der Rest nach Häufigkeit (`rankSuggestions`).
 * Beim Nachtragen zählt die gewählte Uhrzeit; ist noch keine gewählt, nur die Häufigkeit. Nichts wird vorausgefüllt.
 */
function ListTextInput({ field, value, onChange, id }: { field: FieldDef; value: string; onChange: (v: FieldValue) => void; id: string }) {
  const { data } = useStore();
  const day = useEntryDay();
  const fixed = useEntryClock();
  const atIso = useEntryAt();
  const at = atIso ? new Date(atIso) : undefined;
  const now = new Date();
  const clock = fixed ?? (at && Number.isFinite(at.getTime()) ? clockOf(at) : day === diaryDay(now) ? clockOf(now) : undefined);
  const history = useMemo(() => suggestionHistory(data.entries, field.id), [data.entries, field.id]);
  const suggestions = useMemo(() => rankSuggestions(history, clock).map((s) => [s.key, s] as const), [history, clock]);
  const have = new Set(listItems(value).map((x) => itemName(x).toLocaleLowerCase('de-DE')));
  const open = suggestions.filter(([k]) => !have.has(k));
  const add = (item: string) => onChange(value.trim() ? `${value.trim().replace(/,$/, '')}, ${item}` : item);
  const groups = isFoodField(field) && value.trim() ? foodGroupsOfList(listItems(value)) : [];
  return (
    <div className="list-text">
      <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)} />
      {groups.length > 0 && (
        <p className="food-groups" aria-live="polite">
          <span className="muted">Erkannt:</span>
          {groups.map((g) => (
            <span key={g.key} className="food-group">{g.icon} {g.label}</span>
          ))}
        </p>
      )}
      {open.length > 0 && (
        <div className="chips suggest" role="group" aria-label="Zuletzt verwendet">
          {open.map(([k, s]) => (
            <button key={k} type="button" className="chip small" onClick={() => add(s.text)}>＋ {s.text}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function SelectInput({ field, value, onChange, id }: InputProps) {
  const opts = field.config.options ?? [];
  return (
    <div className="chips" id={id} role="radiogroup">
      {opts.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          className={`chip ${value === o ? 'active' : ''}`}
          onClick={() => onChange(value === o ? null : o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function MultiSelectInput({ field, value, onChange, id }: InputProps) {
  const opts = field.config.options ?? [];
  const sel = Array.isArray(value) ? value : [];
  const toggle = (o: string) => onChange(sel.includes(o) ? sel.filter((x) => x !== o) : [...sel, o]);
  return (
    <div className="chips" id={id}>
      {opts.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={sel.includes(o)}
          className={`chip ${sel.includes(o) ? 'active' : ''}`}
          onClick={() => toggle(o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/**
 * Ja/Nein-Frage, K4 (D-039 (9)): zwei Chips „ja“ und „nein“, keiner gewählt, solange man nichts antippt –
 * eine fehlende Antwort sieht nicht aus wie „nein“. „nein“ wird als false gespeichert, ein zweiter Tipp auf die
 * gewählte Antwort nimmt sie zurück (wieder unbeantwortet). Alte false-Werte lesen sich als „nein“.
 */
function CheckboxInput({ field, value, onChange, id }: InputProps) {
  const pick = (v: boolean) => onChange(value === v ? null : v);
  return (
    <div className="chips yes-no" id={id} role="radiogroup" aria-label={field.label}>
      {([[true, 'ja'], [false, 'nein']] as const).map(([v, label]) => (
        <button key={label} type="button" role="radio" aria-checked={value === v} className={`chip ${value === v ? 'active' : ''}`} onClick={() => pick(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function DateTimeInput({ value, onChange, id }: InputProps) {
  const v = typeof value === 'string' && value ? toLocal(value) : '';
  return (
    <input
      id={id}
      type="datetime-local"
      value={v}
      onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
    />
  );
}

function toLocal(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---------- Konfigurations-Editoren ----------

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="cfg-row">
      <span>{label}</span>
      {children}
    </label>
  );
}

const optNum = (s: string) => (s === '' ? undefined : Number(s));

function RangeConfig({ config, onChange, withUnit }: ConfigProps & { withUnit?: boolean }) {
  return (
    <div className="cfg-grid">
      {withUnit && (
        <Row label="Einheit">
          <input value={config.unit ?? ''} placeholder="z. B. kg, °C, %" onChange={(e) => onChange({ unit: e.target.value || undefined })} />
        </Row>
      )}
      <Row label="Minimum">
        <input type="number" value={config.min ?? ''} onChange={(e) => onChange({ min: optNum(e.target.value) })} />
      </Row>
      <Row label="Maximum">
        <input type="number" value={config.max ?? ''} onChange={(e) => onChange({ max: optNum(e.target.value) })} />
      </Row>
      <Row label="Schrittweite">
        <input type="number" value={config.step ?? ''} step="any" onChange={(e) => onChange({ step: optNum(e.target.value) })} />
      </Row>
    </div>
  );
}

function PolarityConfig({ config, onChange, type }: ConfigProps & { type: FieldType }) {
  const def: Polarity = type === 'scale' ? 'higher-worse' : 'neutral';
  return (
    <Row label="Ein höherer Wert ist …">
      <select value={config.polarity ?? def} onChange={(e) => onChange({ polarity: e.target.value as Polarity })}>
        <option value="higher-worse">schlechter (z. B. Schmerz, Übelkeit)</option>
        <option value="higher-better">besser (z. B. Energie, Schlafqualität)</option>
        <option value="neutral">weder noch (z. B. Gewicht, Temperatur)</option>
      </select>
    </Row>
  );
}

function AggregationConfig({ config, onChange, type }: ConfigProps & { type: FieldType }) {
  const opts: Aggregation[] = ['sum', 'avg', 'max', 'min', 'last'];
  return (
    <Row label="Pro Tag zusammenfassen als">
      <select
        value={config.aggregation ?? FIELD_TYPES[type].defaultAggregation}
        onChange={(e) => onChange({ aggregation: e.target.value as Aggregation })}
      >
        {opts.map((o) => (
          <option key={o} value={o}>{AGGREGATION_LABELS[o]}</option>
        ))}
      </select>
    </Row>
  );
}

/** Editor für Auswahloptionen: umbenennen, entfernen, per Ziehen sortieren. */
function ListEditor({ items, onChange, placeholder }: { items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState('');
  const { item, handle } = useDragReorder(items, onChange);
  const add = () => {
    const v = draft.trim();
    if (v && !items.includes(v)) onChange([...items, v]);
    setDraft('');
  };
  const dupes = new Set(items.filter((x, i) => x.trim() && items.indexOf(x) !== i));
  return (
    <div className="list-editor">
      <span className="muted">Optionen <small>(ziehen ⠿ zum Sortieren · umbenennen ändert auch bestehende Einträge)</small></span>
      {items.map((it, i) => (
        <div key={i} className="list-item" {...item(i)}>
          <button {...handle(i, `Option „${it}“`)}>⠿</button>
          <input aria-label={`Option ${i + 1}`} value={it} onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" className="btn ghost small" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Option „${it}“ entfernen`}>✕</button>
        </div>
      ))}
      {dupes.size > 0 && <small className="error">Doppelte Option: {[...dupes].join(', ')}</small>}
      <div className="list-item">
        <span className="drag-spacer" />
        <input
          value={draft}
          placeholder={placeholder}
          aria-label="Neue Option"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn small" onClick={add}>Hinzufügen</button>
      </div>
    </div>
  );
}

const SCALE_PRESETS: { label: string; levels: ScaleLevel[] }[] = [
  { label: '0–3 (keine … stark)', levels: ['keine', 'leicht', 'mittel', 'stark'].map((label, value) => ({ value, label })) },
  { label: '0–3 mit „sehr leicht“', levels: [{ value: 0, label: 'keine' }, { value: 0.5, label: 'sehr leicht' }, { value: 1, label: 'leicht' }, { value: 2, label: 'mittel' }, { value: 3, label: 'stark' }] },
  { label: '1–5', levels: ['sehr schlecht', 'schlecht', 'mittel', 'gut', 'sehr gut'].map((label, i) => ({ value: i + 1, label })) },
  { label: '0–10', levels: Array.from({ length: 11 }, (_, value) => ({ value, label: value === 0 ? 'keine' : value === 10 ? 'maximal' : '' })) },
];

/** Stufen-Editor: Wert + Bezeichnung je Stufe, Zwischenstufen, Schnellvorlagen. */
function ScaleConfig({ config, onChange }: ConfigProps) {
  const levels = config.levels?.length ? config.levels : scaleLevels(config);
  const set = (next: ScaleLevel[]) => onChange(withLevels(next));
  const values = levels.map((l) => l.value);
  const dupes = values.some((v, i) => values.indexOf(v) !== i);
  const sorted = [...levels].sort((a, b) => a.value - b.value);
  const insertBetween = (i: number) => {
    const a = sorted[i].value;
    const b = sorted[i + 1].value;
    const mid = Math.round(((a + b) / 2) * 100) / 100;
    if (values.includes(mid)) return;
    set([...sorted.slice(0, i + 1), { value: mid, label: '' }, ...sorted.slice(i + 1)]);
  };
  return (
    <>
      <div className="cfg-presets">
        <span className="muted small">Schnellvorlage:</span>
        {SCALE_PRESETS.map((p) => (
          <button key={p.label} type="button" className="chip small" onClick={() => set(p.levels)}>{p.label}</button>
        ))}
      </div>
      <div className="levels-editor">
        <div className="level-row head muted small">
          <span>Wert</span>
          <span>Bezeichnung</span>
          <span />
        </div>
        {sorted.map((l, i) => (
          <div key={`${i}-${l.value}`} className="level-group">
            <div className="level-row">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                aria-label={`Wert der Stufe ${i + 1}`}
                defaultValue={l.value}
                onBlur={(e) => {
                  const v = Number(e.target.value.replace(',', '.'));
                  if (Number.isFinite(v) && v !== l.value) set(sorted.map((x, j) => (j === i ? { ...x, value: v } : x)));
                }}
              />
              <input
                aria-label={`Bezeichnung der Stufe ${fmtLevel(l.value)}`}
                value={l.label}
                placeholder="z. B. leicht"
                onChange={(e) => set(sorted.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              />
              <button type="button" className="btn ghost small" disabled={sorted.length <= 2} onClick={() => set(sorted.filter((_, j) => j !== i))} aria-label={`Stufe ${fmtLevel(l.value)} entfernen`}>✕</button>
            </div>
            {i < sorted.length - 1 && (
              <button type="button" className="between" onClick={() => insertBetween(i)}>
                ＋ Zwischenstufe {fmtLevel(Math.round(((l.value + sorted[i + 1].value) / 2) * 100) / 100)}
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="btn small"
          disabled={sorted.length >= 11}
          onClick={() => set([...sorted, { value: (sorted[sorted.length - 1]?.value ?? -1) + 1, label: '' }])}
        >
          ＋ Stufe am Ende
        </button>
      </div>
      {dupes && <p className="error">Jeder Wert darf nur einmal vorkommen.</p>}
      {sorted.length > 11 && <p className="error">Eine Skala kann höchstens 11 Stufen haben.</p>}
    </>
  );
}

export const FIELD_UI: Record<
  FieldType,
  { Input: (p: InputProps) => ReactNode; Config: (p: ConfigProps) => ReactNode }
> = {
  number: {
    Input: NumberInput,
    Config: (p) => (
      <>
        <RangeConfig {...p} withUnit />
        <div className="cfg-grid">
          <AggregationConfig {...p} type="number" />
          <PolarityConfig {...p} type="number" />
        </div>
      </>
    ),
  },
  measurement: {
    Input: NumberInput,
    Config: (p) => (
      <>
        <RangeConfig {...p} withUnit />
        <div className="cfg-grid">
          <AggregationConfig {...p} type="measurement" />
          <PolarityConfig {...p} type="measurement" />
        </div>
      </>
    ),
  },
  scale: {
    Input: ScaleInput,
    Config: (p) => (
      <>
        <ScaleConfig {...p} />
        <div className="cfg-grid">
          <AggregationConfig {...p} type="scale" />
          <PolarityConfig {...p} type="scale" />
        </div>
      </>
    ),
  },
  text: {
    Input: TextInput,
    Config: ({ config, onChange }) => (
      <>
      <label className="switch">
        <input type="checkbox" checked={!!config.multiline} onChange={(e) => onChange({ multiline: e.target.checked })} />
        <span>Mehrzeilig (Freitext – wird nicht als Kategorie gezählt)</span>
      </label>
      {!config.multiline && (
        <label className="switch">
          <input type="checkbox" checked={!!config.splitList} onChange={(e) => onChange({ splitList: e.target.checked })} />
          <span>Liste (mehrere Einträge mit Komma, z. B. Lebensmittel – einzeln ausgewertet)</span>
        </label>
      )}
      </>
    ),
  },
  select: {
    Input: SelectInput,
    Config: ({ config, onChange }) => (
      <ListEditor items={config.options ?? []} onChange={(options) => onChange({ options })} placeholder="Neue Option" />
    ),
  },
  multiselect: {
    Input: MultiSelectInput,
    Config: ({ config, onChange }) => (
      <ListEditor items={config.options ?? []} onChange={(options) => onChange({ options })} placeholder="Neue Option" />
    ),
  },
  checkbox: { Input: CheckboxInput, Config: () => <p className="muted">Keine weiteren Einstellungen.</p> },
  datetime: { Input: DateTimeInput, Config: () => <p className="muted">Keine weiteren Einstellungen.</p> },
  timerange: {
    Input: TimeRangeInput,
    Config: (p) => (
      <>
        <p className="muted">Ausgewertet wird die Dauer in Minuten.</p>
        <label className="switch">
          <input type="checkbox" checked={!!p.config.fromWake} onChange={(e) => p.onChange({ fromWake: e.target.checked })} />
          <span>Beginn automatisch „seit dem Aufwachen“ (Aufwachzeit aus Apple Health oder selbst eingetragen)</span>
        </label>
        <div className="cfg-grid">
          <Row label="Name in Auswertungen">
            <input value={p.config.metricName ?? ''} placeholder="z. B. Schmerzdauer" onChange={(e) => p.onChange({ metricName: e.target.value || undefined })} />
          </Row>
          <AggregationConfig {...p} type="timerange" />
          <PolarityConfig {...p} type="timerange" />
        </div>
      </>
    ),
  },
  time: {
    Input: TimeInput,
    Config: (p) => (
      <label className="switch">
        <input type="checkbox" checked={!!p.config.overnight} onChange={(e) => p.onChange({ overnight: e.target.checked || undefined })} />
        <span>Zeiten nach Mitternacht gehören zum Vorabend (z. B. „Handy weggelegt um 00:30“)</span>
      </label>
    ),
  },
  bodymap: {
    Input: BodyMapInput,
    Config: ({ config, onChange }) => (
      <Row label="Schema">
        <select value={config.bodyMap ?? 'abdomen'} onChange={(e) => onChange({ bodyMap: e.target.value as BodyMapKind })}>
          {(Object.keys(BODY_MAPS) as BodyMapKind[]).map((k) => (
            <option key={k} value={k}>{BODY_MAPS[k].label}</option>
          ))}
        </select>
      </Row>
    ),
  },
};

export function FieldInput(props: InputProps) {
  const { Input } = FIELD_UI[props.field.type];
  return <Input {...props} />;
}

export function FieldConfigEditor(props: ConfigProps & { type: FieldType }) {
  const { Config } = FIELD_UI[props.type];
  return <Config config={props.config} onChange={props.onChange} />;
}
