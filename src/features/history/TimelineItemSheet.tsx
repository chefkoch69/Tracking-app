import { useMemo, useRef, useState } from 'react';
import { EntryRow } from '../../components/EntryRow';
import { NoteLine } from '../../components/NoteLine';
import { Sheet } from '../../components/Sheet';
import { UndoBar, useUndo } from '../../components/UndoBar';
import { askConfirm } from '../../components/confirm';
import { severityColor } from '../../components/fieldInputs';
import { complaintWord } from '../../core/analysis/curveSummary';
import { ACTIVITY_COLOR, durationText, finishActivity } from '../../core/diary/activities';
import { complaintsInEntry, withComplaintNote, type EntryComplaint, type NoteTarget } from '../../core/diary/complaintNotes';
import { symptomWord } from '../../core/diary/feedback';
import { clockText, type TimelineItem } from '../../core/diary/dayTimeline';
import { changeText, resizeBy, retimeEntry, setActivityEnd, shiftEntry, undoTimes, type DragResult } from '../../core/diary/timelineDrag';
import { formatClock } from '../../core/model/dates';
import type { Entry, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { ActivitySheet } from '../activity/ActivitySheet';

/** Kurzer Titel – der Eintrag steht darunter ohnehin ganz („Skifahren“, „Kopfschmerz +2“). */
export function shortTitle(item: TimelineItem): string {
  if (item.kind === 'activity') return item.headline.split(' · ')[0];
  if (item.complaints.length) return `${item.complaints[0].label}${item.complaints.length > 1 ? ` +${item.complaints.length - 1}` : ''}`;
  return item.headline.length > 28 ? `${item.headline.slice(0, 26).trimEnd()}…` : item.headline;
}

const keyOf = (t: NoteTarget) => (t.kind === 'field' ? `f|${t.fieldId}` : `b|${t.index}`);

/**
 * D-032: ein Eintrag aus der 24-Stunden-Ansicht – zum Lesen ohne Seitenwechsel: der Eintrag wie in
 * „Mein Tag“, je Beschwerde eine Notiz-Zeile (D-031), dazu „Bearbeiten“ und „Löschen“.
 */
export function TimelineItemSheet({ item, onClose, onEdit, onDeleted }: {
  item: TimelineItem;
  onClose: () => void;
  onEdit: (tracker: Tracker, entry: Entry) => void;
  /** D-034: nach dem Löschen „Eintrag gelöscht · Rückgängig“ auf der Seite (das Fenster ist dann zu); `snapshot` = Eintrag samt getippter Notizen */
  onDeleted?: (snapshot: Entry) => void;
}) {
  const { data, dispatch } = useStore();
  const dataRef = useRef(data);
  dataRef.current = data;
  const undo = useUndo();
  /** D-034: Uhrzeit-Felder – erst beim Verlassen des Feldes bzw. Schließen gespeichert (iOS meldet schon beim Drehen) */
  const [startText, setStartText] = useState<string | null>(null);
  const [endText, setEndText] = useState<string | null>(null);
  const [timeNote, setTimeNote] = useState<{ text: string; error?: boolean } | null>(null);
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
  const [ended, setEnded] = useState<{ name: string; dur: string; before: Entry; after: Entry } | null>(null);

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
  /**
   * D-034: Uhrzeit bzw. Dauer geändert – speichern, Hinweis bei einer Grenze, „Rückgängig“ an Ort und Stelle.
   * `extra` legt weitere offene Änderungen (getippte Notizen) auf denselben Eintrag – EIN Speichern, sonst
   * überschriebe ein zweites mit dem alten Eintrag die neue Uhrzeit (KALENDER C1). Gibt den gespeicherten Eintrag zurück.
   */
  const applyTime = (r: DragResult | { error: string } | null, at: 'start' | 'end', extra?: (e: Entry) => Entry): Entry | undefined => {
    if (!r) return;
    if ('error' in r) {
      setTimeNote({ text: r.error, error: true });
      return;
    }
    const before = dataRef.current.entries.find((e) => e.id === item.id);
    if (!before) return;
    const shown = clockText(at === 'end' && r.end !== undefined ? r.end : r.start);
    const hints: Record<string, string> = {
      now: `Nicht nach jetzt – es gilt ${shown}.`,
      dayStart: `Frühestens ${shown} – der Eintrag bleibt an seinem Tag.`,
      dayEnd: `Spätestens ${shown} – der Eintrag bleibt an seinem Tag.`,
      short: 'Mindestens 15 Min.',
      long: 'Höchstens 16 Std.',
    };
    // #76 §3-5: getippte Uhrzeit gibt es (Zeitumstellung) nicht bzw. zweimal – sagen, welche gilt
    setTimeNote(r.clamp ? { text: hints[r.clamp] } : r.dst ? { text: r.dst } : null);
    const next = extra ? extra(r.entry) : r.entry;
    dispatch({ type: 'entry/save', entry: next });
    // #76 §2-4: nur zurück, solange der Eintrag noch so ist wie nach dieser Änderung (`next`)
    undo.show(changeText(before, r.entry, shortTitle(item)), () => {
      const back = undoTimes(dataRef.current.entries.find((e) => e.id === before.id), next, before);
      if (typeof back === 'string') return back;
      dispatch({ type: 'entry/save', entry: back });
      setTimeNote(null);
    });
    return next;
  };
  /** getippte Uhrzeiten übernehmen (beim Verlassen des Feldes und beim Schließen); gibt den gespeicherten Eintrag zurück */
  const commitTimes = (extra?: (e: Entry) => Entry): Entry | undefined => {
    const cur = dataRef.current.entries.find((e) => e.id === item.id);
    if (!cur) return;
    if (startText !== null) {
      setStartText(null);
      if (startText !== clockText(new Date(cur.timestamp).getTime())) return applyTime(retimeEntry(cur, startText, new Date()), 'start', extra);
      return;
    }
    if (endText !== null) {
      setEndText(null);
      return applyTime(setActivityEnd(cur, endText, new Date()), 'end', extra);
    }
  };
  /**
   * Alles Offene speichern – getippte Uhrzeit und Notizen zusammen in EINEM Eintrag (KALENDER C1: Escape bzw.
   * ein Knopf, während das Uhrzeit-Feld noch den Fokus hat). Gibt den aktuellen Eintrag zurück.
   */
  const flush = (): Entry | undefined => {
    const timed = commitTimes((e) => withNotes(e));
    if (timed) return timed;
    const cur = dataRef.current.entries.find((e) => e.id === item.id);
    if (!cur) return;
    const next = withNotes(cur);
    if (next !== cur) dispatch({ type: 'entry/save', entry: next });
    return next;
  };
  const close = () => {
    flush();
    onClose();
  };
  if (!entry || !tracker) return null;
  const remove = async () => {
    if (!(await askConfirm('Diesen Eintrag löschen?', { okLabel: 'Löschen' }))) return;
    // D-034: dieselbe ID kommt mit „Rückgängig“ auf der Seite zurück (beim Abgleich sicher: der gemeinsame Stand kennt sie dann nicht mehr)
    const snapshot = withNotes(entry);
    dispatch({ type: 'entry/delete', id: entry.id });
    onDeleted?.(snapshot);
    onClose();
  };
  const startMs = new Date(entry.timestamp).getTime();
  const a = entry.activity;
  const endMs = a?.minutes ? startMs + a.minutes * 60000 : undefined;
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
      <section className="tl-time" aria-label="Zeit ändern">
        {a ? (
          <>
            <div className="tl-time-row">
              <label>
                <span>von</span>
                <input type="time" aria-label="Beginn" value={startText ?? clockText(startMs)} onChange={(e) => setStartText(e.target.value)} onBlur={() => commitTimes()} />
              </label>
              <label>
                <span>bis</span>
                {a.ongoing && !a.minutes ? (
                  <b className="tl-running">läuft noch</b>
                ) : (
                  <input type="time" aria-label="Ende" value={endText ?? (endMs !== undefined ? clockText(endMs) : '')} onChange={(e) => setEndText(e.target.value)} onBlur={() => commitTimes()} />
                )}
              </label>
              {a.minutes ? <span className="tl-dur">· {durationText(a.minutes)}</span> : null}
            </div>
            <div className="tl-steps" role="group" aria-label="Verschieben">
              <span>Verschieben</span>
              <button type="button" className="btn small" aria-label="Um 15 Minuten früher" onClick={() => applyTime(shiftEntry(entry, -15, new Date()), 'start')}>
                ‹ früher
              </button>
              <button type="button" className="btn small" aria-label="Um 15 Minuten später" onClick={() => applyTime(shiftEntry(entry, 15, new Date()), 'start')}>
                später ›
              </button>
            </div>
            {!a.ongoing && a.minutes ? (
              <div className="tl-steps" role="group" aria-label="Dauer">
                <span>Dauer</span>
                <button type="button" className="btn small" aria-label="15 Minuten kürzer" onClick={() => applyTime(resizeBy(entry, -15, new Date()), 'end')}>
                  ‹ kürzer
                </button>
                <button type="button" className="btn small" aria-label="15 Minuten länger" onClick={() => applyTime(resizeBy(entry, 15, new Date()), 'end')}>
                  länger ›
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <label className="tl-time-row">
              <span>Uhrzeit</span>
              <input type="time" aria-label="Uhrzeit" value={startText ?? clockText(startMs)} onChange={(e) => setStartText(e.target.value)} onBlur={() => commitTimes()} />
            </label>
            <div className="tl-steps" role="group" aria-label="Verschieben">
              <button type="button" className="btn small" aria-label="Um 15 Minuten früher" onClick={() => applyTime(shiftEntry(entry, -15, new Date()), 'start')}>
                ‹ 15 Min früher
              </button>
              <button type="button" className="btn small" aria-label="Um 15 Minuten später" onClick={() => applyTime(shiftEntry(entry, 15, new Date()), 'start')}>
                15 Min später ›
              </button>
            </div>
          </>
        )}
        {timeNote && (
          <small className={timeNote.error ? 'error tl-time-note' : 'tl-time-note'} role={timeNote.error ? 'alert' : 'status'}>
            {timeNote.text}
          </small>
        )}
        <UndoBar undo={undo} inline />
        <small className="muted tl-time-hint">Oder im Tag gedrückt halten und ziehen.</small>
      </section>
      {ended && !entry.activity?.ongoing && (
        <div className="act-run done tl-ended" role="status" style={{ '--cat': ACTIVITY_COLOR } as React.CSSProperties}>
          <span className="act-run-text">
            ✓ {ended.name} beendet · <span className="act-run-dur">{ended.dur}</span>
          </span>
          <button
            type="button"
            className="btn small act-run-end"
            onClick={() => {
              // nur das Ende zurücknehmen – Notizen, die inzwischen dazukamen, bleiben; #76 T05: nicht über
              // eine spätere Zeitänderung (z. B. danach „‹ früher“) hinweg
              const back = undoTimes(dataRef.current.entries.find((e) => e.id === ended.after.id), ended.after, ended.before);
              if (typeof back === 'string') setTimeNote({ text: back, error: true });
              else dispatch({ type: 'entry/save', entry: back });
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
            const cur = flush() ?? entry;
            if (cur.activity) setActivity(true);
            else onEdit(tracker, cur);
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
              // auf den Eintrag mit getippter Uhrzeit und Notizen (nicht den dieses Renderns, KALENDER C1)
              const noted = flush() ?? entry;
              const next = finishActivity(noted, new Date());
              dispatch({ type: 'entry/save', entry: next });
              setEnded({ name: entry.activity?.name ?? 'Aktivität', dur: durationText(next.activity?.minutes ?? 0), before: noted, after: next });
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
