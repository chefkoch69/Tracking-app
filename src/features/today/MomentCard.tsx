import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { useKeepInView } from '../../app/keepInView';
import { entriesOf } from '../../core/analysis/analytics';
import { conditionMet, FIELD_TYPES, formatValue, isEmptyValue, polarityOf, validateValues } from '../../core/fields/fieldTypes';
import { entryFeedback, type ValueChange } from '../../core/diary/feedback';
import { detailsOf, fieldByLabel, momentByKey, symptomFields, withEvent, type MomentKey } from '../../core/diary/moments';
import { uid } from '../../core/model/id';
import type { Entry, FieldDef, FieldValue, SymptomDetail, Tracker } from '../../core/model/types';
import { AnamnesisEditor } from '../../components/AnamnesisEditor';
import { NoteLine } from '../../components/NoteLine';
import { cleanDetail, detailParts, lastSymptomOnset } from '../../core/body/anamnesis';
import { useStore } from '../../state/store';
import { CompactScale, DayEnergyControl, DayMoodControl, LastMealLine, QuickField, WakeControl, nextHint } from '../entry/EntryPage';
import { WhenSelect, useWhen, type WhenState } from '../entry/WhenSelect';
import { EntryDayProvider, useEntryClock, useEntryDay } from '../../components/entryContext';
import { draftKey, hasContent, readDraft, writeDraft } from '../../core/diary/drafts';
import { lastValueBefore } from '../../core/diary/quickEntry';
import { momentMood } from '../../core/diary/mood';
import { CHECKIN_EXTRAS, EVENING_EXTRAS, mergeExtras, wasToilet } from '../../core/diary/extras';
import { GetUpControl } from './GetUpControl';
import { ExtraBlocks, revealFirstError } from './ExtraBlocks';
import { isCurrentDiaryDay } from '../../core/diary/entryTime';
import { SymptomSearch } from './SymptomSearch';
import { ALARM_LABEL, alarmFor, type AlarmInfo } from '../../core/diary/lastNight';
import { normLabel } from '../../core/fields/labels';
import { diaryDay } from '../../core/model/dates';
import { FieldInput } from '../../components/fieldInputs';

export interface SavedNote {
  entry: Entry;
  changes: ValueChange[];
  hint: string | null;
}

/**
 * Ein Moment direkt auf „Heute“: Kopfzeile zum Auf- und Zuklappen, darunter nur die Fragen,
 * die dazugehören. Gespeichert wird in der Karte – keine eigene Seite, kein Zurück nötig.
 */
export function MomentCard({
  tracker,
  momentKey,
  title,
  subtitle,
  icon,
  open,
  onToggle,
  onSaved,
  closeOnSave = true,
  done,
  bare = false,
  entry: editing,
  onCancel,
  when: sharedWhen,
}: {
  tracker: Tracker;
  momentKey: MomentKey;
  title: string;
  subtitle?: string;
  icon: string;
  open: boolean;
  onToggle?: (open: boolean) => void;
  onSaved: (s: SavedNote) => void;
  closeOnSave?: boolean;
  /** Schon erledigt (z. B. „Aufgestanden 10:03“) – zeigt ein Häkchen. */
  done?: string;
  /** Ohne eigene Karte und Kopfzeile – eingebettet in „Eintrag erstellen“. */
  bare?: boolean;
  /** Bestehenden Eintrag bearbeiten (Formular vorausgefüllt, gleicher Zeitpunkt). */
  entry?: Entry;
  /** Bearbeiten abbrechen – Knopf in der Speichern-Leiste */
  onCancel?: () => void;
  /** N6: Zeitpunkt von außen (Essen/Medizin: dieselbe Zeit wie die Favoriten-Chips) */
  when?: WhenState;
}) {
  const { data, dispatch } = useStore();
  const m = momentByKey(momentKey)!;
  const visible = tracker.fields.filter((f) => !f.hidden);
  const empty = () => Object.fromEntries(visible.map((f) => [f.id, FIELD_TYPES[f.type].emptyValue(f)]));
  // EINTRAG-8: Angefangenes (auch eigene Worte) bleibt beim Wechsel zu „Aktivität“ und zurück erhalten
  const draftDay = useEntryDay();
  const fixedClock = useEntryClock();
  const dKey = editing || fixedClock ? null : draftKey('mc', draftDay, momentKey, tracker.id);
  type Draft = { values: Record<string, FieldValue>; sym: Record<string, SymptomDetail>; toilet: boolean };
  const [draft] = useState(() => readDraft<Draft>(dKey));
  const [values, setValues] = useState<Record<string, FieldValue>>(() => (editing ? { ...empty(), ...editing.values } : draft ? { ...empty(), ...draft.values } : empty()));
  const [showMore, setShowMore] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [showAllFields, setShowAllFields] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  // B3: genaue Angaben je Beschwerde (seit wann, Verlauf, schlimmer/besser …)
  const [sym, setSym] = useState<Record<string, SymptomDetail>>(() => draft?.sym ?? editing?.symptomDetails ?? {});
  const [moreFor, setMoreFor] = useState<string | null>(null);
  // D-033: Auf- und Zuklappen ohne Springen (auch wenn darüber eine andere Beschwerde zuklappt)
  const keep = useKeepInView();
  // D-025: Morgen und Abend nehmen Beschwerden, Essen, Medizin, Toilette und Messwerte gleich mit
  const withExtras = momentKey === 'morning' || momentKey === 'evening';
  const [toilet, setToilet] = useState(() => draft?.toilet ?? (!!editing && wasToilet(tracker, editing.values)));
  // Nach „Leeren“ und „Speichern“ starten die Blöcke wieder zugeklappt (ihr Auf/Zu steckt in ExtraBlocks)
  const [blocksKey, setBlocksKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const entries = useMemo(() => entriesOf(tracker, data.entries), [tracker, data.entries]);
  const today = useEntryDay();
  // F2: Zeitpunkt aus der Speichern-Leiste – heute „Jetzt / vor … / um …“, beim Nachtragen sichtbar „um 21:00“
  const ownWhen = useWhen(momentKey);
  const when = sharedWhen ?? ownWhen;

  // Bezug für „zuletzt …“ und „seit …“: derselbe Zeitpunkt, zu dem gespeichert wird (auch „vor 15 Min“
  // oder ein früherer Tag beim Nachtragen) – beim Ändern der Zeitpunkt des Eintrags.
  const refDate = editing ? new Date(editing.timestamp) : when.ref;
  /** Letzter Wert vor diesem Zeitpunkt (nicht aus späteren Tagen beim Nachtragen). */
  const last = (f: FieldDef) => lastValueBefore(entries, f.id, refDate);

  const filled = visible.filter((f) => !isEmptyValue(values[f.id]) && values[f.id] !== false && conditionMet(f, visible, values));
  const errors = validateValues(filled, values);
  // Abends zählt „Wie war dein Tag insgesamt?“ mit (steht beim Tag, nicht im Eintrag) – damit lässt sich Abend auch damit allein speichern.
  // D-038: nur die Abend-Stimmung – die vom Mittag macht den Abend nicht „ausgefüllt“
  const dayMood = m.key === 'evening' && momentMood(data.days?.[today], 'evening') !== undefined;
  const count = filled.length + (dayMood ? 1 : 0) + (withExtras && toilet ? 1 : 0);
  const set = (f: FieldDef, v: FieldValue) => setValues((s) => ({ ...s, [f.id]: v }));
  const dirty = filled.length > 0 || toilet || hasContent(Object.values(sym).map((d) => d.note));
  useEffect(() => {
    writeDraft(dKey, dirty ? { values: Object.fromEntries(filled.map((f) => [f.id, values[f.id]])), sym, toilet } : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dKey, dirty, values, sym, toilet]);
  const momentFields = m.fields.flatMap((mf) => {
    const f = fieldByLabel(tracker, mf.label);
    return f ? [{ f, ask: mf.ask, extra: !!mf.extra, getUp: !!mf.getUp }] : [];
  });
  // D-026: die Aufsteh-Fragen stehen gebündelt unter der Aufwachzeit (GetUpControl), nicht in der Liste
  const listFields = momentFields.filter((x) => !x.getUp);
  const inMoment = new Set(momentFields.map((x) => x.f.id));
  const sf = symptomFields(tracker);
  const main = sf.main.filter((f) => !inMoment.has(f.id));
  const more = sf.more.filter((f) => !inMoment.has(f.id));
  const note = visible.find((f) => f.type === 'text' && f.config.multiline);
  const stool = fieldByLabel(tracker, 'Stuhlgang');

  const save = () => {
    if (!count || (!editing && !when.ready)) return;
    if (Object.keys(errors).length) {
      revealFirstError(formRef.current);
      return;
    }
    const ts = (when.atSave() ?? when.at)!;
    const shown = new Set(visible.map((f) => f.id));
    // Beim Bearbeiten: alle Angaben stehen im Formular-Zustand; ausgeblendete Felder bleiben unverändert.
    const kept = editing ? Object.fromEntries(Object.entries(editing.values).filter(([id]) => !shown.has(id))) : {};
    const own = withEvent(tracker, m, { ...kept, ...Object.fromEntries(filled.map((f) => [f.id, values[f.id]])) });
    // Dazu Eingetragenes bekommt sein Ereignis („gegessen“, „Medikament genommen“, „Toilette“)
    const vals = withExtras ? mergeExtras(tracker, own, { moment: m, toilet, before: editing?.values }) : own;
    // B3: Angaben nur für Beschwerden, die (noch) eingetragen sind
    const sd: Record<string, SymptomDetail> = {};
    for (const [id, d] of Object.entries(sym)) {
      const c = typeof vals[id] === 'number' && (vals[id] as number) > 0 ? cleanDetail(d) : undefined;
      if (c) sd[id] = c;
    }
    const base: Entry = editing ? { ...editing, values: vals } : { id: uid(), trackerId: tracker.id, timestamp: ts.toISOString(), values: vals };
    const { symptomDetails: _old, ...rest } = base;
    const entry: Entry = Object.keys(sd).length ? { ...rest, symptomDetails: sd } : rest;
    dispatch({ type: 'entry/save', entry });
    writeDraft(dKey, undefined);
    // F3 (D-039 (5)): keine Aufwachzeit aus der Speicherzeit – sie steht nur da, wenn man sie wählt oder das Armband sie liefert
    onSaved({ entry, changes: entryFeedback(tracker, [...data.entries, entry], entry), hint: isCurrentDiaryDay(entry.timestamp) ? nextHint(tracker, vals) : null });
    setValues(empty());
    when.reset();
    setShowMore(false);
    setShowOptional(false);
    setShowExtra(false);
    setSym({});
    setMoreFor(null);
    setToilet(false);
    setBlocksKey((k) => k + 1);
    if (closeOnSave) onToggle?.(false);
  };

  const field = (f: FieldDef, ask?: string) => (
    <QuickField key={f.id} field={f} label={ask} value={values[f.id] ?? null} prev={last(f)} error={errors[f.id]} onChange={(v) => set(f, v)} />
  );
  const symptomRows = (list: FieldDef[]) =>
    list.map((f) => {
      const on = typeof values[f.id] === 'number' && (values[f.id] as number) > 0;
      const ds = on ? detailsOf(tracker, f).filter((d) => conditionMet(d, tracker.fields, values)) : [];
      const dsFilled = ds.filter((d) => !isEmptyValue(values[d.id]) && values[d.id] !== false);
      // offen, wenn angetippt – oder wenn eine genauere Angabe einen Fehler hat (sonst hielte „Speichern“ still an)
      const open = moreFor === f.id || ds.some((d) => !!errors[d.id]);
      const summary = [...dsFilled.map((d) => formatValue(d, values[d.id])), ...detailParts({ ...sym[f.id], note: undefined }, refDate)].join(' · ');
      return (
        <div key={f.id} className="cs-block">
          <CompactScale field={f} value={values[f.id] ?? null} prev={last(f)} onChange={(v) => set(f, v)} />
          {on && (
            <div className="cs-more">
              {/* D-031: eigene Worte direkt unter der Stufe (EINTRAG-7: vor allen genaueren Angaben) */}
              <NoteLine id={`mc-note-${f.id}`} label={`Notiz zu ${f.label}`} value={sym[f.id]?.note} onChange={(v) => setSym((x) => ({ ...x, [f.id]: { ...(x[f.id] ?? {}), note: v } }))} />
              {/* EINTRAG-7: „Wo am Kopf?“, „Seit wann?“ usw. erst nach „… genauer“ (wie Mittag/Beschwerde, D-033) */}
              <button
                type="button"
                className="linkish add-more"
                aria-expanded={open}
                onClick={(e) => {
                  const btn = e.currentTarget;
                  keep(btn, open ? undefined : { reveal: () => btn.nextElementSibling });
                  setMoreFor(open ? null : f.id);
                }}
              >
                {open ? '▾ ' : '＋ '}
                {summary || `${f.label} genauer: ${ds.length ? 'wo, ' : ''}seit wann, Verlauf, was hilft`}
              </button>
              {open && (
                <div className="cs-genauer">
                  {ds.length > 0 && <div className="cs-details">{ds.map((d) => field(d))}</div>}
                  <AnamnesisEditor idPrefix={`mc-${f.id}`} value={sym[f.id] ?? {}} refDate={refDate} prev={lastSymptomOnset(data.entries, f.id, refDate)} onChange={(v) => setSym((x) => ({ ...x, [f.id]: v }))} />
                </div>
              )}
            </div>
          )}
        </div>
      );
    });
  const showSymptoms = m.symptoms === 'main' || m.symptoms === 'all' || showOptional || (!!editing && main.some((f) => typeof values[f.id] === 'number'));
  const moreOpen = showMore || more.some((f) => filled.includes(f));

  const head = (
    <span className="mc-head-inner">
      <span className="mc-icon" aria-hidden><Doodle name={done ? 'check' : icon} size={26} /></span>
      <span className="mc-titles">
        <strong>{title}</strong>
        {(done || subtitle) && <small className="muted">{done ?? subtitle}</small>}
      </span>
      {onToggle && <span className={`mc-chev ${open ? 'open' : ''}`} aria-hidden>›</span>}
    </span>
  );

  const body = (
        <form
          ref={formRef}
          // Eigene Prüfung mit sichtbarem Hinweis am Feld – die Browser-Prüfung (min/max) hielte „Speichern“ sonst still auf
          noValidate
          data-dirty={filled.length > 0 ? 'true' : undefined}
          className="mc-body"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {/* D-039: Bezugszeit für Startwerte und „jetzt“ ist der gewählte Zeitpunkt (bzw. der des Eintrags) */}
          <EntryDayProvider day={today} at={editing ? editing.timestamp : when.at?.toISOString()}>
            {m.wake && <WakeControl day={today} />}
            {m.key === 'morning' && momentFields.some((x) => x.getUp) && <GetUpControl tracker={tracker} day={today} values={values} onChange={set} errors={errors} />}
            {m.key === 'evening' && <DayMoodControl day={today} />}
            {m.key === 'evening' && <LastMealLine tracker={tracker} entries={entries} now={new Date()} />}
            {/* Ohne Gruppen-Überschriften: die Gruppen der Vorlage passen nicht zu den kurzen Moment-Formularen */}
            {listFields.filter(({ f, extra }) => !extra || showAllFields || !isEmptyValue(values[f.id])).map(({ f, ask }, _i, shown) => {
              // Beschwerden als Stärke-Zeile (mit ihren Details), Details selbst nicht doppelt
              if (f.type === 'scale' && polarityOf(f) === 'higher-worse')
                return (
                  <div key={f.id} className="mc-field-wrap">
                    {symptomRows([f])}
                  </div>
                );
              // N2: Wecker steht schon beim Abend davor – nur anzeigen und dort ändern, kein zweites leeres Feld
              if (m.key === 'morning' && normLabel(f.label) === normLabel(ALARM_LABEL) && isEmptyValue(values[f.id])) {
                const alarm = alarmFor(tracker, today, data.entries);
                if (alarm?.source === 'evening')
                  return (
                    <div key={f.id} className="mc-field-wrap">
                      <AlarmLine field={f} alarm={alarm} day={today} />
                    </div>
                  );
              }
              // Morgens gleich nach dem Befinden (und den Gefühlen): die Energie des Tages (Rückmeldung 02.12.)
              const energy = m.key === 'morning' && f.label === 'Gefühle beim Aufstehen' ? <DayEnergyControl key="energy" day={today} /> : null;
              if (f.showIf && shown.some((x) => x.f.id === f.showIf!.fieldId)) {
                // Details einer Beschwerde stehen bei der Beschwerde; andere Folgefragen (z. B. Gefühle nach dem Befinden) erst, wenn die Bedingung erfüllt ist
                const parent = tracker.fields.find((p) => p.id === f.showIf!.fieldId);
                const parentIsSymptom = parent?.type === 'scale' && polarityOf(parent) === 'higher-worse';
                if (parentIsSymptom || !conditionMet(f, visible, values)) return energy;
              }
              return (
                <Fragment key={f.id}>
                  <div className="mc-field-wrap">
                    {field(f, ask)}
                  </div>
                  {energy}
                </Fragment>
              );
            })}

            {!showAllFields && listFields.some(({ f, extra }) => extra && isEmptyValue(values[f.id])) && (
              <button type="button" className="linkish add-more" onClick={() => setShowAllFields(true)}>
                ＋ Mehr Angaben ({listFields.filter(({ f, extra }) => extra && isEmptyValue(values[f.id])).map(({ f }) => f.label.replace(/\?$/, '')).join(', ')})
              </button>
            )}

            {m.symptoms !== 'none' && (
              <div className="mc-symptoms">
                {!showSymptoms ? (
                  <button type="button" className="linkish add-more" onClick={() => setShowOptional(true)}>
                    ＋ Wie geht’s dir gerade? (optional)
                  </button>
                ) : (
                  <>
                    {m.fields.length > 0 || m.wake ? <h3 className="mc-sub">{m.wake ? 'Beschwerden nach dem Aufstehen' : m.key === 'evening' ? 'Beschwerden am Abend' : 'Wie geht’s dir?'}</h3> : null}
                    {symptomRows(main)}
                    {/* Mit „Dazu eintragen“ stehen weitere Beschwerden im Block „Beschwerde“ */}
                    {!withExtras && more.length > 0 &&
                      (moreOpen ? (
                        symptomRows(more)
                      ) : (
                        <button type="button" className="linkish add-more" onClick={() => setShowMore(true)}>
                          ＋ {more.map((f) => f.label).join(', ')}
                        </button>
                      ))}
                  </>
                )}
              </div>
            )}

            {withExtras && (
              <ExtraBlocks
                key={blocksKey}
                tracker={tracker}
                moment={m}
                keys={m.key === 'evening' ? EVENING_EXTRAS : CHECKIN_EXTRAS}
                values={values}
                onChange={set}
                toilet={toilet}
                onToilet={setToilet}
                prev={last}
                errors={errors}
                symptomError={more.some((f) => detailsOf(tracker, f).some((d) => !!errors[d.id]))}
                onClearSymptoms={() => setValues((s) => ({ ...s, ...Object.fromEntries(more.map((f) => [f.id, null])) }))}
                symptoms={
                  <>
                    {symptomRows(more)}
                    <SymptomSearch tracker={tracker} taken={[...main, ...more].map((f) => f.label)} onAdded={() => undefined} />
                  </>
                }
              />
            )}

            {m.key === 'symptom' && (stool || note) && (
              <div className="mc-extra">
                {showExtra || (stool && !isEmptyValue(values[stool.id])) || (note && !isEmptyValue(values[note.id])) ? (
                  <>
                    {stool && field(stool)}
                    {note && field(note)}
                  </>
                ) : (
                  <button type="button" className="linkish add-more" onClick={() => setShowExtra(true)}>
                    ＋ {[stool && 'Stuhlgang', note && 'Notiz'].filter(Boolean).join(' & ')}
                  </button>
                )}
              </div>
            )}
          </EntryDayProvider>

          <div className="mc-save">
            {!editing && (
            <WhenSelect w={when} />
            )}
            {filled.length > 0 && !editing && (
              <button type="button" className="btn ghost small" onClick={() => { setValues(empty()); setSym({}); setMoreFor(null); setToilet(false); setBlocksKey((k) => k + 1); }}>
                Leeren
              </button>
            )}
            {editing && onCancel && (
              <button type="button" className="btn ghost small mc-cancel" onClick={onCancel}>
                Abbrechen
              </button>
            )}
            <button type="submit" className="btn primary" disabled={!count || (!editing && !when.ready)}>
              {editing ? 'Speichern' : count ? `Speichern (${count})` : 'Speichern'}
            </button>
          </div>
        </form>
  );
  if (bare) return body;

  return (
    <section className={`card moment-card-inline ${open ? 'open' : ''} ${done ? 'done' : ''}`}>
      {onToggle ? (
        <button type="button" className="mc-head" aria-expanded={open} onClick={() => onToggle(!open)}>
          {head}
        </button>
      ) : (
        <div className="mc-head static">{head}</div>
      )}
      {open && body}
    </section>
  );
}

/**
 * N2 (D-039 (6)): Morgens steht der Wecker vom Abend davor nur als Zeile „Wecker (gestern Abend gestellt): 06:30 · Ändern“.
 * „Ändern“ ändert den Abend-Eintrag – wie die Schlaf-Karte; ✕ nimmt ihn dort heraus (dann fragt der Morgen wieder).
 */
function AlarmLine({ field, alarm, day }: { field: FieldDef; alarm: AlarmInfo; day: string }) {
  const { dispatch } = useStore();
  const [edit, setEdit] = useState(false);
  const when = day === diaryDay(new Date()) ? 'gestern Abend gestellt' : 'am Abend davor gestellt';
  const change = (v: FieldValue) => {
    if (!alarm.entry) return;
    const values = { ...alarm.entry.values };
    if (isEmptyValue(v)) delete values[field.id];
    else values[field.id] = v;
    dispatch({ type: 'entry/save', entry: { ...alarm.entry, values } });
  };
  return (
    <div className="field quick-field alarm-from-evening">
      <div className="alarm-line">
        <span>
          Wecker ({when}): <b>{alarm.value}</b>
        </span>
        <button type="button" className="btn ghost small" aria-expanded={edit} onClick={() => setEdit((x) => !x)}>
          {edit ? 'Fertig' : 'Ändern'}
        </button>
      </div>
      {edit && (
        <>
          <label htmlFor={`alarm-${field.id}`} className="sr-only">Wecker am Abend davor</label>
          <FieldInput id={`alarm-${field.id}`} field={field} value={alarm.value} onChange={change} />
        </>
      )}
    </div>
  );
}
