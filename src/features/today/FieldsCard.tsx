import { useState } from 'react';
import { FieldInput } from '../../components/fieldInputs';
import { questionFor } from '../../core/diary/moments';
import { isEmptyValue } from '../../core/fields/fieldTypes';
import { uid } from '../../core/model/id';
import type { Entry, FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import type { SavedNote } from './MomentCard';
import { TIME_CHOICES } from '../entry/EntryPage';
import { useEntryTime } from '../../components/entryContext';

/**
 * Kleines Formular für ein paar Felder (z. B. Toilette, Messwerte) – optional mit Ereignis.
 * Gespeichert wird über dieselbe Leiste wie bei Essen und Medizin: Zeitpunkt wählen, „Speichern“.
 */
export function FieldsCard({ tracker, labels, event, onSaved, hint }: { tracker: Tracker; labels: string[]; event?: string; onSaved: (s: SavedNote) => void; hint?: string }) {
  const { dispatch } = useStore();
  const entryAt = useEntryTime();
  const fields = labels.map((l) => tracker.fields.find((f) => f.label === l)).filter((f): f is NonNullable<typeof f> => !!f);
  const [vals, setVals] = useState<Record<string, FieldValue>>({});
  const [timeKey, setTimeKey] = useState<string>('now');
  const filled = Object.entries(vals).filter(([, v]) => !isEmptyValue(v) && v !== false);
  if (!fields.length) return <p className="muted">Diese Felder kommen mit dem nächsten Update deines Tagebuchs – einmal neu laden.</p>;

  const save = () => {
    const values: Record<string, FieldValue> = Object.fromEntries(filled);
    const ev = tracker.fields.find((f) => f.label === 'Was ist passiert?');
    if (event && ev) values[ev.id] = [event];
    const entry: Entry = { id: uid(), trackerId: tracker.id, timestamp: entryAt(undefined, TIME_CHOICES.find((c) => c.key === timeKey)?.minutes ?? 0).toISOString(), values };
    dispatch({ type: 'entry/save', entry });
    onSaved({ entry, changes: [], hint: null });
    setVals({});
    setTimeKey('now');
  };

  return (
    <div className="fields-card" data-dirty={filled.length ? 'true' : undefined}>
      {hint && <p className="muted small">{hint}</p>}
      <FieldRows fields={fields} values={vals} onChange={(f, v) => setVals((s) => ({ ...s, [f.id]: v }))} />
      <div className="mc-save">
        <label className="mc-when">
          <span className="sr-only">Zeitpunkt</span>
          <select value={timeKey} onChange={(e) => setTimeKey(e.target.value)}>
            {TIME_CHOICES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn primary" disabled={!filled.length && !event} onClick={save}>
          {filled.length ? `Speichern (${filled.length})` : 'Speichern'}
        </button>
      </div>
    </div>
  );
}

/** Die Eingaben von „Toilette“ und „Messen“ – auch in „Dazu eintragen“ bei Morgen, Mittag und Abend. */
export function FieldRows({ fields, values, onChange, idPrefix = 'fc', errors }: { fields: FieldDef[]; values: Record<string, FieldValue>; onChange: (f: FieldDef, v: FieldValue) => void; idPrefix?: string; errors?: Record<string, string> }) {
  return (
    <>
      {fields.map((f) => (
        <div key={f.id} className="field quick-field">
          <label htmlFor={`${idPrefix}-${f.id}`}>{questionFor(f.label, f.description).ask}</label>
          <FieldInput id={`${idPrefix}-${f.id}`} field={f} value={values[f.id] ?? null} onChange={(v) => onChange(f, v)} />
          {errors?.[f.id] && <small className="error">{errors[f.id]}</small>}
        </div>
      ))}
    </>
  );
}
