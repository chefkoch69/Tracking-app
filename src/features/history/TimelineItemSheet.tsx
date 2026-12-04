import { useMemo, useRef, useState } from 'react';
import { EntryRow } from '../../components/EntryRow';
import { NoteLine } from '../../components/NoteLine';
import { Sheet } from '../../components/Sheet';
import { askConfirm } from '../../components/confirm';
import { severityColor } from '../../components/fieldInputs';
import { complaintWord } from '../../core/analysis/curveSummary';
import { ACTIVITY_COLOR, durationText, finishActivity } from '../../core/diary/activities';
import { complaintsInEntry, withComplaintNote, type EntryComplaint, type NoteTarget } from '../../core/diary/complaintNotes';
import { symptomWord } from '../../core/diary/feedback';
import type { TimelineItem } from '../../core/diary/dayTimeline';
import { formatClock } from '../../core/model/dates';
import type { Entry, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { ActivitySheet } from '../activity/ActivitySheet';

/** Kurzer Titel – der Eintrag steht darunter ohnehin ganz („Skifahren“, „Kopfschmerz +2“). */
function shortTitle(item: TimelineItem): string {
  if (item.kind === 'activity') return item.headline.split(' · ')[0];
  if (item.complaints.length) return `${item.complaints[0].label}${item.complaints.length > 1 ? ` +${item.complaints.length - 1}` : ''}`;
  return item.headline.length > 28 ? `${item.headline.slice(0, 26).trimEnd()}…` : item.headline;
}

const keyOf = (t: NoteTarget) => (t.kind === 'field' ? `f|${t.fieldId}` : `b|${t.index}`);

/**
 * D-032: ein Eintrag aus der 24-Stunden-Ansicht – zum Lesen ohne Seitenwechsel: der Eintrag wie in
 * „Mein Tag“, je Beschwerde eine Notiz-Zeile (D-031), dazu „Bearbeiten“ und „Löschen“.
 */
export function TimelineItemSheet({ item, onClose, onEdit }: { item: TimelineItem; onClose: () => void; onEdit: (tracker: Tracker, entry: Entry) => void }) {
  const { data, dispatch } = useStore();
  const entry = data.entries.find((e) => e.id === item.id);
  const tracker = data.trackers.find((t) => t.id === item.trackerId);
  const trackers = useMemo(() => data.trackers.filter((t) => !t.archived), [data.trackers]);
  // TAG-8: die stärkste zuerst – wie Karte, Titel und Eintragszeile
  const complaints = useMemo(() => (entry ? complaintsInEntry(trackers, entry, data.bodyFeatures) : []).sort((a, b) => b.strength - a.strength), [entry, trackers, data.bodyFeatures]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const [activity, setActivity] = useState(false);

  const wordOf = (c: EntryComplaint) => {
    if (c.target.kind === 'field') {
      const id = c.target.fieldId;
      const f = tracker?.fields.find((x) => x.id === id);
      return f ? symptomWord(f, c.level) : complaintWord(c.level);
    }
    return complaintWord(c.level);
  };
  /** R-5: „✓ … beendet · Rückgängig“ nach „Beenden“ – wie die Läuft-Leiste auf „Heute“ (HEUTE-6) */
  const [ended, setEnded] = useState<{ name: string; dur: string; activity: NonNullable<Entry['activity']> } | null>(null);

  /** Eintrag mit den getippten Notizen (mehrere im selben Eintrag nacheinander angewendet) */
  const withNotes = (e: Entry, only?: string): Entry => {
    let next = e;
    for (const c of complaints) {
      const k = keyOf(c.target);
      const d = draftsRef.current[k];
      if (d === undefined || (only && only !== k) || (c.note ?? '') === d.trim()) continue;
      next = withComplaintNote(next, c.target, d);
    }
    return next;
  };
  /** Notizen speichern */
  const saveNotes = (only?: string) => {
    if (!entry) return;
    const next = withNotes(entry, only);
    if (next !== entry) dispatch({ type: 'entry/save', entry: next });
  };
  const close = () => {
    saveNotes();
    onClose();
  };
  if (!entry || !tracker) return null;
  const remove = async () => {
    if (!(await askConfirm('Diesen Eintrag löschen?', { okLabel: 'Löschen' }))) return;
    dispatch({ type: 'entry/delete', id: entry.id });
    onClose();
  };
  if (activity) return <ActivitySheet tracker={tracker} entry={entry} onClose={onClose} />;

  return (
    <Sheet title={`${formatClock(new Date(entry.timestamp))} · ${shortTitle(item)}`} color={item.color} onClose={close} hideFoot className="tl-sheet">
      <ul className="entry-list tl-entry">
        <EntryRow tracker={tracker} entry={entry} hideNotes={complaints.length > 0} />
      </ul>
      {complaints.length > 0 && (
        <section className="tl-notes" aria-label="Notizen zu den Beschwerden">
          <h3>In eigenen Worten</h3>
          <ul className="cn-list">
            {complaints.map((c) => {
              const k = keyOf(c.target);
              return (
                <li key={k} className="cn-item">
                  <div className="cn-head">
                    <i className="cn-dot" style={{ background: severityColor(c.strength) }} aria-hidden />
                    <b>{c.label}</b>
                    <span className="muted">{wordOf(c)}</span>
                  </div>
                  <NoteLine
                    id={`tl-${entry.id}-${k}`}
                    label={`Notiz zu ${c.label}`}
                    value={drafts[k] ?? c.note ?? ''}
                    onChange={(v) => setDrafts((d) => ({ ...d, [k]: v }))}
                    onDone={() => {
                      saveNotes(k);
                      setDrafts(({ [k]: _done, ...rest }) => rest);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {ended && !entry.activity?.ongoing && (
        <div className="act-run done tl-ended" role="status" style={{ '--cat': ACTIVITY_COLOR } as React.CSSProperties}>
          <span className="act-run-text">
            ✓ {ended.name} beendet · <span className="act-run-dur">{ended.dur}</span>
          </span>
          <button
            type="button"
            className="btn small act-run-end"
            onClick={() => {
              // nur das Ende zurücknehmen – Notizen, die inzwischen dazukamen, bleiben
              dispatch({ type: 'entry/save', entry: { ...entry, activity: ended.activity } });
              setEnded(null);
            }}
          >
            Rückgängig
          </button>
        </div>
      )}
      <div className="tl-actions">
        <button type="button" className="btn ghost danger" onClick={remove}>
          Löschen
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            saveNotes();
            if (entry.activity) setActivity(true);
            else onEdit(tracker, entry);
          }}
        >
          Bearbeiten
        </button>
        {entry.activity?.ongoing ? (
          // TAG-2/D-030: eine laufende Aktivität lässt sich auch hier beenden (Dauer bis jetzt). R-5: getippte
          // Notizen gehen mit, das Fenster bleibt offen und zeigt „✓ beendet · Rückgängig“ (wie HEUTE-6)
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              const noted = withNotes(entry);
              const next = finishActivity(noted, new Date());
              dispatch({ type: 'entry/save', entry: next });
              setEnded({ name: entry.activity?.name ?? 'Aktivität', dur: durationText(next.activity?.minutes ?? 0), activity: noted.activity! });
            }}
          >
            Beenden
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={close}>
            Fertig
          </button>
        )}
      </div>
    </Sheet>
  );
}
