import { labResultText, labStatus, rangeText } from '../../core/labs/labs';
import { navigate } from '../../app/router';
import { useMemo, useRef, useState } from 'react';
import { SymptomTrendCard } from '../history/SymptomTrendCard';
import { entriesOf } from '../../core/analysis/analytics';
import { addDays, atMinutes, dayKey, parseDayKey, startOfDay } from '../../core/model/dates';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { factorInsights, trendInsights } from '../../core/analysis/insights';
import { checkInDays, inRange, symptomSummary } from '../../core/analysis/report';
import { useStore } from '../../state/store';
import { ReportActions } from './ReportActions';
import { OnePageSummary } from './OnePageSummary';
import { ReportSheet } from '../builder/views/ReportSheet';
import { appointmentLabel, questionList } from '../../core/diary/feedback';
import { onePage, onePageText, reportDate, strengthText } from '../../core/analysis/onePage';
import type { Profile } from '../../core/model/types';
import { regionName } from '../../core/body/regions';
import { featureLabel } from '../../core/body/features';
import { useDictation } from '../../platform/useDictation';

/**
 * A2 – Reiter „Arzt“: Termin oben, „Was ich sagen will“ (Beschwerden mit seit wann, Körperstellen,
 * Befunde, Fragen zum Abhaken), dann der Bericht auf einer Seite mit Drucken/Teilen.
 * Alle Einstellungen des Berichts sind eingeklappt.
 */
export function DoctorReport() {
  const { data, dispatch } = useStore();
  const today = dayKey(new Date());
  const [from, setFrom] = useState(() => dayKey(addDays(startOfDay(new Date()), -29)));
  const [to, setTo] = useState(today);
  const [mode, setMode] = useState<'entries' | 'days'>('days');
  const withData = data.trackers.filter((t) => !t.archived && data.entries.some((e) => e.trackerId === t.id));
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set(withData.filter((t) => t.demo && withData.some((x) => !x.demo)).map((t) => t.id)));
  const [showHealth, setShowHealth] = useState(true);
  const [showInsights, setShowInsights] = useState(true);
  // C1: Standard ist eine Seite; die ausführlichen Tabellen nur auf Wunsch
  const [showAppendix, setShowAppendix] = useState(false);
  const [showHistory, setShowHistory] = useState(true);
  const sheet = useRef<HTMLElement>(null);

  const trackers = withData.filter((t) => !excluded.has(t.id));
  // Beispiel-Gesundheitsdaten nur zeigen, wenn auch Beispiel-Tracker im Bericht sind.
  const demoIncluded = trackers.some((t) => t.demo);
  const healthDays = Object.values(data.health ?? {})
    .filter((h) => h.date >= from && h.date <= to && (demoIncluded || h.source !== 'demo'))
    .sort((a, b) => a.date.localeCompare(b.date));
  const summary = useMemo(() => symptomSummary(trackers, data.entries, from, to, checkInDays(data.days)), [trackers, data.entries, data.days, from, to]);
  const labsInRange = (data.labs ?? []).filter((l) => l.date >= from && l.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const insights = useMemo(() => {
    if (!showInsights) return [];
    const ranged = inRange(data.entries, from, to);
    return [
      ...trackers.flatMap((t) => factorInsights(t, ranged).slice(0, 2)),
      ...trackers.flatMap((t) => trendInsights(t, data.entries, atMinutes(parseDayKey(to), 12 * 60))),
    ]
      .filter((i, idx, arr) => arr.findIndex((x) => x.id === i.id) === idx)
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 6);
  }, [showInsights, data, from, to, trackers]);
  const done = new Set(data.profile?.questionsDone ?? []);
  const questions = questionList(data.profile?.questions).filter((q) => !done.has(q));
  const toggle = (id: string) => setExcluded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const fmtDay = (k: string) => parseDayKey(k).toLocaleDateString('de-DE');

  const setRange = (d: number) => {
    setFrom(dayKey(addDays(startOfDay(new Date()), -(d - 1))));
    setTo(today);
  };
  const span = Math.round((parseDayKey(to).getTime() - parseDayKey(from).getTime()) / 86400000) + 1;
  // „Von“ nach „Bis“ (der iOS-Datumswähler beachtet min/max nicht): beide Tage tauschen
  const changeFrom = (v: string) => {
    if (!v) return;
    if (v > to) {
      setFrom(to);
      setTo(v);
    } else setFrom(v);
  };
  const changeTo = (v: string) => {
    if (!v) return;
    if (v < from) {
      setTo(from);
      setFrom(v);
    } else setTo(v);
  };

  return (
    <div className="page doctor-page">
      <header className="page-head doc-head no-print">
        <h1>Arzt</h1>
      </header>

      <AppointmentCard />
      <TalkCard trackers={trackers} from={from} to={to} />

      <section className="card no-print doc-report-card" aria-label="Bericht">
        <div className="section-head">
          <h2>Bericht</h2>
          <span className="muted small">{fmtDay(from)} – {fmtDay(to)}</span>
        </div>
        <div className="chips" role="group" aria-label="Zeitraum des Berichts">
          {[14, 30, 90].map((d) => (
            <button key={d} type="button" className={`chip ${to === today && span === d ? 'active' : ''}`} aria-pressed={to === today && span === d} onClick={() => setRange(d)}>
              {d} Tage
            </button>
          ))}
        </div>
        <ReportActions
          title={`Symptomtagebuch ${fmtDay(from)}–${fmtDay(to)}`}
          filename={`Arztbericht-${from}-bis-${to}`}
          sheet={sheet}
          // derselbe Inhalt wie die Vorschau: Tagesliste und Gesundheitsdaten nur mit dem Anhang
          text={() => onePageText(data, trackers, from, to, { history: showHistory, appendix: showAppendix, health: showHealth })}
        />
        <details className="doc-options">
          <summary>Inhalt anpassen</summary>
          <div className="controls">
            <label className="cfg-row">
              <span>Von</span>
              <input type="date" value={from} max={to} onChange={(e) => changeFrom(e.target.value)} />
            </label>
            <label className="cfg-row">
              <span>Bis</span>
              <input type="date" value={to} min={from} onChange={(e) => changeTo(e.target.value)} />
            </label>
            <label className="cfg-row">
              <span>Name</span>
              <input value={data.profile?.name ?? ''} autoComplete="name" onChange={(e) => dispatch({ type: 'profile/update', patch: { name: e.target.value } })} />
            </label>
            <label className="cfg-row">
              <span>Geburtsdatum</span>
              <input type="date" value={data.profile?.birthdate ?? ''} onChange={(e) => dispatch({ type: 'profile/update', patch: { birthdate: e.target.value } })} />
            </label>
          </div>
          <div className="report-options">
            {withData.length > 1 &&
              withData.map((t) => (
                <label key={t.id} className="switch small">
                  <input type="checkbox" checked={!excluded.has(t.id)} onChange={() => toggle(t.id)} />
                  <span>{t.name}</span>
                </label>
              ))}
            <label className="switch small">
              <input type="checkbox" checked={showHistory} onChange={(e) => setShowHistory(e.target.checked)} />
              <span>Vorgeschichte</span>
            </label>
            <label className="switch small">
              <input type="checkbox" checked={showAppendix} onChange={(e) => setShowAppendix(e.target.checked)} />
              <span>Anhang mit allen Tabellen</span>
            </label>
            {showAppendix && (
              <>
                <label className="switch small">
                  <input type="checkbox" checked={showHealth} onChange={(e) => setShowHealth(e.target.checked)} />
                  <span>Gesundheitsdaten</span>
                </label>
                <label className="switch small">
                  <input type="checkbox" checked={showInsights} onChange={(e) => setShowInsights(e.target.checked)} />
                  <span>Auffälligkeiten</span>
                </label>
                <span className="seg">
                  <button className={mode === 'days' ? 'active' : ''} onClick={() => setMode('days')}>Tageswerte</button>
                  <button className={mode === 'entries' ? 'active' : ''} onClick={() => setMode('entries')}>jeder Eintrag</button>
                </span>
              </>
            )}
          </div>
        </details>
        <p className="muted small">Vorschau unten. Der Bericht bleibt auf deinem Gerät, bis du ihn druckst oder teilst.</p>
      </section>

      <article className="report card" ref={sheet}>
        <header className="report-head">
          <h2>Symptomtagebuch</h2>
          <div className="report-meta">
            <span>Name: <b>{data.profile?.name || '________________'}</b></span>
            <span>geboren: <b>{data.profile?.birthdate ? fmtDay(data.profile.birthdate) : '__________'}</b></span>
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

        <OnePageSummary trackers={trackers} from={from} to={to} showHistory={showHistory} />

        {showAppendix && (
        <div className="report-appendix">
        <h2 className="report-appendix-title">Anhang</h2>
        {summary.length > 0 && (
          <section className="report-section">
            <h3>Übersicht</h3>
            <div className="report-table-wrap">
              <table className="report-table summary-table">
                <thead>
                  <tr>
                    <th>Beschwerde / Messwert</th>
                    <th>Tage mit Beschwerden</th>
                    <th>Ø Tageshöchstwert</th>
                    <th>Höchstwert</th>
                    <th>ggü. Zeitraum davor</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.map((r) => (
                    <tr key={`${r.tracker.id}-${r.field.id}`}>
                      <th>
                        {r.label} <small>{trackers.length > 1 ? `(${r.tracker.name.replace(/\s*\(Demo\)$/, '')})` : ''}</small>
                      </th>
                      <td>{r.daysWith} von {r.daysTracked}</td>
                      <td>{fmtLevel(Math.round((r.avg ?? 0) * 10) / 10)}{r.unit ? ` ${r.unit}` : ''}</td>
                      <td>{fmtLevel(r.max ?? 0)}{r.unit ? ` ${r.unit}` : ''}</td>
                      <td className={r.trend ? `trend ${r.trend}` : ''}>
                        {r.trend === 'better' ? '▼ besser' : r.trend === 'worse' ? '▲ schlechter' : r.trend === 'same' ? '= gleich' : '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small">„Tage mit Beschwerden“: Tage mit einem Wert über dem Skalenminimum, bezogen auf alle Tage mit einem Eintrag. Ein Tag ohne Angabe zählt als „keine Beschwerde“.</p>
          </section>
        )}

        {labsInRange.length > 0 && (
          <section className="report-section">
            <h3>Laborwerte</h3>
            <ul className="report-insights">
              {labsInRange.map((l) => (
                <li key={l.id}>
                  {reportDate(l.date)}: <b>{l.name}</b> {labResultText(l)}
                  {rangeText(l.low, l.high) ? ` (Norm ${rangeText(l.low, l.high)})` : ''}
                  {['hoch', 'niedrig'].includes(labStatus(l)) ? ` – ${labStatus(l)}` : ''}
                </li>
              ))}
            </ul>
          </section>
        )}

        {insights.length > 0 && (
          <section className="report-section">
            <h3>Auffälligkeiten</h3>
            <ul className="report-insights">
              {insights.map((i) => (
                <li key={i.id}><b>{i.title}</b> – {i.detail}</li>
              ))}
            </ul>
            <p className="muted small">Automatisch aus den Einträgen berechnete Beobachtungen, keine Diagnose.</p>
          </section>
        )}

        {!trackers.some((t) => inRange(entriesOf(t, data.entries), from, to).length) && <p className="muted">Keine Einträge im gewählten Zeitraum.</p>}

        {trackers.map((t) => {
          const es = inRange(entriesOf(t, data.entries), from, to);
          if (!es.length) return null;
          return (
            <section key={t.id} className="report-section">
              <h3>{t.icon} {t.name.replace(/\s*\(Demo\)$/, '')} <small className="muted">· {es.length} Einträge</small></h3>
              <SymptomTrendCard
                tracker={t}
                compact
                title="Verlauf der Beschwerden"
                end={atMinutes(parseDayKey(to), 12 * 60)}
                days={Math.min(31, Math.max(7, Math.round((parseDayKey(to).getTime() - parseDayKey(from).getTime()) / 86400000) + 1))}
              />
              <ReportSheet tracker={t} entries={es} mode={mode} />
            </section>
          );
        })}

        {showHealth && healthDays.length > 0 && (
          <section className="report-section">
            <h3>❤️ Gesundheitsdaten</h3>
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Tag</th><th>Aufgestanden</th><th>Schlaf</th><th>Schritte</th>
                    {healthDays.some((h) => h.exerciseMin !== undefined || h.activeKcal !== undefined) && <th>Bewegung</th>}
                    {healthDays.some((h) => h.weight !== undefined) && <th>Gewicht</th>}
                    {healthDays.some((h) => h.bodyFat !== undefined) && <th>Körperfett</th>}
                    <th>Ruhepuls</th>
                  </tr>
                </thead>
                <tbody>
                  {healthDays.map((h) => (
                    <tr key={h.date}>
                      <th>{parseDayKey(h.date).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}</th>
                      <td>{h.wake ?? '–'}</td>
                      <td>{h.sleepHours !== undefined ? `${fmtLevel(h.sleepHours)} h` : '–'}</td>
                      <td>{h.steps?.toLocaleString('de-DE') ?? '–'}</td>
                      {healthDays.some((x) => x.exerciseMin !== undefined || x.activeKcal !== undefined) && (
                        <td>{[h.exerciseMin !== undefined && `${h.exerciseMin} min`, h.activeKcal !== undefined && `${h.activeKcal} kcal`].filter(Boolean).join(' · ') || '–'}</td>
                      )}
                      {healthDays.some((x) => x.weight !== undefined) && <td>{h.weight !== undefined ? `${fmtLevel(h.weight)} kg` : '–'}</td>}
                      {healthDays.some((x) => x.bodyFat !== undefined) && <td>{h.bodyFat !== undefined ? `${fmtLevel(h.bodyFat)} %` : '–'}</td>}
                      <td>{h.restingHr ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        </div>
        )}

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

/** A2 – Termin oben: Datum, Countdown, bei wem. */
function AppointmentCard() {
  const { data, dispatch } = useStore();
  const today = dayKey(new Date());
  const date = data.profile?.appointment;
  const set = (patch: Partial<Profile>) => dispatch({ type: 'profile/update', patch });
  const past = !!date && date < today;
  const asked = (data.profile?.questionsDone ?? []).filter((q) => questionList(data.profile?.questions).includes(q)).length;
  return (
    <section className={`card no-print doc-appt ${date && !past ? 'set' : ''}`} aria-label="Termin">
      {date && !past ? (
        <>
          <div className="doc-appt-main">
            <span className="doc-appt-day">{parseDayKey(date).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
            <span className="doc-appt-count">{appointmentLabel(date, new Date())}</span>
          </div>
          <input className="doc-appt-with" aria-label="Bei wem" placeholder="bei wem? z. B. Hausarzt" value={data.profile?.appointmentWith ?? ''} onChange={(e) => set({ appointmentWith: e.target.value || undefined })} />
          <div className="doc-appt-edit">
            <label>
              <span className="sr-only">Termin ändern</span>
              {/* leeres Datum (iOS „Löschen“) löscht den Termin nicht nebenbei – dafür gibt es den Knopf */}
              <input type="date" value={date} min={today} onChange={(e) => e.target.value && set({ appointment: e.target.value })} />
            </label>
            <button type="button" className="btn ghost small" onClick={() => set({ appointment: undefined, appointmentWith: undefined, ...openQuestionsOnly(data.profile) })}>
              Termin war / löschen
            </button>
          </div>
          {asked > 0 && <small className="muted">Abgehakte Fragen fallen dabei weg, offene bleiben.</small>}
        </>
      ) : (
        <label className="doc-appt-new">
          <span>
            <b>{past ? 'Nächster Termin?' : 'Nächster Arzttermin'}</b>
            <small className="muted">{past ? `Der letzte war ${appointmentLabel(date!, new Date()).replace('war ', '')}.` : 'Datum eintragen – dann zählt die App die Tage.'}</small>
            {past && asked > 0 && <small className="muted">Abgehakte Fragen fallen mit dem neuen Termin weg, offene bleiben.</small>}
          </span>
          {/* neuer Termin: was beim letzten Termin abgehakt wurde, kommt nicht als offene Frage zurück */}
          <input type="date" min={today} aria-label="Termin" value="" onChange={(e) => e.target.value && set({ appointment: e.target.value, ...openQuestionsOnly(data.profile) })} />
        </label>
      )}
    </section>
  );
}

/**
 * A2 – „Was ich sagen will“: die wichtigsten Beschwerden mit seit wann, an wie vielen Tagen und
 * wie stark; Körperstellen mit allen Angaben; auffällige Befunde; eigene Fragen zum Abhaken.
 */
function TalkCard({ trackers, from, to }: { trackers: Parameters<typeof onePage>[1]; from: string; to: string }) {
  const { data } = useStore();
  const p = useMemo(() => onePage(data, trackers, from, to), [data, trackers, from, to]);
  // dieselben auffälligen Laborwerte wie im Bericht darunter (im Zeitraum, sonst der letzte Befund davor)
  const flagged = [...new Set(p.labs.map((l) => l.name.trim()))];
  const labDates = [...new Set(p.labs.map((l) => l.date))];
  const period = to === dayKey(new Date()) ? (p.days === 1 ? 'heute' : `letzte ${p.days} Tage`) : `${reportDate(from)} – ${reportDate(to)}`;
  const points = p.complaints.slice(0, 3);
  const spots = p.spots.filter((s) => !s.derived).slice(0, 3);
  return (
    <section className="card no-print doc-talk" aria-label="Was ich sagen will">
      <div className="section-head">
        <h2>Was ich sagen will</h2>
        <span className="muted small doc-talk-period">{period}</span>
      </div>
      {points.length === 0 && spots.length === 0 ? (
        <p className="muted">Im gewählten Zeitraum ist keine Beschwerde eingetragen. Trag auf „Heute“ oder „Körper“ ein, was dich plagt – hier steht es dann fertig formuliert.</p>
      ) : (
        <ul className="doc-points">
          {points.map((c) => (
            <li key={c.label}>
              <b>{c.label}</b>
              <span>
                an {c.daysWith} von {c.daysTracked} Tagen · {strengthText(c.typical, c.max)}
                {c.since ? ` · ${c.since}` : c.first ? ` · zuerst am ${reportDate(c.first)}` : ''}
                {c.trend === 'worse' ? ' · mehr als davor' : c.trend === 'better' ? ' · weniger als davor' : ''}
              </span>
            </li>
          ))}
          {spots.map((s) => (
            <li key={`${s.region}|${s.feature}`}>
              <b>
                {regionName(s.region)} · {featureLabel(s.feature, data.bodyFeatures)}
              </b>
              <span>{[s.since, `an ${s.days} ${s.days === 1 ? 'Tag' : 'Tagen'}`, ...s.details].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
      {flagged.length > 0 && (
        <button type="button" className="doc-labs" onClick={() => navigate('/befunde')}>
          <b>{labDates.length === 1 ? `Befund vom ${reportDate(labDates[0])}:` : 'Befunde:'}</b> {flagged.length} außerhalb der Norm ({flagged.join(', ')}) ›
        </button>
      )}
      <QuestionList />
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
      <h3>Meine Fragen</h3>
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
          placeholder="z. B. Kann das vom Nacken kommen?"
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
        <small className="muted">Offene Fragen stehen oben im Bericht. Beim Termin abhaken.</small>
      )}
    </div>
  );
}
