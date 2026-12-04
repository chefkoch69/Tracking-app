import { useMemo, useRef, useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { NoteLine } from '../../components/NoteLine';
import { severityColor } from '../../components/fieldInputs';
import { levelName } from '../../core/body/features';
import { symptomWord } from '../../core/diary/feedback';
import { dayComplaintNotes, withComplaintNote, type DayComplaintMoment, type NoteTarget } from '../../core/diary/complaintNotes';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { formatClock, parseDayKey } from '../../core/model/dates';
import type { Entry } from '../../core/model/types';
import { useStore } from '../../state/store';

const targetKey = (t: NoteTarget) => (t.kind === 'field' ? `${t.entryId}|f|${t.fieldId}` : `${t.entryId}|b|${t.index}`);

/**
 * D-031: Notizen zu einer Beschwerde später ergänzen, ohne den ganzen Eintrag zu öffnen.
 * Zeigt jeden Zeitpunkt des Tages mit Stärke und je eine Notiz-Zeile. Gespeichert wird bei „Fertig“
 * in der Zeile und beim Schließen des Fensters.
 */
export function ComplaintNoteSheet({ title, keys, day, onClose }: { title: string; keys: string[]; day: string; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const trackers = useMemo(() => data.trackers.filter((t) => !t.archived), [data.trackers]);
  const moments = useMemo(() => {
    const map = dayComplaintNotes(data.entries, trackers, day);
    return keys.flatMap((k) => map.get(k) ?? []).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }, [data.entries, trackers, day, keys]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;

  const wordOf = (m: DayComplaintMoment) => {
    if (m.target.kind === 'field') {
      const fieldId = m.target.fieldId;
      const f = trackers.flatMap((t) => t.fields).find((x) => x.id === fieldId);
      return f ? symptomWord(f, m.level) : fmtLevel(m.level);
    }
    return levelName(m.level) ?? fmtLevel(m.level);
  };
  /** `changed`: schon geänderte Einträge in diesem Durchgang (zwei Notizen im selben Eintrag) */
  const save = (m: DayComplaintMoment, text: string, changed = new Map<string, Entry>()) => {
    if ((m.note ?? '') === text.trim()) return;
    const entry = changed.get(m.target.entryId) ?? data.entries.find((e) => e.id === m.target.entryId);
    if (!entry) return;
    const next = withComplaintNote(entry, m.target, text);
    changed.set(entry.id, next);
    dispatch({ type: 'entry/save', entry: next });
  };
  const close = () => {
    // Noch nicht mit „Fertig“ bestätigte Notizen gehen nicht verloren
    const changed = new Map<string, Entry>();
    for (const m of moments) {
      const d = draftsRef.current[targetKey(m.target)];
      if (d !== undefined) save(m, d, changed);
    }
    onClose();
  };
  const dayText = parseDayKey(day).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });

  return (
    <Sheet title={`${title} · ${dayText}`} icon="note" onClose={close} className="cn-sheet">
      {moments.length === 0 ? (
        <p className="muted">An diesem Tag ist dazu nichts eingetragen.</p>
      ) : (
        <ul className="cn-list">
          {moments.map((m) => {
            const k = targetKey(m.target);
            return (
              <li key={k} className="cn-item">
                <div className="cn-head">
                  <span className="cn-time">{formatClock(new Date(m.timestamp))}</span>
                  <i className="cn-dot" style={{ background: severityColor(m.strength) }} aria-hidden />
                  <b>{wordOf(m)}</b>
                </div>
                <NoteLine
                  id={`cn-${k}`}
                  label={`Notiz um ${formatClock(new Date(m.timestamp))}`}
                  value={drafts[k] ?? m.note ?? ''}
                  onChange={(v) => setDrafts((d) => ({ ...d, [k]: v }))}
                  onDone={(v) => {
                    save(m, v);
                    setDrafts(({ [k]: _done, ...rest }) => rest);
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
