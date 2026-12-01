import { useEffect, useMemo, useRef, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { dayKey, formatClock } from '../../core/model/dates';
import { formatValue, isEmptyValue, scaleLevels } from '../../core/fields/fieldTypes';
import { fieldByLabel } from '../../core/diary/moments';
import { uid } from '../../core/model/id';
import { parseSpeech } from '../../core/diary/speech';
import type { BodyObservation, Entry, FieldDef, FieldValue, HealthDay, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { CompactScale } from './EntryPage';
import { useDictation } from '../../platform/useDictation';
import { BodyFigure } from '../../components/BodyFigure';
import { featureLabel, levelName } from '../../core/body/features';
import { regionById, regionName } from '../../core/body/regions';

/** Die Punkte, die man beim Erzählen durchgeht – mit einem Beispiel, was man sagen kann. */
const POINTS: { key: string; icon: string; title: string; say: string; fields: string[]; wake?: boolean }[] = [
  { key: 'morning', icon: '☀️', title: 'Aufstehen & Schlaf', say: '„Um halb acht aufgewacht, gleich aufgestanden, Wecker war auf 7, gut geschlafen.“', fields: ['Gleich aufgestanden?', 'Wecker gestellt auf', 'Schlafqualität'], wake: true },
  { key: 'night', icon: 'nose', title: 'Nacht & Nase', say: '„Mit Pflaster geschlafen, Nase war links zu, Mund ziemlich trocken, einmal aufs Klo.“', fields: ['Nasenpflaster', 'Nase zu', 'Nase – welche Seite?', 'Mund trocken', 'Halskratzen', 'Blut im Rachen / Nasenbluten', 'Nachts aufgewacht', 'Nachts aufs Klo'] },
  { key: 'belly', icon: '🫃', title: 'Bauch', say: '„Leichtes Bauchweh, krampfartig, Unterbauch links, nach dem Essen.“ – oder „Bauch ist gut.“', fields: ['Bauchschmerz', 'Art der Bauchschmerzen', 'Lokalisation', 'Bezug zu Mahlzeiten', 'Übelkeit', 'Würgen / Brechreiz', 'Sodbrennen', 'Erbrechen'] },
  { key: 'head', icon: '🤕', title: 'Kopf', say: '„Kopfweh mittel, drückend an der Stirn.“ – oder „kein Kopfweh.“', fields: ['Kopfschmerz', 'Kopf – wo?', 'Art der Kopfschmerzen'] },
  { key: 'ear', icon: '👂', title: 'Tinnitus', say: '„Tinnitus leicht, links, Pfeifen, kommt und geht.“', fields: ['Tinnitus', 'Tinnitus – Ohr', 'Tinnitus – Klang', 'Tinnitus – Verlauf'] },
  { key: 'energy', icon: '🔋', title: 'Müdigkeit & Erschöpfung', say: '„Ziemlich müde, ein bisschen erschöpft, eher im Kopf.“', fields: ['Müdigkeit', 'Erschöpfung', 'Art der Erschöpfung'] },
  { key: 'cold', icon: '🥶', title: 'Kälte', say: '„Mir ist kalt an den Füßen.“ – oder „keine Kälte.“', fields: ['Kälteempfinden', 'Wo kalt?'] },
  { key: 'food', icon: '🍽', title: 'Essen & Trinken', say: '„Zum Frühstück zwei Brote mit Käse gegessen und einen Kaffee getrunken.“', fields: ['Was gegessen?', 'Was getrunken?'] },
  { key: 'med', icon: '💊', title: 'Medikamente & Maßnahmen', say: '„Eine Buscopan genommen, Wärmflasche.“', fields: ['Medikamente', 'Maßnahmen'] },
  { key: 'evening', icon: '🌙', title: 'Abends', say: '„Handy um 11 weggelegt.“', fields: ['Handy weggelegt um'] },
  { key: 'measure', icon: '❤️', title: 'Messwerte', say: '„Blutdruck 130 zu 85, Puls 70.“', fields: ['Blutdruck oben', 'Blutdruck unten', 'Puls', 'Körpertemperatur', 'Gewicht', 'Sauerstoff'] },
];

const bodyKey = ({ region, feature }: BodyObservation) => `body:${region}:${feature}`;

/** Nur Werte übernehmen, die das Feld auch kennt (z. B. vorhandene Auswahl-Optionen). */
function fits(f: FieldDef, v: FieldValue): boolean {
  if (f.type === 'scale') return typeof v === 'number' && scaleLevels(f.config).some((l) => l.value === v);
  if (f.type === 'select') return typeof v === 'string' && (f.config.options ?? []).includes(v);
  if (f.type === 'multiselect') return Array.isArray(v) && v.every((x) => (f.config.options ?? []).includes(x));
  if (f.type === 'time') return typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);
  if (f.type === 'text' || f.type === 'bodymap') return !isEmptyValue(v);
  if (f.type === 'measurement' || f.type === 'number')
    return typeof v === 'number' && (f.config.min === undefined || v >= f.config.min) && (f.config.max === undefined || v <= f.config.max);
  return false;
}

/**
 * Erzählen: sprechen (oder diktieren/tippen) – während du redest, wertet die App den Text
 * direkt hier aus und hakt die Punkte ab. Zahlen lassen sich antippen und korrigieren.
 */
export function SpeakCard({ tracker, onDone }: { tracker: Tracker; onDone?: () => void }) {
  const { data, dispatch } = useStore();
  const [text, setText] = useState('');
  const [fix, setFix] = useState<Record<string, FieldValue>>({});
  const [excluded, setExcluded] = useState<string[]>([]);
  const [saved, setSaved] = useState<{ entry: Entry; health?: { previous?: HealthDay; next: HealthDay } } | null>(null);
  const exclude = (key: string) => setExcluded((items) => [...items, key]);
  const area = useRef<HTMLTextAreaElement>(null);
  const dict = useDictation((piece) => setText((t) => (t ? `${t.trimEnd()} ${piece.trim()}` : piece.trim())));
  const live = `${text} ${dict.partial}`.trim();
  const parsed = useMemo(() => parseSpeech(live), [live]);

  useEffect(() => {
    if (!dict.available) area.current?.focus();
  }, [dict.available]);

  // Erkannte Werte je Feld, mit Korrekturen darüber.
  const values: Record<string, FieldValue> = {};
  const fieldOf: Record<string, FieldDef> = {};
  for (const p of POINTS)
    for (const label of p.fields) {
      const f = fieldByLabel(tracker, label);
      if (!f) continue;
      fieldOf[label] = f;
      const v = label in fix ? fix[label] : parsed.values[label];
      if (v !== undefined && v !== null && fits(f, v)) values[label] = v;
    }
  const wake = excluded.includes('wake') ? undefined : parsed.wake;
  const body = parsed.body.filter((observation) => !excluded.includes(bodyKey(observation)));
  const eventField = fieldByLabel(tracker, 'Was ist passiert?');
  const events = parsed.events.filter((event) => eventField?.config.options?.includes(event) && !excluded.includes(`event:${event}`));
  const note = tracker.fields.find((f) => f.type === 'text' && f.config.multiline && !f.hidden);
  const count = Object.keys(values).length + (wake ? 1 : 0) + body.length + events.length;
  const canSave = !dict.listening && !dict.partial && (count > 0 || Boolean(note && text.trim()));
  const pointDone = (p: (typeof POINTS)[number]) => p.fields.some((l) => l in values) || (p.wake && !!wake);
  const visiblePoints = POINTS.filter((p) => (p.wake && wake) || p.fields.some((l) => fieldOf[l]));
  const next = !live ? visiblePoints[0] : undefined;

  const save = () => {
    if (!canSave) return;
    const out: Record<string, FieldValue> = {};
    for (const [label, value] of Object.entries(values)) out[fieldOf[label].id] = value;
    if (eventField && events.length) out[eventField.id] = events;
    if (note && text.trim()) out[note.id] = `🎙 ${text.trim()}`;
    const now = new Date();
    const entry: Entry = { id: uid(), trackerId: tracker.id, timestamp: now.toISOString(), values: out, ...(body.length ? { body } : {}) };
    dispatch({ type: 'entry/save', entry });
    const date = dayKey(now);
    const previous = data.health?.[date];
    const health = wake ? { previous, next: { ...previous, date, wake, source: previous?.source ?? 'manual' } satisfies HealthDay } : undefined;
    if (health) dispatch({ type: 'health/upsert', days: [health.next] });
    setSaved({ entry, health });
  };

  const undo = () => {
    if (!saved) return;
    dispatch({ type: 'entry/delete', id: saved.entry.id });
    const change = saved.health;
    if (change) {
      const current = data.health?.[change.next.date];
      if (current && current.wake === change.next.wake) {
        if (!change.previous && Object.keys(current).every((key) => key === 'date' || key === 'source' || key === 'wake')) {
          dispatch({ type: 'health/delete', date: current.date });
        } else {
          dispatch({ type: 'health/upsert', days: [{ ...current, wake: change.previous?.wake }] });
        }
      }
    }
    setSaved(null);
  };

  const startNew = () => {
    setText('');
    setFix({});
    setExcluded([]);
    setSaved(null);
  };

  if (saved)
    return (
      <section className="saved-card" role="status">
        <div className="saved-head">
          <span className="saved-check" aria-hidden>✓</span>
          <strong>Gespeichert · {formatClock(new Date(saved.entry.timestamp))}</strong>
        </div>
        <div className="saved-actions">
          <button className="btn ghost small" onClick={undo}>Rückgängig</button>
          <button className="btn ghost small" onClick={startNew}>Neuen Eintrag erzählen</button>
          {onDone && <button className="btn primary small" onClick={onDone}>Fertig</button>}
        </div>
      </section>
    );

  return (
    <>
      <section className="card speak-card">
        <div className="speak-top">
          {dict.available ? (
            <button type="button" className={`speak-orb ${dict.listening ? 'on' : ''}`} onClick={() => (dict.listening ? dict.stop() : dict.start())} aria-label={dict.listening ? 'Stopp' : 'Erzählen starten'}>
              <span className="orb-bars" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              <span className="orb-label">{dict.listening ? 'Tippen zum Stoppen' : text ? 'Weiter erzählen' : 'Antippen und erzählen'}</span>
            </button>
          ) : (
            <p className="speak-hint">
              Tippe ins Feld und drück auf der Tastatur das <b>🎤 Mikrofon</b> – dann einfach erzählen.
            </p>
          )}
          {dict.listening && <span className="speak-live">hört zu …</span>}
        </div>
        {next && (
          <p className="speak-next">
            <b>
              {next.title}:
            </b>{' '}
            {next.say}
          </p>
        )}
        <textarea
          ref={area}
          className="speak-text"
          rows={4}
          value={dict.partial ? `${text} ${dict.partial}`.trim() : text}
          placeholder="z. B. „Um halb acht aufgewacht, gut geschlafen. Leichtes Bauchweh, krampfartig. Kein Kopfweh. Tinnitus links, Pfeifen.“"
          readOnly={dict.listening}
          onChange={(e) => {
            setText(e.target.value);
            setFix({});
            setExcluded([]);
          }}
          aria-label="Was du erzählst"
        />
        {dict.error && <p className="error small">{dict.error} Tipp: ins Feld tippen und das 🎤 der Tastatur nutzen.</p>}
        {dict.available && !dict.error && <small className="muted">Klappt das Mikrofon oben nicht, tipp ins Feld und nutze das 🎤 der Tastatur.</small>}
      </section>

      <section className="card speak-points" aria-live="polite">
        <h2>Das habe ich verstanden</h2>
        {!count && <p className="muted small">{live ? 'Keine strukturierten Angaben erkannt.' : 'Erkannte Angaben erscheinen hier.'}</p>}
        {events.length > 0 && (
          <div className="sp-values" aria-label="Erkannte Ereignisse">
            {events.map((event) => (
              <span key={event} className="sp-chip">{event}<button type="button" aria-label={`${event} entfernen`} onClick={() => exclude(`event:${event}`)}>✕</button></span>
            ))}
          </div>
        )}
        <ul>
          {visiblePoints.filter(pointDone).map((p) => (
              <li key={p.key} className="sp-point done">
                <div className="sp-head">
                  <span className="sp-icon" aria-hidden><Doodle name="check" size={20} /></span>
                  <strong>{p.title}</strong>
                </div>
                <div className="sp-values">
                    {p.wake && wake && <span className="sp-chip">aufgewacht {wake}<button type="button" aria-label="Aufwachzeit entfernen" onClick={() => exclude('wake')}>✕</button></span>}
                    {p.fields
                      .filter((l) => l in values)
                      .map((l) => {
                        const f = fieldOf[l];
                        if (f.type === 'scale' && f.config.polarity !== 'higher-better')
                          return (
                            <div key={l} className="sp-scale">
                              <CompactScale field={f} value={values[l]} prev={null} onChange={(v) => setFix((x) => ({ ...x, [l]: v }))} />
                            </div>
                          );
                        return (
                          <span key={l} className="sp-chip">
                            {f.type === 'scale' ? `${l}: ` : f.type === 'text' || f.type === 'time' ? `${l.replace('?', '')}: ` : ''}
                            {formatValue(f, values[l])}
                            <button type="button" aria-label={`${l} entfernen`} onClick={() => setFix((x) => ({ ...x, [l]: null }))}>✕</button>
                          </span>
                        );
                      })}
                </div>
              </li>
          ))}
        </ul>
        {body.length > 0 && (
          <div className="sp-body">
            <div className="sp-head">
              <span className="sp-icon" aria-hidden><Doodle name="check" size={20} /></span>
              <strong>Körper</strong>
            </div>
            <div className="sp-body-row">
              <div className="sp-body-figs">
                {(['front', 'back'] as const)
                  .filter((v) => body.some((o) => regionById(o.region)?.views.includes(v)))
                  .map((v) => (
                    <BodyFigure key={v} sides={[v]} selected={body.map((o) => o.region)} size="small" />
                  ))}
              </div>
              <ul className="sp-body-list">
                {body.map((o) => (
                  <li key={bodyKey(o)}>
                    <b>{regionName(o.region)}</b>: {featureLabel(o.feature)}
                    {o.level !== undefined && ` · ${levelName(o.level)}`}
                    {o.context?.length ? ` · ${o.context.join(', ')}` : ''}
                    <button type="button" className="btn ghost small" aria-label={`${regionName(o.region)}: ${featureLabel(o.feature)} entfernen`} onClick={() => exclude(bodyKey(o))}>✕</button>
                    {o.level === undefined && o.feature !== 'verletzung' && o.feature !== 'haut' && <small className="muted"> (Stärke nicht genannt)</small>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {note && live && <p className="muted small">Der Text bleibt als Notiz erhalten, auch wenn du einen Vorschlag entfernst.</p>}
      </section>

      <div className="actions sticky quick-save">
        <span className="muted small quick-count">{dict.listening ? 'Zum Speichern Aufnahme stoppen' : count ? `${count} ${count === 1 ? 'Angabe' : 'Angaben'} erkannt` : 'Noch nichts erkannt'}</span>
        <button type="button" className="btn primary" disabled={!canSave} onClick={save}>
          Speichern
        </button>
      </div>
    </>
  );
}
