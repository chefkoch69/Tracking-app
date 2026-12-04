import { useEffect, useMemo, useRef, useState } from 'react';
import { DOCTOR_PATH, navigate } from '../../app/router';
import { addDays, dayKey, diaryDay, parseDayKey } from '../../core/model/dates';
import { appointmentLabel, questionList } from '../../core/diary/feedback';
import { onePage, onePageText, reportDate, talkPoints } from '../../core/analysis/onePage';
import type { AppData, Profile, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { useDictation } from '../../platform/useDictation';
import { askConfirm } from '../../components/confirm';
import { ReportActions } from './ReportActions';
import { OnePageSummary } from './OnePageSummary';

/** „Das sage ich“ zählt immer die letzten 30 Tage; das Blatt kann 14, 30 oder 90 Tage zeigen. */
const TALK_DAYS = 30;
const SHEET_RANGES = [14, 30, 90] as const;

/**
 * Tracker für den Bericht: alle mit Einträgen; Beispiel-Tracker nur, wenn es keine eigenen gibt.
 * (Früher unter „Inhalt anpassen“ einzeln abwählbar – D-028: keine Einstellungen mehr.)
 */
function reportTrackers(data: AppData): Tracker[] {
  const withData = data.trackers.filter((t) => !t.archived && data.entries.some((e) => e.trackerId === t.id));
  const own = withData.filter((t) => !t.demo);
  return own.length ? own : withData;
}

/** Letzte `n` Tage bis heute (Tagebuchtag, D-023). */
function lastDays(n: number): { from: string; to: string } {
  const to = diaryDay(new Date());
  return { from: dayKey(addDays(parseDayKey(to), -(n - 1))), to };
}

/**
 * D-028 – „Arzttermin“ unter „Mehr“: eine kurze Seite statt des früheren Reiters „Arzt“.
 * Termin mit Countdown, „Das sage ich“ (3–4 Zeilen, nur gezählt), „Meine Fragen“ und ein Knopf
 * zum Blatt für den Arzt. Zeitraum, Drucken und Teilen wählt man erst im Blatt.
 */
export function DoctorReport({ sheet }: { sheet?: boolean }) {
  if (sheet) return <DoctorSheet />;
  return (
    <div className="page doctor-page appt-page">
      {/* Smooth (MEHR-4): der Titel steht schon in der Leiste oben – hier nur für Vorlese-Programme */}
      <h1 className="sr-only">Arzttermin</h1>
      <AppointmentCard />
      <TalkCard />
      <section className="card doc-questions-card" aria-label="Meine Fragen">
        <QuestionList />
      </section>
      <div className="doc-sheet-open">
        <button type="button" className="btn primary big" onClick={() => navigate(`${DOCTOR_PATH}/blatt`)}>
          Blatt für den Arzt
        </button>
        <small className="muted">eine Seite · Zeitraum, Drucken und Teilen im Blatt</small>
      </div>
    </div>
  );
}

/**
 * Das Blatt für den Arzt: eine Seite mit offenen Fragen, Verlauf, Beschwerden, Körperstellen,
 * Medikamenten und auffälligen Laborwerten. Oben nur Zeitraum (14/30/90 Tage) und Drucken/Teilen.
 * Ohne Name und Geburtsdatum, ohne Anhang (D-028).
 */
function DoctorSheet() {
  const { data } = useStore();
  const [range, setRange] = useState<(typeof SHEET_RANGES)[number]>(TALK_DAYS);
  const { from, to } = lastDays(range);
  const trackers = useMemo(() => reportTrackers(data), [data]);
  const ref = useRef<HTMLElement>(null);
  const done = new Set(data.profile?.questionsDone ?? []);
  const questions = questionList(data.profile?.questions).filter((q) => !done.has(q));
  const fmtDay = (k: string) => parseDayKey(k).toLocaleDateString('de-DE');

  return (
    <div className="page doctor-page doc-sheet-page">
      <section className="card no-print doc-report-card" aria-label="Blatt einstellen">
        <div className="chips" role="group" aria-label="Zeitraum">
          {SHEET_RANGES.map((d) => (
            <button key={d} type="button" className={`chip ${range === d ? 'active' : ''}`} aria-pressed={range === d} onClick={() => setRange(d)}>
              {d} Tage
            </button>
          ))}
        </div>
        <ReportActions
          title={`Symptomtagebuch ${fmtDay(from)}–${fmtDay(to)}`}
          filename={`Arztbericht-${from}-bis-${to}`}
          sheet={ref}
          text={() => onePageText(data, trackers, from, to)}
        />
        <p className="muted small">Das Blatt bleibt auf deinem Gerät, bis du es druckst oder teilst.</p>
      </section>

      <article className="report card" ref={ref}>
        <header className="report-head">
          <h2>Symptomtagebuch</h2>
          <div className="report-meta">
            <span>Zeitraum: <b>{fmtDay(from)} – {fmtDay(to)}</b></span>
          </div>
        </header>
        {questions.length > 0 && (
          <section className="report-section report-questions">
            <h3>Meine Fragen</h3>
            <ol>
              {questions.map((q, i) => <li key={i}>{q}</li>)}
            </ol>
          </section>
        )}
        <OnePageSummary trackers={trackers} from={from} to={to} />
        <p className="report-foot muted small">Erstellt am {new Date().toLocaleDateString('de-DE')} mit „Mein Befinden“. Selbst erfasste Angaben.</p>
      </article>
    </div>
  );
}

/**
 * Neuer Termin-Durchgang: abgehakte Fragen wurden beim Termin gestellt und fallen weg,
 * offene Fragen bleiben für den nächsten Termin stehen.
 */
function openQuestionsOnly(profile: Profile | undefined): Partial<Profile> {
  const done = new Set(profile?.questionsDone ?? []);
  return { questions: questionList(profile?.questions).filter((q) => !done.has(q)).join('\n'), questionsDone: [] };
}

/** Was „Termin war ✓“ oder „Absagen“ zurücksetzt – für „Rückgängig“. */
type ApptSnapshot = Pick<Profile, 'appointment' | 'appointmentWith' | 'questions' | 'questionsDone'>;

/**
 * Termin oben: Datum, Countdown, bei wem, ändern. „Termin war ✓“ erst am Tag des Termins (MEHR-3) –
 * vorher nur „Ändern“ und ein leises „Absagen“ mit Rückfrage. Beides lässt sich einige Sekunden lang rückgängig machen.
 */
function AppointmentCard() {
  const { data, dispatch } = useStore();
  const now = new Date();
  const today = diaryDay(now);
  const date = data.profile?.appointment;
  const set = (patch: Partial<Profile>) => dispatch({ type: 'profile/update', patch });
  const past = !!date && date < today;
  const isToday = date === today;
  const asked = (data.profile?.questionsDone ?? []).filter((q) => questionList(data.profile?.questions).includes(q)).length;
  const [undo, setUndo] = useState<{ text: string; before: ApptSnapshot } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 6000);
    return () => window.clearTimeout(t);
  }, [undo]);
  const clear = (text: string) => {
    const p = data.profile;
    setUndo({ text, before: { appointment: p?.appointment, appointmentWith: p?.appointmentWith, questions: p?.questions, questionsDone: p?.questionsDone } });
    set({ appointment: undefined, appointmentWith: undefined, ...openQuestionsOnly(p) });
  };
  const cancel = async () => {
    const d = parseDayKey(date!).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
    if (await askConfirm(`Termin am ${d} absagen? Datum und „bei wem“ werden entfernt, offene Fragen bleiben.`, { okLabel: 'Absagen' })) clear('Termin abgesagt.');
  };
  return (
    <section className={`card doc-appt ${date && !past ? 'set' : ''}`} aria-label="Termin">
      {date && !past ? (
        <>
          <div className="doc-appt-main">
            <span className="doc-appt-day">{parseDayKey(date).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
            <span className="doc-appt-count">{appointmentLabel(date, now)}</span>
          </div>
          <input className="doc-appt-with" aria-label="Bei wem" placeholder="bei wem? z. B. Hausarzt" value={data.profile?.appointmentWith ?? ''} onChange={(e) => set({ appointmentWith: e.target.value || undefined })} />
          <div className="doc-appt-edit">
            <label className="doc-appt-change">
              <span>Ändern</span>
              {/* leeres Datum (iOS „Löschen“) löscht den Termin nicht nebenbei – dafür gibt es „Termin war ✓“ bzw. „Absagen“ */}
              <input type="date" aria-label="Termin ändern" value={date} min={today} onChange={(e) => e.target.value && set({ appointment: e.target.value })} />
            </label>
            {isToday ? (
              <button type="button" className="btn small doc-appt-done" onClick={() => clear('Termin erledigt.')}>
                Termin war ✓
              </button>
            ) : (
              <button type="button" className="linkish doc-appt-cancel" onClick={cancel}>
                Absagen
              </button>
            )}
          </div>
          {isToday && asked > 0 && <small className="muted">Mit „Termin war ✓“ fallen abgehakte Fragen weg, offene bleiben.</small>}
        </>
      ) : (
        <label className="doc-appt-new">
          <span>
            <b>{past ? 'Nächster Termin?' : 'Nächster Arzttermin'}</b>
            <small className="muted">{past ? `Der letzte war ${appointmentLabel(date!, now).replace('war ', '')}.` : 'Datum eintragen – dann zählt die App die Tage.'}</small>
            {past && asked > 0 && <small className="muted">Abgehakte Fragen fallen mit dem neuen Termin weg, offene bleiben.</small>}
          </span>
          {/* neuer Termin: was beim letzten Termin abgehakt wurde, kommt nicht als offene Frage zurück */}
          <input type="date" min={today} aria-label="Termin" value="" onChange={(e) => e.target.value && set({ appointment: e.target.value, ...openQuestionsOnly(data.profile) })} />
        </label>
      )}
      {undo && (
        <div className="doc-appt-undo" role="status">
          <span>{undo.text}</span>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              set(undo.before);
              setUndo(null);
            }}
          >
            Rückgängig
          </button>
        </div>
      )}
    </section>
  );
}

/** „Das sage ich“: 3–4 vorlesbare Zeilen aus den letzten 30 Tagen und ein Hinweis auf auffällige Befunde. Nur gezählt (D-009). */
function TalkCard() {
  const { data } = useStore();
  const trackers = useMemo(() => reportTrackers(data), [data]);
  const { from, to } = lastDays(TALK_DAYS);
  const p = useMemo(() => onePage(data, trackers, from, to), [data, trackers, from, to]);
  const lines = talkPoints(p, data.bodyFeatures);
  // dieselben auffälligen Laborwerte wie im Blatt (neueste Messung je Wert; im Zeitraum, sonst davor)
  const flagged = [...new Set(p.labs.map((l) => l.name.trim()))];
  const labDates = [...new Set(p.labs.map((l) => l.date))];
  return (
    <section className="card doc-talk" aria-label="Das sage ich">
      <div className="section-head">
        <h2>Das sage ich</h2>
        <span className="muted small doc-talk-period">letzte {TALK_DAYS} Tage</span>
      </div>
      {lines.length === 0 ? (
        <p className="muted">In den letzten {TALK_DAYS} Tagen ist keine Beschwerde eingetragen. Trag auf „Heute“ ein, was dich plagt – hier steht es dann in wenigen Zeilen.</p>
      ) : (
        <ol className="doc-say">
          {lines.map((l) => (
            <li key={l.label}>
              <b>{l.label}</b> {l.text}
            </li>
          ))}
        </ol>
      )}
      {flagged.length > 0 && (
        <button type="button" className="doc-labs" onClick={() => navigate('/befunde')}>
          <b>{labDates.length === 1 ? `Befund vom ${reportDate(labDates[0])}:` : 'Befunde:'}</b> {flagged.join(', ')} außerhalb des Bereichs des Labors ›
        </button>
      )}
      {lines.length > 0 && <small className="muted">Nur gezählt, nicht gedeutet.</small>}
    </section>
  );
}

/** Fragen als Liste: hinzufügen (tippen oder diktieren), beim Termin abhaken, entfernen. */
function QuestionList() {
  const { data, dispatch } = useStore();
  const list = questionList(data.profile?.questions);
  const done = new Set(data.profile?.questionsDone ?? []);
  const [draft, setDraft] = useState('');
  const [twice, setTwice] = useState(false);
  const save = (next: string[], doneNext = [...done]) => dispatch({ type: 'profile/update', patch: { questions: next.join('\n'), questionsDone: doneNext.filter((q) => next.includes(q)) } });
  const add = (text: string) => {
    const q = text.trim();
    if (!q) return;
    // Frage steht schon da: Entwurf behalten und Bescheid geben statt still zu leeren
    if (list.includes(q)) {
      setDraft(q);
      setTwice(true);
      return;
    }
    save([...list, q]);
    setDraft('');
    setTwice(false);
  };
  const dict = useDictation((piece) => add(piece));
  return (
    <div className="doc-questions">
      <div className="section-head">
        <h2>Meine Fragen</h2>
        {list.length > 0 && <span className="muted small">beim Termin abhaken</span>}
      </div>
      {list.length > 0 && (
        <ul>
          {list.map((q) => (
            <li key={q} className={done.has(q) ? 'done' : ''}>
              <label>
                <input type="checkbox" checked={done.has(q)} onChange={() => save(list, done.has(q) ? [...done].filter((x) => x !== q) : [...done, q])} />
                <span>{q}</span>
              </label>
              <button type="button" className="chip-x" aria-label={`Frage entfernen: ${q}`} onClick={() => save(list.filter((x) => x !== q))}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <div className="doc-q-add">
        <input
          aria-label="Neue Frage"
          value={draft}
          placeholder="Frage dazu …"
          onChange={(e) => {
            setDraft(e.target.value);
            setTwice(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add(draft);
            }
          }}
        />
        <button type="button" className="btn small" disabled={!draft.trim()} onClick={() => add(draft)}>＋</button>
        {dict.available && (
          <button type="button" className={`btn small mic ${dict.listening ? 'on' : ''}`} aria-label="Frage diktieren" onClick={() => (dict.listening ? dict.stop() : dict.start())}>
            {dict.listening ? '■' : '🎙'}
          </button>
        )}
      </div>
      {twice ? (
        <small className="doc-q-twice" role="status">
          Steht schon auf der Liste.
        </small>
      ) : (
        <small className="muted">Offene Fragen stehen oben im Blatt für den Arzt.</small>
      )}
    </div>
  );
}
