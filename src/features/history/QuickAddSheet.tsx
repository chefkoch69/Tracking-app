import { useEffect, useRef, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { Sheet } from '../../components/Sheet';
import { EntryDayProvider, type EntryDraft } from '../../components/entryContext';
import { navigate } from '../../app/router';
import { ACTIVITY_COLOR, durationText } from '../../core/diary/activities';
import { clockText } from '../../core/diary/dayTimeline';
import { draftDayNote, dstNote } from '../../core/diary/timelineDrag';
import { clockOnDiaryDay } from '../../core/diary/entryTime';
import { toLocalInput } from '../../core/model/dates';
import type { Entry, Tracker } from '../../core/model/types';
import { ComposerBody, type ComposerExtra } from '../today/ComposerBody';

export const KINDS: { key: ComposerExtra; icon: string; label: string; color: string }[] = [
  { key: 'activity', icon: 'walk', label: 'Aktivität', color: ACTIVITY_COLOR },
  { key: 'symptom', icon: 'head', label: 'Beschwerde', color: '#E06A78' },
  { key: 'meal', icon: 'plate', label: 'Essen', color: '#E8835F' },
  { key: 'med', icon: 'pill', label: 'Medizin', color: '#5E9FD8' },
  { key: 'help', icon: 'sprout', label: 'Was hilft', color: '#4FAF92' },
  { key: 'toilet', icon: 'toilet', label: 'Toilette', color: '#B98D6A' },
  { key: 'measure', icon: 'heart', label: 'Messen', color: '#C95A66' },
];
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Der Entwurf im Raster, wie ihn das Fenster sieht (D-034). */
export interface QuickDraft {
  start: number;
  /** fehlt = Zeitpunkt ohne Länge */
  end?: number;
  /** Länge selbst gezogen (Griff oder Zeichnen) */
  sized?: boolean;
  kind?: ComposerExtra;
  /** über ＋ heute „jetzt“ */
  atNow?: boolean;
}

/**
 * D-032/D-034: „Was war um 14:15?“ – nach dem Antippen einer Uhrzeit in der 24-Stunden-Ansicht.
 * Klein unten (ohne Abdunkeln), damit der Entwurf darüber sichtbar bleibt und sich weiter ziehen lässt;
 * die Arten stehen in einer Chip-Zeile. Nach der Wahl wächst das Fenster. Dieselben Eingaben wie auf
 * „Heute“ (ComposerBody), mit fester Uhrzeit am gewählten Tag; eine Aktivität übernimmt Beginn und Dauer
 * aus dem Entwurf (und umgekehrt). „Erzählen“ fehlt hier, weil es immer „jetzt“ speichert.
 */
export function QuickAddSheet({ tracker, day, pageDay = day, draft, notAfterNow = false, tappedLater = false, onClose, onSaved, onKind, onDraft, onInput }: {
  tracker: Tracker;
  /** Tagebuch-Tag des Entwurfs (dort wird gespeichert) */
  day: string;
  /** angezeigter Tag der Seite (#76 §3-2: Hinweis, wenn der Entwurf zu einem anderen Tag zählt) */
  pageDay?: string;
  draft: QuickDraft;
  /** heute: keine Uhrzeit nach jetzt (TAG-4) */
  notAfterNow?: boolean;
  /** #76 §3-6: heute eine Stelle nach jetzt angetippt – der Entwurf steht auf „jetzt“ (sichtbar sagen) */
  tappedLater?: boolean;
  onClose: () => void;
  onSaved: (entry: Entry) => void;
  onKind: (kind: ComposerExtra | undefined) => void;
  /** Beginn bzw. Länge aus dem Fenster geändert (Länge bleibt, wenn nur der Beginn kommt) */
  onDraft: (change: { start: number; end?: number | null }) => void;
  /** KALENDER T2: im Formular etwas gewählt oder getippt (dann fragt die Seite, bevor sie den Entwurf verwirft) */
  onInput?: () => void;
}) {
  const valid = clockText(draft.start);
  const [clock, setClock] = useState(valid);
  // der Entwurf wurde im Raster gezogen bzw. versetzt → Uhrzeit im Feld nachziehen
  const shown = useRef(valid);
  useEffect(() => {
    if (shown.current === valid) return;
    shown.current = valid;
    setClock(valid);
  }, [valid]);
  const kind = draft.kind ?? null;
  // TAG-4: heute zählt keine Uhrzeit in der Zukunft – dann bleibt es bei der zuletzt gültigen
  const future = notAfterNow && CLOCK.test(clock) && clockOnDiaryDay(day, clock).getTime() > Date.now();
  const nowMax = (() => {
    const d = new Date();
    const c = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    // nach Mitternacht (vor 04:00) gehören auch 23:00 usw. zum Tag – dann keine Grenze im Feld
    return notAfterNow && c >= '04:00' ? c : undefined;
  })();
  /** #76 §3-5: getippte Uhrzeit gibt es (Zeitumstellung) nicht bzw. zweimal – Hinweis, solange der Entwurf dort steht */
  const [dst, setDst] = useState<{ text: string; at: number } | null>(null);
  const setTime = (v: string) => {
    setClock(v);
    if (!CLOCK.test(v)) return;
    const t = clockOnDiaryDay(day, v).getTime();
    if (notAfterNow && t > Date.now()) return;
    const text = dstNote(v, t);
    setDst(text ? { text, at: t } : null);
    shown.current = v;
    onDraft({ start: t });
  };
  const chosen = KINDS.find((k) => k.key === kind);
  const dayNote = draftDayNote(draft.start, day, pageDay);
  // Aktivität hat ihr eigenes „Wann ging es los?“; über ＋ „jetzt“ ohne feste Uhrzeit – dann rückt eine
  // gewählte Dauer den Beginn zurück („gerade zu Ende“, T6) wie auf „Heute“
  const activity = kind === 'activity';
  const free = activity && !!draft.atNow && draft.end === undefined;
  const length = draft.end !== undefined ? Math.round((draft.end - draft.start) / 60000) : undefined;
  const title = chosen
    ? free
      ? chosen.label
      : `${chosen.label} um ${valid}`
    : draft.sized && draft.end !== undefined
      ? `${valid} – ${clockText(draft.end)} · ${durationText(length ?? 0)}`
      : `Was war um ${valid}?`;
  const entryDraft: EntryDraft | undefined =
    activity && !free
      ? {
          start: valid,
          minutes: length,
          onChange: (s, m) => {
            const t = clockOnDiaryDay(day, s).getTime();
            onDraft({ start: t, end: m ? t + m * 60000 : null });
          },
        }
      : undefined;
  return (
    <Sheet title={title} icon={chosen?.icon ?? 'calendar'} color={chosen?.color} onClose={onClose} hideFoot modal={false} className={`qa-sheet ${chosen ? 'qa-open' : 'qa-peek'}`}>
      {dayNote && <small className="qa-day">{dayNote}</small>}
      {!activity && (
        <label className="qa-time">
          <span>Uhrzeit</span>
          <input type="time" aria-label="Uhrzeit" value={clock} max={nowMax} onChange={(e) => setTime(e.target.value)} />
        </label>
      )}
      {!activity && tappedLater && draft.atNow && (
        <small className="qa-future qa-now" role="status">
          Später als jetzt geht nicht – eingetragen wird jetzt ({valid}).
        </small>
      )}
      {!activity && dst && dst.at === draft.start && (
        <small className="qa-future qa-dst" role="status">
          {dst.text}
        </small>
      )}
      {!activity && future && (
        <small className="qa-future" role="status">
          {clock} liegt noch in der Zukunft – es gilt {valid}.
        </small>
      )}
      {chosen && !activity && draft.sized && length !== undefined && (
        <small className="qa-point muted" role="status">
          Nur Aktivitäten haben eine Dauer – eingetragen wird um {valid}.
        </small>
      )}
      {chosen ? (
        <>
          <button type="button" className="linkish qa-back" onClick={() => onKind(undefined)}>
            ‹ Etwas anderes eintragen
          </button>
          {/* Die Uhrzeit steht bewusst nicht im key: Ändern der Uhrzeit behält das Angefangene; die
              Formulare lesen die Zeit beim Speichern aus EntryDayProvider (useEntryTime). */}
          <div
            className="qa-input"
            onInputCapture={onInput}
            onClickCapture={(e) => {
              if ((e.target as Element).closest('button, input, select, textarea, label, [role="radio"], [role="checkbox"]')) onInput?.();
            }}
          >
            <EntryDayProvider day={day} clock={free ? undefined : valid} draft={entryDraft}>
              <ComposerBody key={kind ?? ''} tracker={tracker} tab={chosen.key} onSaved={(s) => onSaved(s.entry)} onCancel={() => onKind(undefined)} />
            </EntryDayProvider>
          </div>
        </>
      ) : (
        <div className="qa-kinds" role="group" aria-label="Was eintragen?">
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              className={`qa-kind ${k.key === 'activity' ? 'wide' : ''} ${k.key === 'activity' && draft.sized && length !== undefined ? 'suggest' : ''}`}
              style={{ '--cat': k.color } as React.CSSProperties}
              onClick={() => onKind(k.key)}
            >
              <Doodle name={k.icon} size={k.key === 'activity' ? 24 : 20} />
              <span>{k.label}</span>
            </button>
          ))}
          <button type="button" className="qa-kind all" onClick={() => navigate(`/now?m=all&at=${toLocalInput(clockOnDiaryDay(day, valid))}`)}>
            <Doodle name="note" size={20} />
            <span>Alle Felder</span>
          </button>
        </div>
      )}
    </Sheet>
  );
}
