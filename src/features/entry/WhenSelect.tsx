import { useState } from 'react';
import { useEntryClock, useEntryDay } from '../../components/entryContext';
import { TapTimeInput } from '../../components/fieldInputs';
import { isFoodField } from '../../core/analysis/foodGroups';
import { entryTime } from '../../core/diary/entryTime';
import { mainTracker } from '../../core/diary/mainTracker';
import { WHEN_CHOICES, atStart, defaultWhen, isFuture, needsClock, whenDate, whenSaveDate, type When } from '../../core/diary/when';
import { diaryDay } from '../../core/model/dates';
import { useStore } from '../../state/store';

/** Zeitpunkt eines neuen Eintrags in der Speichern-Leiste (F2, D-039 (4)) – Zustand für {@link WhenSelect}. */
export interface WhenState {
  kind?: string;
  /** Tagebuch-Tag, in den eingetragen wird */
  day: string;
  /** Ist es der heutige Tagebuch-Tag? */
  isToday: boolean;
  /** Feste Uhrzeit aus der Tagesansicht (D-032) */
  fixed?: string;
  when: When;
  set(w: When): void;
  /** Nach dem Speichern: wieder „Jetzt“ bzw. die übliche Zeit des Moments */
  reset(): void;
  /** Zeitpunkt beim letzten Zeichnen (Anzeige, Bezug) – null, solange eine Uhrzeit fehlt */
  at: Date | null;
  /** Zeitpunkt zum Speichern, beim Tipp berechnet („Jetzt“ = jetzt, auch nach 04:00) – null, solange eine Uhrzeit fehlt */
  atSave(): Date | null;
  /** Gewählte Uhrzeit liegt nach jetzt (gesperrt, mit Hinweis) */
  future: boolean;
  /** Kann gespeichert werden? */
  ready: boolean;
  /** Bezug für „zuletzt …“ und Startwerte: der Zeitpunkt, sonst wie früher (Moment-Uhrzeit bzw. 12 Uhr) */
  ref: Date;
  /** Startwert des Rads von „um …“ */
  start(): string;
}

/**
 * Zeitpunkt-Zustand für ein Formular. `kind`: Moment bzw. Art („morning“, „meal“, „symptom“ …).
 * Liest Tag und feste Uhrzeit aus dem EntryDayProvider darüber.
 */
export function useWhen(kind?: string): WhenState {
  const { data } = useStore();
  const day = useEntryDay();
  const fixed = useEntryClock();
  const now = new Date();
  const isToday = day === diaryDay(now);
  const [state, setState] = useState<{ day: string; kind?: string; when: When }>(() => ({ day, kind, when: defaultWhen(kind, isToday) }));
  // anderer Tag oder andere Art (z. B. vom Morgen zu „Medizin“ gewechselt): wieder von vorn –
  // sonst gälte beim Nachtragen die übliche Zeit des Morgens (08:00) still auch für ein Ereignis
  const when = state.day === day && state.kind === kind ? state.when : defaultWhen(kind, isToday);
  const set = (w: When) => setState({ day, kind, when: w });
  const at = whenDate(day, when, now, fixed);
  const future = !!at && !fixed && isFuture(at, now);
  const start = () => {
    const t = mainTracker(data.trackers);
    const food = kind === 'meal' && t ? t.fields.filter((f) => isFoodField(f) && /gegessen|essen/i.test(f.label)) : [];
    const meals = food.length
      ? data.entries.filter((e) => e.trackerId === t!.id && food.some((f) => typeof e.values[f.id] === 'string' && e.values[f.id])).map((e) => new Date(e.timestamp))
      : [];
    return atStart(kind, { isToday, now: new Date(), meals });
  };
  return {
    kind,
    day,
    isToday,
    fixed,
    when,
    set,
    reset: () => setState({ day, kind, when: defaultWhen(kind, isToday) }),
    at,
    atSave: () => whenSaveDate(day, when, new Date(), fixed),
    future,
    ready: !!at && !future,
    ref: at ?? entryTime(day, kind, 0, now, fixed),
    start,
  };
}

/**
 * Zeitpunkt in der Speichern-Leiste (F2):
 * - feste Uhrzeit (Tipp in der 24-Stunden-Ansicht, D-032): nur „um 14:15“
 * - heute: „Jetzt · vor 15 Min · … · um …“; „um …“ zeigt ein Uhrzeit-Rad, Zukunft gesperrt
 * - früherer Tag: nur „um“ mit Uhrzeit – bei Morgen, Mittag, Abend sichtbar die übliche Zeit, bei Ereignissen
 *   „Uhrzeit wählen“ (ein Tipp setzt den Startwert)
 */
export function WhenSelect({ w }: { w: WhenState }) {
  if (w.fixed)
    return (
      <span className="mc-when mc-at" aria-label={`Zeitpunkt: um ${w.fixed}`}>
        um {w.fixed}
      </span>
    );
  const missing = !w.when.clock;
  const wheel = (
    <TapTimeInput
      label={missing ? 'Uhrzeit wählen' : 'Uhrzeit'}
      value={w.when.clock ?? ''}
      onChange={(c) => w.set({ key: 'at', clock: c || undefined })}
      start={w.start}
      clearable={false}
    />
  );
  const hints = (
    <>
      {w.future && (
        <small className="mc-when-hint error" role="alert">
          liegt in der Zukunft
        </small>
      )}
      {/* Platz bleibt nach dem Tipp reserviert: Verschwände der Hinweis, rutschte das Feld unter dem Finger weg und
          der Klick aus dem Tipp träfe ein anderes Element (Review: zweites Symptom gewählt) */}
      {!w.isToday && needsClock(w.kind, w.isToday) && (
        <small className={`mc-when-hint ${missing ? '' : 'mc-when-hint-off'}`} aria-hidden={!missing || undefined}>
          Uhrzeit wählen
        </small>
      )}
    </>
  );
  if (!w.isToday)
    return (
      <span className="mc-when mc-when-at">
        <span className="mc-when-um" aria-hidden>
          um
        </span>
        {wheel}
        {hints}
      </span>
    );
  return (
    <span className={`mc-when ${w.when.key === 'at' ? 'mc-when-at' : ''}`}>
      <label>
        <span className="sr-only">Zeitpunkt</span>
        <select
          value={w.when.key}
          onChange={(e) => {
            const key = e.target.value;
            // „um …“: das Rad beginnt beim Startwert (sichtbar, änderbar) – wie ein Tipp auf ein leeres Uhrzeitfeld
            w.set(key === 'at' ? { key, clock: w.when.clock ?? w.start() } : { key });
          }}
        >
          {WHEN_CHOICES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      {w.when.key === 'at' && wheel}
      {hints}
    </span>
  );
}
