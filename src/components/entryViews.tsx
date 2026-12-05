import { useState } from 'react';
import { askConfirm } from './confirm';
import { formatClock } from '../core/model/dates';
import { formatDuration, formatShort, formatValue, isEmptyValue, isTimeRange, metricLabel, polarityOf, rangeMinutes, severity } from '../core/fields/fieldTypes';
import type { Entry, FieldDef, Tracker } from '../core/model/types';
import { useStore } from '../state/store';
import { severityColor } from './fieldInputs';
import { navigate } from '../app/router';
import { scaleWord } from '../core/fields/scaleWord';

/** Werte eines Eintrags als kompakte Pills; Skalen ampelfarbig. */
/** „Keine Beschwerden“: Skalenwert auf dem Minimum eines Symptoms (höher = schlechter). */
export function isNone(f: FieldDef, v: unknown): boolean {
  return f.type === 'scale' && typeof v === 'number' && v === (f.config.min ?? 0) && polarityOf(f) === 'higher-worse';
}

export function ValuePills({ tracker, entry, limit, hideNone = true, words = false }: { tracker: Tracker; entry: Entry; limit?: number; hideNone?: boolean; /** Skalen als Wort („mittel“) statt Zahl */ words?: boolean }) {
  // Werte auf „keine“ blähen die Anzeige auf – sie stehen bei Bedarf in einer eigenen Zeile.
  const filled = tracker.fields.filter(
    (f) =>
      // K4: „nein“ (false) wird gezeigt, eine fehlende Antwort nicht
      !isEmptyValue(entry.values[f.id]) && !(f.type === 'text' && f.config.multiline) &&
      !(hideNone && isNone(f, entry.values[f.id])),
  );
  const shown = limit ? filled.slice(0, limit) : filled;
  return (
    <div className="pills">
      {shown.map((f) => {
        const v = entry.values[f.id];
        const sev = severity(f, v);
        const isScale = f.type === 'scale';
        return (
          <span key={f.id} className="value-pill" title={`${f.label}: ${formatValue(f, v)}`}>
            <span className="vp-label">{f.label}</span>
            <span className="vp-value" style={sev !== null ? { background: severityColor(sev), color: '#fff' } : undefined}>
              {isScale
                ? words
                  ? scaleWord(f, v)
                  : formatShort(f, v)
                : f.type === 'checkbox'
                  ? v === true ? '✓' : 'nein'
                  : isTimeRange(v) && rangeMinutes(v) !== null
                    ? formatDuration(rangeMinutes(v)!)
                    : formatValue(f, v)}
            </span>
          </span>
        );
      })}
      {limit && filled.length > limit && <span className="value-pill more">+{filled.length - limit}</span>}
    </div>
  );
}

export function EntryCard({ tracker, entry }: { tracker: Tracker; entry: Entry }) {
  const { dispatch } = useStore();
  const notes = tracker.fields.filter((f) => f.type === 'text' && f.config.multiline && !isEmptyValue(entry.values[f.id]));
  return (
    <div className="entry-card" style={{ '--accent': tracker.color } as React.CSSProperties}>
      <div className="entry-head">
        <span className="entry-time">{formatClock(new Date(entry.timestamp))}</span>
        <span className="inline">
          <button className="btn ghost small" onClick={() => navigate(`/t/${tracker.id}/entry/${entry.id}`)}>Bearbeiten</button>
          <button
            className="btn ghost small danger"
            onClick={async () => (await askConfirm('Diesen Eintrag löschen?', { okLabel: 'Löschen' })) && dispatch({ type: 'entry/delete', id: entry.id })}
          >
            Löschen
          </button>
        </span>
      </div>
      <ValuePills tracker={tracker} entry={entry} />
      {(() => {
        const none = tracker.fields.filter((f) => isNone(f, entry.values[f.id]));
        return none.length ? <p className="none-line">ohne Beschwerden: {none.map((f) => f.label).join(', ')}</p> : null;
      })()}
      {notes.map((f) => (
        <p key={f.id} className="entry-note">
          <small className="muted">{f.label}</small>
          {String(entry.values[f.id])}
        </p>
      ))}
    </div>
  );
}

export function FieldSelect({ fields, value, onChange, label = 'Wert' }: { fields: FieldDef[]; value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <label className="cfg-row">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {fields.map((f) => (
          <option key={f.id} value={f.id}>
            {metricLabel(f)}
            {f.config.unit ? ` (${f.config.unit})` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

export function useFieldChoice(fields: FieldDef[]) {
  const [id, setId] = useState(fields[0]?.id ?? '');
  const field = fields.find((f) => f.id === id) ?? fields[0];
  return [field, setId] as const;
}

export function NoData({ tracker, text = 'Noch keine Einträge.' }: { tracker: Tracker; text?: string }) {
  return (
    <div className="card empty">
      <div className="empty-icon">{tracker.icon}</div>
      <p>{text}</p>
      <button className="btn primary" onClick={() => navigate(`/t/${tracker.id}/entry`)}>
        Ersten Eintrag erfassen
      </button>
    </div>
  );
}

export function NeedsNumeric() {
  return (
    <div className="card empty">
      <p>Diese Ansicht benötigt mindestens ein Zahlen-, Mess-, Skalen-, Zeitraum- oder Checkbox-Feld.</p>
    </div>
  );
}
