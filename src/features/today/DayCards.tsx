import { useId, useState, type ReactNode } from 'react';
import { Doodle } from '../../components/Doodle';
import { Sheet } from '../../components/Sheet';
import { FieldInput, severityColor } from '../../components/fieldInputs';
import { LevelButtons } from '../../components/LevelButtons';

export const ENERGY_LEVELS = [
  { value: 1, label: 'leer' },
  { value: 2, label: 'wenig' },
  { value: 3, label: 'mittel' },
  { value: 4, label: 'gut' },
  { value: 5, label: 'voll' },
];
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { MOOD_COLORS, faceOf, momentFeelings, momentMood, momentMoodPatch, moodScoreOf, moodSummary } from '../../core/diary/mood';
import { MoodFeelings } from './MoodFeelings';
import { MOODS, dayFieldValue, symptomWord } from '../../core/diary/feedback';
import { BodyFlow } from '../body/BodyFlow';
import { featureLabel } from '../../core/body/features';
import { regionName } from '../../core/body/regions';
import { INFLUENCE_LIBRARY } from '../../core/diary/library';
import { dayCheckins, questionFor } from '../../core/diary/moments';
import { fmtLevel, formatValue, polarityOf, scaleLevels } from '../../core/fields/fieldTypes';
import { diaryDay, entryDay, parseDayKey } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { navigate } from '../../app/router';
import { useStore } from '../../state/store';
import { DashboardCards } from './DashboardCards';
import { openCompose } from './compose';
import { groupComplaints } from '../../core/diary/complaintGroups';
import { patchDaily, sleepValue, writeSleepValue } from '../../core/diary/lastNight';
import { lastHint, presetFor, recentValues, startFor } from '../../core/fields/presets';
import { clockOnDiaryDay } from '../../core/diary/entryTime';
import { fieldByLabel, normLabel } from '../../core/fields/labels';

/**
 * „Heute“ als Tageskarten: Stimmung, Beschwerden, Einflüsse, Schlaf, Energie, Messwerte, Notiz.
 * Alle Karten schreiben in EINEN Tageseintrag (daily) – Zeit-Einträge (Essen, Check-ins) bleiben daneben.
 */

const META_EVENTS = new Set(['aufgestanden', 'mittags-check', 'schlafen gegangen']);

/** Tageseintrag lesen und ändern (für heute oder einen vergangenen Tag). */
export function useDaily(tracker: Tracker, day: string) {
  const { data, dispatch } = useStore();
  const entry = data.entries.find((e) => e.trackerId === tracker.id && e.daily && entryDay(e.timestamp) === day);
  const dayEntries = data.entries.filter((e) => e.trackerId === tracker.id && entryDay(e.timestamp) === day);
  const set = (patch: Record<string, FieldValue | undefined>) => {
    const c = patchDaily(tracker, data.entries, day, patch, new Date(), uid);
    for (const id of c.remove) dispatch({ type: 'entry/delete', id });
    for (const e of c.save) dispatch({ type: 'entry/save', entry: e });
  };
  /** Wert des Tages: Tageseintrag zuerst, sonst aus den Einträgen mit Uhrzeit (Skala: höchster, Messwert: wie im Verlauf, Auswahl: letzter). */
  const value = (f: FieldDef): FieldValue | undefined => dayFieldValue(f, dayEntries, entry);
  return { entry, dayEntries, set, value };
}

/** Eine einklappbare Karte mit rundem Symbol, Titel und Zusammenfassung. */
export function DayCard({
  id,
  icon,
  title,
  summary,
  filled,
  color = '#4a68b5',
  open,
  onToggle,
  children,
  badge,
  hideFoot,
  onOpen,
}: {
  id: string;
  icon: string;
  title: string;
  summary?: ReactNode;
  filled: boolean;
  color?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  badge?: ReactNode;
  hideFoot?: boolean;
  /** E1b: statt eigenem Fenster woanders hinführen (z. B. oben zu „Eintragen“) */
  onOpen?: () => void;
}) {
  const panelId = useId();
  return (
    <section className={`card day-card dashboard-day-card ${open ? 'open' : ''} ${filled ? 'filled' : ''}`} id={`dc-${id}`} style={{ '--cat': color } as React.CSSProperties}>
      <button type="button" className="dc-head" aria-expanded={onOpen ? undefined : open} aria-controls={onOpen ? undefined : panelId} onClick={onOpen ?? onToggle}>
        <span className="dc-icon">
          <Doodle name={icon} size={26} />
          {!filled && <i className="dc-plus">+</i>}
        </span>
        <span className="dc-title">
          <b>
            {title}
            {badge}
          </b>
          {!open && summary && <small className="dc-summary">{summary}</small>}
        </span>
        <span className="dc-more" aria-hidden>•••</span>
      </button>
      <div className="dc-body" id={panelId} hidden>{null}</div>
      {open && <Sheet title={title} icon={icon} color={color} onClose={onToggle} hideFoot={hideFoot}>{children}</Sheet>}
    </section>
  );
}

/** Skala als einheitliche Tastenreihe (E1) – nochmal tippen = leeren. */
export function ScaleRow({ field, value, onChange }: { field: FieldDef; value: FieldValue | undefined; onChange: (v: number | undefined) => void }) {
  return <LevelButtons label={field.label} levels={scaleLevels(field.config)} polarity={polarityOf(field)} value={typeof value === 'number' ? value : undefined} onChange={onChange} />;
}

const SLEEP_LABELS = ['Schlafqualität', 'Befinden beim Aufstehen', 'Gefühle beim Aufstehen', 'Nasenpflaster', 'Nase zu', 'Mund trocken', 'Nachts aufgewacht', 'Nachts aufs Klo', 'Wecker gestellt auf', 'Gleich aufgestanden?', 'Handy weggelegt um'];

/**
 * Schlaf der letzten Nacht: dieselben Angaben wie beim Check-in „Morgen“ (und „Handy weggelegt“ vom Abend davor).
 * Anzeigen und Ändern betreffen genau diesen Eintrag – kein zweiter, abweichender Wert im Tageseintrag.
 * D-039 (6), F5: wohin geschrieben wird, entscheidet `sleepTarget` (core/diary/lastNight) – „Handy weggelegt“ ändert
 * den Abend-Eintrag des Vortags; ohne ihn bleibt es im Tageseintrag dieses Morgens und zählt zum Vorabend.
 */
export function useSleep(tracker: Tracker, day: string) {
  const { data, dispatch } = useStore();
  const d = useDaily(tracker, day);
  const fields = SLEEP_LABELS.map((l) => fieldByLabel(tracker, l)).filter((f): f is FieldDef => !!f);
  const valueOf = (f: FieldDef): FieldValue | undefined => sleepValue(tracker, f, day, data.entries);
  const change = (f: FieldDef, v: FieldValue | undefined) => {
    const c = writeSleepValue(tracker, f, day, data.entries, v, new Date(), uid);
    for (const id of c.remove) dispatch({ type: 'entry/delete', id });
    for (const entry of c.save) dispatch({ type: 'entry/save', entry });
  };
  const sleepQ = fields.find((f) => normLabel(f.label) === 'schlafqualität');
  /** Schlafqualität für die Zusammenfassung – notfalls aus anderen Einträgen mit Uhrzeit */
  const quality = sleepQ ? valueOf(sleepQ) ?? d.value(sleepQ) : undefined;
  return { fields, sleepQ, valueOf, change, quality, d };
}

/** Inhalt von „Schlaf (letzte Nacht)“ – in der Tageskarte und hinter der Kachel oben gleich. */
export function SleepPanel({ tracker, day }: { tracker?: Tracker; day: string }) {
  const { data, dispatch } = useStore();
  const note = data.days?.[day];
  const health = data.health?.[day];
  return (
    <>
      {health?.sleepHours !== undefined ? (
        <p className="dc-health"><Doodle name="moon" size={18} /> {fmtLevel(health.sleepHours)} h{health.sleepStart && health.wake ? ` · ${health.sleepStart} bis ${health.wake}` : ''} <small className="muted">(vom Armband)</small></p>
      ) : (
        <>
          <div className="sleep-hours">
            <span className="sleep-hours-label"><Doodle name="bed" size={20} /> Geschlafen</span>
            <div className="stepper" role="group" aria-label="Schlafdauer">
              <button type="button" className="sr-btn" aria-label="Eine halbe Stunde weniger" disabled={!note?.sleepHours} onClick={() => dispatch({ type: 'day/update', date: day, patch: { sleepHours: Math.max(0, (note?.sleepHours ?? 0) - 0.5) || undefined } })}>−</button>
              <output aria-live="polite">{note?.sleepHours !== undefined ? `${fmtLevel(note.sleepHours)} h` : '–'}</output>
              <button type="button" className="sr-btn" aria-label="Eine halbe Stunde mehr" onClick={() => dispatch({ type: 'day/update', date: day, patch: { sleepHours: Math.min(16, note?.sleepHours !== undefined ? note.sleepHours + 0.5 : 7) } })}>+</button>
            </div>
          </div>
          <button type="button" className="dc-sync" onClick={() => navigate('/settings/health')}>📲 Schlaf vom Armband holen <span>›</span></button>
        </>
      )}
      {tracker && <SleepFields tracker={tracker} day={day} />}
    </>
  );
}

function SleepFields({ tracker, day }: { tracker: Tracker; day: string }) {
  const s = useSleep(tracker, day);
  return (
    <>
      {[...s.fields.filter((f) => f === s.sleepQ), ...s.fields.filter((f) => f !== s.sleepQ)].map((f) => {
        const v = s.valueOf(f);
        return (
          <div key={f.id} className="field quick-field">
            <label htmlFor={`ds-${f.id}`}>{questionFor(f.label, f.description).ask}</label>
            {f.type === 'scale' ? (
              <>
                <ScaleRow field={f} value={v} onChange={(n) => s.change(f, n)} />
                {v === undefined && s.d.value(f) !== undefined && (
                  <small className="muted">Aus Einträgen mit Uhrzeit: {formatValue(f, s.d.value(f)!)}</small>
                )}
              </>
            ) : (
              <FieldInput id={`ds-${f.id}`} field={f} value={v ?? null} onChange={(x) => s.change(f, x)} />
            )}
          </div>
        );
      })}
    </>
  );
}

/** Energie des Tages – in der Tageskarte und hinter der Kachel oben gleich. */
export function EnergyPanel({ day }: { day: string }) {
  const { data, dispatch } = useStore();
  return (
    <LevelButtons
      label="Energie"
      size="big"
      levels={ENERGY_LEVELS}
      polarity="higher-better"
      value={data.days?.[day]?.energy}
      onChange={(n) => dispatch({ type: 'day/update', date: day, patch: { energy: n } })}
    />
  );
}

/**
 * Stimmung des Tages im eigenen Fenster – wie Energie und Schlaf (HEUTE-6): Mittag, Abend und Gefühle.
 * Dieselben Werte wie bei „Mittag“ und „Abend“ unter „Eintragen“.
 */
export function MoodPanel({ day, morning }: { day: string; morning?: string }) {
  const { data, dispatch } = useStore();
  const note = data.days?.[day];
  const levels = MOODS.map((m) => ({ value: m.value, label: m.label }));
  const isToday = day === diaryDay(new Date());
  const evening = momentMood(note, 'evening');
  const showEvening = evening !== undefined || !isToday || new Date().getHours() >= 17;
  return (
    <div className="mood-panel">
      {morning && <p className="muted small">Beim Aufstehen: {morning}</p>}
      <div className="field quick-field">
        <label>{isToday ? 'Wie geht’s dir?' : 'Wie ging es dir?'}</label>
        <LevelButtons label="Wie geht’s dir?" size="big" levels={levels} polarity="higher-better" value={momentMood(note, 'midday')} onChange={(v) => dispatch({ type: 'day/update', date: day, patch: momentMoodPatch(data.days?.[day], 'midday', v) })} />
        {/* D-038: Gefühle je Moment – unter der Stimmung, zu der sie gehören */}
        {(momentMood(note, 'midday') !== undefined || momentFeelings(note, 'midday').length > 0) && <MoodFeelings day={day} moment="midday" />}
      </div>
      {showEvening && (
        <div className="field quick-field">
          <label>Wie war der Tag insgesamt?</label>
          <LevelButtons label="Wie war der Tag?" size="big" levels={levels} polarity="higher-better" value={evening} onChange={(v) => dispatch({ type: 'day/update', date: day, patch: momentMoodPatch(data.days?.[day], 'evening', v) })} />
          {(evening !== undefined || momentFeelings(note, 'evening').length > 0) && <MoodFeelings day={day} moment="evening" />}
        </div>
      )}
    </div>
  );
}

export function DayCards({ tracker, day }: { tracker: Tracker; day: string }) {
  const { data, dispatch } = useStore();
  const d = useDaily(tracker, day);
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (id: string) => setOpen((cards) => cards.includes(id) ? cards.filter((card) => card !== id) : [...cards, id]);
  const note = data.days?.[day];
  const health = data.health?.[day];
  const byLabel = (l: string) => fieldByLabel(tracker, l);
  /** vergangener Tag: „an diesem Tag“ statt „heute“ */
  const isToday = day === diaryDay(new Date());
  const fieldsOf = (labels: string[]) => labels.map(byLabel).filter((f): f is FieldDef => !!f);

  // --- Beschwerden
  const symptoms = tracker.fields.filter((f) => !f.hidden && f.type === 'scale' && polarityOf(f) === 'higher-worse');
  // stärkste zuerst – wie in der Beschwerdeliste oben
  const withValue = symptoms
    .filter((f) => typeof d.value(f) === 'number' && (d.value(f) as number) > 0)
    .sort((a, b) => (d.value(b) as number) - (d.value(a) as number));
  const symText = (f: FieldDef) => `${f.label} ${symptomWord(f, d.value(f) as number)}`;
  const answered = symptoms.filter((f) => typeof d.value(f) === 'number');
  /** Körper-Ablauf im Beschwerden-Fenster (S-03): null = zu, sonst ggf. mit vorgewähltem Merkmal */
  const [bodyFlow, setBodyFlow] = useState<{ feature?: string } | null>(null);
  const bodyToday = data.entries
    .filter((e) => e.body?.length && entryDay(e.timestamp) === day)
    .flatMap((e) => e.body!.map((o, i) => ({ key: `${e.id}-${i}`, entryId: e.id, o })));
  const bodyText = (o: (typeof bodyToday)[number]['o']) =>
    `${regionName(o.region)} · ${featureLabel(o.feature, data.bodyFeatures)}${typeof o.score === 'number' ? ` ${o.score}/10` : ''}`;
  /** Zeilen fürs Beschwerden-Fenster: Körperstellen und Tagebuch-Felder, nach Art gruppiert */
  const woKalt = byLabel('Wo kalt?');
  const coldAt = woKalt && Array.isArray(d.value(woKalt)) ? (d.value(woKalt) as string[]) : [];
  const symGroups = groupComplaints(
    [
      ...bodyToday.map((b) => {
        const sev = (b.o.score ?? (b.o.level ?? 1) * 3) / 10;
        return {
          key: b.key,
          fieldId: `body:${b.o.region}:${b.o.feature}`,
          label: `${regionName(b.o.region)} · ${featureLabel(b.o.feature, data.bodyFeatures)}`,
          word: typeof b.o.score === 'number' ? `${b.o.score}/10` : '',
          extra: b.o.quality?.length ? b.o.quality.join(', ') : '',
          level: sev * 3,
          sev,
        };
      }),
      ...withValue.map((f) => ({ key: f.id, fieldId: f.id, label: f.label, word: symptomWord(f, d.value(f) as number), extra: '', level: d.value(f) as number, sev: (d.value(f) as number) / 3 })),
    ],
    { coldPlaces: coldAt },
  );
  const flowAt = day === diaryDay(new Date()) ? undefined : new Date(parseDayKey(day).getTime() + 12 * 3600e3).toISOString();

  // --- Einflüsse: alles, was an diesem Tag passiert ist (aus allen Einträgen)
  const listOf = (label: string) => {
    const f = byLabel(label);
    if (!f) return [];
    return [...new Set(d.dayEntries.flatMap((e) => {
      const v = e.values[f.id];
      if (typeof v === 'string') return v.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
      if (Array.isArray(v)) return v;
      return [];
    }))].filter((x) => !META_EVENTS.has(normLabel(x)));
  };
  const evField = byLabel('Was ist passiert?');
  const dailyEvents = (evField && Array.isArray(d.entry?.values[evField.id]) ? (d.entry!.values[evField.id] as string[]) : []) as string[];
  const influence = [
    // ohne die Einflüsse aus „Heute war“ – die zählen schon mit Stärke (dailyEvents), sonst doppelt
    { key: 'ev', label: 'Was war los?', icon: 'zap', items: listOf('Was ist passiert?').filter((x) => !['gegessen', 'getrunken', 'medikament genommen', 'toilette'].includes(normLabel(x)) && !dailyEvents.some((y) => normLabel(y) === normLabel(x))) },
    { key: 'food', label: 'Essen & Trinken', icon: 'plate', items: [...listOf('Was gegessen?'), ...listOf('Was getrunken?')] },
    { key: 'med', label: 'Medikamente', icon: 'pill', items: listOf('Medikamente') },
    { key: 'help', label: 'Was hilft', icon: 'sprout', items: listOf('Maßnahmen') },
  ];
  const evOptions = (evField?.config.options ?? []).filter((o) => !META_EVENTS.has(normLabel(o)) && !['gegessen', 'getrunken', 'medikament genommen', 'toilette', 'geschlafen'].includes(normLabel(o)));
  const infCount = influence.reduce((n, g) => n + g.items.length, 0);
  /** Stärke je Einfluss (FB-05): Tippen schaltet aus → wenig → mittel → viel → aus */
  const STRENGTH = ['', 'wenig', 'mittel', 'viel'];
  const strengthOf = (o: string) => note?.strength?.[o] ?? (dailyEvents.includes(o) ? 1 : 0);
  const withStrength = (o: string) => (strengthOf(o) > 0 ? `${o} (${STRENGTH[strengthOf(o)]})` : o);
  const cycleEvent = (o: string) => {
    if (!evField) return;
    const cur = strengthOf(o);
    const next = cur >= 3 ? 0 : cur + 1;
    d.set({ [evField.id]: next ? [...new Set([...dailyEvents, o])] : dailyEvents.filter((x) => x !== o) });
    const strength = { ...(note?.strength ?? {}) };
    if (next) strength[o] = next;
    else delete strength[o];
    dispatch({ type: 'day/update', date: day, patch: { strength } });
  };
  const [addInf, setAddInf] = useState(false);
  const addInfluence = (label: string) => {
    setAddInf(false);
    if (!evField) return;
    if (!(evField.config.options ?? []).some((o) => normLabel(o) === normLabel(label)))
      dispatch({ type: 'tracker/save', tracker: { ...tracker, fields: tracker.fields.map((f) => (f.id === evField.id ? { ...f, config: { ...f.config, options: [...(f.config.options ?? []), label] } } : f)) } });
    if (!dailyEvents.includes(label)) {
      d.set({ [evField.id]: [...dailyEvents, label] });
      dispatch({ type: 'day/update', date: day, patch: { strength: { ...(note?.strength ?? {}), [label]: 1 } } });
    }
  };

  // --- Schlaf
  const sleep = useSleep(tracker, day);
  const sleepQ = sleep.sleepQ;
  const sleepFilled = health?.sleepHours !== undefined || note?.sleepHours !== undefined || sleep.quality !== undefined;

  // --- Messwerte
  const measureFields = fieldsOf(['Blutdruck oben', 'Blutdruck unten', 'Puls', 'Körpertemperatur', 'Gewicht', 'Sauerstoff']);
  const measured = measureFields.filter((f) => d.value(f) !== undefined);
  /** Werte nur aus Einträgen mit Uhrzeit (z. B. „Messen“) – geändert wird dort */
  const fromTimed = (f: FieldDef) => d.entry?.values[f.id] === undefined && d.value(f) !== undefined;
  const healthPills = [
    health?.restingHr !== undefined && `Ruhepuls ${health.restingHr}`,
    health?.hrv !== undefined && `HRV ${health.hrv} ms`,
    health?.steps !== undefined && `${health.steps.toLocaleString('de-DE')} Schritte`,
    health?.weight !== undefined && `${fmtLevel(health.weight)} kg`,
  ].filter(Boolean) as string[];

  // --- Toilette
  const wcFields = fieldsOf(['Stuhl – Form (Bristol)', 'Stuhl – Auffälligkeiten']);


  const moodScore = moodScoreOf(note);
  // Morgen-Check-in: Befinden und Gefühle beim Aufstehen gehören auch zur Stimmung
  const morning = dayCheckins(tracker, data.entries, day).morning;
  const wakeMoodField = byLabel('Befinden beim Aufstehen');
  const wakeFeelField = byLabel('Gefühle beim Aufstehen');
  const wakeMood = wakeMoodField && typeof morning?.values[wakeMoodField.id] === 'number' ? (morning.values[wakeMoodField.id] as number) : undefined;
  const wakeFeel = wakeFeelField && Array.isArray(morning?.values[wakeFeelField.id]) ? (morning!.values[wakeFeelField.id] as string[]) : [];
  const morningText = wakeMood !== undefined || wakeFeel.length
    ? `morgens ${[wakeMood !== undefined && wakeMoodField ? scaleLevels(wakeMoodField.config).find((l) => l.value === wakeMood)?.label ?? fmtLevel(wakeMood) : '', ...wakeFeel].filter(Boolean).join(', ')}`
    : '';
  const moodFace = moodScore ?? (wakeMood !== undefined ? wakeMood * 2 : undefined);

  const cards = [
      <DayCard
        key="mood" id="mood"
        icon={moodFace ? faceOf(moodFace) : 'face3'}
        title="Stimmung"
        filled={moodFace !== undefined}
        color={moodFace ? MOOD_COLORS[moodFace] : undefined}
        open={open.includes('mood')}
        onToggle={() => toggle('mood')}
        summary={moodScore || morningText ? [...(moodScore ? [...moodSummary(note), ...(note?.moodNote ? [note.moodNote] : [])] : []), morningText].filter(Boolean).join(' · ') : 'Antippen zum Eintragen'}
      >
        <MoodPanel day={day} morning={morningText.replace(/^morgens /, '')} />
      </DayCard>,

      <DayCard
        key="sym" id="sym"
        icon="belly"
        title="Beschwerden"
        color="#E06A78"
        filled={answered.length > 0 || bodyToday.length > 0}
        open={open.includes('sym')}
        onToggle={() => { setBodyFlow(null); toggle('sym'); }}
        hideFoot={!!bodyFlow}
        badge={withValue.length + bodyToday.length ? <span className="dc-count">{withValue.length + bodyToday.length}</span> : undefined}
        summary={withValue.length || bodyToday.length ? [...bodyToday.map((b) => bodyText(b.o)), ...withValue.map(symText)].join(' · ') : answered.length ? 'keine Beschwerden' : 'Antippen zum Eintragen'}
      >
        {bodyFlow ? (
          <BodyFlow feature={bodyFlow.feature} at={flowAt} onClose={() => setBodyFlow(null)} />
        ) : (
        <>
        <button type="button" className="btn primary big sym-add" onClick={() => setBodyFlow({})}>＋ Beschwerde am Körper</button>
        {/* HEUTE-14: nach Art getrennt wie auf „Heute“ – Kälte aus Tagebuch und Körperkarte in einer Zeile */}
        {symGroups.map((g) => (
          <div key={g.kind} className="sym-group">
            {symGroups.length > 1 && <h4 className="sym-group-title">{g.title}</h4>}
            <ul className="sym-body-list">
              {g.items.map((it) => (
                <li key={it.key}>
                  <span className="sym-body-dot" style={{ background: severityColor(it.sev) }} />
                  {it.label} {it.word}
                  {it.extra ? <small className="muted"> · {it.extra}</small> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!withValue.length && !bodyToday.length && <p className="muted">{answered.length ? (isToday ? 'Heute keine Beschwerden eingetragen.' : 'An diesem Tag keine Beschwerden eingetragen.') : 'Noch nichts eingetragen.'}</p>}
        <button
          type="button"
          className="btn big sym-compose"
          onClick={() => {
            toggle('sym');
            openCompose('symptom');
          }}
        >
          ＋ Beschwerde ohne Körperstelle eintragen
        </button>
        <p className="muted small">Eingetragen wird oben bei „Eintragen“ – so gibt es nur einen Ort. Einen Eintrag ändern: unter „Mein Tag“ antippen.</p>
        </>
        )}
      </DayCard>,

      <DayCard
        key="inf" id="inf"
        icon="sprout"
        title="Einflüsse"
        color="#7c6fd6"
        filled={infCount > 0 || dailyEvents.length > 0}
        open={open.includes('inf')}
        onToggle={() => toggle('inf')}
        badge={infCount + dailyEvents.length ? <span className="dc-count">{infCount + dailyEvents.length}</span> : undefined}
        summary={[...dailyEvents.map(withStrength), ...influence.flatMap((g) => g.items)].slice(0, 5).join(' · ') || 'Essen, Medikamente, Stress, was geholfen hat'}
      >
        {evField && evOptions.length > 0 && (
          <div className="inf-group">
            <h4><Doodle name="zap" size={18} /> {isToday ? 'Heute war' : 'An diesem Tag war'} <small className="muted">(mehrmals tippen = stärker)</small></h4>
            <div className="chips inf-chips">
              {[...new Set([...evOptions, ...dailyEvents.filter((x) => !META_EVENTS.has(normLabel(x)))])].map((o) => {
                const n = strengthOf(o);
                return (
                  <button key={o} type="button" className={`chip inf-chip lvl${n} ${n ? 'active' : ''}`} aria-pressed={n > 0} aria-label={n ? `${o}: ${STRENGTH[n]}` : o} onClick={() => cycleEvent(o)}>
                    {o}
                    {n > 0 && <span className="inf-dots" aria-hidden>{'●'.repeat(n)}{'○'.repeat(3 - n)}</span>}
                  </button>
                );
              })}
            </div>
            {addInf ? (
              <SearchOrCreate library={INFLUENCE_LIBRARY} own={evOptions} taken={dailyEvents} placeholder="Einfluss suchen oder anlegen" onPick={addInfluence} limit={200} />
            ) : (
              <button type="button" className="btn ghost small" onClick={() => setAddInf(true)}>＋ Einfluss hinzufügen</button>
            )}
          </div>
        )}
        {influence.slice(1).map((g) => (
          <div key={g.key} className="inf-group">
            <h4>
              <Doodle name={g.icon} size={18} /> {g.label}
            </h4>
            {g.items.length ? <p className="inf-items">{g.items.join(', ')}</p> : <p className="muted small">noch nichts</p>}
          </div>
        ))}
        {isToday ? (
          <p className="muted small">Essen, Medikamente und „Was hilft“ trägst du mit Uhrzeit oben unter „Eintragen“ ein.</p>
        ) : (
          <button type="button" className="btn ghost small" onClick={() => navigate(`/t/${tracker.id}/entry?d=${day}`)}>＋ Für diesen Tag nachtragen</button>
        )}
      </DayCard>,

      <DayCard
        key="sleep" id="sleep"
        icon="moon"
        title="Schlaf (letzte Nacht)"
        color="#8C9BE0"
        filled={sleepFilled}
        open={open.includes('sleep')}
        onToggle={() => toggle('sleep')}
        summary={[
          health?.sleepHours !== undefined ? `${fmtLevel(health.sleepHours)} h` : note?.sleepHours !== undefined && `${fmtLevel(note.sleepHours)} h`,
          health?.sleepStart && health?.wake && `${health.sleepStart}–${health.wake}`,
          sleepQ && sleep.quality !== undefined && `Qualität ${formatValue(sleepQ, sleep.quality)}`,
        ].filter(Boolean).join(' · ') || 'Wie hast du geschlafen?'}
      >
        <SleepPanel tracker={tracker} day={day} />
      </DayCard>,

      <DayCard key="energy" id="energy" icon="battery" title="Energie" color="#E3A93B" filled={note?.energy !== undefined} open={open.includes('energy')} onToggle={() => toggle('energy')} summary={note?.energy ? `${note.energy} von 5` : isToday ? 'Wie viel Kraft hast du heute?' : 'Wie viel Kraft hattest du?'}>
        <EnergyPanel day={day} />
      </DayCard>,

      (measureFields.length > 0 || healthPills.length > 0) && (
        <DayCard
          key="measure" id="measure"
          icon="heart"
          title="Messwerte"
          color="#C95A66"
          filled={measured.length > 0 || healthPills.length > 0}
          open={open.includes('measure')}
          onToggle={() => toggle('measure')}
          summary={[...healthPills, ...measured.map((f) => `${f.label} ${formatValue(f, d.value(f)!)}`)].join(' · ') || 'Blutdruck, Puls, Gewicht …'}
        >
          {healthPills.length > 0 ? (
            <div className="dc-pills">
              {healthPills.map((p) => (
                <span key={p}>{p}</span>
              ))}
            </div>
          ) : (
            <button type="button" className="dc-sync" onClick={() => navigate('/settings/health')}>📲 Werte vom Handy/Armband holen <span>›</span></button>
          )}
          <ul className="measure-list">
            {measureFields.map((f) => (
              <MeasureRow key={f.id} field={f} value={d.value(f)} day={day} onSave={(v) => d.set({ [f.id]: v })} />
            ))}
          </ul>
          {measureFields.some(fromTimed) && <p className="muted small">Werte mit Uhrzeit (Messen) änderst du unter „Mein Tag“.</p>}
        </DayCard>
      ),

      wcFields.length > 0 && (
        <DayCard
          key="wc" id="wc"
          icon="toilet"
          title="Toilette"
          color="#B98D6A"
          filled={wcFields.some((f) => d.value(f) !== undefined)}
          open={open.includes('wc')}
          onToggle={() => toggle('wc')}
          summary={wcFields.filter((f) => d.value(f) !== undefined).map((f) => formatValue(f, d.value(f)!)).join(' · ') || 'Stuhl nach Bristol-Skala'}
        >
          {wcFields.map((f) => (
            <div key={f.id} className="field quick-field">
              <label htmlFor={`dw-${f.id}`}>{questionFor(f.label, f.description).ask}</label>
              <FieldInput id={`dw-${f.id}`} field={f} value={d.entry?.values[f.id] ?? null} onChange={(v) => d.set({ [f.id]: v })} />
              {fromTimed(f) && <small className="muted">Aus Einträgen mit Uhrzeit: {formatValue(f, d.value(f)!)}</small>}
            </div>
          ))}
        </DayCard>
      ),

      <DayCard key="note" id="note" icon="note" title="Notiz" color="#6f9bd8" filled={!!note?.note?.trim()} open={open.includes('note')} onToggle={() => toggle('note')} summary={note?.note?.trim() || (isToday ? 'Was war heute besonders?' : 'Was war an diesem Tag besonders?')}>
        <NoteBox value={note?.note ?? ''} onSave={(v) => dispatch({ type: 'day/update', date: day, patch: { note: v } })} />
      </DayCard>,
  ];
  return <DashboardCards cards={cards} primaryTrackerId={tracker.id} day={day} />;
}

/**
 * Messwert als Listenzeile: Name + Einheit links, Wert oder gestricheltes „＋“ rechts (FB-08).
 * D-039 (N5): Das leere Feld zeigt „zuletzt 72,4 kg · gestern“ nur als grauen Platzhalter; −/+ beginnen beim letzten
 * eigenen Wert vor diesem Tag, sonst beim typischen Wert (presets.ts). Gespeichert wird nur, was getippt wurde.
 */
function MeasureRow({ field, value, day, onSave }: { field: FieldDef; value: FieldValue | undefined; day: string; onSave: (v: FieldValue | undefined) => void }) {
  const { data } = useStore();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(typeof value === 'number' ? String(value) : '');
  const preset = presetFor(field);
  const isToday = day === diaryDay(new Date());
  // Bezug: heute jetzt, an einem früheren Tag das Ende dieses Tagebuch-Tags
  const ref = isToday ? new Date() : clockOnDiaryDay(day, '03:59');
  const recent = preset && edit ? recentValues(data.entries, field.id, ref) : [];
  const last = recent.find((r) => typeof r.v === 'number');
  const { min, max, step, unit: u } = field.config;
  const start = preset ? startFor(preset, { isToday, now: new Date(), recent: recent.map((r) => r.v), min, max }) : undefined;
  const commit = () => {
    const n = Number(v.replace(',', '.'));
    onSave(v.trim() === '' || Number.isNaN(n) ? undefined : n);
    setEdit(false);
  };
  const bump = (d: number) => {
    const cur = Number(v.replace(',', '.'));
    const base = v.trim() !== '' && !Number.isNaN(cur) ? cur : typeof start === 'number' ? start : min ?? 0;
    let n = Math.round((base + d * (step ?? 1)) * 1000) / 1000;
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    setV(String(n));
  };
  const unit = u ?? '';
  return (
    <li className="measure-row">
      <span className="measure-name">
        <b>{field.label}</b>
        {unit && <small className="muted">{unit}</small>}
      </span>
      {edit ? (
        <span
          className="measure-edit"
          onBlur={(e) => {
            // −/+ halten den Fokus in der Zeile – gespeichert wird erst, wenn sie verlassen wird
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit();
          }}
        >
          {preset && (
            <button type="button" className="sr-btn" aria-label={`${field.label} weniger`} onMouseDown={(e) => e.preventDefault()} onClick={() => bump(-1)}>
              −
            </button>
          )}
          <input
            className="measure-input"
            type="text"
            inputMode="decimal"
            autoFocus
            aria-label={`${field.label}${unit ? ` in ${unit}` : ''}`}
            placeholder={last && typeof last.v === 'number' ? lastHint(last.v, last.t, unit || undefined, { day, isToday }) : undefined}
            value={v}
            onChange={(e) => setV(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
          />
          {preset && (
            <button type="button" className="sr-btn" aria-label={`${field.label} mehr`} onMouseDown={(e) => e.preventDefault()} onClick={() => bump(1)}>
              +
            </button>
          )}
        </span>
      ) : typeof value === 'number' ? (
        <button type="button" className="measure-value" aria-label={`${field.label} ${fmtLevel(value)} ändern`} onClick={() => { setV(String(value)); setEdit(true); }}>
          {fmtLevel(value)} <small>{unit}</small>
        </button>
      ) : (
        <button type="button" className="measure-add" aria-label={`${field.label} eintragen`} onClick={() => setEdit(true)}>＋</button>
      )}
    </li>
  );
}

function NoteBox({ value, onSave, placeholder = 'z. B. lange im Zug gesessen, Streit, gut gelaunt nach dem Sport …' }: { value: string; onSave: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(value);
  return (
    <div className="note-box" data-dirty={v !== value ? 'true' : undefined}>
      <textarea rows={3} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} placeholder={placeholder} aria-label={placeholder.startsWith('Notiz zur') ? 'Notiz zur Stimmung' : 'Notiz'} />
      <button type="button" className="btn primary" disabled={v === value} onClick={() => onSave(v)}>Speichern</button>
    </div>
  );
}
