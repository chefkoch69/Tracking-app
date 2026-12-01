import { useState } from 'react';
import { FieldInput } from '../../components/fieldInputs';
import { questionFor } from '../../core/diary/moments';
import { isEmptyValue } from '../../core/fields/fieldTypes';
import { uid } from '../../core/model/id';
import type { Entry, FieldValue, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import type { SavedNote } from './MomentCard';
import { useEntryTime } from './entryDay';

/** Kleines Formular für ein paar Felder (z. B. Toilette, Messwerte) – optional mit Ereignis. */
export function FieldsCard({ tracker, labels, event, onSaved, hint }: { tracker: Tracker; labels: string[]; event?: string; onSaved: (s: SavedNote) => void; hint?: string }) {
  const { dispatch } = useStore();
  const entryAt = useEntryTime();
  const fields = labels.map((l) => tracker.fields.find((f) => f.label === l)).filter((f): f is NonNullable<typeof f> => !!f);
  const [vals, setVals] = useState<Record<string, FieldValue>>({});
  const filled = Object.entries(vals).filter(([, v]) => !isEmptyValue(v) && v !== false);
  if (!fields.length) return <p className="muted">Diese Felder kommen mit dem nächsten Update deines Tagebuchs – einmal neu laden.</p>;

  const save = () => {
    const values: Record<string, FieldValue> = Object.fromEntries(filled);
    const ev = tracker.fields.find((f) => f.label === 'Was ist passiert?');
    if (event && ev) values[ev.id] = [event];
    const entry: Entry = { id: uid(), trackerId: tracker.id, timestamp: entryAt().toISOString(), values };
    dispatch({ type: 'entry/save', entry });
    onSaved({ entry, changes: [], hint: null });
    setVals({});
  };

  return (
    <div className="fields-card" data-dirty={filled.length ? 'true' : undefined}>
      {hint && <p className="muted small">{hint}</p>}
      {fields.map((f) => (
        <div key={f.id} className="field quick-field">
          <label htmlFor={`fc-${f.id}`}>{questionFor(f.label, f.description).ask}</label>
          <FieldInput id={`fc-${f.id}`} field={f} value={vals[f.id] ?? null} onChange={(v) => setVals((s) => ({ ...s, [f.id]: v }))} />
        </div>
      ))}
      <button type="button" className="btn primary big" disabled={!filled.length && !event} onClick={save}>
        Speichern
      </button>
    </div>
  );
}
