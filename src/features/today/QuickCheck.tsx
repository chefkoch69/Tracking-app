import { useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { MOODS, entryFeedback } from '../../core/diary/feedback';
import { MoodFeelings, moodPatch } from './MoodFeelings';
import { detailsOf, momentByKey, questionFor, symptomFields, withEvent, type MomentKey } from '../../core/diary/moments';
import { diaryDay, parseDayKey } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { Entry, FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { FieldInput, severityColor } from '../../components/fieldInputs';
import { conditionMet, formatValue, isEmptyValue } from '../../core/fields/fieldTypes';
import type { SavedNote } from './MomentCard';
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { SYMPTOM_LIBRARY } from '../../core/diary/library';
import { symptomField } from '../../core/fields/templates';

/** Kurze Namen und feste Farben für die Kacheln. */
const TILE: Record<string, { icon: string; name: string; color: string }> = {
  Bauchschmerz: { icon: 'belly', name: 'Bauch', color: '#E8835F' },
  Übelkeit: { icon: 'nausea', name: 'Übel', color: '#8DBA5E' },
  'Nase zu': { icon: 'nose', name: 'Nase zu', color: '#7C93C9' },
  Nasenbluten: { icon: 'nosebleed', name: 'Nasenbluten', color: '#C95A66' },
  Kopfschmerz: { icon: 'head', name: 'Kopf', color: '#E06A78' },
  Tinnitus: { icon: 'ear', name: 'Tinnitus', color: '#5E9FD8' },
  Müdigkeit: { icon: 'tired', name: 'Müde', color: '#A584D6' },
  Erschöpfung: { icon: 'battery', name: 'Erschöpft', color: '#E3A93B' },
  Kälteempfinden: { icon: 'cold', name: 'Kalt', color: '#4FB3C4' },
};
export const MOOD_BLOB = ['', '#E06A78', '#EE9A6B', '#E9C35A', '#8DBA5E', '#4FAF92'];

/** Gemeinsame Stimmungszeile im Layout des Mittags-Check-ins. */
export function CheckinMood({ day }: { day: string }) {
  const { data, dispatch } = useStore();
  const note = data.days?.[day];
  const mood = note?.mood;
  return (
    <>
      <div className="qc-row-head">
        <span className="qc-label">Stimmung</span>
      </div>
      <div className="qc-moods" role="radiogroup" aria-label="Wie geht’s dir?">
        {MOODS.map((m) => (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={mood === m.value}
            className={`qc-mood ${mood === m.value ? 'on' : ''}`}
            style={{ '--cat': MOOD_BLOB[m.value] } as React.CSSProperties}
            onClick={() => dispatch({ type: 'day/update', date: day, patch: moodPatch(mood, m.value) })}
          >
            <Doodle name={`face${m.value}`} size={38} />
            <small>{m.label}</small>
          </button>
        ))}
      </div>
      {mood !== undefined && <MoodFeelings day={day} compact />}
    </>
  );
}

/** Vier Stufen – jeder Tipp eine Stufe stärker, nach „stark“ wieder leer. */
const STEPS = [0.5, 1, 2, 3];
const STEP_NAME: Record<number, string> = { 0.5: 'sehr leicht', 1: 'leicht', 2: 'mittel', 3: 'stark' };
const next = (v: number | undefined) => {
  if (v === undefined) return STEPS[0];
  const i = STEPS.indexOf(v);
  return i < 0 || i === STEPS.length - 1 ? undefined : STEPS[i + 1];
};

/**
 * „Jetzt“: Stimmung (ein Tipp speichert sie für den Tag) und Beschwerde-Kacheln.
 * Jeder Tipp auf eine Kachel = eine Stufe stärker. Details (z. B. die Bauch-Karte)
 * erscheinen sofort unter den Kacheln, sobald eine Beschwerde gewählt ist.
 */
export function QuickCheck({ tracker, onSaved, momentKey, day = diaryDay(new Date()) }: { tracker: Tracker; onSaved: (s: SavedNote) => void; momentKey?: MomentKey; day?: string }) {
  const { data, dispatch } = useStore();
  const historical = day !== diaryDay(new Date());
  const [localTime, setLocalTime] = useState('12:00');
  const [extras, setExtras] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const sf = symptomFields(tracker);
  const tiles = [...sf.main.filter((f) => TILE[f.label]), ...sf.more.filter((f) => extras.includes(f.label))];
  const tileOf = (f: FieldDef) => TILE[f.label] ?? { icon: SYMPTOM_LIBRARY.find((x) => x.label === f.label)?.icon ?? 'note', name: f.label, color: '#8f9bbf' };
  const addSymptom = (label: string) => {
    const exists = tracker.fields.find((f) => f.label.toLocaleLowerCase('de-DE') === label.toLocaleLowerCase('de-DE'));
    if (!exists) dispatch({ type: 'tracker/save', tracker: { ...tracker, fields: [...tracker.fields, { ...symptomField(label), group: 'Weitere Beschwerden' }] } });
    const l = exists?.label ?? label;
    if (!TILE[l]) setExtras((x) => (x.includes(l) ? x : [...x, l]));
    setSearching(false);
  };
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [details, setDetails] = useState<Record<string, FieldValue>>({});
  /** Welcher Detail-Bereich offen ist – immer nur einer, die anderen sind eingeklappt. */
  const [openId, setOpenId] = useState<string | null>(null);
  const chosen = tiles.filter((f) => levels[f.id] !== undefined);

  const save = (raw: Record<string, FieldValue>) => {
    const m = momentKey ? momentByKey(momentKey) : undefined;
    const vals = m ? withEvent(tracker, m, raw) : raw;
    const now = new Date();
    const timestamp = historical ? parseDayKey(day) : now;
    if (historical) {
      if (!localTime) return;
      const [hours, minutes] = localTime.split(':').map(Number);
      if (hours < 4) timestamp.setDate(timestamp.getDate() + 1);
      timestamp.setHours(hours, minutes);
    }
    const entry: Entry = { id: uid(), trackerId: tracker.id, timestamp: timestamp.toISOString(), values: vals };
    dispatch({ type: 'entry/save', entry });
    onSaved({ entry, changes: entryFeedback(tracker, [...data.entries, entry], entry), hint: null });
    setLevels({});
    setDetails({});
  };
  const saveChosen = () => {
    const vals: Record<string, FieldValue> = Object.fromEntries(chosen.map((f) => [f.id, levels[f.id]]));
    for (const f of chosen) for (const d of detailsOf(tracker, f)) if (details[d.id] !== undefined && details[d.id] !== null && conditionMet(d, tracker.fields, { ...details, ...levels })) vals[d.id] = details[d.id];
    save(vals);
  };
  const allGood = () => save(Object.fromEntries(sf.main.filter((f) => TILE[f.label]).map((f) => [f.id, 0])));
  const tap = (f: FieldDef) => {
    const was = levels[f.id];
    setLevels((s) => {
      const n = next(s[f.id]);
      const copy = { ...s };
      if (n === undefined) delete copy[f.id];
      else copy[f.id] = n;
      return copy;
    });
    // Neu gewählte Beschwerde: ihre Details öffnen, die anderen klappen zu
    if (was === undefined) setOpenId(f.id);
  };

  return (
    <div className="qc" data-dirty={chosen.length > 0 ? 'true' : undefined}>
      <CheckinMood day={day} />

      <div className="qc-row-head">
        <span className="qc-label">Beschwerden</span>
        <small className="muted">1 Tipp = sehr leicht · 4 Tipps = stark</small>
      </div>
      <div className="qc-tiles">
        {tiles.map((f) => {
          const v = levels[f.id];
          const t = tileOf(f);
          const step = v === undefined ? 0 : STEPS.indexOf(v) + 1;
          return (
            <button
              key={f.id}
              type="button"
              className={`qc-tile ${v !== undefined ? 'on' : ''}`}
              style={{ '--cat': t.color, ...(v !== undefined ? { '--sev': severityColor(v / 3) } : {}) } as React.CSSProperties}
              aria-label={`${f.label}${v !== undefined ? `: ${STEP_NAME[v]}` : ''}`}
              onClick={() => tap(f)}
            >
              <Doodle className="qc-ticon" name={t.icon} size={34} />
              <span className="qc-tname">{t.name}</span>
              <span className="qc-steps" aria-hidden>
                {STEPS.map((_, i) => (
                  <i key={i} className={i < step ? 'on' : ''} />
                ))}
              </span>
              <span className="qc-level">{v !== undefined ? STEP_NAME[v] : ' '}</span>
            </button>
          );
        })}
      </div>

      {searching ? (
        <div className="qc-search">
          <SearchOrCreate
            library={SYMPTOM_LIBRARY}
            limit={500}
            own={sf.more.map((f) => f.label)}
            taken={tiles.map((f) => f.label)}
            placeholder="Beschwerde suchen oder anlegen"
            onPick={addSymptom}
          />
          <button type="button" className="btn ghost small" onClick={() => setSearching(false)}>Schließen</button>
        </div>
      ) : (
        <button type="button" className="btn ghost small qc-more" onClick={() => setSearching(true)}>
          ＋ Andere Beschwerde
        </button>
      )}

      {chosen.map((f) => {
        const ds = detailsOf(tracker, f).filter((d) => d.type !== 'timerange' && conditionMet(d, tracker.fields, { ...details, ...levels }));
        if (!ds.length) return null;
        const open = openId === f.id;
        const summary = ds
          .filter((d) => !isEmptyValue(details[d.id]) && details[d.id] !== false)
          .map((d) => formatValue(d, details[d.id]))
          .join(' · ');
        return (
          <div key={f.id} className={`qc-details ${open ? 'open' : 'closed'}`} style={{ '--cat': tileOf(f).color } as React.CSSProperties}>
            <button type="button" className="qc-details-head" aria-expanded={open} onClick={() => setOpenId(open ? null : f.id)}>
              <span className="qc-details-title">{tileOf(f).name} – genauer</span>
              {!open && <small className="qc-details-sum">{summary || 'antippen zum Ausfüllen'}</small>}
              <span className={`mc-chev ${open ? 'open' : ''}`} aria-hidden>›</span>
            </button>
            {open && (
              <>
                {ds.map((d) => (
                  <div key={d.id} className="field quick-field">
                    <label htmlFor={`qc-${d.id}`}>{questionFor(d.label, d.description).ask}</label>
                    <FieldInput id={`qc-${d.id}`} field={d} value={details[d.id] ?? null} onChange={(val) => setDetails((s) => ({ ...s, [d.id]: val }))} />
                  </div>
                ))}
                <button type="button" className="btn small qc-details-done" onClick={() => setOpenId(null)}>
                  Fertig ✓
                </button>
              </>
            )}
          </div>
        );
      })}

      <div className="qc-actions">
        {historical && <label>Uhrzeit <input type="time" value={localTime} onChange={(event) => setLocalTime(event.target.value)} /></label>}
        {chosen.length > 0 ? (
          <button type="button" className="btn primary big" disabled={historical && !localTime} onClick={saveChosen}>
            Speichern
          </button>
        ) : (
          <button type="button" className="btn big qc-good" disabled={historical && !localTime} onClick={allGood}>
            ✓ Keine Beschwerden
          </button>
        )}
      </div>
    </div>
  );
}
