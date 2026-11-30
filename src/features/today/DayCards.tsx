import { useEffect, useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Doodle } from '../../components/Doodle';
import { FieldInput, severityColor } from '../../components/fieldInputs';
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { MOODS } from '../../core/diary/feedback';
import { SYMPTOM_LIBRARY } from '../../core/diary/library';
import { detailsOf, questionFor } from '../../core/diary/moments';
import { conditionMet, fmtLevel, formatValue, isEmptyValue, polarityOf, scaleLevels } from '../../core/fields/fieldTypes';
import { symptomField } from '../../core/fields/templates';
import { diaryDay, entryDay, parseDayKey } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { Entry, FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { navigate } from '../../app/router';
import { useStore } from '../../state/store';
import { MOOD_BLOB } from './QuickCheck';
import { DashboardCards } from './DashboardCards';

/**
 * „Heute“ als Tageskarten: Stimmung, Beschwerden, Einflüsse, Schlaf, Energie, Messwerte, Notiz.
 * Alle Karten schreiben in EINEN Tageseintrag (daily) – Zeit-Einträge (Essen, Check-ins) bleiben daneben.
 */

const norm = (s: string) => s.trim().toLocaleLowerCase('de-DE');
const uniqueLabels = (items: string[]) => [...new Map(items.map((item) => [norm(item), item])).values()];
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
      {open && <Sheet title={title} icon={icon} color={color} onClose={onToggle}>{children}</Sheet>}
    </section>
  );
}

/**
 * Fenster von unten (wie bei Mobil-Apps üblich): Titel, Inhalt, großer „Fertig“-Knopf.
 * Tippen auf den Hintergrund oder ✕ schließt; alles wird beim Antippen sofort gespeichert.
 */
export function Sheet({ title, icon, color, onClose, children, doneLabel = 'Fertig' }: { title: string; icon?: string; color?: string; onClose: () => void; children: ReactNode; doneLabel?: string }) {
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
        <footer className="sheet-foot">
          <button type="button" className="btn primary big" onClick={onClose}>{doneLabel}</button>
        </footer>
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
  const addSymptom = (label: string) => {
    if (!tracker.fields.some((f) => norm(f.label) === norm(label)))
      dispatch({ type: 'tracker/save', tracker: { ...tracker, fields: [...tracker.fields, { ...symptomField(label), group: 'Weitere Beschwerden' }] } });
    setAddSym(false);
  };

  // --- Einflüsse: alles, was an diesem Tag passiert ist (aus allen Einträgen)
  const listOf = (label: string) => {
    const f = byLabel(label);
    if (!f) return [];
    return uniqueLabels(d.dayEntries.flatMap((e) => {
      const v = e.values[f.id];
      if (typeof v === 'string') return v.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
      if (Array.isArray(v)) return v;
      return [];
    })).filter((x) => !META_EVENTS.has(norm(x)));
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
  const influenceSummary = uniqueLabels(influence.flatMap((group) => group.items));

  // --- Schlaf
  const sleepFields = fieldsOf(['Schlafqualität', 'Nasenpflaster', 'Nase zu', 'Mund trocken', 'Nachts aufgewacht', 'Nachts aufs Klo', 'Wecker gestellt auf', 'Gleich aufgestanden?', 'Handy weggelegt um']);
  const sleepQ = byLabel('Schlafqualität');
  const sleepFilled = health?.sleepHours !== undefined || (sleepQ ? d.value(sleepQ) !== undefined : false);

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

  const cards = [
      <DayCard key="mood" id="mood" icon={note?.mood ? `face${note.mood}` : 'face3'} title="Stimmung" filled={!!note?.mood} color={note?.mood ? MOOD_BLOB[note.mood] : undefined} open={open.includes('mood')} onToggle={() => toggle('mood')} summary={note?.mood ? MOODS.find((m) => m.value === note.mood)?.label : 'Wie geht’s dir?'}>
        <div className="qc-moods" role="radiogroup" aria-label="Stimmung">
          {MOODS.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={note?.mood === m.value}
              className={`qc-mood ${note?.mood === m.value ? 'on' : ''}`}
              style={{ '--cat': MOOD_BLOB[m.value] } as React.CSSProperties}
              onClick={() => {
                dispatch({ type: 'day/update', date: day, patch: { mood: note?.mood === m.value ? undefined : m.value } });
              }}
            >
              <Doodle name={`face${m.value}`} size={36} />
              <small>{m.label}</small>
            </button>
          ))}
        </div>
      </DayCard>,

      <DayCard
        key="sym" id="sym"
        icon="belly"
        title="Beschwerden"
        color="#E06A78"
        filled={answered.length > 0}
        open={open.includes('sym')}
        onToggle={() => toggle('sym')}
        badge={withValue.length ? <span className="dc-count">{withValue.length}</span> : undefined}
        summary={withValue.length ? withValue.map((f) => `${f.label} ${short(d.value(f) as number)}`).join(' · ') : answered.length ? 'keine Beschwerden' : 'Nichts eingetragen – „Keine?“ mit einem Tipp'}
      >
        {answered.length === 0 && (
          <button type="button" className="btn ghost small dc-none" onClick={allNone}>✓ Heute keine Beschwerden</button>
        )}
        <p className="muted small">Die Auswahl speichert einen Tageswert. Erneutes Antippen entfernt ihn.</p>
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
          <button type="button" className="btn ghost small" onClick={() => setAddSym(true)}>＋ Andere Beschwerde</button>
        )}
        <button type="button" className="btn ghost small" onClick={() => navigate('/body')}>🚶 Auf der Körperkarte eintragen</button>
      </DayCard>,

      <DayCard
        key="inf" id="inf"
        icon="sprout"
        title="Einflüsse"
        color="#7c6fd6"
        filled={influenceSummary.length > 0}
        open={open.includes('inf')}
        onToggle={() => toggle('inf')}
        badge={influenceSummary.length ? <span className="dc-count">{influenceSummary.length}</span> : undefined}
        summary={influenceSummary.slice(0, 5).join(' · ') || 'Essen, Medikamente, Stress, was geholfen hat'}
      >
        {evField && evOptions.length > 0 && (
          <div className="inf-group">
            <h4><Doodle name="zap" size={18} /> Tagesereignis markieren</h4>
            <div className="chips">
              {evOptions.map((o) => {
                const on = dailyEvents.includes(o);
                return (
                  <button key={o} type="button" className={`chip ${on ? 'active' : ''}`} onClick={() => d.set({ [evField.id]: on ? dailyEvents.filter((x) => x !== o) : [...dailyEvents, o] })}>
                    {o}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {influence.map((g) => (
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
          health?.sleepHours !== undefined && `${fmtLevel(health.sleepHours)} h`,
          health?.sleepStart && health?.wake && `${health.sleepStart}–${health.wake}`,
          sleepQ && d.value(sleepQ) !== undefined && `Qualität ${formatValue(sleepQ, d.value(sleepQ)!)}`,
        ].filter(Boolean).join(' · ') || 'Wie hast du geschlafen?'}
      >
        {health?.sleepHours !== undefined ? (
          <p className="dc-health"><Doodle name="moon" size={18} /> {fmtLevel(health.sleepHours)} h{health.sleepStart && health.wake ? ` · ${health.sleepStart} bis ${health.wake}` : ''} <small className="muted">(vom Armband)</small></p>
        ) : (
          <button type="button" className="dc-sync" onClick={() => navigate('/settings/health')}>📲 Schlaf vom Armband holen <span>›</span></button>
        )}
        {sleepFields.map((f) => (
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
          {measureFields.map((f) => (
            <div key={f.id} className="field quick-field">
              <label htmlFor={`dm-${f.id}`}>{f.label}</label>
              <FieldInput id={`dm-${f.id}`} field={f} value={d.entry?.values[f.id] ?? null} onChange={(v) => d.set({ [f.id]: v })} />
            </div>
          ))}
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

function NoteBox({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <div className="note-box" data-dirty={v !== value ? 'true' : undefined}>
      <textarea rows={4} value={v} onChange={(e) => setV(e.target.value)} placeholder="z. B. lange im Zug gesessen, Streit, gut gelaunt nach dem Sport …" aria-label="Notiz" />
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
