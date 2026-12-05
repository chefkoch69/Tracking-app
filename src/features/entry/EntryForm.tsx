import { useState } from 'react';
import { dayKey, diaryDay, toLocalInput } from '../../core/model/dates';
import { EntryDayProvider } from '../../components/entryContext';
import { FIELD_TYPES, conditionMet, isEmptyValue, validateValues } from '../../core/fields/fieldTypes';
import { questionFor } from '../../core/diary/moments';
import { askConfirm } from '../../components/confirm';
import { uid } from '../../core/model/id';
import type { Entry, FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { FieldInput } from '../../components/fieldInputs';
import { goBack } from '../../app/router';
import { ActivityForm } from '../activity/ActivityForm';

/** „Wann?“ (datetime-local) als ISO – leer oder ungültig: undefined (dann gilt wieder der Tag). */
function whenIso(when: string): string | undefined {
  const d = new Date(when);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** Eintrag bearbeiten: Aktivitäten (D-030) im eigenen Formular, alles andere im generischen. */
export function EntryForm({ tracker, entry, date }: { tracker: Tracker; entry?: Entry; date?: string }) {
  if (entry?.activity) {
    return (
      <div className="page">
        <section className="card act-page">
          <EntryDayProvider day={diaryDay(new Date(entry.timestamp))}>
            <ActivityForm tracker={tracker} entry={entry} onSaved={() => goBack('/')} onCancel={() => goBack('/')} onDeleted={() => goBack('/')} />
          </EntryDayProvider>
        </section>
      </div>
    );
  }
  return <FieldsEntryForm tracker={tracker} entry={entry} date={date} />;
}

/** Generisches Eingabeformular – vollständig aus der Feldkonfiguration erzeugt. */
function FieldsEntryForm({ tracker, entry, date }: { tracker: Tracker; entry?: Entry; date?: string }) {
  const { data, dispatch } = useStore();
  const [values, setValues] = useState<Record<string, FieldValue>>(() =>
    Object.fromEntries(
      tracker.fields.map((f) => {
        if (entry && f.id in entry.values) return [f.id, entry.values[f.id]];
        // Zeitraum "seit dem Aufstehen": Beginn mit der Aufstehzeit des Tages vorbelegen.
        const wake = data.health?.[date ?? dayKey(new Date())]?.wake;
        if (!entry && f.type === 'timerange' && f.config.fromWake && wake) return [f.id, { from: wake, to: '' }];
        return [f.id, FIELD_TYPES[f.type].emptyValue(f)];
      }),
    ),
  );
  // D-039 (1), K2: der Beginn „seit dem Aufwachen“ ist nur vorgeschlagen – ein „von“ ohne „bis“ hieße jetzt „hält noch an“
  // und würde sonst ungefragt gespeichert. Unverändert vorbelegte Zeiträume werden deshalb nicht gespeichert.
  const [prefilled, setPrefilled] = useState<Set<string>>(
    () => new Set(entry ? [] : tracker.fields.filter((f) => f.type === 'timerange' && f.config.fromWake && data.health?.[date ?? dayKey(new Date())]?.wake).map((f) => f.id)),
  );
  const [when, setWhen] = useState(() => {
    if (entry) return toLocalInput(new Date(entry.timestamp));
    // Nachtragen für einen bestimmten Tag (aus dem Kalender): aktuelle Uhrzeit an diesem Tag.
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const now = new Date();
      return `${date}T${now.getHours() < 4 ? '12:00' : toLocalInput(now).slice(11)}`;
    }
    return toLocalInput(new Date());
  });
  const [tried, setTried] = useState(false);
  // Ausgeblendete Felder erscheinen nicht im Formular; ihre alten Werte bleiben erhalten.
  // Details nur, wenn ihre Beschwerde angegeben ist (wie beim Eintragen).
  const visible = tracker.fields.filter((f) => !f.hidden && conditionMet(f, tracker.fields, values));
  const eventField = visible.find((f) => f.type === 'multiselect' && f.label === 'Was ist passiert?' && f.config.options?.includes('Stress'));
  const eventValue = eventField ? values[eventField.id] : undefined;
  const events = Array.isArray(eventValue) ? eventValue : [];
  const hasStress = events.includes('Stress');
  const groups = new Map<string, FieldDef[]>();
  for (const field of visible) {
    const name = field.group || 'Weitere Angaben';
    const group = groups.get(name);
    if (group) group.push(field);
    else groups.set(name, [field]);
  }
  const hasValue = (field: FieldDef) => !isEmptyValue(field === eventField ? events.filter((event) => event !== 'Stress') : values[field.id]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const errors = validateValues(visible, values);
  const hasErrors = Object.keys(errors).length > 0;

  const submit = (again: boolean) => {
    setTried(true);
    if (hasErrors) {
      setExpanded((previous) => ({
        ...previous,
        ...Object.fromEntries([...groups].filter(([, fields]) => fields.some((f) => errors[f.id])).map(([name]) => [name, true])),
      }));
      return;
    }
    const ts = new Date(when);
    const saved: Entry = {
      ...entry,
      id: entry?.id ?? uid(),
      trackerId: tracker.id,
      timestamp: entry && when === toLocalInput(new Date(entry.timestamp)) ? entry.timestamp : (Number.isNaN(ts.getTime()) ? new Date() : ts).toISOString(),
      // Werte entfernter Felder bleiben beim Bearbeiten erhalten.
      // Leere Angaben nicht mitspeichern (sonst stehen lauter leere Felder im Eintrag).
      values: Object.fromEntries(Object.entries({ ...(entry?.values ?? {}), ...values }).filter(([id, v]) => !isEmptyValue(v as FieldValue) && !prefilled.has(id))),
    };
    dispatch({ type: 'entry/save', entry: saved });
    if (again) {
      setValues(Object.fromEntries(tracker.fields.map((f) => [f.id, FIELD_TYPES[f.type].emptyValue(f)])));
      setWhen(toLocalInput(new Date()));
      setTried(false);
      setExpanded({});
      window.scrollTo(0, 0);
    } else {
      goBack('/');
    }
  };
  const remove = async () => {
    if (!entry || !(await askConfirm('Diesen Eintrag löschen?', { okLabel: 'Löschen' }))) return;
    dispatch({ type: 'entry/delete', id: entry.id });
    goBack('/');
  };

  return (
    <div className="page">
      <form
        className="card entry-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(false);
        }}
      >
        <div className="field">
          <label htmlFor="when">Wann?</label>
          <input id="when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </div>
        {eventField && (
          <section className="entry-stress" aria-labelledby="entry-stress-title">
            <h2 id="entry-stress-title">Stress</h2>
            <label>
              <input
                type="checkbox"
                checked={hasStress}
                onChange={(e) => setValues({ ...values, [eventField.id]: e.target.checked ? [...events, 'Stress'] : events.filter((event) => event !== 'Stress') })}
              />
              Stress erlebt
            </label>
          </section>
        )}
        {/* D-039: „Wann?“ ist der Bezug für Startwerte und „jetzt“ (nicht die aktuelle Uhrzeit) */}
        <EntryDayProvider day={diaryDay(new Date(when))} at={whenIso(when)}>
          {[...groups].map(([name, fields], index) => {
            const count = fields.filter(hasValue).length;
            const open = expanded[name] ?? (entry ? count > 0 : index === 0);
            const panelId = `entry-group-${index}`;
            return (
              <section key={name} className="entry-group">
                <h2>
                  <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setExpanded((previous) => ({ ...previous, [name]: !open }))}>
                    <span>{name}</span>
                    {count > 0 && <small>{count} ausgefüllt</small>}
                    <span aria-hidden="true">{open ? '−' : '+'}</span>
                  </button>
                </h2>
                <div id={panelId} hidden={!open} className="entry-group-fields">
                  {open && fields.map((f) => {
                    const stressEvents = f === eventField;
                    const inputField = stressEvents ? { ...f, config: { ...f.config, options: f.config.options?.filter((option) => option !== 'Stress') } } : f;
                    const question = questionFor(f.label, f.description);
                    return (
                      <div key={f.id} className={`field ${tried && errors[f.id] ? 'invalid' : ''}`}>
                        <label htmlFor={`f-${f.id}`}>{question.ask}{f.required && <b className="req">*</b>}</label>
                        {question.hint && <small className="muted">{question.hint}</small>}
                        <FieldInput
                          id={`f-${f.id}`}
                          field={inputField}
                          value={stressEvents ? events.filter((event) => event !== 'Stress') : values[f.id] ?? null}
                          onChange={(v) => {
                            setExpanded((previous) => ({ ...previous, [name]: true }));
                            if (prefilled.has(f.id)) setPrefilled((p) => new Set([...p].filter((x) => x !== f.id)));
                            setValues((s) => ({ ...s, [f.id]: stressEvents && hasStress && Array.isArray(v) ? [...v, 'Stress'] : v }));
                          }}
                        />
                        {tried && errors[f.id] && <small className="error">{errors[f.id]}</small>}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </EntryDayProvider>
        {entry && (
          <button type="button" className="btn ghost danger entry-delete" onClick={remove}>
            Eintrag löschen
          </button>
        )}
        <div className="actions sticky">
          <button type="button" className="btn ghost hide-mobile" onClick={() => goBack('/')}>Abbrechen</button>
          {!entry && (
            <button type="button" className="btn" onClick={() => submit(true)}>Speichern & neu</button>
          )}
          <button type="submit" className="btn primary">Speichern</button>
        </div>
      </form>
    </div>
  );
}
