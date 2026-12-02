import { useMemo, useState } from 'react';
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { HELPER_LIBRARY } from '../../core/diary/library';
import { uid } from '../../core/model/id';
import type { Entry, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import type { SavedNote } from './MomentCard';
import { useEntryTime } from '../../components/entryContext';
import { normLabel } from '../../core/fields/labels';

const HELPED = ['ja, deutlich', 'etwas', 'nein', 'eher schlechter'];

/** Was hast du gemacht, damit es dir besser geht? – und hat es geholfen? Auswertung je Maßnahme. */
export function HelperCard({ tracker, onSaved }: { tracker: Tracker; onSaved: (s: SavedNote) => void }) {
  const { data, dispatch } = useStore();
  const entryAt = useEntryTime();
  const field = tracker.fields.find((f) => f.label === 'Maßnahmen');
  const helpedField = tracker.fields.find((f) => f.label === 'Hat es geholfen?');
  const [chosen, setChosen] = useState<string[]>([]);
  const [helped, setHelped] = useState<string | undefined>();

  // bisher benutzte Maßnahmen + wie oft sie geholfen haben
  const stats = useMemo(() => {
    const m = new Map<string, { label: string; n: number; good: number; rated: number }>();
    if (!field) return [];
    for (const e of data.entries) {
      if (e.trackerId !== tracker.id) continue;
      const v = e.values[field.id];
      if (typeof v !== 'string' || !v.trim()) continue;
      const h = helpedField ? (e.values[helpedField.id] as string | undefined) : undefined;
      for (const item of v.split(/[,;]+/).map((x) => x.trim()).filter(Boolean)) {
        const k = normLabel(item);
        const s = m.get(k) ?? { label: item, n: 0, good: 0, rated: 0 };
        s.n++;
        if (h) {
          s.rated++;
          if (h === 'ja, deutlich' || h === 'etwas') s.good++;
        }
        m.set(k, s);
      }
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [data.entries, field, helpedField, tracker.id]);

  if (!field) return <p className="muted">Dieses Tagebuch hat kein Feld „Maßnahmen“.</p>;

  const toggle = (l: string) => setChosen((c) => (c.some((x) => normLabel(x) === normLabel(l)) ? c.filter((x) => normLabel(x) !== normLabel(l)) : [...c, l]));
  const save = () => {
    if (!chosen.length) return;
    const entry: Entry = {
      id: uid(),
      trackerId: tracker.id,
      timestamp: entryAt('help').toISOString(),
      values: { [field.id]: chosen.join(', '), ...(helped && helpedField ? { [helpedField.id]: helped } : {}) },
    };
    dispatch({ type: 'entry/save', entry });
    onSaved({ entry, changes: [], hint: null });
    setChosen([]);
    setHelped(undefined);
  };

  return (
    <div className="helper-card" data-dirty={chosen.length ? 'true' : undefined}>
      {stats.length > 0 && (
        <div className="fav-inline">
          <small className="muted">Schon gemacht – antippen zum Auswählen:</small>
          <div className="fav-chips">
            {stats.slice(0, 8).map((s) => (
              <button key={s.label} type="button" className={`fav-chip ${chosen.some((c) => normLabel(c) === normLabel(s.label)) ? 'on' : ''}`} onClick={() => toggle(s.label)}>
                {s.label}
                {s.rated > 0 && <small className="helper-rate"> · geholfen {s.good}/{s.rated}</small>}
              </button>
            ))}
          </div>
        </div>
      )}
      <SearchOrCreate library={HELPER_LIBRARY} own={stats.map((s) => s.label)} taken={chosen} placeholder="Was hast du gemacht?" onPick={toggle} limit={8} />
      {chosen.length > 0 && (
        <>
          <p className="helper-chosen">
            <b>Gewählt:</b> {chosen.join(', ')}
          </p>
          <div className="field">
            <label>Hat es geholfen? <small className="muted">(geht auch später)</small></label>
            <div className="chips">
              {HELPED.map((h) => (
                <button key={h} type="button" className={`chip ${helped === h ? 'active' : ''}`} onClick={() => setHelped(helped === h ? undefined : h)}>
                  {h}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="btn primary big" onClick={save}>
            Speichern
          </button>
        </>
      )}
    </div>
  );
}
