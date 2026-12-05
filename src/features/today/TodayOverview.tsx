import { useMemo, useState, type CSSProperties } from 'react';
import { FoldToggle, useFold } from '../../components/Fold';
import { Doodle } from '../../components/Doodle';
import { severityColor } from '../../components/fieldInputs';
import { navigate } from '../../app/router';
import { useKeepInView } from '../../app/keepInView';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { dayOverview, streakText, type ComplaintLine } from '../../core/diary/overview';
import { coldPlaces, complaintKind, groupComplaints } from '../../core/diary/complaintGroups';
import { dayComplaintNotes, latestNote, type DayComplaintMoment } from '../../core/diary/complaintNotes';
import { ComplaintNoteSheet } from './ComplaintNoteSheet';
import { symptomStep, symptomWord } from '../../core/diary/feedback';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { openCompose } from './compose';
import { EnergyPanel, SleepPanel } from './DayCards';
import { Sheet } from '../../components/Sheet';
import { LastNightProvider } from '../../components/entryContext';

/** Wörter für Körper-Beschwerden ohne eigenes Feld (gleiche Stufen wie die Beschwerde-Felder). */
const LEVEL_WORD: Record<string, string> = { '0.5': 'sehr leicht', '1': 'leicht', '2': 'mittel', '3': 'stark' };
const levelWord = (v: number) => LEVEL_WORD[String(v)] ?? fmtLevel(v);

/** Segmentbalken: so viele Kästchen wie Stufen, die ersten `filled` leuchten – wie die Punkte auf den Tasten. */
function Segments({ filled, color, n }: { filled: number; color: string; n: number }) {
  return (
    <span className="tw-seg" aria-hidden style={{ '--c': color } as CSSProperties}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={i < filled ? 'on' : ''} />
      ))}
    </span>
  );
}

/** Kreis-Anzeige für die Kacheln. */
function Ring({ part, color }: { part: number | undefined; color: string }) {
  const p = part === undefined ? 0 : Math.max(0, Math.min(1, part));
  return (
    <svg className="tw-ring" viewBox="0 0 36 36" aria-hidden>
      <circle cx="18" cy="18" r="15" className="tw-ring-bg" />
      {/* ohne Wert kein Vordergrund-Kreis: mit runden Enden bliebe sonst ein einzelner Punkt stehen */}
      {p > 0 && <circle cx="18" cy="18" r="15" className="tw-ring-fg" style={{ stroke: color, strokeDasharray: `${p * 94.25} 94.25` }} />}
    </svg>
  );
}

function Delta({ v, unit = '', better }: { v: number | undefined; unit?: string; better: 'up' | 'down' }) {
  if (v === undefined) return <small className="tw-delta">kein Vergleich</small>;
  if (v === 0) return <small className="tw-delta">wie gestern</small>;
  const good = better === 'up' ? v > 0 : v < 0;
  return (
    <small className={`tw-delta ${good ? 'good' : 'bad'}`}>
      {v > 0 ? '+' : '−'}
      {fmtLevel(Math.abs(v))}
      {unit} zu gestern{'\u00a0'}{v > 0 ? '↗' : '↘'}
    </small>
  );
}

/**
 * „Heute“ unter „Eintragen“ (H2, Rückmeldung 01.12.): drei Kacheln (Schlaf, Energie, Beschwerden)
 * mit Vergleich zum Vortag und die Beschwerdeliste des Tages. Kein zweites Datum, keine Doppelungen.
 * Antippen führt in die bestehenden Abläufe (Tageskarten, openCompose).
 */
export function TodayOverview({ tracker, day, isToday, part }: { tracker: Tracker | undefined; day: string; isToday: boolean; part: 'tiles' | 'symptoms' }) {
  const { data } = useStore();
  const o = useMemo(() => dayOverview(data, tracker, day), [data, tracker, day]);
  // HEUTE-14: nach Art getrennt (Schmerzen, Kälte, …) – Kälte aus Tagebuch und Körperkarte in einer Zeile
  const groups = useMemo(() => groupComplaints(o.complaints, { coldPlaces: coldPlaces(tracker, data.entries, day) }), [o, tracker, data.entries, day]);
  const rowCount = groups.reduce((n, g) => n + g.items.length, 0);
  const painColor = o.worst === undefined ? 'var(--muted)' : severityColor(o.worst / 3);
  const [symOpen, toggleSym] = useFold('beschwerden-heute');
  /** Kachel öffnet ihr eigenes Fenster – auch wenn „Mein Tag“ zugeklappt oder die Karte ausgeblendet ist */
  const [sheet, setSheet] = useState<'sleep' | 'energy' | null>(null);
  /** Liste zeigt erst fünf Beschwerden; der Rest lässt sich aufklappen, damit Zahl und Liste zusammenpassen */
  const [showAll, setShowAll] = useState(false);
  // AUSKLAPPEN-5 (D-033): beim Zuklappen bleibt „Weniger zeigen“ unter dem Finger – auch ohne Browser-Ausgleich
  const keep = useKeepInView();
  // D-031: Notizen des Tages je Beschwerde; Antippen einer Zeile öffnet sie zum Ergänzen
  const notes = useMemo(() => (part === 'symptoms' ? dayComplaintNotes(data.entries, data.trackers.filter((t) => !t.archived), day) : new Map<string, DayComplaintMoment[]>()), [part, data.entries, data.trackers, day]);
  const [noteFor, setNoteFor] = useState<ComplaintLine | null>(null);
  /** Kälte steht als eine Zeile – dahinter alle Kälte-Beschwerden des Tages */
  const keysOf = (c: ComplaintLine) => (c.fieldId === 'kind:cold' ? o.complaints.filter((x) => complaintKind(x) === 'cold').map((x) => x.fieldId) : [c.fieldId]);

  if (part === 'tiles') return (
    <div className="tw tw-top" aria-label="Tageswerte">
      <div className="tw-tiles">
        <button type="button" className="tw-tile" onClick={() => setSheet('sleep')}>
          <Doodle name="moon" size={22} />
          <b>Schlaf</b>
          <span className="tw-val">
            <strong>{o.sleepHours !== undefined ? fmtLevel(o.sleepHours) : '–'}</strong>
            {o.sleepHours !== undefined && <small> h</small>}
            <Ring part={o.sleepHours === undefined ? undefined : o.sleepHours / 9} color="var(--n-teal)" />
          </span>
          <Delta v={o.sleepDelta} unit={'\u00a0h'} better="up" />
        </button>
        <button type="button" className="tw-tile" onClick={() => setSheet('energy')}>
          <Doodle name="battery" size={22} />
          <b>Energie</b>
          <span className="tw-val">
            <strong>{o.energy ?? '–'}</strong>
            {o.energy !== undefined && <small>/5</small>}
            <Ring part={o.energy === undefined ? undefined : o.energy / 5} color="var(--n-teal)" />
          </span>
          <Delta v={o.energyDelta} better="up" />
        </button>
        <button type="button" className="tw-tile" onClick={() => openCompose('symptom')}>
          <Doodle name="head" size={22} />
          <b>Beschwerden</b>
          <span className="tw-val">
            <strong>{o.worst === undefined ? '–' : fmtLevel(o.worst)}</strong>
            {o.worst !== undefined && <small>/3</small>}
            <Ring part={o.worst === undefined ? undefined : o.worst / 3} color={painColor} />
          </span>
          <Delta v={o.worstDelta} better="down" />
        </button>
      </div>
      {sheet === 'sleep' && (
        <Sheet title="Schlaf (letzte Nacht)" icon="moon" color="#8C9BE0" onClose={() => setSheet(null)}>
          {/* D-039: Handy/Wecker hier gehören zur letzten Nacht – kein „jetzt“ */}
          <LastNightProvider day={day}>
            <SleepPanel tracker={tracker} day={day} />
          </LastNightProvider>
        </Sheet>
      )}
      {sheet === 'energy' && (
        <Sheet title="Energie" icon="battery" color="#E3A93B" onClose={() => setSheet(null)}>
          <EnergyPanel day={day} />
        </Sheet>
      )}
    </div>
  );
  return (
    <div className="tw">
      <section className={`tw-symptoms ${symOpen ? '' : 'folded'}`} aria-labelledby="tw-sym-title">
        <header>
          <h2 id="tw-sym-title">Beschwerden</h2>
          <span className="tw-count">
            {isToday ? 'heute' : 'an diesem Tag'} <b>{rowCount}</b>
          </span>
          <FoldToggle open={symOpen} onToggle={toggleSym} label="Beschwerden" />
        </header>
        {!symOpen ? null : rowCount ? (
          <ul>
            {(() => {
              // erst fünf Zeilen (über alle Arten), der Rest lässt sich aufklappen
              let left = showAll ? Infinity : 5;
              return groups.map((g) => {
                const items = g.items.slice(0, Math.max(0, left));
                left -= items.length;
                if (!items.length) return null;
                return [
                  groups.length > 1 && (
                    <li key={`t-${g.kind}`} role="presentation" className={`tw-group-title tw-group-${g.kind}`}>
                      {g.title}
                    </li>
                  ),
                  ...items.map((c) => (
                    <ComplaintRow key={c.fieldId} c={c} tracker={tracker} note={keysOf(c).map((k) => latestNote(notes.get(k))).find(Boolean)} onOpen={() => setNoteFor(c)} />
                  )),
                ];
              });
            })()}
            {rowCount > 5 && (
              <li className="tw-more">
                <button
                  type="button"
                  onClick={(e) => {
                    if (showAll) keep(e.currentTarget);
                    setShowAll((x) => !x);
                  }}
                  aria-expanded={showAll}
                >
                  {showAll ? 'Weniger zeigen' : `+${rowCount - 5} weitere zeigen`}
                </button>
              </li>
            )}
          </ul>
        ) : (
          <p className="tw-empty">{o.worst === 0 ? 'Keine Beschwerden eingetragen – gut so.' : 'Noch keine Beschwerden eingetragen.'}</p>
        )}
        {symOpen && (
          <button type="button" className="tw-link" onClick={() => navigate('/data')}>
            Alle im Verlauf ansehen <span aria-hidden>›</span>
          </button>
        )}
      </section>
      {noteFor && <ComplaintNoteSheet title={noteFor.label} keys={keysOf(noteFor)} day={day} onClose={() => setNoteFor(null)} />}
    </div>
  );
}

/**
 * Eine Beschwerde: Punkt, Name, Stufen-Balken mit „seit …“, Stärke als Wort – darunter die neueste
 * Notiz des Tages (D-031). Antippen öffnet die Notizen dieser Beschwerde.
 */
function ComplaintRow({ c, tracker, note, onOpen }: { c: ComplaintLine; tracker: Tracker | undefined; note?: string; onOpen: () => void }) {
  const f = tracker?.fields.find((x) => x.id === c.fieldId);
  // Körper-Beschwerden (ohne Feld): Stufen 0 · ½ · 1 · 2 · 3 wie bei den Feldern → 4 Punkte
  const step = f ? symptomStep(f, c.level) : { step: c.noLevel ? 0 : [0.5, 1, 2, 3].filter((x) => x <= c.level).length, of: 4 };
  const word = c.noLevel ? 'ohne Stärke' : f ? symptomWord(f, c.level) : levelWord(c.level);
  return (
    <li className="tw-row">
      <button type="button" className="tw-row-btn" aria-label={`${c.label}: ${word}${note ? `, Notiz: ${note}` : ''} – Notiz ${note ? 'ändern' : 'hinzufügen'}`} onClick={onOpen}>
        <i className="tw-dot" style={{ background: severityColor(c.level / 3) }} />
        <span className="tw-name">{c.label}</span>
        <span className="tw-meter">
          <Segments filled={step.step} n={step.of} color={severityColor(c.level / 3)} />
          <small>{c.since ?? streakText(c.streak)}</small>
        </span>
        <b className="tw-lvl">{word}</b>
        {note ? <span className="tw-row-note">„{note}“</span> : <span className="tw-row-note add">＋ Notiz</span>}
      </button>
    </li>
  );
}
