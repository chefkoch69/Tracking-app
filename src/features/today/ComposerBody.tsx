import { useMemo } from 'react';
import { Doodle } from '../../components/Doodle';
import { useEntryTime } from '../../components/entryContext';
import { activityText } from '../../core/diary/activities';
import { MEASURE_HINT, MEASURE_LABELS, TOILET_EVENT, TOILET_HINT, TOILET_LABELS } from '../../core/diary/extras';
import { FAVORITE_ICON, favoriteValues, favorites } from '../../core/diary/favorites';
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
  const { data, dispatch } = useStore();
  const entryAt = useEntryTime();
  const favs = useMemo(() => favorites(tracker, data.entries, new Date(), 6), [tracker, data.entries]);
  const favFor = tab === 'meal' || tab === 'med' ? favs.filter((f) => (tab === 'med') === (f.kind === 'med')) : [];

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
      {favFor.length > 0 && (
        <div className="fav-inline">
          <small className="muted">{tab === 'med' ? 'Schon öfter genommen' : 'Schon öfter gegessen'} – antippen trägt es sofort ein:</small>
          <div className="fav-chips">
            {favFor.map((f) => (
              <button
                key={`${f.fieldId}|${f.text}`}
                type="button"
                className="fav-chip"
                onClick={() => {
                  const entry = { id: uid(), trackerId: tracker.id, timestamp: entryAt(tab).toISOString(), values: favoriteValues(tracker, f) };
                  dispatch({ type: 'entry/save', entry });
                  onSaved({ entry, changes: [], hint: null });
                }}
              >
                <Doodle name={FAVORITE_ICON[f.kind]} size={20} /> {f.text}
              </button>
            ))}
          </div>
        </div>
      )}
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
      />
    </>
  );
}
