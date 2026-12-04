import { useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { Sheet } from '../../components/Sheet';
import { EntryDayProvider } from '../../components/entryContext';
import { navigate } from '../../app/router';
import { ACTIVITY_COLOR } from '../../core/diary/activities';
import { clockOnDiaryDay } from '../../core/diary/entryTime';
import { toLocalInput } from '../../core/model/dates';
import type { Tracker } from '../../core/model/types';
import { ComposerBody, type ComposerExtra } from '../today/ComposerBody';

const KINDS: { key: ComposerExtra; icon: string; label: string; color: string }[] = [
  { key: 'activity', icon: 'walk', label: 'Aktivität', color: ACTIVITY_COLOR },
  { key: 'symptom', icon: 'head', label: 'Beschwerde', color: '#E06A78' },
  { key: 'meal', icon: 'plate', label: 'Essen', color: '#E8835F' },
  { key: 'med', icon: 'pill', label: 'Medizin', color: '#5E9FD8' },
  { key: 'help', icon: 'sprout', label: 'Was hilft', color: '#4FAF92' },
  { key: 'toilet', icon: 'toilet', label: 'Toilette', color: '#B98D6A' },
  { key: 'measure', icon: 'heart', label: 'Messen', color: '#C95A66' },
];
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * D-032: „Was war um 14:15?“ – nach dem Antippen einer Uhrzeit in der 24-Stunden-Ansicht.
 * Dieselben Eingaben wie auf „Heute“ (ComposerBody), nur mit fester Uhrzeit am gewählten Tag.
 * „Erzählen“ fehlt hier, weil es immer „jetzt“ speichert.
 */
export function QuickAddSheet({ tracker, day, clock: initial, atNow = false, notAfterNow = false, onClose, onSaved }: {
  tracker: Tracker;
  day: string;
  clock: string;
  /** über ＋ (heute, „jetzt“) statt über eine angetippte Uhrzeit geöffnet */
  atNow?: boolean;
  /** heute: keine Uhrzeit nach jetzt (TAG-4) */
  notAfterNow?: boolean;
  onClose: () => void;
  onSaved: (entryId: string) => void;
}) {
  const [clock, setClock] = useState(initial);
  const [kind, setKind] = useState<ComposerExtra | null>(null);
  // TAG-4: heute zählt keine Uhrzeit in der Zukunft – dann bleibt es bei der zuerst gewählten
  const future = notAfterNow && CLOCK.test(clock) && clockOnDiaryDay(day, clock).getTime() > Date.now();
  const valid = CLOCK.test(clock) && !future ? clock : initial;
  const nowMax = (() => {
    const d = new Date();
    const c = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    // nach Mitternacht (vor 04:00) gehören auch 23:00 usw. zum Tag – dann keine Grenze im Feld
    return notAfterNow && c >= '04:00' ? c : undefined;
  })();
  const chosen = KINDS.find((k) => k.key === kind);
  // Aktivität hat ihr eigenes „Wann ging es los?“; über ＋ „jetzt“ ohne feste Uhrzeit – dann rückt eine
  // gewählte Dauer den Beginn zurück („gerade zu Ende“, T6) wie auf „Heute“
  const activity = kind === 'activity';
  const free = activity && atNow && clock === initial;
  return (
    <Sheet title={chosen ? (free ? chosen.label : `${chosen.label} um ${valid}`) : `Was war um ${valid}?`} icon={chosen?.icon ?? 'calendar'} color={chosen?.color} onClose={onClose} hideFoot className="qa-sheet">
      {!activity && (
        <label className="qa-time">
          <span>Uhrzeit</span>
          <input type="time" aria-label="Uhrzeit" value={clock} max={nowMax} onChange={(e) => setClock(e.target.value)} />
        </label>
      )}
      {!activity && future && (
        <small className="qa-future" role="status">
          {clock} liegt noch in der Zukunft – es gilt {valid}.
        </small>
      )}
      {chosen ? (
        <>
          <button type="button" className="linkish qa-back" onClick={() => setKind(null)}>
            ‹ Etwas anderes eintragen
          </button>
          {/* Die Uhrzeit steht bewusst nicht im key: Ändern der Uhrzeit behält das Angefangene; die
              Formulare lesen die Zeit beim Speichern aus EntryDayProvider (useEntryTime). */}
          <EntryDayProvider day={day} clock={free ? undefined : valid}>
            <ComposerBody key={kind ?? ''} tracker={tracker} tab={chosen.key} onSaved={(s) => onSaved(s.entry.id)} onCancel={() => setKind(null)} />
          </EntryDayProvider>
        </>
      ) : (
        <div className="qa-kinds" role="group" aria-label="Was eintragen?">
          {KINDS.map((k) => (
            <button key={k.key} type="button" className={`qa-kind ${k.key === 'activity' ? 'wide' : ''}`} style={{ '--cat': k.color } as React.CSSProperties} onClick={() => setKind(k.key)}>
              <Doodle name={k.icon} size={k.key === 'activity' ? 28 : 22} />
              <span>{k.label}</span>
            </button>
          ))}
          <button type="button" className="qa-kind all" onClick={() => navigate(`/now?m=all&at=${toLocalInput(clockOnDiaryDay(day, valid))}`)}>
            <Doodle name="note" size={22} />
            <span>Alle Felder</span>
          </button>
        </div>
      )}
    </Sheet>
  );
}
