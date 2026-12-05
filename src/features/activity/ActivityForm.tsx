import { useEffect, useMemo, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { NoteLine } from '../../components/NoteLine';
import { askConfirm } from '../../components/confirm';
import { useEntryClock, useEntryDay, useEntryDraft } from '../../components/entryContext';
import {
  DURATION_CHIPS,
  EFFORTS,
  PLACES,
  activityEntry,
  activityIcon,
  activityNames,
  allActivityNames,
  ACTIVITY_WHEEL_START,
  defaultActivityStart,
  durationText,
  endedNowStart,
  finishActivity,
  lastActivityMinutes,
  minutesBetween,
  runningActivities,
  untilPreset,
  withActivity,
} from '../../core/diary/activities';
import { TapTimeInput } from '../../components/fieldInputs';
import { clockOnDiaryDay } from '../../core/diary/entryTime';
import { normLabel } from '../../core/fields/labels';
import { diaryDay, entryDay, formatClock } from '../../core/model/dates';
import type { Activity, ActivityEffort, ActivityPlace, Entry, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';

type DurMode = 'chip' | 'until' | 'ongoing' | null;


/**
 * D-030: Aktivität eintragen oder ändern – Was? Wann? Wie lange? Wie anstrengend? Wo? Notiz.
 * Ein Tipp auf einen Namen genügt; alles andere ist freiwillig. Der Tag ist immer der Tagebuch-Tag
 * (beim Nachtragen der gewählte Tag), nur die Uhrzeit wird gewählt.
 */
export function ActivityForm({
  tracker,
  entry,
  onSaved,
  onCancel,
  onDeleted,
}: {
  tracker: Tracker;
  /** vorhandene Aktivität ändern */
  entry?: Entry;
  onSaved: (entry: Entry) => void;
  onCancel?: () => void;
  onDeleted?: () => void;
}) {
  const { data, dispatch } = useStore();
  const now = new Date();
  const ctxDay = useEntryDay();
  const ctxClock = useEntryClock();
  // D-034: Entwurf aus der Tagesansicht – Beginn und Dauer kommen daraus und gehen dorthin zurück
  const ctxDraft = useEntryDraft();
  const draft = entry ? undefined : ctxDraft;
  const day = entry ? entryDay(entry.timestamp) : ctxDay;
  const a = entry?.activity;
  const startDefault = useMemo(() => {
    if (draft) return draft.start;
    // Review K1, D-039 (4): früherer Tag ohne Uhrzeit – Beginn leer, bis man ihn wählt (kein erfundenes 12:00)
    const d = entry ? new Date(entry.timestamp) : defaultActivityStart(ctxDay, new Date(), ctxClock);
    return d ? formatClock(d) : '';
  },
    // nur beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [name, setName] = useState(a?.name ?? '');
  const [own, setOwn] = useState<string | null>(null);
  const [start, setStart] = useState(startDefault);
  /** Beginn von Hand geändert – dann rechnet die Dauer ihn nicht mehr um (T6) */
  const [startTouched, setStartTouched] = useState(false);
  const initMinutes = a?.minutes ?? draft?.minutes;
  const initStart = entry ? new Date(entry.timestamp) : draft ? clockOnDiaryDay(day, draft.start) : null;
  const [mode, setMode] = useState<DurMode>(initMinutes ? (DURATION_CHIPS.includes(initMinutes) ? 'chip' : 'until') : a?.ongoing ? 'ongoing' : null);
  const [minutes, setMinutes] = useState<number | undefined>(initMinutes);
  const [until, setUntil] = useState(() => (initStart && initMinutes && !DURATION_CHIPS.includes(initMinutes) ? formatClock(new Date(initStart.getTime() + initMinutes * 60000)) : ''));
  /** K1: „bis“ (und der Beginn) kommen aus der Vorbelegung von „bis …“ – nicht von Hand gesetzt */
  const [untilAuto, setUntilAuto] = useState(false);
  const [effort, setEffort] = useState<ActivityEffort | undefined>(a?.effort);
  const [place, setPlace] = useState<ActivityPlace | undefined>(a?.place);
  const [note, setNote] = useState(a?.note ?? '');
  const [tried, setTried] = useState(false);

  const names = useMemo(() => {
    const list = activityNames(data.entries, new Date());
    // eigener oder aktueller Name steht vorne, auch wenn er (noch) nicht unter den häufigsten ist
    return name && !list.some((n) => normLabel(n) === normLabel(name)) ? [name, ...list] : list;
  }, [data.entries, name]);
  const allNames = useMemo(() => allActivityNames(data.entries, new Date()), [data.entries]);
  /** Eingetippter eigener Name – bekannter Name bevorzugt, erster Buchstabe groß */
  const ownName = (v: string | null): string | null => {
    const t = (v ?? '').trim().replace(/\s+/g, ' ');
    if (!t) return null;
    return allNames.find((n) => normLabel(n) === normLabel(t)) ?? t.replace(/^./, (c) => c.toLocaleUpperCase('de-DE'));
  };
  // EINTRAG-5: ein eingetippter, aber nicht „übernommener“ Name zählt trotzdem
  const typed = ownName(own);
  const effName = typed ?? name;

  const startAt = /^\d{2}:\d{2}$/.test(start) ? clockOnDiaryDay(day, start) : null;
  const isToday = day === diaryDay(now);
  // „läuft noch“ nur heute und wenn der Beginn nicht in der Zukunft liegt
  const canOngoing = isToday && !!startAt && startAt.getTime() <= now.getTime();
  const untilMinutes = mode === 'until' && startAt && until ? minutesBetween(startAt, until) : null;
  /** gewählte Dauer (für den Entwurf im Raster) */
  const effMinutes = mode === 'chip' ? minutes : mode === 'until' ? untilMinutes ?? undefined : undefined;
  /** D-034: Änderung im Formular → Entwurf im Raster */
  const sendDraft = (s: string, m: number | undefined) => {
    if (draft && /^\d{2}:\d{2}$/.test(s)) draft.onChange(s, m);
  };
  /** D-034: Entwurf im Raster gezogen → Formular (Dauer als Knopf oder „bis …“) */
  useEffect(() => {
    if (!draft) return;
    if (draft.start !== start) setStart(draft.start);
    const m = draft.minutes;
    // KALENDER D1: Dauer, die das Formular beim NEUEN Beginn hätte – nicht effMinutes, das noch vom alten
    // Beginn kommt (sonst bliebe „bis …“ stehen und ein versetzter Entwurf änderte still seine Dauer)
    const formMinutes = mode === 'chip' ? minutes : mode === 'until' && until ? minutesBetween(clockOnDiaryDay(day, draft.start), until) ?? undefined : undefined;
    if (m === formMinutes) return;
    if (m === undefined) {
      if (mode === 'chip' || mode === 'until') setMode(null);
      setMinutes(undefined);
    } else if (DURATION_CHIPS.includes(m)) {
      setMode('chip');
      setMinutes(m);
    } else {
      setMode('until');
      setUntil(formatClock(new Date(clockOnDiaryDay(day, draft.start).getTime() + m * 60000)));
    }
    // nur wenn sich der Entwurf ändert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.start, draft?.minutes]);
  /**
   * T6: heute neu eingetragen, ohne feste Uhrzeit (nicht aus der Tagesansicht) und Beginn nicht angefasst:
   * eine gewählte Dauer heißt „gerade zu Ende“ – der Beginn rückt zurück (3 Std um 15:00 → ab 12:00).
   */
  const autoStart = !entry && !ctxClock && isToday && !startTouched;
  const pickDuration = (m: number | undefined) => {
    if (!autoStart) return;
    const s = m ? endedNowStart(day, new Date(), m) : null;
    setStart(s ? formatClock(s) : startDefault);
    // Review K1: der Beginn springt zurück – ein „bis“ von vorhin passt nicht mehr dazu (sonst „= 2 Min“)
    setUntil('');
    setUntilAuto(false);
  };
  /**
   * K1 (D-039): Startwerte für „bis …“ mit der letzten Dauer derselben Aktivität (sonst 30 Min) – heute mit
   * unberührtem Beginn setzt „bis …“ Ende = jetzt und Beginn = jetzt − Dauer, sonst startet das Rad bei Beginn + Dauer.
   */
  const untilFor = (auto: boolean) => {
    const t = new Date();
    return untilPreset(day, t, { start: startAt, auto, minutes: lastActivityMinutes(data.entries, effName, startAt ?? t) });
  };
  /** K1: heute, Beginn unberührt – „bis …“ heißt „gerade zu Ende“ (wie die Dauer-Knöpfe) */
  const applyUntilPreset = () => {
    const p = untilFor(true);
    if (!p?.start) return false;
    setStart(formatClock(p.start));
    setUntil(p.until);
    setUntilAuto(true);
    return true;
  };
  // Review K1: Aktivität erst nach „bis …“ gewählt – solange nichts von Hand geändert ist, mit ihrer letzten Dauer neu rechnen
  useEffect(() => {
    if (mode === 'until' && untilAuto && autoStart) applyUntilPreset();
    // nur wenn sich die gewählte Aktivität ändert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effName]);
  const chipEnd = mode === 'chip' && minutes && startAt ? new Date(startAt.getTime() + minutes * 60000) : null;
  const untilEnd = mode === 'until' && startAt && untilMinutes ? new Date(startAt.getTime() + untilMinutes * 60000) : null;
  // D-039 (7): ein Ende in der Zukunft ist fast nie gemeint – Hinweis bei den Knöpfen und bei „bis“
  const inFuture = !!(chipEnd ?? untilEnd) && (chipEnd ?? untilEnd)!.getTime() > now.getTime() + 5 * 60000;

  let error: string | null = null;
  if (!effName.trim()) error = 'Bitte wähle, was du gemacht hast';
  else if (!startAt) error = 'Bitte gib an, wann es losging';
  else if (mode === 'until' && until && untilMinutes === null) error = until < start ? 'Ende liegt vor dem Beginn' : 'Länger als 16 Std? Bitte prüfen';
  else if (mode === 'ongoing' && !canOngoing) error = 'Beginn liegt noch in der Zukunft';

  const activity = (): Partial<Activity> => ({
    name: effName,
    ...(mode === 'chip' && minutes ? { minutes } : {}),
    ...(mode === 'until' && untilMinutes ? { minutes: untilMinutes } : {}),
    ...(mode === 'ongoing' ? { ongoing: true } : {}),
    effort,
    place,
    note,
  });

  // EINTRAG-9: dieselbe Aktivität läuft schon (meist vergessen) – Hinweis statt einer zweiten Leiste
  const alreadyRunning =
    !entry && mode === 'ongoing' && effName.trim()
      ? runningActivities(data.entries.filter((e) => e.trackerId === tracker.id), now).find((e) => normLabel(e.activity?.name ?? '') === normLabel(effName))
      : undefined;
  const endRunning = () => {
    if (!alreadyRunning) return;
    const next = finishActivity(alreadyRunning, new Date());
    dispatch({ type: 'entry/save', entry: next });
    onSaved(next);
  };

  const save = () => {
    setTried(true);
    if (error || !startAt) return;
    // EINTRAG-1: inzwischen über die Leiste beendet, das Formular steht aber noch auf „läuft noch“ –
    // die gesetzte Dauer behalten, statt die Aktivität still wieder laufen zu lassen
    const stored = entry ? data.entries.find((e) => e.id === entry.id) : undefined;
    const endedMeanwhile = !!entry?.activity?.ongoing && mode === 'ongoing' && !!stored?.activity && !stored.activity.ongoing && !!stored.activity.minutes;
    if (endedMeanwhile && stored) {
      const { ongoing: _o, ...rest } = activity();
      const ts = start === startDefault ? stored.timestamp : startAt.toISOString();
      const next = withActivity(tracker, stored, { ...rest, minutes: stored.activity!.minutes }, ts);
      if (!next) return;
      dispatch({ type: 'entry/save', entry: next });
      onSaved(next);
      return;
    }
    // unveränderte Uhrzeit: Zeitpunkt genau behalten (Sekunden)
    const ts = entry && start === startDefault ? entry.timestamp : startAt.toISOString();
    const next = entry ? withActivity(tracker, entry, activity(), ts) : activityEntry(tracker, { timestamp: ts, activity: activity() });
    if (!next) return;
    dispatch({ type: 'entry/save', entry: next });
    onSaved(next);
  };
  /**
   * „Beenden“: erst alles übernehmen, was im Formular geändert wurde (Name, Beginn, Anstrengung, Ort,
   * Notiz), dann das Ende setzen – wie die Leiste höchstens 16 Std nach dem Beginn.
   */
  const finish = () => {
    if (!entry) return;
    setTried(true);
    if (!effName.trim() || !startAt) return;
    const ts = start === startDefault ? entry.timestamp : startAt.toISOString();
    const { minutes: _m, ...rest } = activity();
    const edited = withActivity(tracker, entry, { ...rest, ongoing: true }, ts);
    const next = finishActivity(edited, new Date());
    dispatch({ type: 'entry/save', entry: next });
    onSaved(next);
  };
  const remove = async () => {
    if (!entry || !(await askConfirm('Diese Aktivität löschen?', { okLabel: 'Löschen' }))) return;
    dispatch({ type: 'entry/delete', id: entry.id });
    onDeleted?.();
  };
  const pickOwn = () => {
    const v = ownName(own);
    if (!v) return;
    setName(v);
    setOwn(null);
  };

  return (
    <form
      className="act-form"
      aria-label={entry ? 'Aktivität ändern' : 'Aktivität eintragen'}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <fieldset className="act-sec">
        <legend>Was?</legend>
        <div className="act-names">
          {names.map((n) => {
            // R-2: die letzte Wahl gilt – solange ein eigener Name getippt ist, ist kein Chip gewählt;
            // ein Chip danach schließt das Eigene (sonst würde das Getippte still gespeichert)
            const on = !typed && normLabel(n) === normLabel(name);
            return (
              <button
                key={n}
                type="button"
                className={`act-name ${on ? 'on' : ''}`}
                aria-pressed={on}
                onClick={() => {
                  setName(on ? '' : n);
                  setOwn(null);
                }}
              >
                <Doodle name={activityIcon(n)} size={18} /> {n}
              </button>
            );
          })}
          {own === null && (
            <button type="button" className="act-name own" onClick={() => setOwn('')}>
              ＋ Eigenes
            </button>
          )}
        </div>
        {own !== null && (
          <div className="act-own">
            <label className="sr-only" htmlFor="act-own">Eigene Aktivität</label>
            <input
              id="act-own"
              type="text"
              list="act-own-list"
              value={own}
              autoFocus
              maxLength={60}
              placeholder="z. B. Langlauf"
              enterKeyHint="done"
              onChange={(e) => setOwn(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  pickOwn();
                }
              }}
            />
            <datalist id="act-own-list">
              {allNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <button type="button" className="btn small" onClick={pickOwn} disabled={!own.trim()}>
              Übernehmen
            </button>
          </div>
        )}
        {tried && !effName.trim() && <small className="error act-err">Bitte wähle, was du gemacht hast</small>}
      </fieldset>

      <div className="act-sec act-when">
        <label htmlFor="act-start">Wann ging es los?</label>
        {/* Review K1: früherer Tag – leer, bis man tippt; der Tipp setzt 12:00 sichtbar (mit ✕) */}
        <TapTimeInput
          id="act-start"
          value={start}
          start={() => startDefault || ACTIVITY_WHEEL_START}
          clearable={!startDefault}
          clearLabel="Beginn entfernen"
          onChange={(v) => {
            setStartTouched(true);
            setUntilAuto(false);
            setStart(v);
            sendDraft(v, effMinutes);
          }}
        />
      </div>

      <fieldset className="act-sec">
        <legend>Wie lange?</legend>
        <div className="act-chips">
          {DURATION_CHIPS.map((m) => {
            const on = mode === 'chip' && minutes === m;
            return (
              <button
                key={m}
                type="button"
                className={`act-chip ${on ? 'on' : ''}`}
                aria-pressed={on}
                onClick={() => {
                  setMode(on ? null : 'chip');
                  setMinutes(on ? undefined : m);
                  pickDuration(on ? undefined : m);
                  sendDraft(start, on ? undefined : m);
                }}
              >
                {durationText(m)}
              </button>
            );
          })}
          <button
            type="button"
            className={`act-chip ${mode === 'until' ? 'on' : ''}`}
            aria-pressed={mode === 'until'}
            onClick={() => {
              setMode(mode === 'until' ? null : 'until');
              pickDuration(undefined);
              // D-034: „bis …“ beginnt beim Ende des Entwurfs (die Länge bleibt)
              if (mode !== 'until' && draft && startAt && effMinutes) setUntil(formatClock(new Date(startAt.getTime() + effMinutes * 60000)));
              // K1: heute, Beginn unberührt – jedes Mal neu (pickDuration hat ein altes „bis“ geleert)
              else if (mode !== 'until' && autoStart) applyUntilPreset();
              else if (mode === 'until') sendDraft(start, undefined);
            }}
          >
            bis …
          </button>
          {(canOngoing || mode === 'ongoing') && (
            <button
              type="button"
              className={`act-chip ${mode === 'ongoing' ? 'on' : ''}`}
              aria-pressed={mode === 'ongoing'}
              onClick={() => {
                setMode(mode === 'ongoing' ? null : 'ongoing');
                pickDuration(undefined);
                sendDraft(start, undefined);
              }}
            >
              läuft noch
            </button>
          )}
        </div>
        {mode === 'until' && (
          <div className="act-until">
            <label htmlFor="act-until">bis</label>
            {/* K1: ein Tipp auf das leere Feld setzt Beginn + letzte Dauer (sonst + 30 Min) – sichtbar, mit ✕ */}
            <TapTimeInput
              id="act-until"
              value={until}
              start={() => untilFor(false)?.until}
              clearLabel="Ende entfernen"
              onChange={(v) => {
                setUntil(v);
                setUntilAuto(false);
                const m = startAt && v ? minutesBetween(startAt, v) : null;
                if (m !== null) sendDraft(start, m);
              }}
            />
            {untilMinutes !== null && <small className="muted">= {durationText(untilMinutes)}</small>}
          </div>
        )}
        {untilEnd && inFuture && (
          <small className="act-span warn" role="status">
            bis {formatClock(untilEnd)} – das liegt noch in der Zukunft. Stimmt die Uhrzeit?
          </small>
        )}
        {chipEnd && startAt && (
          <small className={`act-span ${inFuture ? 'warn' : 'muted'}`} role={inFuture ? 'status' : undefined}>
            von {formatClock(startAt)} bis {formatClock(chipEnd)}
            {inFuture ? ' – das liegt noch in der Zukunft. Stimmt der Beginn?' : ''}
          </small>
        )}
        {mode === 'ongoing' && !alreadyRunning && <small className="muted">Du kannst sie später mit „Beenden“ abschließen.</small>}
        {alreadyRunning && (
          <div className="act-dup" role="status">
            <span>
              {alreadyRunning.activity?.name} läuft schon seit {formatClock(new Date(alreadyRunning.timestamp))}.
            </span>
            <button type="button" className="btn small" onClick={endRunning}>
              Die beenden
            </button>
          </div>
        )}
        {error && error !== 'Bitte wähle, was du gemacht hast' && (tried || mode === 'until') && <small className="error act-err">{error}</small>}
      </fieldset>

      <div className="act-sec">
        <span className="act-sec-title" id="act-effort" aria-hidden>Wie anstrengend?</span>
        {/* neutrale Wörter statt Farben: Anstrengung ist weder gut noch schlecht */}
        <div className="act-effort" role="radiogroup" aria-label="Wie anstrengend?">
          {EFFORTS.map((x) => {
            const on = effort === x.id;
            return (
              <button key={x.id} type="button" role="radio" aria-checked={on} aria-label={`Wie anstrengend?: ${x.label}`} className={`act-chip ${on ? 'on' : ''}`} onClick={() => setEffort(on ? undefined : x.id)}>
                {x.label}
              </button>
            );
          })}
        </div>
      </div>

      <fieldset className="act-sec">
        <legend className="sr-only">Wo?</legend>
        <div className="act-place">
          {PLACES.map((p) => {
            const on = place === p.id;
            return (
              <button key={p.id} type="button" className={`act-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setPlace(on ? undefined : p.id)}>
                {p.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <NoteLine id="act-note" label="Notiz zur Aktivität" value={note} onChange={setNote} placeholder="z. B. „Neuschnee, viel Sonne“" />

      {/* HEUTE-7: Löschen am Ende des Formulars, nicht in der klebenden Leiste – die bleibt einzeilig */}
      {entry && (
        <button type="button" className="btn ghost small danger act-delete" onClick={remove}>
          Diese Aktivität löschen
        </button>
      )}

      <div className="mc-save act-save">
        {entry && a?.ongoing && (
          <button type="button" className="btn small act-finish" onClick={finish}>
            Beenden
          </button>
        )}
        {entry && onCancel && (
          <button type="button" className="btn ghost small" onClick={onCancel}>
            Abbrechen
          </button>
        )}
        <button type="submit" className="btn primary">
          Speichern
        </button>
      </div>
    </form>
  );
}
