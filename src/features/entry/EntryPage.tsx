import { useEffect, useMemo, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { SpeakCard } from './SpeakCard';
import { entriesOf } from '../../core/analysis/analytics';
import { dayKey, formatClock, toLocalInput, entryDay, diaryDay, parseDayKey } from '../../core/model/dates';
import {
  conditionMet,
  FIELD_TYPES,
  fmtLevel,
  formatValue,
  groupFields,
  isEmptyValue,
  itemName,
  listItems,
  polarityOf,
  scaleLevels,
  validateValues,
} from '../../core/fields/fieldTypes';
import { levelLooks } from '../../core/fields/levelLook';
import { FAVORITE_ICON, favoriteValues, favorites } from '../../core/diary/favorites';
import { MoodFeelings } from '../today/MoodFeelings';
import { ENERGY_LEVELS } from '../today/DayCards';
import { momentFeelings, momentMood, momentMoodPatch } from '../../core/diary/mood';

import { MOODS, dayRhythm, entryFeedback, levelText, type ValueChange } from '../../core/diary/feedback';
import { isFoodField } from '../../core/analysis/foodGroups';
import {
  MOMENTS,
  detailsOf,
  fieldByLabel,
  momentByKey,
  questionFor,
  pendingFollowUp,
  suggestedMoment,
  symptomFields,
  withEvent,
  type FollowUp,
  type Moment,
  type MomentKey,
} from '../../core/diary/moments';
import { DayRhythmChart } from '../../components/DayRhythm';
import { lastValueBefore } from '../../core/diary/quickEntry';
import { useNow } from '../../platform/reminders';
import { uid } from '../../core/model/id';
import { TEMPLATES, trackerFromTemplate } from '../../core/fields/templates';
import type { Entry, FieldDef, FieldValue, SymptomDetail, Tracker } from '../../core/model/types';
import { NoteLine } from '../../components/NoteLine';
import { cleanDetail } from '../../core/body/anamnesis';
import { useStore } from '../../state/store';
import { GetUpControl } from '../today/GetUpControl';
import { EntryDayProvider, useEntryClock, useEntryDay } from '../../components/entryContext';
import { dayWord, valueWord, whenText } from '../../core/diary/whenText';
import { FieldInput, TapTimeInput } from '../../components/fieldInputs';
import { useEntryMoment, useWakeStart } from '../../components/entryPreset';
import { clockOf, nowAllowed } from '../../core/fields/presets';
import { WAKE_PRESET, clearedWake } from '../../core/diary/wake';
import { LevelButtons } from '../../components/LevelButtons';
import { navigate } from '../../app/router';
import { ValuePills } from '../../components/entryViews';
import { mainTracker } from '../../core/diary/mainTracker';

/**
 * Eintragen – nach Moment: Aufgestanden, Essen & Trinken, Beschwerde, Medikament & Maßnahme,
 * Schlafen gehen. Jeder Moment fragt nur, was dazu gehört; Details zu einer Beschwerde klappen
 * auf, sobald man sie angibt. Nur Ausgefülltes wird gespeichert.
 */
export function EntryPage({ talk, moment, at }: { talk?: boolean; moment?: string; at?: string }) {
  const { data, dispatch } = useStore();
  const tracker = mainTracker(data.trackers);

  if (!tracker) {
    const tpl = TEMPLATES.find((t) => t.key === 'now')!;
    return (
      <div className="page">
        <section className="hero-band compact">
          <div className="hero-inner">
            <h1>Dein Körper-Tagebuch</h1>
            <p className="hero-lead">Morgen, Mittag, Abend und Zwischendurch – wie auf „Heute“, nur mit anderer Uhrzeit.</p>
          </div>
        </section>
        <div className="card empty">
          <div className="empty-icon">💙</div>
          <p>Richte „Mein Befinden“ ein. Alles lässt sich später unter „Mehr“ anpassen.</p>
          <button className="btn primary" onClick={() => dispatch({ type: 'tracker/save', tracker: trackerFromTemplate(tpl) })}>
            „Mein Befinden“ einrichten
          </button>
        </div>
      </div>
    );
  }
  if (talk)
    return (
      <div className="page">
        <SpeakCard tracker={tracker} onDone={() => navigate('/')} />
      </div>
    );
  return <MomentEntry key={tracker.id} tracker={tracker} talk={talk} initial={moment} at={at} />;
}

/** Schnelle Zeitwahl: die meisten Einträge passieren „jetzt“ oder kurz davor. */
export const TIME_CHOICES = [
  { key: 'now', label: 'Jetzt', minutes: 0 },
  { key: '15', label: 'vor 15 Min', minutes: 15 },
  { key: '30', label: 'vor 30 Min', minutes: 30 },
  { key: '60', label: 'vor 1 Std', minutes: 60 },
  { key: '120', label: 'vor 2 Std', minutes: 120 },
] as const;

/**
 * Zeitpunkt in der Speichern-Leiste: „Jetzt / vor 15 Min …“ – oder, wenn eine feste Uhrzeit gilt
 * (Tipp in der 24-Stunden-Ansicht, D-032), nur „um 14:15“.
 */
export function WhenSelect({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const clock = useEntryClock();
  if (clock)
    return (
      <span className="mc-when mc-at" aria-label={`Zeitpunkt: um ${clock}`}>
        um {clock}
      </span>
    );
  return (
    <label className="mc-when">
      <span className="sr-only">Zeitpunkt</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {TIME_CHOICES.map((c) => (
          <option key={c.key} value={c.key}>
            {c.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Nach dem Speichern: was sich verändert hat und ein Anstoß für den nächsten Eintrag. */
export interface SavedInfo {
  entry: Entry;
  changes: ValueChange[];
  rest: string[];
  hint: string | null;
}

export function nextHint(tracker: Tracker, values: Record<string, FieldValue>): string | null {
  const texts = tracker.fields
    .filter((f) => !isEmptyValue(values[f.id]) && (f.type === 'multiselect' || (f.type === 'text' && f.config.splitList)))
    .flatMap((f) => (Array.isArray(values[f.id]) ? (values[f.id] as string[]) : [`${f.label} ${values[f.id]}`]))
    .join(' ')
    .toLocaleLowerCase('de-DE');
  if (/medikament|maßnahme/.test(texts)) return 'Wie wirkt es? Ich frage später nach – trag dann ein, wie es dir geht.';
  if (/gegessen|getrunken/.test(texts)) return 'In 1–2 Stunden frage ich nach, wie es dir nach dem Essen geht – so werden mögliche Auslöser sichtbar.';
  return null;
}

const DISMISS_KEY = 'byot:followup-dismissed';
const readDismissed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]');
  } catch {
    return [];
  }
};

/** Nachfrage nach dem Essen – auch auf „Heute“. */
export function FollowUpCard({ tracker, onSymptoms }: { tracker: Tracker; onSymptoms?: () => void }) {
  const { data, dispatch } = useStore();
  const now = useNow(60000);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const [done, setDone] = useState(false);
  const f: FollowUp | null = pendingFollowUp(tracker, data.entries, now, dismissed);
  if (!f || done) return null;
  const dismiss = () => {
    const next = [...dismissed, f.meal.id].slice(-30);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      /* egal */
    }
  };
  const allGood = () => {
    const { main } = symptomFields(tracker);
    const belly = main.filter((x) => ['Bauchschmerz', 'Übelkeit'].includes(x.label));
    const values = Object.fromEntries((belly.length ? belly : main.slice(0, 1)).map((x) => [x.id, 0]));
    dispatch({ type: 'entry/save', entry: { id: uid(), trackerId: tracker.id, timestamp: new Date().toISOString(), values } });
    setDone(true);
  };
  const h = Math.floor(f.minutesAgo / 60);
  const ago = h >= 1 ? `vor ${h} Std${f.minutesAgo % 60 >= 20 ? ` ${f.minutesAgo % 60} Min` : ''}` : `vor ${f.minutesAgo} Min`;
  return (
    <section className="card followup-card" role="status">
      <div className="fu-head">
        <span className="fu-icon" aria-hidden>🍽</span>
        <div>
          <strong>Wie geht’s dir nach dem Essen?</strong>
          <small className="muted">
            {formatClock(new Date(f.meal.timestamp))} ({ago}): {f.what}
          </small>
        </div>
        <button className="btn ghost small icon-btn" onClick={dismiss} aria-label="Nicht nachfragen">✕</button>
      </div>
      <div className="fu-actions">
        <button className="btn" onClick={allGood}>😊 Alles gut</button>
        <button className="btn primary" onClick={() => (onSymptoms ? onSymptoms() : navigate('/now?m=symptom'))}>🤕 Beschwerden</button>
      </div>
    </section>
  );
}

function MomentEntry({ tracker, talk, initial, at }: { tracker: Tracker; talk?: boolean; initial?: string; at?: string }) {
  const { data, dispatch } = useStore();
  const now = useNow(30000);
  const visible = tracker.fields.filter((f) => !f.hidden);
  const empty = () => Object.fromEntries(visible.map((f) => [f.id, FIELD_TYPES[f.type].emptyValue(f)]));
  const [values, setValues] = useState<Record<string, FieldValue>>(empty);
  const [moment, setMoment] = useState<MomentKey | 'talk' | null>(talk ? 'talk' : (momentByKey(initial)?.key ?? null));
  useEffect(() => {
    if (talk) setMoment('talk');
    else if (initial && momentByKey(initial)) setMoment(momentByKey(initial)!.key);
  }, [talk, initial]);
  const [timeKey, setTimeKey] = useState<string>(at ? 'custom' : 'now');
  // D-032: `at` ist ein Tag (dann 12 Uhr) oder Tag mit Uhrzeit (YYYY-MM-DDTHH:MM, aus der 24-Stunden-Ansicht)
  const [custom, setCustom] = useState(() => (at && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) ? at : at && /^\d{4}-\d{2}-\d{2}$/.test(at) ? `${at}T12:00` : toLocalInput(new Date())));
  const [saved, setSaved] = useState<SavedInfo | null>(null);
  const [undone, setUndone] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // D-031: eigene Worte je Beschwerde (nur die Notiz – genaue Angaben gibt es auf „Heute“)
  const [sym, setSym] = useState<Record<string, SymptomDetail>>({});

  const timeFor = (ref: Date): Date => {
    if (timeKey === 'custom') {
      const d = new Date(custom);
      return Number.isNaN(d.getTime()) ? ref : d;
    }
    const c = TIME_CHOICES.find((x) => x.key === timeKey) ?? TIME_CHOICES[0];
    return new Date(ref.getTime() - c.minutes * 60000);
  };
  const when = timeFor(now);
  const otherDay = dayKey(when) !== dayKey(now);

  const entries = useMemo(() => entriesOf(tracker, data.entries), [tracker, data.entries]);
  const today = diaryDay(now);
  const todays = entries.filter((e) => entryDay(e.timestamp) === today).reverse();
  const rhythm = useMemo(() => dayRhythm(tracker, data.entries, parseDayKey(today)), [tracker, data.entries, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const favs = useMemo(() => favorites(tracker, data.entries, new Date(), 6), [tracker, data.entries]);
  const suggestion = suggestedMoment(tracker, data.entries, now);

  /** Letzter erfasster Wert je Feld – in den 24 h vor dem gewählten Zeitpunkt (nicht danach). */
  const last = (f: FieldDef) => lastValueBefore(entries, f.id, when);

  // Ausgefüllt und sichtbar (Details nur, wenn ihre Beschwerde angegeben ist).
  const filled = visible.filter((f) => !isEmptyValue(values[f.id]) && values[f.id] !== false && conditionMet(f, visible, values));
  const errors = validateValues(filled, values);

  const store = (vals: Record<string, FieldValue>, symptomDetails?: Record<string, SymptomDetail>) => {
    const ts = timeFor(new Date());
    const entry: Entry = { id: uid(), trackerId: tracker.id, timestamp: ts.toISOString(), values: vals, ...(symptomDetails && Object.keys(symptomDetails).length ? { symptomDetails } : {}) };
    dispatch({ type: 'entry/save', entry });
    // F3 (D-039 (5)): keine Aufwachzeit aus der Speicherzeit – sie steht nur da, wenn man sie wählt oder das Armband sie liefert
    const changes = entryFeedback(tracker, [...data.entries, entry], entry);
    const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
    const rest = tracker.fields
      .filter((f) => vals[f.id] !== undefined && !changes.some((c) => c.field.id === f.id))
      .map((f) => (f.type === 'text' && !f.config.multiline ? clip(String(vals[f.id]), 90) : short(f, vals[f.id])));
    setSaved({ entry, changes, rest, hint: nextHint(tracker, vals) });
    setUndone(false);
    setTimeKey('now');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const m: Moment | undefined = moment && moment !== 'talk' ? momentByKey(moment) : undefined;
  const save = () => {
    if (!filled.length || Object.keys(errors).length) return;
    const vals = Object.fromEntries(filled.map((f) => [f.id, values[f.id]]));
    // Notizen nur für Beschwerden, die (noch) eingetragen sind
    const sd: Record<string, SymptomDetail> = {};
    for (const [id, d] of Object.entries(sym)) {
      const c = typeof vals[id] === 'number' && (vals[id] as number) > 0 ? cleanDetail(d) : undefined;
      if (c) sd[id] = c;
    }
    store(m ? withEvent(tracker, m, vals) : vals, sd);
    setValues(empty());
    setSym({});
    setMoment(null);
    setShowMore(false);
    setShowOptional(false);
    setShowNote(false);
  };

  const { main, more } = symptomFields(tracker);
  const note = visible.find((f) => f.type === 'text' && f.config.multiline);
  const set = (f: FieldDef, v: FieldValue) => setValues((s) => ({ ...s, [f.id]: v }));

  const field = (f: FieldDef, ask?: string) => (
    <QuickField key={f.id} field={f} label={ask} value={values[f.id] ?? null} prev={last(f)} error={errors[f.id]} onChange={(v) => set(f, v)} />
  );
  const symptomRows = (list: FieldDef[]) =>
    list.map((f) => (
      <div key={f.id} className="cs-block">
        <CompactScale field={f} value={values[f.id] ?? null} prev={last(f)} onChange={(v) => set(f, v)} />
        {typeof values[f.id] === 'number' && (values[f.id] as number) > 0 && detailsOf(tracker, f).length > 0 && (
          <div className="cs-details">
            {detailsOf(tracker, f).filter((d) => conditionMet(d, tracker.fields, values)).map((d) => field(d))}
          </div>
        )}
        {typeof values[f.id] === 'number' && (values[f.id] as number) > 0 && (
          <div className="cs-more">
            <NoteLine id={`me-note-${f.id}`} label={`Notiz zu ${f.label}`} value={sym[f.id]?.note} onChange={(v) => setSym((x) => ({ ...x, [f.id]: { ...(x[f.id] ?? {}), note: v } }))} />
          </div>
        )}
      </div>
    ));

  const title =
    timeKey === 'now'
      ? m
        ? `${m.icon} ${m.label}`
        : 'Was möchtest du eintragen?'
      : `${m ? `${m.icon} ${m.label}` : 'Eintragen'} ${otherDay ? `am ${when.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} ` : ''}um ${formatClock(when)}`;

  return (
    <div className="page">
      <section className="hero-band compact">
        <div className="hero-inner">
          <h1>{title}</h1>
          <div className="time-chips" role="group" aria-label="Zeitpunkt des Eintrags">
            {TIME_CHOICES.map((c) => (
              <button key={c.key} type="button" className={`chip small on-hero ${timeKey === c.key ? 'active' : ''}`} aria-pressed={timeKey === c.key} onClick={() => setTimeKey(c.key)}>
                {c.label}
              </button>
            ))}
            <button
              type="button"
              className={`chip small on-hero ${timeKey === 'custom' ? 'active' : ''}`}
              aria-pressed={timeKey === 'custom'}
              onClick={() => {
                if (timeKey !== 'custom') setCustom(toLocalInput(when));
                setTimeKey('custom');
              }}
            >
              Andere Zeit…
            </button>
          </div>
          {timeKey === 'custom' && (
            <div className="quick-time">
              <label htmlFor="quick-when" className="sr-only">Datum und Uhrzeit</label>
              <input id="quick-when" type="datetime-local" value={custom} max={toLocalInput(now)} onChange={(e) => setCustom(e.target.value)} />
            </div>
          )}
        </div>
      </section>

      {saved && (
        <SavedCard
          saved={saved}
          undone={undone}
          today={today}
          onClose={() => setSaved(null)}
          onUndo={() => {
            dispatch({ type: 'entry/delete', id: saved.entry.id });
            setUndone(true);
          }}
          onEdit={() => navigate(`/t/${tracker.id}/entry/${saved.entry.id}`)}
        />
      )}

      {!moment && <FollowUpCard tracker={tracker} onSymptoms={() => setMoment('symptom')} />}

      {/* Moment wählen */}
      {!moment ? (
        <section className="moment-grid" aria-label="Was möchtest du eintragen?">
          {MOMENTS.filter((x) => x.key !== 'all').map((x) => (
            <button key={x.key} className={`moment-tile ${suggestion === x.key ? 'suggested' : ''}`} onClick={() => setMoment(x.key)}>
              <Doodle className="mt-icon" name={x.icon} size={30} />
              <span className="mt-label">{x.label}</span>
              <small>{suggestion === x.key ? 'jetzt passend' : x.hint}</small>
            </button>
          ))}
          <button className="moment-tile" onClick={() => setMoment('talk')}>
            <span className="mt-icon" aria-hidden>🎙</span>
            <span className="mt-label">Erzählen</span>
            <small>frei sprechen oder schreiben</small>
          </button>
        </section>
      ) : (
        <div className="moment-switch" role="tablist" aria-label="Moment wechseln">
          {MOMENTS.map((x) => (
            <button key={x.key} role="tab" aria-selected={moment === x.key} className={`chip small ${moment === x.key ? 'active' : ''}`} onClick={() => setMoment(x.key)}>
              {x.icon} {x.label}
            </button>
          ))}
          <button role="tab" aria-selected={moment === 'talk'} className={`chip small ${moment === 'talk' ? 'active' : ''}`} onClick={() => setMoment('talk')}>
            🎙 Erzählen
          </button>
        </div>
      )}

      {!moment && favs.length > 0 && (
        <section className="card fav-card">
          <div className="fav-head">
            <h2>Schnell eintragen</h2>
            <small className="muted">1 Tipp = gespeichert</small>
          </div>
          <div className="fav-chips">
            {favs.map((f) => (
              <button key={`${f.fieldId}|${f.text}`} type="button" className="fav-chip" onClick={() => store(favoriteValues(tracker, f))}>
                <Doodle name={FAVORITE_ICON[f.kind]} size={20} /> {f.text}
              </button>
            ))}
          </div>
        </section>
      )}

      {moment === 'talk' && <SpeakCard tracker={tracker} />}

      {m && (
        <form
          className="entry-form quick-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <EntryDayProvider day={diaryDay(when)}>
            {m.key === 'all' ? (
              groupFields(visible.filter((f) => conditionMet(f, visible, values))).map((g) => (
                <section key={g.name} className="card quick-group open">
                  <h2 className="qg-static">{g.name}</h2>
                  {g.fields.map((f) => field(f))}
                </section>
              ))
            ) : (
              <>
                {(m.wake || m.fields.length > 0 || m.key === 'evening') && (
                  <section className="card moment-card">
                    {m.wake && <WakeControl day={dayKey(when)} />}
                    {m.fields.some((mf) => mf.getUp) && <GetUpControl tracker={tracker} day={dayKey(when)} values={values} onChange={set} errors={errors} />}
                    {m.key === 'evening' && <DayMoodControl day={dayKey(when)} />}
                    {m.key === 'evening' && <LastMealLine tracker={tracker} entries={entries} now={now} />}
                    {m.fields.filter((mf) => !mf.getUp).map((mf) => {
                      const f = fieldByLabel(tracker, mf.label);
                      return f ? field(f, mf.ask) : null;
                    })}
                  </section>
                )}

                {m.symptoms !== 'none' && (
                  <section className="card core-card">
                    {m.symptoms === 'optional' && !showOptional ? (
                      <button type="button" className="linkish add-more" onClick={() => setShowOptional(true)}>
                        ＋ Wie geht’s dir gerade? (optional)
                      </button>
                    ) : (
                      <>
                        <div className="fav-head">
                          <h2>{m.key === 'symptom' ? 'Was hast du?' : 'Wie geht’s dir?'}</h2>
                          {main.concat(more).some((f) => filled.includes(f)) && (
                            <button type="button" className="btn ghost small" onClick={() => setValues((v) => ({ ...v, ...Object.fromEntries(main.concat(more).map((f) => [f.id, null])) }))}>
                              Zurücksetzen
                            </button>
                          )}
                        </div>
                        {m.key === 'symptom' && <p className="core-legend">Details klappen auf, sobald du etwas antippst.</p>}
                        {symptomRows(main)}
                        {more.length > 0 &&
                          (showMore || m.key === 'symptom' || more.some((f) => filled.includes(f)) ? (
                            symptomRows(more)
                          ) : (
                            <button type="button" className="linkish add-more" onClick={() => setShowMore(true)}>
                              ＋ Weitere: {more.map((f) => f.label).join(', ')}
                            </button>
                          ))}
                        {m.key === 'symptom' &&
                          ['Stuhlgang'].map((l) => {
                            const f = fieldByLabel(tracker, l);
                            return f ? field(f) : null;
                          })}
                      </>
                    )}
                  </section>
                )}

                {note && (
                  <section className="card note-card">
                    {showNote || !isEmptyValue(values[note.id]) ? (
                      field(note)
                    ) : (
                      <button type="button" className="linkish add-more" onClick={() => setShowNote(true)}>
                        ＋ Notiz
                      </button>
                    )}
                  </section>
                )}
              </>
            )}
          </EntryDayProvider>
          <div className="actions sticky quick-save">
            <span className="muted small quick-count">
              {filled.length ? `${filled.length} ${filled.length === 1 ? 'Angabe' : 'Angaben'}` : 'Tippe an, was zutrifft'}
            </span>
            {filled.length > 0 && (
              <button type="button" className="btn ghost small" onClick={() => setValues(empty())}>
                Leeren
              </button>
            )}
            <button type="submit" className="btn primary" disabled={!filled.length}>
              Speichern · {otherDay ? `${when.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} ` : ''}{formatClock(when)}
            </button>
          </div>
        </form>
      )}

      {!moment && todays.length > 0 && (
        <section className="card">
          <div className="section-head">
            <h2>Heute</h2>
            <button className="btn ghost small" onClick={() => navigate('/data')}>Verlauf</button>
          </div>
          <DayRhythmChart rhythm={rhythm} onPick={(id) => navigate(`/t/${tracker.id}/entry/${id}`)} />
          <ul className="timeline">
            {(showAll ? todays : todays.slice(0, 3)).map((e) => (
              <li key={e.id} style={{ '--accent': tracker.color } as React.CSSProperties}>
                <button className="tl-item" onClick={() => navigate(`/t/${tracker.id}/entry/${e.id}`)}>
                  <span className="tl-time-big">{formatClock(new Date(e.timestamp))}</span>
                  <span className="tl-body">
                    <ValuePills tracker={tracker} entry={e} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {todays.length > 3 && (
            <button className="btn ghost small show-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Weniger zeigen' : `Alle ${todays.length} Einträge von heute zeigen`}
            </button>
          )}
        </section>
      )}
    </div>
  );
}

/** Ein Feld mit Bezeichnung, letztem Wert und Eingabe. */
export function QuickField({ field: f, label, value, prev, error, onChange }: { field: FieldDef; label?: string; value: FieldValue; prev: { v: FieldValue; t: Date } | null; error?: string; onChange: (v: FieldValue) => void }) {
  const delta = typeof value === 'number' && prev && typeof prev.v === 'number' ? value - prev.v : null;
  const better = delta !== null && (delta < 0) === (f.config.polarity !== 'higher-better');
  const q = questionFor(f.label, f.description);
  const refDay = useEntryDay();
  return (
    <div className="field quick-field">
      <div className="quick-label">
        <label htmlFor={`q-${f.id}`}>{label ?? q.ask}</label>
        {prev && (
          <small className="muted">
            {/* „zuletzt 22:30 Uhr · gestern“ / „zuletzt: leicht · gestern 12:30“ – ohne doppelte Bezeichnung */}
            {f.type === 'time'
              ? `zuletzt ${formatValue(f, prev.v)} · ${dayWord(prev.t, refDay)}`
              : `zuletzt: ${typeof prev.v === 'number' ? valueWord(f, prev.v) : short(f, prev.v)} · ${whenText(prev.t, refDay)}`}
            {delta !== null && delta !== 0 && polarityOf(f) !== 'neutral' && <b className={`delta ${better ? 'good' : 'bad'}`}>{better ? ' ▼ besser' : ' ▲ schlechter'}</b>}
          </small>
        )}
      </div>
      {q.hint && <small className="muted">{q.hint}</small>}
      <FieldInput id={`q-${f.id}`} field={f} value={value} onChange={onChange} />
      {error && <small className="error">{error}</small>}
    </div>
  );
}

/**
 * Aufwachzeit: aus Apple Health (Amazfit) übernommen oder selbst eintragen.
 * F3 (D-039 (5)): Sie steht nur da, wenn das Armband sie liefert oder man sie selbst wählt – beim Speichern des
 * Morgens wird nichts mehr geschätzt. Ein Tipp auf das leere Feld setzt den Startwert (Wecker vom Vorabend, letzte
 * Aufwachzeit, sonst 07:00), „jetzt“ nur heute vor 10 Uhr, ✕ entfernt eine selbst eingetragene Zeit.
 */
export function WakeControl({ day }: { day: string }) {
  const { data, dispatch } = useStore();
  const h = data.health?.[day];
  const fromBand = h?.source === 'health';
  const start = useWakeStart(day);
  const at = useEntryMoment(WAKE_PRESET);
  const showNow = nowAllowed(WAKE_PRESET, { isToday: at.isToday && at.day === day, hour: at.hour });
  const set = (v: string) => {
    if (!v) {
      const cleared = clearedWake(h);
      if (cleared) dispatch({ type: 'health/upsert', days: [cleared] });
      return;
    }
    dispatch({ type: 'health/upsert', days: [{ date: day, wake: v, source: fromBand ? 'health' : 'manual' }] });
  };
  return (
    <div className="field quick-field wake-control">
      <div className="quick-label">
        <label htmlFor="wake-time">Wann bist du aufgewacht?</label>
        {h?.wake && <small className="muted">{fromBand ? 'aus Apple Health' : 'selbst eingetragen'}{h.sleepHours ? ` · ${fmtLevel(h.sleepHours)} h Schlaf` : ''}</small>}
      </div>
      <div className="time-input">
        <TapTimeInput id="wake-time" value={h?.wake ?? ''} onChange={set} start={start} clearable={!fromBand} clearLabel="Aufwachzeit entfernen" />
        {showNow && (
          <button type="button" className="chip small" onClick={() => set(clockOf(new Date()))}>
            jetzt
          </button>
        )}
        {!h?.wake && <small className="muted">Noch offen – antippen zum Wählen. Kommt automatisch vom Armband, sobald Apple Health verbunden ist.</small>}
      </div>
    </div>
  );
}

/** Abends: wann zuletzt gegessen wurde – aus den Einträgen, nicht nochmal fragen. */
export function LastMealLine({ tracker, entries, now }: { tracker: Tracker; entries: Entry[]; now: Date }) {
  const food = tracker.fields.filter((f) => isFoodField(f) && /gegessen|essen/i.test(f.label));
  // Letzte Mahlzeit – auch wenn sie gestern oder früher war.
  const meals = entries
    .filter((e) => new Date(e.timestamp) <= now && food.some((f) => typeof e.values[f.id] === 'string' && e.values[f.id]))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const lastMeal = meals[meals.length - 1];
  if (!lastMeal) return <p className="muted small moment-info">Noch kein Essen eingetragen.</p>;
  const t = new Date(lastMeal.timestamp);
  const diff = Math.round((new Date(dayKey(now)).getTime() - new Date(dayKey(t)).getTime()) / 86400000);
  const when = diff <= 0 ? 'heute' : diff === 1 ? 'gestern' : t.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  const what = food.flatMap((f) => (typeof lastMeal.values[f.id] === 'string' ? listItems(lastMeal.values[f.id] as string).map(itemName) : [])).join(', ');
  return (
    <p className="muted small moment-info">
      Zuletzt gegessen: <b>{when} {formatClock(t)}</b> – {what}
    </p>
  );
}

/** `today` ist der Tagebuch-Tag der Seite: nach Mitternacht (bis 4 Uhr) gehört ein Eintrag noch zum Vortag – ohne Datum. */
export function SavedCard({ saved, undone, today, onClose, onUndo, onEdit }: { saved: SavedInfo; undone: boolean; today: string; onClose: () => void; onUndo: () => void; onEdit: () => void }) {
  const ts = new Date(saved.entry.timestamp);
  return (
    <section className={`saved-card ${undone ? 'undone' : ''}`} role="status">
      <div className="saved-head">
        <span className="saved-check" aria-hidden>{undone ? '↺' : '✓'}</span>
        <strong>{undone ? 'Rückgängig gemacht – der Eintrag ist entfernt.' : `Gespeichert · ${formatClock(ts)}${entryDay(saved.entry.timestamp) !== today ? ` am ${ts.toLocaleDateString('de-DE')}` : ''}`}</strong>
        <button className="btn ghost small icon-btn" onClick={onClose} aria-label="Rückmeldung schließen">✕</button>
      </div>
      {!undone && (
        <>
          {saved.changes.length > 0 && (
            <ul className="saved-changes">
              {saved.changes.map((c) => (
                <li key={c.field.id} className={c.direction}>
                  <span className="sc-label">{c.field.label}</span>
                  <b>{levelText(c.field, c.value)}</b>
                  <small>
                    {c.direction === 'better' ? '▼ besser als' : c.direction === 'worse' ? '▲ schlechter als' : '= gleich wie'} {whenText(c.prevAt, today)}
                    {c.direction !== 'same' && ` (${valueWord(c.field, c.prev)})`}
                  </small>
                </li>
              ))}
            </ul>
          )}
          {saved.rest.length > 0 && <p className="saved-rest">{saved.rest.join(' · ')}</p>}
          {saved.hint && <p className="saved-hint">{saved.hint}</p>}
          <div className="saved-actions">
            <button className="btn ghost small" onClick={onUndo}>Rückgängig</button>
            <button className="btn ghost small" onClick={onEdit}>Bearbeiten</button>
          </div>
        </>
      )}
    </section>
  );
}

export function short(f: FieldDef, v: FieldValue): string {
  if (f.type === 'scale' && typeof v === 'number') return `${f.label} ${fmtLevel(v)}`;
  if (Array.isArray(v)) return f.type === 'bodymap' ? formatValue(f, v) : v.join(', ');
  if (f.type === 'scale') return f.label;
  const s = formatValue(f, v);
  if (f.type === 'text') return f.config.multiline ? 'Notiz' : s.length > 28 ? `${s.slice(0, 27)}…` : s;
  if (f.type === 'time') return `${f.label} ${s}`;
  return s;
}

/** Eine Beschwerde als kompakte Zeile: Name links, Stufen rechts. Nochmal tippen = abwählen. */
export function CompactScale({ field, value, prev, onChange }: { field: FieldDef; value: FieldValue; prev: { v: FieldValue; t: Date } | null; onChange: (v: FieldValue) => void }) {
  const levels = scaleLevels(field.config);
  const cur = typeof value === 'number' ? value : null;
  const label = cur !== null ? levels.find((l) => l.value === cur)?.label : null;
  const before = prev && typeof prev.v === 'number' ? prev.v : null;
  const diff = cur !== null && before !== null ? cur - before : null;
  const refDay = useEntryDay();
  const looks = levelLooks(levels, polarityOf(field));
  const ends = looks.length > 1 && looks[0].goodness !== null ? [looks[0].label, looks[looks.length - 1].label] : null;
  return (
    <div className="cs-row">
      <div className="cs-label">
        <span className="cs-name">{field.label}</span>
        <small className="muted">
          {cur !== null ? label : before !== null ? `zuletzt: ${valueWord(field, before)} · ${whenText(prev!.t, refDay)}` : ' '}
          {diff !== null && diff !== 0 && <b className={`delta ${diff < 0 ? 'good' : 'bad'}`}>{diff < 0 ? ' ▼ besser' : ' ▲ schlechter'}</b>}
        </small>
      </div>
      <div className="cs-steps">
        <div className="cs-scale">
          <LevelButtons size="compact" label={field.label} levels={levels} polarity={polarityOf(field)} value={cur ?? undefined} onChange={(v) => onChange(v ?? null)} />
          {/* D-035: die Wörter an den Enden unter den kleinen Tasten – „keine … stark“, gut links */}
          {ends && (
            <span className="cs-ends" aria-hidden>
              <span>{ends[0]}</span>
              <span>{ends[1]}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** Morgens: „Wie viel Energie hast du heute?“ – derselbe Tageswert wie die Karte „Energie“ (Rückmeldung 02.12.). */
export function DayEnergyControl({ day }: { day: string }) {
  const { data, dispatch } = useStore();
  return (
    <div className="field quick-field">
      <div className="quick-label">
        <label>Wie viel Energie hast du heute?</label>
      </div>
      <LevelButtons label="Energie" size="big" levels={ENERGY_LEVELS} polarity="higher-better" value={data.days?.[day]?.energy} onChange={(n) => dispatch({ type: 'day/update', date: day, patch: { energy: n } })} />
    </div>
  );
}

/** Abends: „Wie war der Tag?“ mit einem Tipp (gilt für den ganzen Tag). */
export function DayMoodControl({ day }: { day: string }) {
  const { data, dispatch } = useStore();
  // Abend getrennt vom Mittag (Rückmeldung 02.12.)
  const mood = momentMood(data.days?.[day], 'evening');
  return (
    <div className="field quick-field">
      <div className="quick-label">
        <label>Wie war dein Tag insgesamt?</label>
      </div>
      <LevelButtons label="Wie war der Tag?" size="big" levels={MOODS.map((m) => ({ value: m.value, label: m.label }))} polarity="higher-better" value={mood} onChange={(v) => dispatch({ type: 'day/update', date: day, patch: momentMoodPatch(data.days?.[day], 'evening', v) })} />
      {(mood !== undefined || momentFeelings(data.days?.[day], 'evening').length > 0) && <MoodFeelings day={day} moment="evening" compact />}
    </div>
  );
}
