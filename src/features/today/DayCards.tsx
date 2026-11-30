import { useEffect, useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Doodle } from '../../components/Doodle';
import { FieldInput, severityColor } from '../../components/fieldInputs';
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { FEELINGS, MOOD_COLORS, MOOD_WORD, faceOf, moodFromScore, moodScoreOf } from '../../core/diary/mood';
import { BodyFlow } from '../body/BodyFlow';
import { featureLabel } from '../../core/body/features';
import { regionName } from '../../core/body/regions';
import { INFLUENCE_LIBRARY, SYMPTOM_LIBRARY } from '../../core/diary/library';
import { detailsOf, questionFor } from '../../core/diary/moments';
import { conditionMet, fmtLevel, formatValue, isEmptyValue, polarityOf, scaleLevels } from '../../core/fields/fieldTypes';
import { symptomField } from '../../core/fields/templates';
import { diaryDay, entryDay, parseDayKey } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { Entry, FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { navigate } from '../../app/router';
import { useStore } from '../../state/store';
import { DashboardCards } from './DashboardCards';

/**
 * „Heute“ als Tageskarten: Stimmung, Beschwerden, Einflüsse, Schlaf, Energie, Messwerte, Notiz.
 * Alle Karten schreiben in EINEN Tageseintrag (daily) – Zeit-Einträge (Essen, Check-ins) bleiben daneben.
 */

const norm = (s: string) => s.trim().toLocaleLowerCase('de-DE');
const META_EVENTS = new Set(['aufgestanden', 'mittags-check', 'schlafen gegangen']);
const short = (v: number) => (v === 0.5 ? '½' : fmtLevel(v));

/** Tageseintrag lesen und ändern (für heute oder einen vergangenen Tag). */
export function useDaily(tracker: Tracker, day: string) {
  const { data, dispatch } = useStore();
  const entry = data.entries.find((e) => e.trackerId === tracker.id && e.daily && entryDay(e.timestamp) === day);
  const dayEntries = data.entries.filter((e) => e.trackerId === tracker.id && entryDay(e.timestamp) === day);
  const set = (patch: Record<string, FieldValue | undefined>) => {
    const values: Record<string, FieldValue> = { ...(entry?.values ?? {}) };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === null || isEmptyValue(v)) delete values[k];
      else values[k] = v;
    }
    if (!entry && !Object.keys(values).length) return;
    const ts = day === diaryDay(new Date()) ? new Date() : new Date(parseDayKey(day).getTime() + 12 * 3600e3);
    const next: Entry = entry ? { ...entry, values } : { id: uid(), trackerId: tracker.id, timestamp: ts.toISOString(), values, daily: true };
    if (!Object.keys(values).length && entry && !entry.body?.length && !entry.flare) dispatch({ type: 'entry/delete', id: entry.id });
    else dispatch({ type: 'entry/save', entry: next });
  };
  /** Wert des Tages: Tageseintrag zuerst, sonst (bei Skalen) der höchste Wert aus den Einträgen des Tages. */
  const value = (f: FieldDef): FieldValue | undefined => {
    const v = entry?.values[f.id];
    if (v !== undefined) return v;
    if (f.type === 'scale') {
      const xs = dayEntries.map((e) => e.values[f.id]).filter((x): x is number => typeof x === 'number');
      return xs.length ? Math.max(...xs) : undefined;
    }
    return undefined;
  };
  return { entry, dayEntries, set, value };
}

/** Eine einklappbare Karte mit rundem Symbol, Titel und Zusammenfassung. */
export function DayCard({
  id,
  icon,
  title,
  summary,
  filled,
  color = '#4a68b5',
  open,
  onToggle,
  children,
  badge,
  hideFoot,
}: {
  id: string;
  icon: string;
  title: string;
  summary?: ReactNode;
  filled: boolean;
  color?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  badge?: ReactNode;
  hideFoot?: boolean;
}) {
  const panelId = useId();
  return (
    <section className={`card day-card dashboard-day-card ${open ? 'open' : ''} ${filled ? 'filled' : ''}`} id={`dc-${id}`} style={{ '--cat': color } as React.CSSProperties}>
      <button type="button" className="dc-head" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className="dc-icon">
          <Doodle name={icon} size={26} />
          {!filled && <i className="dc-plus">+</i>}
        </span>
        <span className="dc-title">
          <b>
            {title}
            {badge}
          </b>
          {!open && summary && <small className="dc-summary">{summary}</small>}
        </span>
        <span className="dc-more" aria-hidden>•••</span>
      </button>
      <div className="dc-body" id={panelId} hidden>{null}</div>
      {open && <Sheet title={title} icon={icon} color={color} onClose={onToggle} hideFoot={hideFoot}>{children}</Sheet>}
    </section>
  );
}

/**
 * Fenster von unten (wie bei Mobil-Apps üblich): Titel, Inhalt, großer „Fertig“-Knopf.
 * Tippen auf den Hintergrund oder ✕ schließt; alles wird beim Antippen sofort gespeichert.
 */
export function Sheet({ title, icon, color, onClose, children, doneLabel = 'Fertig', hideFoot }: { title: string; icon?: string; color?: string; onClose: () => void; children: ReactNode; doneLabel?: string; hideFoot?: boolean }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  return createPortal(
    <div className="sheet-layer">
      <div className="sheet-backdrop" onClick={onClose} aria-hidden />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} style={{ '--cat': color } as React.CSSProperties}>
        <div className="sheet-grab" aria-hidden />
        <header className="sheet-head">
          {icon && (
            <span className="sheet-icon">
              <Doodle name={icon} size={24} />
            </span>
          )}
          <h2>{title}</h2>
          <button type="button" className="sheet-x" aria-label="Schließen" onClick={onClose}>✕</button>
        </header>
        <div className="sheet-body">{children}</div>
        {!hideFoot && (
          <footer className="sheet-foot">
            <button type="button" className="btn primary big" onClick={onClose}>{doneLabel}</button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Skala als Knopfreihe 0 · ½ · 1 · 2 · 3 – nochmal tippen = leeren. */
export function ScaleRow({ field, value, onChange }: { field: FieldDef; value: FieldValue | undefined; onChange: (v: number | undefined) => void }) {
  const levels = scaleLevels(field.config);
  const max = levels[levels.length - 1]?.value || 3;
  const worse = polarityOf(field) === 'higher-worse';
  return (
    <div className="scale-row" role="radiogroup" aria-label={field.label}>
      {levels.map((l) => {
        const on = value === l.value;
        const c = worse ? (l.value === 0 ? '#3aa79a' : severityColor(l.value / max)) : severityColor(1 - l.value / max);
        return (
          <button
            key={l.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${l.value}${l.label ? ` – ${l.label}` : ''}`}
            className={`sr-btn ${on ? 'on' : ''}`}
            style={{ '--c': c } as React.CSSProperties}
            onClick={() => onChange(on ? undefined : l.value)}
          >
            {short(l.value)}
          </button>
        );
      })}
    </div>
  );
}

export function DayCards({ tracker, day }: { tracker: Tracker; day: string }) {
  const { data, dispatch } = useStore();
  const d = useDaily(tracker, day);
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (id: string) => setOpen((cards) => cards.includes(id) ? cards.filter((card) => card !== id) : [...cards, id]);
  const note = data.days?.[day];
  const health = data.health?.[day];
  const byLabel = (l: string) => tracker.fields.find((f) => norm(f.label) === norm(l) && !f.hidden);
  const fieldsOf = (labels: string[]) => labels.map(byLabel).filter((f): f is FieldDef => !!f);

  // --- Beschwerden
  const symptoms = tracker.fields.filter((f) => !f.hidden && f.type === 'scale' && polarityOf(f) === 'higher-worse');
  const groups = [...new Set(symptoms.map((f) => f.group ?? 'Weitere'))];
  const withValue = symptoms.filter((f) => typeof d.value(f) === 'number' && (d.value(f) as number) > 0);
  const answered = symptoms.filter((f) => typeof d.value(f) === 'number');
  const [addSym, setAddSym] = useState(false);
  /** Körper-Ablauf im Beschwerden-Fenster (S-03): null = zu, sonst ggf. mit vorgewähltem Merkmal */
  const [bodyFlow, setBodyFlow] = useState<{ feature?: string } | null>(null);
  const addSymptom = (label: string) => {
    setAddSym(false);
    const lib = SYMPTOM_LIBRARY.find((x) => norm(x.label) === norm(label));
    if (lib?.body) {
      setBodyFlow({ feature: lib.body });
      return;
    }
    if (!tracker.fields.some((f) => norm(f.label) === norm(label)))
      dispatch({ type: 'tracker/save', tracker: { ...tracker, fields: [...tracker.fields, { ...symptomField(label), group: 'Weitere Beschwerden' }] } });
  };
  const bodyToday = data.entries
    .filter((e) => e.body?.length && entryDay(e.timestamp) === day)
    .flatMap((e) => e.body!.map((o, i) => ({ key: `${e.id}-${i}`, entryId: e.id, o })));
  const bodyText = (o: (typeof bodyToday)[number]['o']) =>
    `${regionName(o.region)} · ${featureLabel(o.feature, data.bodyFeatures)}${typeof o.score === 'number' ? ` ${o.score}/10` : ''}`;
  const flowAt = day === diaryDay(new Date()) ? undefined : new Date(parseDayKey(day).getTime() + 12 * 3600e3).toISOString();

  // --- Einflüsse: alles, was an diesem Tag passiert ist (aus allen Einträgen)
  const listOf = (label: string) => {
    const f = byLabel(label);
    if (!f) return [];
    return [...new Set(d.dayEntries.flatMap((e) => {
      const v = e.values[f.id];
      if (typeof v === 'string') return v.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
      if (Array.isArray(v)) return v;
      return [];
    }))].filter((x) => !META_EVENTS.has(norm(x)));
  };
  const influence = [
    { key: 'ev', label: 'Was war los?', icon: 'zap', items: listOf('Was ist passiert?').filter((x) => !['gegessen', 'getrunken', 'medikament genommen', 'toilette'].includes(norm(x))) },
    { key: 'food', label: 'Essen & Trinken', icon: 'plate', items: [...listOf('Was gegessen?'), ...listOf('Was getrunken?')] },
    { key: 'med', label: 'Medikamente', icon: 'pill', items: listOf('Medikamente') },
    { key: 'help', label: 'Was hilft', icon: 'sprout', items: listOf('Maßnahmen') },
  ];
  const evField = byLabel('Was ist passiert?');
  const evOptions = (evField?.config.options ?? []).filter((o) => !META_EVENTS.has(norm(o)) && !['gegessen', 'getrunken', 'medikament genommen', 'toilette', 'geschlafen'].includes(norm(o)));
  const dailyEvents = (evField && Array.isArray(d.entry?.values[evField.id]) ? (d.entry!.values[evField.id] as string[]) : []) as string[];
  const infCount = influence.reduce((n, g) => n + g.items.length, 0);
  /** Stärke je Einfluss (FB-05): Tippen schaltet aus → wenig → mittel → viel → aus */
  const STRENGTH = ['', 'wenig', 'mittel', 'viel'];
  const strengthOf = (o: string) => note?.strength?.[o] ?? (dailyEvents.includes(o) ? 1 : 0);
  const withStrength = (o: string) => (strengthOf(o) > 0 ? `${o} (${STRENGTH[strengthOf(o)]})` : o);
  const cycleEvent = (o: string) => {
    if (!evField) return;
    const cur = strengthOf(o);
    const next = cur >= 3 ? 0 : cur + 1;
    d.set({ [evField.id]: next ? [...new Set([...dailyEvents, o])] : dailyEvents.filter((x) => x !== o) });
    const strength = { ...(note?.strength ?? {}) };
    if (next) strength[o] = next;
    else delete strength[o];
    dispatch({ type: 'day/update', date: day, patch: { strength } });
  };
  const [addInf, setAddInf] = useState(false);
  const addInfluence = (label: string) => {
    setAddInf(false);
    if (!evField) return;
    if (!(evField.config.options ?? []).some((o) => norm(o) === norm(label)))
      dispatch({ type: 'tracker/save', tracker: { ...tracker, fields: tracker.fields.map((f) => (f.id === evField.id ? { ...f, config: { ...f.config, options: [...(f.config.options ?? []), label] } } : f)) } });
    if (!dailyEvents.includes(label)) {
      d.set({ [evField.id]: [...dailyEvents, label] });
      dispatch({ type: 'day/update', date: day, patch: { strength: { ...(note?.strength ?? {}), [label]: 1 } } });
    }
  };

  // --- Schlaf
  const sleepFields = fieldsOf(['Schlafqualität', 'Nasenpflaster', 'Nase zu', 'Mund trocken', 'Nachts aufgewacht', 'Nachts aufs Klo', 'Wecker gestellt auf', 'Gleich aufgestanden?', 'Handy weggelegt um']);
  const sleepQ = byLabel('Schlafqualität');
  const sleepFilled = health?.sleepHours !== undefined || note?.sleepHours !== undefined || (sleepQ ? d.value(sleepQ) !== undefined : false);

  // --- Messwerte
  const measureFields = fieldsOf(['Blutdruck oben', 'Blutdruck unten', 'Puls', 'Körpertemperatur', 'Gewicht', 'Sauerstoff']);
  const measured = measureFields.filter((f) => d.value(f) !== undefined);
  const healthPills = [
    health?.restingHr !== undefined && `Ruhepuls ${health.restingHr}`,
    health?.hrv !== undefined && `HRV ${health.hrv} ms`,
    health?.steps !== undefined && `${health.steps.toLocaleString('de-DE')} Schritte`,
    health?.weight !== undefined && `${fmtLevel(health.weight)} kg`,
  ].filter(Boolean) as string[];

  // --- Toilette
  const wcFields = fieldsOf(['Stuhl – Form (Bristol)', 'Stuhl – Auffälligkeiten']);

  const allNone = () => d.set(Object.fromEntries(symptoms.filter((f) => d.value(f) === undefined).map((f) => [f.id, 0])));

  const moodScore = moodScoreOf(note);

  const cards = [
      <DayCard
        key="mood" id="mood"
        icon={moodScore ? faceOf(moodScore) : 'face3'}
        title="Stimmung"
        filled={moodScore !== undefined}
        color={moodScore ? MOOD_COLORS[moodScore] : undefined}
        open={open.includes('mood')}
        onToggle={() => toggle('mood')}
        badge={moodScore ? <span className="dc-count" style={{ color: MOOD_COLORS[moodScore] }}>{moodScore}</span> : undefined}
        summary={moodScore ? [MOOD_WORD(moodScore), ...(note?.feelings ?? [])].join(' · ') : 'Wie geht’s dir?'}
      >
        <div className="mood10" role="radiogroup" aria-label="Stimmung von 1 bis 10">
          {[1, 3, 5, 7, 9].map((top) => (
            <div key={top} className="mood10-col">
              <span className="mood10-face" style={{ color: MOOD_COLORS[top] }}><Doodle name={faceOf(top)} size={30} /></span>
              {[top, top + 1].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={moodScore === n}
                  aria-label={`Stimmung ${n} von 10`}
                  className={`sr-btn mood10-btn ${moodScore === n ? 'on' : ''}`}
                  style={{ '--c': MOOD_COLORS[n] } as React.CSSProperties}
                  onClick={() => dispatch({ type: 'day/update', date: day, patch: moodScore === n ? { moodScore: undefined, mood: undefined } : { moodScore: n, mood: moodFromScore(n) } })}
                >
                  {n}
                </button>
              ))}
            </div>
          ))}
        </div>
        <h4 className="sheet-sub">Gefühle <small className="muted">(optional)</small></h4>
        <div className="chips feelings">
          {[...new Set([...FEELINGS, ...(note?.feelings ?? [])])].map((f) => {
            const on = !!note?.feelings?.includes(f);
            return (
              <button key={f} type="button" className={`chip ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => {
                const cur = note?.feelings ?? [];
                dispatch({ type: 'day/update', date: day, patch: { feelings: on ? cur.filter((x) => x !== f) : [...cur, f] } });
              }}>{f}</button>
            );
          })}
          <button type="button" className="chip" aria-label="Eigenes Gefühl hinzufügen" onClick={() => {
            const v = window.prompt('Eigenes Gefühl')?.trim();
            if (v) dispatch({ type: 'day/update', date: day, patch: { feelings: [...new Set([...(note?.feelings ?? []), v])] } });
          }}>＋</button>
        </div>
        <NoteBox value={note?.moodNote ?? ''} placeholder="Notiz zur Stimmung …" onSave={(v) => dispatch({ type: 'day/update', date: day, patch: { moodNote: v } })} />
      </DayCard>,

      <DayCard
        key="sym" id="sym"
        icon="belly"
        title="Beschwerden"
        color="#E06A78"
        filled={answered.length > 0 || bodyToday.length > 0}
        open={open.includes('sym')}
        onToggle={() => { setBodyFlow(null); setAddSym(false); toggle('sym'); }}
        hideFoot={!!bodyFlow}
        badge={withValue.length + bodyToday.length ? <span className="dc-count">{withValue.length + bodyToday.length}</span> : undefined}
        summary={withValue.length || bodyToday.length ? [...bodyToday.map((b) => bodyText(b.o)), ...withValue.map((f) => `${f.label} ${short(d.value(f) as number)}`)].join(' · ') : answered.length ? 'keine Beschwerden' : 'Nichts eingetragen – „Keine?“ mit einem Tipp'}
      >
        {bodyFlow ? (
          <BodyFlow feature={bodyFlow.feature} at={flowAt} onClose={() => setBodyFlow(null)} />
        ) : (
        <>
        <button type="button" className="btn primary big sym-add" onClick={() => setBodyFlow({})}>＋ Beschwerde am Körper</button>
        {bodyToday.length > 0 && (
          <ul className="sym-body-list">
            {bodyToday.map((b) => (
              <li key={b.key}>
                <span className="sym-body-dot" style={{ background: severityColor((b.o.score ?? (b.o.level ?? 1) * 3) / 10) }} />
                {bodyText(b.o)}
                {b.o.quality?.length ? <small className="muted"> · {b.o.quality.join(', ')}</small> : null}
              </li>
            ))}
          </ul>
        )}
        {answered.length === 0 && bodyToday.length === 0 && (
          <button type="button" className="btn ghost small dc-none" onClick={allNone}>✓ Heute keine Beschwerden</button>
        )}
        <h4 className="sheet-sub">Ohne Körperstelle <small className="muted">(0 = keine · erneut tippen = leeren)</small></h4>
        {groups.map((g) => (
          <div key={g} className="sym-group">
            <h4>{g}</h4>
            {symptoms
              .filter((f) => (f.group ?? 'Weitere') === g)
              .map((f) => {
                const v = d.entry?.values[f.id];
                const recorded = v === undefined ? d.value(f) : undefined;
                const details = typeof v === 'number' && v > 0 ? detailsOf(tracker, f).filter((x) => x.type !== 'timerange' && conditionMet(x, tracker.fields, { ...(d.entry?.values ?? {}), [f.id]: v })) : [];
                return (
                  <div key={f.id} className="sym-row">
                    <div className="sym-line">
                      <span className="sym-label">{f.label}</span>
                      <ScaleRow field={f} value={v} onChange={(n) => d.set({ [f.id]: n })} />
                    </div>
                    {typeof recorded === 'number' && <small className="muted">Aus Einträgen mit Uhrzeit: {short(recorded)}</small>}
                    {details.length > 0 && (
                      <details className="sym-details">
                        <summary>
                          genauer{' '}
                          <small className="muted">
                            {details
                              .filter((x) => !isEmptyValue(d.entry?.values[x.id]) && d.entry?.values[x.id] !== false)
                              .map((x) => formatValue(x, d.entry!.values[x.id]))
                              .join(' · ')}
                          </small>
                        </summary>
                        {details.map((x) => (
                          <div key={x.id} className="field quick-field">
                            <label htmlFor={`dd-${x.id}`}>{questionFor(x.label, x.description).ask}</label>
                            <FieldInput id={`dd-${x.id}`} field={x} value={d.entry?.values[x.id] ?? null} onChange={(val) => d.set({ [x.id]: val })} />
                          </div>
                        ))}
                      </details>
                    )}
                  </div>
                );
              })}
          </div>
        ))}
        {addSym ? (
          <SearchOrCreate library={SYMPTOM_LIBRARY} own={symptoms.map((f) => f.label)} taken={symptoms.map((f) => f.label)} placeholder="Beschwerde suchen oder anlegen" onPick={addSymptom} limit={500} />
        ) : (
          <button type="button" className="btn ghost small" onClick={() => setAddSym(true)}>＋ Andere Beschwerde suchen</button>
        )}
        </>
        )}
      </DayCard>,

      <DayCard
        key="inf" id="inf"
        icon="sprout"
        title="Einflüsse"
        color="#7c6fd6"
        filled={infCount > 0 || dailyEvents.length > 0}
        open={open.includes('inf')}
        onToggle={() => toggle('inf')}
        badge={infCount + dailyEvents.length ? <span className="dc-count">{infCount + dailyEvents.length}</span> : undefined}
        summary={[...dailyEvents.map(withStrength), ...influence.flatMap((g) => g.items)].slice(0, 5).join(' · ') || 'Essen, Medikamente, Stress, was geholfen hat'}
      >
        {evField && evOptions.length > 0 && (
          <div className="inf-group">
            <h4><Doodle name="zap" size={18} /> Heute war <small className="muted">(mehrmals tippen = stärker)</small></h4>
            <div className="chips inf-chips">
              {[...new Set([...evOptions, ...dailyEvents.filter((x) => !META_EVENTS.has(norm(x)))])].map((o) => {
                const n = strengthOf(o);
                return (
                  <button key={o} type="button" className={`chip inf-chip lvl${n} ${n ? 'active' : ''}`} aria-pressed={n > 0} aria-label={n ? `${o}: ${STRENGTH[n]}` : o} onClick={() => cycleEvent(o)}>
                    {o}
                    {n > 0 && <span className="inf-dots" aria-hidden>{'●'.repeat(n)}{'○'.repeat(3 - n)}</span>}
                  </button>
                );
              })}
            </div>
            {addInf ? (
              <SearchOrCreate library={INFLUENCE_LIBRARY} own={evOptions} taken={dailyEvents} placeholder="Einfluss suchen oder anlegen" onPick={addInfluence} limit={200} />
            ) : (
              <button type="button" className="btn ghost small" onClick={() => setAddInf(true)}>＋ Einfluss hinzufügen</button>
            )}
          </div>
        )}
        {influence.slice(1).map((g) => (
          <div key={g.key} className="inf-group">
            <h4>
              <Doodle name={g.icon} size={18} /> {g.label}
            </h4>
            {g.items.length ? <p className="inf-items">{g.items.join(', ')}</p> : <p className="muted small">noch nichts</p>}
          </div>
        ))}
        {day === diaryDay(new Date()) ? (
          <p className="muted small">Essen, Medikamente und „Was hilft“ trägst du mit Uhrzeit oben unter „Eintragen“ ein.</p>
        ) : (
          <button type="button" className="btn ghost small" onClick={() => navigate(`/t/${tracker.id}/entry?d=${day}`)}>＋ Für diesen Tag nachtragen</button>
        )}
      </DayCard>,

      <DayCard
        key="sleep" id="sleep"
        icon="moon"
        title="Schlaf (letzte Nacht)"
        color="#8C9BE0"
        filled={sleepFilled}
        open={open.includes('sleep')}
        onToggle={() => toggle('sleep')}
        summary={[
          health?.sleepHours !== undefined ? `${fmtLevel(health.sleepHours)} h` : note?.sleepHours !== undefined && `${fmtLevel(note.sleepHours)} h`,
          health?.sleepStart && health?.wake && `${health.sleepStart}–${health.wake}`,
          sleepQ && d.value(sleepQ) !== undefined && `Qualität ${formatValue(sleepQ, d.value(sleepQ)!)}`,
        ].filter(Boolean).join(' · ') || 'Wie hast du geschlafen?'}
      >
        {health?.sleepHours !== undefined ? (
          <p className="dc-health"><Doodle name="moon" size={18} /> {fmtLevel(health.sleepHours)} h{health.sleepStart && health.wake ? ` · ${health.sleepStart} bis ${health.wake}` : ''} <small className="muted">(vom Armband)</small></p>
        ) : (
          <>
            <div className="sleep-hours">
              <span className="sleep-hours-label"><Doodle name="bed" size={20} /> Geschlafen</span>
              <div className="stepper" role="group" aria-label="Schlafdauer">
                <button type="button" className="sr-btn" aria-label="Eine halbe Stunde weniger" disabled={!note?.sleepHours} onClick={() => dispatch({ type: 'day/update', date: day, patch: { sleepHours: Math.max(0, (note?.sleepHours ?? 0) - 0.5) || undefined } })}>−</button>
                <output aria-live="polite">{note?.sleepHours !== undefined ? `${fmtLevel(note.sleepHours)} h` : '–'}</output>
                <button type="button" className="sr-btn" aria-label="Eine halbe Stunde mehr" onClick={() => dispatch({ type: 'day/update', date: day, patch: { sleepHours: Math.min(16, note?.sleepHours !== undefined ? note.sleepHours + 0.5 : 7) } })}>＋</button>
              </div>
            </div>
            <button type="button" className="dc-sync" onClick={() => navigate('/settings/health')}>📲 Schlaf vom Armband holen <span>›</span></button>
          </>
        )}
        {[...sleepFields.filter((f) => f === sleepQ), ...sleepFields.filter((f) => f !== sleepQ)].map((f) => (
          <div key={f.id} className="field quick-field">
            <label htmlFor={`ds-${f.id}`}>{questionFor(f.label, f.description).ask}</label>
            {f.type === 'scale' ? (
              <>
                <ScaleRow field={f} value={d.entry?.values[f.id]} onChange={(n) => d.set({ [f.id]: n })} />
                {d.entry?.values[f.id] === undefined && d.value(f) !== undefined && (
                  <small className="muted">Aus Einträgen mit Uhrzeit: {formatValue(f, d.value(f)!)}</small>
                )}
              </>
            ) : (
              <FieldInput id={`ds-${f.id}`} field={f} value={d.entry?.values[f.id] ?? null} onChange={(v) => d.set({ [f.id]: v })} />
            )}
          </div>
        ))}
      </DayCard>,

      <DayCard key="energy" id="energy" icon="battery" title="Energie" color="#E3A93B" filled={note?.energy !== undefined} open={open.includes('energy')} onToggle={() => toggle('energy')} summary={note?.energy ? `${note.energy} von 5` : 'Wie viel Kraft hast du heute?'}>
        <div className="energy-row" role="radiogroup" aria-label="Energie">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={note?.energy === n}
              className={`sr-btn big ${note?.energy === n ? 'on' : ''}`}
              style={{ '--c': severityColor(1 - (n - 1) / 4) } as React.CSSProperties}
              onClick={() => {
                dispatch({ type: 'day/update', date: day, patch: { energy: note?.energy === n ? undefined : n } });
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="energy-scale muted small">
          <span>leer</span>
          <span>voll</span>
        </div>
      </DayCard>,

      (measureFields.length > 0 || healthPills.length > 0) && (
        <DayCard
          key="measure" id="measure"
          icon="heart"
          title="Messwerte"
          color="#C95A66"
          filled={measured.length > 0 || healthPills.length > 0}
          open={open.includes('measure')}
          onToggle={() => toggle('measure')}
          summary={[...healthPills, ...measured.map((f) => `${f.label} ${formatValue(f, d.value(f)!)}`)].join(' · ') || 'Blutdruck, Puls, Gewicht …'}
        >
          {healthPills.length > 0 ? (
            <div className="dc-pills">
              {healthPills.map((p) => (
                <span key={p}>{p}</span>
              ))}
            </div>
          ) : (
            <button type="button" className="dc-sync" onClick={() => navigate('/settings/health')}>📲 Werte vom Handy/Armband holen <span>›</span></button>
          )}
          <ul className="measure-list">
            {measureFields.map((f) => (
              <MeasureRow key={f.id} field={f} value={d.entry?.values[f.id]} onSave={(v) => d.set({ [f.id]: v })} />
            ))}
          </ul>
        </DayCard>
      ),

      wcFields.length > 0 && (
        <DayCard
          key="wc" id="wc"
          icon="toilet"
          title="Toilette"
          color="#B98D6A"
          filled={wcFields.some((f) => d.value(f) !== undefined)}
          open={open.includes('wc')}
          onToggle={() => toggle('wc')}
          summary={wcFields.filter((f) => d.value(f) !== undefined).map((f) => formatValue(f, d.value(f)!)).join(' · ') || 'Stuhl nach Bristol-Skala'}
        >
          {wcFields.map((f) => (
            <div key={f.id} className="field quick-field">
              <label htmlFor={`dw-${f.id}`}>{questionFor(f.label, f.description).ask}</label>
              <FieldInput id={`dw-${f.id}`} field={f} value={d.entry?.values[f.id] ?? null} onChange={(v) => d.set({ [f.id]: v })} />
            </div>
          ))}
        </DayCard>
      ),

      <DayCard key="note" id="note" icon="note" title="Notiz" color="#6f9bd8" filled={!!note?.note?.trim()} open={open.includes('note')} onToggle={() => toggle('note')} summary={note?.note?.trim() || 'Was war heute besonders?'}>
        <NoteBox value={note?.note ?? ''} onSave={(v) => dispatch({ type: 'day/update', date: day, patch: { note: v } })} />
      </DayCard>,
  ];
  return <DashboardCards cards={cards} primaryTrackerId={tracker.id} day={day} />;
}

/** Messwert als Listenzeile: Name + Einheit links, Wert oder gestricheltes „＋“ rechts (FB-08). */
function MeasureRow({ field, value, onSave }: { field: FieldDef; value: FieldValue | undefined; onSave: (v: FieldValue | undefined) => void }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(typeof value === 'number' ? String(value) : '');
  const commit = () => {
    const n = Number(v.replace(',', '.'));
    onSave(v.trim() === '' || Number.isNaN(n) ? undefined : n);
    setEdit(false);
  };
  const unit = field.config.unit ?? '';
  return (
    <li className="measure-row">
      <span className="measure-name">
        <b>{field.label}</b>
        {unit && <small className="muted">{unit}</small>}
      </span>
      {edit ? (
        <input
          className="measure-input"
          type="text"
          inputMode="decimal"
          autoFocus
          aria-label={`${field.label}${unit ? ` in ${unit}` : ''}`}
          value={v}
          onChange={(e) => setV(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      ) : typeof value === 'number' ? (
        <button type="button" className="measure-value" aria-label={`${field.label} ${fmtLevel(value)} ändern`} onClick={() => { setV(String(value)); setEdit(true); }}>
          {fmtLevel(value)} <small>{unit}</small>
        </button>
      ) : (
        <button type="button" className="measure-add" aria-label={`${field.label} eintragen`} onClick={() => setEdit(true)}>＋</button>
      )}
    </li>
  );
}

function NoteBox({ value, onSave, placeholder = 'z. B. lange im Zug gesessen, Streit, gut gelaunt nach dem Sport …' }: { value: string; onSave: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(value);
  return (
    <div className="note-box" data-dirty={v !== value ? 'true' : undefined}>
      <textarea rows={3} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} placeholder={placeholder} aria-label={placeholder.startsWith('Notiz zur') ? 'Notiz zur Stimmung' : 'Notiz'} />
      <button type="button" className="btn primary" disabled={v === value} onClick={() => onSave(v)}>Speichern</button>
    </div>
  );
}

/** Wie viele Karten heute ausgefüllt sind – für den Fortschritt oben. */
export function dayProgress(tracker: Tracker, entries: Entry[], day: string, days: Record<string, { mood?: number; energy?: number; note?: string }> = {}, sleepHours?: number) {
  const es = entries.filter((e) => e.trackerId === tracker.id && entryDay(e.timestamp) === day);
  const has = (pred: (f: FieldDef) => boolean) => tracker.fields.some((f) => !f.hidden && pred(f) && es.some((e) => !isEmptyValue(e.values[f.id])));
  const parts = [
    !!days[day]?.mood,
    has((f) => f.type === 'scale' && polarityOf(f) === 'higher-worse'),
    has((f) => ['Was gegessen?', 'Was getrunken?', 'Medikamente', 'Maßnahmen'].includes(f.label)),
    sleepHours !== undefined || has((f) => f.label === 'Schlafqualität'),
    days[day]?.energy !== undefined,
  ];
  return { done: parts.filter(Boolean).length, total: parts.length };
}
