import { Sheet } from '../../components/Sheet';
import { EntryDayProvider } from '../../components/entryContext';
import { ACTIVITY_COLOR, activityIcon } from '../../core/diary/activities';
import { entryDay } from '../../core/model/dates';
import type { Entry, Tracker } from '../../core/model/types';
import { ActivityForm } from './ActivityForm';

/** D-030: eine eingetragene Aktivität im Fenster ändern, beenden oder löschen (ohne Seitenwechsel). */
export function ActivitySheet({ tracker, entry, onClose }: { tracker: Tracker; entry: Entry; onClose: () => void }) {
  return (
    <Sheet title={entry.activity?.name ?? 'Aktivität'} icon={activityIcon(entry.activity?.name)} color={ACTIVITY_COLOR} onClose={onClose} hideFoot className="act-sheet">
      <EntryDayProvider day={entryDay(entry.timestamp)}>
        {/* EINTRAG-2: kein „Abbrechen“ – das ✕ im Kopf reicht, die Leiste bleibt einzeilig */}
        <ActivityForm tracker={tracker} entry={entry} onSaved={onClose} onDeleted={onClose} />
      </EntryDayProvider>
    </Sheet>
  );
}
