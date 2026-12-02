import { useState } from 'react';
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { SYMPTOM_LIBRARY } from '../../core/diary/library';
import { symptomFields } from '../../core/diary/moments';
import { OWN_SYMPTOM_GROUP } from '../../core/diary/quickEntry';
import { symptomField } from '../../core/fields/templates';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';

/**
 * „＋ Andere Beschwerde“: aus der Liste suchen oder neu anlegen. Eine neue Beschwerde kommt als
 * eigenes Feld ins Tagebuch (Gruppe „Weitere Beschwerden“). Mittag-Kacheln und „Dazu eintragen“.
 */
export function SymptomSearch({ tracker, taken, onAdded }: { tracker: Tracker; taken: string[]; onAdded: (label: string) => void }) {
  const { dispatch } = useStore();
  const [searching, setSearching] = useState(false);
  const add = (label: string) => {
    const exists = tracker.fields.find((f) => f.label.toLocaleLowerCase('de-DE') === label.toLocaleLowerCase('de-DE'));
    if (!exists) dispatch({ type: 'tracker/save', tracker: { ...tracker, fields: [...tracker.fields, { ...symptomField(label), group: OWN_SYMPTOM_GROUP }] } });
    onAdded(exists?.label ?? label);
    setSearching(false);
  };
  if (!searching)
    return (
      <button type="button" className="btn ghost small qc-more" onClick={() => setSearching(true)}>
        ＋ Andere Beschwerde
      </button>
    );
  return (
    <div className="qc-search">
      <SearchOrCreate
        library={SYMPTOM_LIBRARY}
        limit={500}
        own={symptomFields(tracker).more.map((f) => f.label)}
        taken={taken}
        placeholder="Beschwerde suchen oder anlegen"
        onPick={add}
      />
      <button type="button" className="btn ghost small" onClick={() => setSearching(false)}>Schließen</button>
    </div>
  );
}
