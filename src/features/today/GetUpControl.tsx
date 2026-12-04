import { useState } from 'react';
import { FieldInput } from '../../components/fieldInputs';
import { FIRST_LABEL, GETUP_LABEL, GETUP_SOON, UP_LABEL, UP_STEPS, addMinutes, asksUpTime, lieMinutes, lieText } from '../../core/diary/getUp';
import { questionFor } from '../../core/diary/moments';
import { fieldByLabel, normLabel } from '../../core/fields/labels';
import type { FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';

/**
 * D-026 – Aufstehen (Rückmeldung 04.12.): direkt unter „Wann bist du aufgewacht?“
 * „Bist du gleich aufgestanden?“ → wenn nicht sofort: wann (Uhrzeit oder +10/+20/+30 Min/+1 Std ab Aufwachen)
 * mit der Liegedauer in Worten → „Was hast du als Erstes gemacht?“ (mehrere, eigene Angabe möglich).
 * Die Werte gehören zum Formular der Karte (`values`/`onChange`), gespeichert wird mit dem Morgen.
 */
export function GetUpControl({
  tracker,
  day,
  values,
  onChange,
  errors,
}: {
  tracker: Tracker;
  day: string;
  values: Record<string, FieldValue>;
  onChange: (f: FieldDef, v: FieldValue) => void;
  errors?: Record<string, string>;
}) {
  const { data } = useStore();
  const wake = data.health?.[day]?.wake;
  const soon = fieldByLabel(tracker, GETUP_LABEL);
  const up = fieldByLabel(tracker, UP_LABEL);
  const first = fieldByLabel(tracker, FIRST_LABEL);
  const upValue = up && typeof values[up.id] === 'string' ? (values[up.id] as string) : '';
  // Ohne „Gleich aufgestanden?“ (eigenes Tagebuch) die Uhrzeit immer anbieten; eine schon eingetragene Zeit bleibt sichtbar.
  const showUp = !!up && (!soon || asksUpTime(values[soon.id]) || !!upValue);
  const lie = lieMinutes(wake, upValue);

  return (
    <div className="getup">
      {soon && (
        <div className="field quick-field">
          <div className="quick-label">
            <label htmlFor={`gu-${soon.id}`}>{questionFor(soon.label).ask}</label>
          </div>
          <FieldInput
            id={`gu-${soon.id}`}
            field={soon}
            value={values[soon.id] ?? null}
            onChange={(v) => {
              onChange(soon, v);
              // „ja, sofort“: keine eigene Aufstehzeit – sonst stünden zwei widersprüchliche Angaben im Eintrag
              if (v === GETUP_SOON && up && upValue) onChange(up, '');
            }}
          />
        </div>
      )}
      {showUp && up && (
        <div className="field quick-field getup-time">
          <div className="quick-label">
            <label htmlFor={`gu-${up.id}`}>{questionFor(up.label).ask}</label>
          </div>
          <div className="time-input">
            <input id={`gu-${up.id}`} type="time" value={upValue} onChange={(e) => onChange(up, e.target.value)} />
            {upValue && (
              <button type="button" className="chip small" onClick={() => onChange(up, '')} aria-label="Aufstehzeit entfernen">
                ✕
              </button>
            )}
          </div>
          {wake ? (
            <div className="chips getup-steps" role="group" aria-label="Nach dem Aufwachen">
              {UP_STEPS.map((s) => {
                const t = addMinutes(wake, s.minutes);
                return (
                  <button key={s.minutes} type="button" aria-pressed={!!t && t === upValue} className={`chip small ${t && t === upValue ? 'active' : ''}`} onClick={() => t && onChange(up, t)}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <small className="muted">Mit der Aufwachzeit oben rechnet die App aus, wie lange du liegen geblieben bist.</small>
          )}
          {lie !== null ? (
            <p className="getup-lie" aria-live="polite">
              <b>{lieText(lie)}</b> <small className="muted">({wake} bis {upValue})</small>
            </p>
          ) : (
            wake && upValue && <small className="muted">Die Aufstehzeit liegt vor der Aufwachzeit – bitte prüfen.</small>
          )}
          {errors?.[up.id] && <small className="error">{errors[up.id]}</small>}
        </div>
      )}
      {first && <FirstThings tracker={tracker} field={first} value={values[first.id] ?? null} onChange={(v) => onChange(first, v)} />}
    </div>
  );
}

/** „Was hast du als Erstes gemacht?“: Mehrfachauswahl, dazu „＋ Eigenes“ – wird als neue Auswahl gemerkt (wie „＋ Einfluss“). */
function FirstThings({ tracker, field, value, onChange }: { tracker: Tracker; field: FieldDef; value: FieldValue; onChange: (v: FieldValue) => void }) {
  const { dispatch } = useStore();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const sel = Array.isArray(value) ? value : [];
  const q = questionFor(field.label);
  const add = () => {
    const label = draft.trim().replace(/\s+/g, ' ');
    setDraft('');
    setAdding(false);
    if (!label) return;
    const opts = field.config.options ?? [];
    const known = opts.find((o) => normLabel(o) === normLabel(label));
    if (!known)
      dispatch({ type: 'tracker/save', tracker: { ...tracker, fields: tracker.fields.map((f) => (f.id === field.id ? { ...f, config: { ...f.config, options: [...opts, label] } } : f)) } });
    const pick = known ?? label;
    if (!sel.includes(pick)) onChange([...sel, pick]);
  };
  return (
    <div className="field quick-field getup-first">
      <div className="quick-label">
        <label htmlFor={`gu-${field.id}`}>{q.ask}</label>
        {q.hint && <small className="muted">{q.hint}</small>}
      </div>
      <FieldInput id={`gu-${field.id}`} field={field} value={value} onChange={onChange} />
      {/* Eine Auswahl, die es (noch) nicht als Option gibt, bleibt sichtbar und abwählbar */}
      {sel.filter((s) => !(field.config.options ?? []).includes(s)).map((s) => (
        <button key={s} type="button" aria-pressed className="chip active" onClick={() => onChange(sel.filter((x) => x !== s))}>
          {s}
        </button>
      ))}
      {adding ? (
        <span className="inline getup-own">
          <label htmlFor={`gu-${field.id}-own`} className="sr-only">Eigene Angabe</label>
          <input
            id={`gu-${field.id}-own`}
            type="text"
            value={draft}
            placeholder="z. B. Katze gefüttert"
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="btn small primary" onClick={add} disabled={!draft.trim()}>
            Hinzufügen
          </button>
        </span>
      ) : (
        <button type="button" className="linkish add-more" onClick={() => setAdding(true)}>
          ＋ Eigenes
        </button>
      )}
    </div>
  );
}
