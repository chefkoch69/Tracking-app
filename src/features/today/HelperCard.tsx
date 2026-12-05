import { useMemo, useState } from 'react';
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { HELPER_LIBRARY } from '../../core/diary/library';
import { uid } from '../../core/model/id';
import type { Entry, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import type { SavedNote } from './MomentCard';
import { WhenSelect, useWhen } from '../entry/WhenSelect';
import { normLabel } from '../../core/fields/labels';
import { helperItems } from '../../core/diary/extras';

const HELPED = ['ja, deutlich', 'etwas', 'nein', 'eher schlechter'];

/** Was hast du gemacht, damit es dir besser geht? – und hat es geholfen? Auswertung je Maßnahme. */
export function HelperCard({ tracker, onSaved }: { tracker: Tracker; onSaved: (s: SavedNote) => void }) {
  const { dispatch } = useStore();
  // N6/F2: „Was hilft“ mit Zeitwahl wie Essen und Medizin; beim Nachtragen erst die Uhrzeit wählen
  const when = useWhen('help');
  const field = tracker.fields.find((f) => f.label === 'Maßnahmen');
  const helpedField = tracker.fields.find((f) => f.label === 'Hat es geholfen?');
  const [chosen, setChosen] = useState<string[]>([]);
  const [helped, setHelped] = useState<string | undefined>();

  if (!field) return <p className="muted">Dieses Tagebuch hat kein Feld „Maßnahmen“.</p>;

  const save = () => {
    if (!chosen.length || !when.ready) return;
    const entry: Entry = {
      id: uid(),
      trackerId: tracker.id,
      timestamp: (when.atSave() ?? when.at)!.toISOString(),
      values: { [field.id]: chosen.join(', '), ...(helped && helpedField ? { [helpedField.id]: helped } : {}) },
    };
    dispatch({ type: 'entry/save', entry });
    onSaved({ entry, changes: [], hint: null });
    setChosen([]);
    setHelped(undefined);
    when.reset();
  };

  return (
    <div className="helper-card" data-dirty={chosen.length ? 'true' : undefined}>
      <HelperPicker tracker={tracker} chosen={chosen} onChosen={setChosen} helped={helped} onHelped={setHelped} />
      {chosen.length > 0 && (
        <div className="mc-save">
          <WhenSelect w={when} />
          <button type="button" className="btn primary" disabled={!when.ready} onClick={save}>
            Speichern
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Auswahl „Was hilft“: schon benutzte Maßnahmen (mit „geholfen x/y“), Suchen oder anlegen,
 * danach „Hat es geholfen?“. Auch in „Dazu eintragen“ bei Morgen, Mittag und Abend.
 */
export function HelperPicker({
  tracker,
  chosen,
  onChosen,
  helped,
  onHelped,
}: {
  tracker: Tracker;
  chosen: string[];
  onChosen: (c: string[]) => void;
  helped: string | undefined;
  onHelped: (h: string | undefined) => void;
}) {
  const { data } = useStore();
  const field = tracker.fields.find((f) => f.label === 'Maßnahmen');
  const helpedField = tracker.fields.find((f) => f.label === 'Hat es geholfen?');

  // bisher benutzte Maßnahmen + wie oft sie geholfen haben
  const stats = useMemo(() => {
    const m = new Map<string, { label: string; n: number; good: number; rated: number }>();
    if (!field) return [];
    for (const e of data.entries) {
      if (e.trackerId !== tracker.id) continue;
      const v = e.values[field.id];
      if (typeof v !== 'string' || !v.trim()) continue;
      const h = helpedField ? (e.values[helpedField.id] as string | undefined) : undefined;
      for (const item of helperItems(v)) {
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

  if (!field) return null;
  const toggle = (l: string) => onChosen(chosen.some((x) => normLabel(x) === normLabel(l)) ? chosen.filter((x) => normLabel(x) !== normLabel(l)) : [...chosen, l]);

  return (
    <>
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
          {helpedField && (
            <div className="field">
              <label>Hat es geholfen? <small className="muted">(geht auch später)</small></label>
              <div className="chips">
                {HELPED.map((h) => (
                  <button key={h} type="button" className={`chip ${helped === h ? 'active' : ''}`} onClick={() => onHelped(helped === h ? undefined : h)}>
                    {h}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
