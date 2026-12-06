import { useEffect, useMemo, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { TapTimeInput } from '../../components/fieldInputs';
import { askConfirm } from '../../components/confirm';
import { clockOnDiaryDay } from '../../core/diary/entryTime';
import { isFuture, savedAtText } from '../../core/diary/when';
import { diaryDay, formatClock } from '../../core/model/dates';
import { useWhen, type WhenState } from '../entry/WhenSelect';
import { activityText } from '../../core/diary/activities';
import { MEASURE_HINT, MEASURE_LABELS, TOILET_EVENT, TOILET_HINT, TOILET_LABELS } from '../../core/diary/extras';
import { FAVORITE_ICON, favoriteValues, favorites, type Favorite } from '../../core/diary/favorites';
import type { CheckinKey, MomentKey } from '../../core/diary/moments';
import { uid } from '../../core/model/id';
import type { Entry, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { ActivityForm } from '../activity/ActivityForm';
import { FieldsCard } from './FieldsCard';
import { HelperCard } from './HelperCard';
import { MomentCard, type SavedNote } from './MomentCard';
import { QuickCheck } from './QuickCheck';

export type ComposerExtra = 'activity' | 'symptom' | 'meal' | 'med' | 'help' | 'toilet' | 'measure';
export type ComposerTab = CheckinKey | ComposerExtra;

/**
 * Das Eingabe-Formular einer Art (Morgen, Mittag, Abend, Aktivität, Beschwerde, Essen, Medizin,
 * Was hilft, Toilette, Messen) – dieselben Bausteine auf „Heute“ und im Fenster der
 * 24-Stunden-Ansicht (D-032). Tag und Uhrzeit kommen aus dem EntryDayProvider darüber.
 */
export function ComposerBody({
  tracker,
  tab,
  editing,
  onSaved,
  onCancel,
}: {
  tracker: Tracker;
  tab: ComposerTab;
  /** Eintrag, der gerade geändert wird */
  editing?: Entry | null;
  onSaved: (s: SavedNote) => void;
  onCancel: () => void;
}) {
  const { data } = useStore();
  // N6: Favoriten und Speichern-Leiste von Essen/Medizin teilen sich den Zeitpunkt
  const when = useWhen(tab);
  // K3 (Review): zuerst, was es um die Uhrzeit der Leiste schon gab (beim Nachtragen ohne gewählte Uhrzeit nur nach
  // Häufigkeit); erst je Art auswählen, dann auf 6 kürzen – sonst fiele ein Mittel hinter häufiges Essen zurück
  const favClock = when.fixed ?? (when.at ? formatClock(when.at) : undefined);
  const favs = useMemo(() => favorites(tracker, data.entries, new Date(), 50, favClock), [tracker, data.entries, favClock]);
  const favFor = tab === 'meal' || tab === 'med' ? favs.filter((f) => (tab === 'med') === (f.kind === 'med')).slice(0, 6) : [];

  if (tab === 'midday' || tab === 'symptom')
    // Mittag und Beschwerde: dieselben Kacheln zum Eintragen und zum Ändern
    return (
      <QuickCheck
        key={`${tab}-${editing?.id ?? 'new'}`}
        tracker={tracker}
        momentKey={tab === 'midday' ? 'midday' : undefined}
        entry={editing ?? undefined}
        onCancel={onCancel}
        onSaved={onSaved}
      />
    );
  if (tab === 'activity')
    return (
      <ActivityForm
        key={`activity-${editing?.id ?? 'new'}`}
        tracker={tracker}
        entry={editing?.activity ? editing : undefined}
        onSaved={(entry) => onSaved({ entry, changes: [], hint: entry.activity ? activityText(entry.activity, { withNote: true }) : null })}
        onCancel={onCancel}
        onDeleted={onCancel}
      />
    );
  if (tab === 'help') return <HelperCard tracker={tracker} onSaved={onSaved} />;
  if (tab === 'toilet') return <FieldsCard key="toilet" kind="toilet" tracker={tracker} event={TOILET_EVENT} labels={TOILET_LABELS} hint={TOILET_HINT} onSaved={onSaved} />;
  if (tab === 'measure') return <FieldsCard key="measure" kind="measure" tracker={tracker} labels={MEASURE_LABELS} hint={MEASURE_HINT} onSaved={onSaved} />;
  return (
    <>
      {favFor.length > 0 && <QuickFavorites tracker={tracker} tab={tab} favs={favFor} when={when} />}
      <MomentCard
        key={`${tab}-${editing?.id ?? 'new'}`}
        bare
        tracker={tracker}
        momentKey={tab as MomentKey}
        entry={editing ?? undefined}
        icon=""
        title=""
        open
        closeOnSave={false}
        onSaved={onSaved}
        onCancel={onCancel}
        when={tab === 'meal' || tab === 'med' ? when : undefined}
      />
    </>
  );
}

/**
 * N6 (D-039): „Schon öfter gegessen/genommen“ – ein Tipp trägt zu der Zeit ein, die in der Speichern-Leiste steht
 * (F2), nicht immer „jetzt“. Danach 10 s „Eingetragen · 14:05 · Zeit ändern · Rückgängig“; derselbe Chip innerhalb
 * von 10 s fragt „Noch einmal eintragen?“. Beim Nachtragen ohne gewählte Uhrzeit fragt der Chip zuerst nach ihr.
 */
function QuickFavorites({ tracker, tab, favs, when }: { tracker: Tracker; tab: ComposerTab; favs: Favorite[]; when: WhenState }) {
  const { dispatch } = useStore();
  const keyOf = (f: Favorite) => `${f.fieldId}|${f.text}`;
  /** zuletzt per Tipp eingetragen (Monotonuhr – unabhängig von der Uhrzeit des Tagebuchs) */
  const [done, setDone] = useState<{ entry: Entry; key: string; text: string; tapped: number; undone?: boolean } | null>(null);
  const [changing, setChanging] = useState(false);
  const [changeFuture, setChangeFuture] = useState(false);
  /** Favorit, der auf eine Uhrzeit wartet (Nachtragen) */
  const [ask, setAsk] = useState<Favorite | null>(null);
  useEffect(() => {
    if (!done || changing) return;
    const t = window.setTimeout(() => setDone(null), FAV_FEEDBACK_MS);
    return () => window.clearTimeout(t);
  }, [done, changing]);

  const store = (f: Favorite) => {
    const at = when.atSave();
    if (!at || !when.ready) return;
    const entry: Entry = { id: uid(), trackerId: tracker.id, timestamp: at.toISOString(), values: favoriteValues(tracker, f) };
    dispatch({ type: 'entry/save', entry });
    setDone({ entry, key: keyOf(f), text: f.text, tapped: performance.now() });
    setChanging(false);
    setAsk(null);
  };
  const tap = async (f: Favorite) => {
    if (!when.ready) {
      setAsk(f);
      return;
    }
    if (done && !done.undone && done.key === keyOf(f) && performance.now() - done.tapped < FAV_FEEDBACK_MS && !(await askConfirm(`„${f.text}“ noch einmal eintragen?`, { okLabel: 'Noch einmal eintragen', danger: false }))) return;
    store(f);
  };
  const changeTime = (clock: string) => {
    if (!done || !clock) return;
    const ts = clockOnDiaryDay(diaryDay(new Date(done.entry.timestamp)), clock);
    const future = isFuture(ts, new Date());
    setChangeFuture(future);
    if (future) return;
    const entry = { ...done.entry, timestamp: ts.toISOString() };
    dispatch({ type: 'entry/save', entry });
    setDone({ ...done, entry });
  };
  return (
    <div className="fav-inline">
      <small className="muted">{tab === 'med' ? 'Schon öfter genommen' : 'Schon öfter gegessen'} – antippen trägt es ein (Zeitpunkt wie unten):</small>
      <div className="fav-chips">
        {favs.map((f) => (
          <button key={keyOf(f)} type="button" className={`fav-chip ${ask && keyOf(ask) === keyOf(f) ? 'on' : ''}`} onClick={() => void tap(f)}>
            <Doodle name={FAVORITE_ICON[f.kind]} size={20} /> {f.text}
          </button>
        ))}
      </div>
      {ask && (
        <div className="fav-ask" role="group" aria-label="Uhrzeit für den Eintrag">
          <span>
            Wann war „{ask.text}“? <span className="muted">um</span>
          </span>
          <TapTimeInput label="Uhrzeit wählen" value={when.when.clock ?? ''} onChange={(c) => when.set({ key: 'at', clock: c || undefined })} start={when.start} clearable={false} />
          {when.future && <small className="error">liegt in der Zukunft</small>}
          <button type="button" className="btn primary small" disabled={!when.ready} onClick={() => store(ask)}>
            Eintragen
          </button>
          <button type="button" className="btn ghost small" onClick={() => setAsk(null)}>
            Abbrechen
          </button>
        </div>
      )}
      {done && (
        <div className="fav-done" role="status">
          {done.undone ? (
            <strong>Rückgängig gemacht – „{done.text}“ ist entfernt.</strong>
          ) : (
            <>
              <strong>Eingetragen · {savedAtText(new Date(done.entry.timestamp), new Date())}</strong>
              <small className="muted">{done.text}</small>
              {changing ? (
                <>
                  <TapTimeInput label="Uhrzeit ändern" value={formatClock(new Date(done.entry.timestamp))} onChange={changeTime} clearable={false} />
                  {changeFuture && <small className="error">liegt in der Zukunft</small>}
                  <button type="button" className="btn ghost small" onClick={() => setChanging(false)}>
                    Fertig
                  </button>
                </>
              ) : (
                <button type="button" className="btn ghost small" onClick={() => setChanging(true)}>
                  Zeit ändern
                </button>
              )}
              <button
                type="button"
                className="btn ghost small"
                onClick={() => {
                  dispatch({ type: 'entry/delete', id: done.entry.id });
                  setChanging(false);
                  setDone({ ...done, undone: true, tapped: 0 });
                }}
              >
                Rückgängig
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Wie lange die Rückmeldung nach einem Favoriten-Tipp steht – und wie lange ein zweiter Tipp nachfragt. */
const FAV_FEEDBACK_MS = 10000;
