import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { complaintWord } from '../../core/analysis/curveSummary';
import { firstDayText } from '../../core/analysis/onePage';
import { againEntry, complaintDetail, dayKeysBack, hasToday, momentsByDay, type Change, type ComplaintMoment, type VerlaufIndex } from '../../core/analysis/verlauf';
import { diaryDay, formatClock, parseDayKey } from '../../core/model/dates';
import type { Entry } from '../../core/model/types';
import { useStore } from '../../state/store';
import { NoteLine } from '../../components/NoteLine';
import { useKeepInView } from '../../app/keepInView';
import { withComplaintNote } from '../../core/diary/complaintNotes';
import { dayTitle, monthTitle } from './DayRow';
import { StripCells } from './StripCells';

const short = (k: string) =>
  parseDayKey(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', ...(k.slice(0, 4) !== diaryDay(new Date()).slice(0, 4) ? { year: '2-digit' } : {}) });

export const CHANGE_TEXT: Record<Change, string> = { more: '▲ mehr als davor', less: '▼ weniger', same: '≈ gleich' };
/** Smooth: kurze Form für den Streifen (der ganze Text steht in der Beschriftung für Vorlese-Programme). */
export const CHANGE_SHORT: Record<Change, string> = { more: '▲ mehr', less: '▼ weniger', same: '≈ gleich' };

/** Tage nach Monat gruppiert (neueste zuerst), mit Überschrift „November 2026“. */
function byMonth(days: [string, ComplaintMoment[]][]): [string, [string, ComplaintMoment[]][]][] {
  const out: [string, [string, ComplaintMoment[]][]][] = [];
  for (const d of days) {
    const k = d[0].slice(0, 7);
    const last = out[out.length - 1];
    if (last && last[0] === k) last[1].push(d);
    else out.push([k, [d]]);
  }
  return out;
}

/** AUSKLAPPEN-10: so viele Tage zeigt „Alle Einträge“ zuerst, dann „Ältere Tage zeigen“. */
const DAYS_STEP = 30;

/**
 * Einzelheiten einer Beschwerde aus dem Streifen: seit wann, an wie vielen Tagen, meist wie stark,
 * mehr oder weniger als davor, was es schlimmer oder besser macht, die letzten Einträge – und
 * „Heute wieder“, das dieselbe Beschwerde mit der letzten Stärke für heute einträgt.
 */
export function ComplaintSheet({ complaintKey, end, length, index, cells, onClose, onOpenDay }: {
  complaintKey: string;
  end: string;
  length: number;
  index: VerlaufIndex;
  cells: (number | null)[];
  onClose: () => void;
  onOpenDay: (day: string, entryId?: string) => void;
}) {
  const { data, dispatch } = useStore();
  const d = useMemo(() => complaintDetail(data, complaintKey, end, length, index), [data, complaintKey, end, length, index]);
  const [all, setAll] = useState(false);
  const [daysShown, setDaysShown] = useState(DAYS_STEP);
  const [added, setAdded] = useState<Entry | null>(null);
  /**
   * D-031: die eine offene Notiz-Zeile (über alle Listen des Blatts). Liegt hier oben, damit ein
   * angefangener Text beim Schließen, beim Öffnen einer anderen Zeile, bei „›“ und beim Umschalten
   * der Liste gespeichert wird – wie in den anderen Notiz-Fenstern (nichts geht verloren).
   */
  const [note, setNote] = useState<{ key: string; moment: ComplaintMoment; draft: string } | null>(null);
  const noteRef = useRef(note);
  noteRef.current = note;
  const flushNote = () => {
    const n = noteRef.current;
    noteRef.current = null;
    setNote(null);
    if (!n) return;
    const m = n.moment;
    const entry = m.target && data.entries.find((e) => e.id === m.entryId);
    if (entry && m.target && (m.note ?? '') !== n.draft.trim()) dispatch({ type: 'entry/save', entry: withComplaintNote(entry, m.target, n.draft) });
  };
  const close = () => {
    flushNote();
    onClose();
  };
  const openDay = (day: string, entryId?: string) => {
    flushNote();
    onOpenDay(day, entryId);
  };
  const notes: NoteState = {
    open: note?.key ?? null,
    draft: note?.draft ?? '',
    start: (key, moment) => {
      flushNote();
      setNote({ key, moment, draft: moment.note ?? '' });
    },
    change: (draft) => setNote((n) => (n ? { ...n, draft } : n)),
    done: flushNote,
  };
  // Nach „Alle Einträge“: die Liste beginnt oben im Blatt (Überschrift „Letzte Einträge“) – man sieht die
  // drei bekannten Einträge und darunter die neuen, statt mitten in einer langen Liste zu stehen.
  const listHead = useRef<HTMLHeadingElement>(null);
  const scrolled = useRef(false);
  useLayoutEffect(() => {
    if (!all) {
      scrolled.current = false;
      return;
    }
    if (scrolled.current) return;
    scrolled.current = true;
    const h = listHead.current;
    const body = h?.closest('.sheet-body');
    if (h && body) body.scrollTop += h.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
  }, [all]);
  if (!d) return null;
  const today = diaryDay(new Date());
  const title = d.info.tag ? `${d.info.label} · ${d.info.tag}` : d.info.label;
  const span = length === 28 ? '4 Wochen' : '3 Monaten';
  const facts = [
    `an ${d.days} von ${d.tracked} ${d.tracked === 1 ? 'eingetragenen Tag' : 'eingetragenen Tagen'}`,
    d.typical !== undefined && `meist ${complaintWord(d.typical)}`,
    d.firstDay && `zuerst am ${firstDayText(d.firstDay, end)}`,
    d.lastDay && `zuletzt ${dayTitle(d.lastDay) === 'Heute' || dayTitle(d.lastDay) === 'Gestern' ? dayTitle(d.lastDay).toLowerCase() : short(d.lastDay)}`,
  ].filter(Boolean);
  // Smooth: „Alle Einträge“ zeigt zuerst den gewählten Zeitraum, Älteres darunter mit eigener Überschrift
  const from = dayKeysBack(end, length)[0];
  const inPeriod = d.moments.filter((m) => m.day >= from);
  const older = d.moments.filter((m) => m.day < from);
  const already = hasToday(d, today);
  const lastLevel = d.moments[0]?.level;
  const again = () => {
    const e = againEntry(data, d, new Date());
    if (!e) return;
    dispatch({ type: 'entry/save', entry: e });
    setAdded(e);
  };
  const undo = () => {
    if (added) dispatch({ type: 'entry/delete', id: added.id });
    setAdded(null);
  };
  return (
    <Sheet title={title} onClose={close} hideFoot>
      <div className="vl-detail">
        <p className="vl-detail-facts">{facts.join(' · ')}</p>
        <StripCells cells={cells} label={`${title}, letzte ${span}`} />
        {d.change && (
          <p className={`vl-detail-change ${d.change}`}>
            <span className={`vl-pill ${d.change}`}>{CHANGE_TEXT[d.change]}</span>
            <small className="muted">
              {d.prevDays} {d.prevDays === 1 ? 'Tag' : 'Tage'} in den {span} davor
            </small>
          </p>
        )}
        {(d.qualities.length > 0 || d.worse.length > 0 || d.better.length > 0) && (
          <dl className="vl-detail-more">
            {d.qualities.length > 0 && (
              <div>
                <dt>Fühlt sich an:</dt> <dd>{d.qualities.join(', ')}</dd>
              </div>
            )}
            {d.worse.length > 0 && (
              <div>
                <dt>Schlimmer bei:</dt> <dd>{d.worse.join(', ')}</dd>
              </div>
            )}
            {d.better.length > 0 && (
              <div>
                <dt>Besser bei:</dt> <dd>{d.better.join(', ')}</dd>
              </div>
            )}
          </dl>
        )}
        <h3 className="vl-detail-h" ref={listHead}>Letzte Einträge</h3>
        {all ? (
          <AllMoments inPeriod={inPeriod} older={older} daysShown={daysShown} onMore={() => setDaysShown((n) => n + DAYS_STEP)} onOpenDay={openDay} notes={notes} />
        ) : (
          <MomentList moments={d.moments.slice(0, 3)} onOpenDay={openDay} notes={notes} />
        )}
        {added && (
          <p className="vl-added" role="status">
            ✓ Für heute eingetragen: {complaintWord(lastLevel ?? 1)}
            <button type="button" className="btn ghost small" onClick={undo}>
              Rückgängig
            </button>
          </p>
        )}
        {/* AUSKLAPPEN-10: die Fußleiste klebt unten im Blatt – „Nur die letzten drei“ bleibt immer erreichbar */}
        <div className="vl-detail-foot">
          {d.moments.length > 3 ? (
            <button
              type="button"
              className="btn"
              aria-expanded={all}
              onClick={() => {
                flushNote();
                setAll(!all);
                setDaysShown(DAYS_STEP);
              }}
            >
              {all ? 'Nur die letzten drei' : `Alle ${d.moments.length} Einträge`}
            </button>
          ) : (
            <button type="button" className="btn" onClick={close}>
              Fertig
            </button>
          )}
          {!added && (
            <button type="button" className="btn primary" disabled={already} onClick={again} aria-label={already ? 'Heute schon eingetragen' : `Heute wieder eintragen: ${complaintWord(lastLevel ?? 1)}`}>
              {already ? 'Heute schon da ✓' : 'Heute wieder'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/**
 * „Alle Einträge“: erst der Zeitraum, dann „Ältere (vor dem Zeitraum)“ – nach Monat und Tag gruppiert,
 * je Zeile mit Uhrzeit (gleiche Tage sind sonst nicht zu unterscheiden). Höchstens `daysShown` Tage.
 */
function AllMoments({ inPeriod, older, daysShown, onMore, onOpenDay, notes }: {
  inPeriod: ComplaintMoment[];
  older: ComplaintMoment[];
  daysShown: number;
  onMore: () => void;
  onOpenDay: (day: string, entryId?: string) => void;
  notes: NoteState;
}) {
  const period = momentsByDay(inPeriod, daysShown);
  const old = momentsByDay(older, daysShown - period.days.length);
  const rest = period.moreDays + old.moreDays;
  const months = (days: [string, ComplaintMoment[]][]) =>
    byMonth(days).map(([k, list]) => (
      <div key={k} className="vl-month-group">
        <h4 className="vl-month">{monthTitle(`${k}-01`)}</h4>
        {list.map(([day, ms]) => (
          <MomentList key={day} dayHead={day} moments={ms} onOpenDay={onOpenDay} notes={notes} />
        ))}
      </div>
    ));
  return (
    <>
      {months(period.days)}
      {old.days.length > 0 && (
        <>
          <h3 className="vl-detail-h vl-older">Ältere (vor dem Zeitraum)</h3>
          {months(old.days)}
        </>
      )}
      {rest > 0 && (
        <button type="button" className="btn ghost small vl-more-days" onClick={onMore}>
          Ältere Tage zeigen (noch {rest})
        </button>
      )}
    </>
  );
}

/** Die offene Notiz-Zeile des Blatts (D-031) – Zustand in ComplaintSheet. */
interface NoteState {
  open: string | null;
  draft: string;
  start: (key: string, moment: ComplaintMoment) => void;
  change: (draft: string) => void;
  done: () => void;
}

function MomentList({ dayHead, moments, onOpenDay, notes }: { dayHead?: string; moments: ComplaintMoment[]; onOpenDay: (day: string, entryId?: string) => void; notes: NoteState }) {
  const anchor = useKeepInView();
  return (
    <>
      {dayHead && <h5 className="vl-dayhead">{dayTitle(dayHead)}</h5>}
      <ul className="vl-moments">
        {moments.map((m) => {
          const k = `${m.entryId}-${m.timestamp}`;
          return (
            <li key={k} className={notes.open === k ? 'editing' : ''}>
              <div className="vl-moment-row">
                <button type="button" className="vl-moment-main" onClick={() => onOpenDay(m.day, m.entryId)}>
                  <span>
                    <b>{dayHead ? formatClock(new Date(m.timestamp)) : dayTitle(m.day)}</b> · {m.text}
                    {m.note && <span className="muted"> · „{m.note}“</span>}
                  </span>
                  <span aria-hidden>›</span>
                </button>
                {m.target && (
                  <button
                    type="button"
                    className="vl-moment-note"
                    aria-expanded={notes.open === k}
                    aria-label={`Notiz ${m.note ? 'ändern' : 'hinzufügen'}: ${dayTitle(m.day)}, ${m.text}`}
                    onClick={(e) => {
                      anchor(e.currentTarget);
                      // zuklappen speichert, eine andere Zeile öffnen speichert die offene zuerst
                      if (notes.open === k) notes.done();
                      else notes.start(k, m);
                    }}
                  >
                    <span aria-hidden>✎</span>
                    <small>Notiz</small>
                  </button>
                )}
              </div>
              {notes.open === k && (
                <NoteLine id={`vl-note-${k}`} label={`Notiz zu ${dayTitle(m.day)}`} value={notes.draft} onChange={notes.change} startOpen onDone={notes.done} />
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
