import { useEffect, useMemo, useRef, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { revealBelow, useKeepInView, visibleArea } from '../../app/keepInView';
import { MOODS, entryFeedback } from '../../core/diary/feedback';
import { MoodFeelings } from './MoodFeelings';
import { momentFeelings, momentMood, momentMoodPatch, moodMomentAt } from '../../core/diary/mood';
import { LevelButtons } from '../../components/LevelButtons';
import { dayCheckins, detailsOf, momentByKey, questionFor, symptomFields, withEvent, type MomentKey } from '../../core/diary/moments';
import { uid } from '../../core/model/id';
import type { Entry, FieldDef, FieldValue, SymptomDetail, Tracker } from '../../core/model/types';
import { AnamnesisEditor } from '../../components/AnamnesisEditor';
import { NoteLine } from '../../components/NoteLine';
import { cleanDetail, detailParts, lastSymptomOnset } from '../../core/body/anamnesis';
import { useStore } from '../../state/store';
import { FieldInput, severityColor } from '../../components/fieldInputs';
import { conditionMet, fmtLevel, formatValue, isAnswered, isEmptyValue, validateValues } from '../../core/fields/fieldTypes';
import { extraSymptomTiles, lastValueBefore, mergeQuickValues } from '../../core/diary/quickEntry';
import type { SavedNote } from './MomentCard';
import { SYMPTOM_LIBRARY } from '../../core/diary/library';
import { useEntryClock, useEntryDay } from '../../components/entryContext';
import { draftKey, hasContent, readDraft, writeDraft } from '../../core/diary/drafts';
import { MIDDAY_EXTRAS, extraFields, mergeExtras, wasToilet, withExtraValues } from '../../core/diary/extras';
import { entriesOf } from '../../core/analysis/analytics';
import { nextHint } from '../entry/EntryPage';
import { WhenSelect, useWhen } from '../entry/WhenSelect';
import { ExtraBlocks, revealFirstError } from './ExtraBlocks';
import { isCurrentDiaryDay } from '../../core/diary/entryTime';
import { SymptomSearch } from './SymptomSearch';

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

/** Vier Stufen – jeder Tipp eine Stufe stärker, nach „stark“ wieder leer. */
const STEPS = [0.5, 1, 2, 3];
const STEP_NAME: Record<number, string> = { 0.5: 'sehr leicht', 1: 'leicht', 2: 'mittel', 3: 'stark' };
const next = (v: number | undefined) => (v === undefined ? STEPS[0] : STEPS.find((s) => s > v));
/** Wie viele Punkte eine Stufe füllt (auch für Werte zwischen den Stufen aus anderen Formularen). */
const stepOf = (v: number) => STEPS.filter((s) => s <= v).length;

/**
 * „Jetzt“: Stimmung (ein Tipp speichert sie beim Tag – Mittag oder, nach der Uhrzeit, Abend) und Beschwerde-Kacheln.
 * Jeder Tipp auf eine Kachel = eine Stufe stärker. Details (z. B. die Bauch-Karte)
 * erscheinen sofort unter den Kacheln, sobald eine Beschwerde gewählt ist.
 */
export function QuickCheck({
  tracker,
  onSaved,
  momentKey,
  entry: editing,
  onCancel,
}: {
  tracker: Tracker;
  onSaved: (s: SavedNote) => void;
  momentKey?: MomentKey;
  /** Bestehenden Eintrag ändern: Kacheln und Details vorausgefüllt, gespeichert wird derselbe Eintrag. */
  entry?: Entry;
  onCancel?: () => void;
}) {
  const { data, dispatch } = useStore();
  const today = useEntryDay();
  // HEUTE-2: Angefangenes (Stufen, Angaben, Notizen) überlebt einen Wechsel von Reiter, Moment oder Tag
  const fixedClock = useEntryClock();
  const dKey = editing || fixedClock ? null : draftKey('qc', today, momentKey ?? 'symptom', tracker.id);
  type Draft = { extras: string[]; levels: Record<string, number>; details: Record<string, FieldValue>; more: Record<string, SymptomDetail>; extra: Record<string, FieldValue>; toilet: boolean };
  const [draft] = useState(() => readDraft<Draft>(dKey));
  const [extras, setExtras] = useState<string[]>(() => draft?.extras ?? []);
  const sf = symptomFields(tracker);
  const allSymptoms = [...sf.main, ...sf.more];
  // Selbst gewählte Beschwerden bleiben als Kachel (nicht nur bis zum Speichern)
  const keep = new Set(extraSymptomTiles(sf.more, data.entries, new Date()).map((f) => f.id));
  // Beim Ändern: die eingetragenen Stufen, Details und genauen Angaben vorausgefüllt
  const had = (f: FieldDef) => typeof editing?.values[f.id] === 'number' && (editing.values[f.id] as number) > 0;
  const [levels, setLevels] = useState<Record<string, number>>(() => draft?.levels ?? Object.fromEntries(allSymptoms.filter(had).map((f) => [f.id, editing!.values[f.id] as number])));
  const [details, setDetails] = useState<Record<string, FieldValue>>(() =>
    draft?.details ?? Object.fromEntries(allSymptoms.flatMap((f) => detailsOf(tracker, f)).flatMap((d) => (editing && !isEmptyValue(editing.values[d.id]) ? [[d.id, editing.values[d.id]]] : []))),
  );
  const tiles = [
    ...sf.main.filter((f) => TILE[f.label] || had(f)),
    ...sf.more.filter((f) => extras.includes(f.label) || had(f) || keep.has(f.id)),
  ];
  const tileOf = (f: FieldDef) => TILE[f.label] ?? { icon: SYMPTOM_LIBRARY.find((x) => x.label === f.label)?.icon ?? 'note', name: f.label, color: '#8f9bbf' };
  const addSymptom = (l: string) => {
    if (!TILE[l]) setExtras((x) => (x.includes(l) ? x : [...x, l]));
  };
  // B3: seit wann, Verlauf, schlimmer/besser … je Beschwerde
  const [more, setMore] = useState<Record<string, SymptomDetail>>(() => draft?.more ?? editing?.symptomDetails ?? {});
  /** Zeitpunkt wie bei Morgen, Abend, Essen …: „Jetzt“, „vor 15 Min“ … (beim Ändern bleibt die Zeit) */
  // F2: beim Nachtragen einer Beschwerde muss die Uhrzeit gewählt werden – keine erfundene 12:00
  const when = useWhen(momentKey ?? 'symptom');
  const refDate = editing ? new Date(editing.timestamp) : when.ref;
  /** Neuer Eintrag ohne gültigen Zeitpunkt (Uhrzeit fehlt oder liegt in der Zukunft) */
  const needTime = !editing && !when.ready;
  /**
   * T1 (Rückmeldung 04.12.): Mittag trägt die Mittag-Stimmung ein. Eine Beschwerde gehört zur Stimmung ihrer Uhrzeit –
   * abends zum Abend; so steht dort nie die Stimmung mit den Gefühlen vom Mittag vorausgewählt (#76 §1).
   */
  const moodMoment = momentKey === 'midday' ? 'midday' : moodMomentAt(refDate, dayCheckins(tracker, data.entries, today).evening?.timestamp);
  const moodWhen = moodMoment === 'evening' ? 'am Abend' : 'am Mittag';
  const mood = momentMood(data.days?.[today], moodMoment);
  /** Welcher Detail-Bereich offen ist – immer nur einer, die anderen sind eingeklappt. */
  const [openId, setOpenId] = useState<string | null>(null);
  const revealTimer = useRef(0);
  const revealFor = useRef<string | null>(null);
  useEffect(() => () => window.clearTimeout(revealTimer.current), []);
  /**
   * T1: Solange man auf Kacheln tippt, rollt die Seite NIE von selbst (sonst landet der nächste Tipp auf
   * einer anderen Beschwerde). Liegt die Zeile „… genauer · ＋ Notiz“ unter der Speichern-Leiste, zeigt
   * nach einer Pause ein kleiner Knopf über der Leiste den Weg dorthin – gerollt wird erst auf Tipp.
   */
  const [peek, setPeek] = useState<string | null>(null);
  const rowHidden = (id: string | null) => {
    const el = id ? document.getElementById(`qc-det-${id}`) : null;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.top + Math.min(r.height, 96) > visibleArea().bottom;
  };
  /**
   * HEUTE-1: Der Hinweis-Knopf schwebt über der Leiste (≈ 52 px hoch, rechts). Liegt dort eine Kachel, die man als
   * Nächstes antippen könnte, erscheint er nicht – sonst trifft der Tipp den Knopf, und die Seite rollt doch.
   */
  const peekOverTile = () => {
    const root = rootRef.current;
    const bar = root?.querySelector('.qc-actions');
    if (!root || !bar) return false;
    const b = bar.getBoundingClientRect();
    const zone = { top: b.top - 60, bottom: b.top, left: b.right - 260, right: b.right };
    return [...root.querySelectorAll('.qc-tile, .qc-search, .qc-none')].some((t) => {
      const r = t.getBoundingClientRect();
      return r.bottom > zone.top && r.top < zone.bottom && r.right > zone.left && r.left < zone.right;
    });
  };
  /** Zeit des letzten Kachel-Tipps (Monotonuhr, unabhängig von der Uhrzeit des Tagebuchs): ein Tipp auf den
   *  Hinweis kurz danach zählt nicht (war für die Kachel gemeint) */
  const lastTap = useRef(0);
  useEffect(() => {
    if (!peek) return;
    const check = () => {
      if (!rowHidden(peek)) setPeek(null);
    };
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [peek]);
  // D-033: angetippter Kopf bleibt stehen, auch wenn ein anderer Bereich darüber zuklappt (Akkordeon)
  const stay = useKeepInView();
  const toggleDetails = (id: string, head: HTMLElement) => {
    const opening = openId !== id;
    stay(head, opening ? { reveal: () => head.closest('.qc-details') } : undefined);
    setOpenId(opening ? id : null);
  };
  const chosen = tiles.filter((f) => levels[f.id] !== undefined);

  // D-025: Mittag nimmt Essen, Medizin, Toilette und Messwerte gleich mit („Dazu eintragen“)
  const moment = momentKey ? momentByKey(momentKey) : undefined;
  const withExtras = momentKey === 'midday';
  const extraDefs = withExtras ? MIDDAY_EXTRAS.flatMap((k) => extraFields(tracker, k, moment)) : [];
  const [extra, setExtra] = useState<Record<string, FieldValue>>(() =>
    draft?.extra ?? Object.fromEntries(extraDefs.flatMap((f) => (editing && !isEmptyValue(editing.values[f.id]) ? [[f.id, editing.values[f.id]]] : []))),
  );
  const [toilet, setToilet] = useState(() => draft?.toilet ?? (withExtras && !!editing && wasToilet(tracker, editing.values)));
  useEffect(() => {
    const d: Draft = { extras, levels, details, more, extra, toilet };
    // K4: ein angetipptes „nein“ (false) ist auch eine Antwort, die der Entwurf behalten soll
    writeDraft(dKey, hasContent({ levels, more, extra, toilet }) || Object.values(extra).some((v) => v === false) ? d : undefined);
  }, [dKey, extras, levels, details, more, extra, toilet]);
  // Nach dem Speichern starten die Blöcke wieder zugeklappt
  const [blocksKey, setBlocksKey] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const extraFilled = extraDefs.filter((f) => isAnswered(extra[f.id]));
  const extraErrors = validateValues(extraFilled, extra);
  const extraCount = extraFilled.length + (toilet ? 1 : 0);
  const entries = useMemo(() => entriesOf(tracker, data.entries), [tracker, data.entries]);
  /** „Beschwerde“: Stimmung steht unter den Kacheln, zugeklappt (Mittag: oben, wie bisher) */
  const [moodOpen, setMoodOpen] = useState(false);
  const moodFirst = momentKey === 'midday';
  const moodOnly = !editing && momentKey === 'midday' && mood !== undefined && chosen.length === 0 && extraCount === 0;

  const save = (raw: Record<string, FieldValue>, symptomDetails?: Record<string, SymptomDetail>) => {
    if (needTime) return;
    if (Object.keys(extraErrors).length) {
      revealFirstError(rootRef.current);
      return;
    }
    const m = moment;
    const sd = symptomDetails && Object.keys(symptomDetails).length ? { symptomDetails } : {};
    /** Dazu Eingetragenes übernehmen (Geleertes fällt weg) und sein Ereignis ergänzen. */
    const addExtras = (v: Record<string, FieldValue>) => (withExtras ? mergeExtras(tracker, withExtraValues(v, extraDefs, extra), { moment: m, toilet, before: editing?.values }) : v);
    let entry: Entry;
    if (editing) {
      // Derselbe Eintrag, derselbe Zeitpunkt; was die Kacheln nicht zeigen, bleibt erhalten
      const vals = addExtras(mergeQuickValues(editing.values, allSymptoms.map((f) => ({ id: f.id, detailIds: detailsOf(tracker, f).map((d) => d.id) })), raw));
      const { symptomDetails: _old, ...rest } = editing;
      entry = { ...rest, values: vals, ...sd };
    } else {
      const vals = addExtras(m ? withEvent(tracker, m, raw) : raw);
      entry = { id: uid(), trackerId: tracker.id, timestamp: (when.atSave() ?? when.at)!.toISOString(), values: vals, ...sd };
    }
    dispatch({ type: 'entry/save', entry });
    // gespeichert: der Entwurf ist erledigt (die Karte verschwindet gleich, ein Effekt liefe nicht mehr)
    writeDraft(dKey, undefined);
    onSaved({ entry, changes: entryFeedback(tracker, [...data.entries, entry], entry), hint: withExtras && isCurrentDiaryDay(entry.timestamp) ? nextHint(tracker, entry.values) : null });
    setLevels({});
    setDetails({});
    setMore({});
    setExtra({});
    setToilet(false);
    when.reset();
    setBlocksKey((k) => k + 1);
    setPeek(null);
  };
  const saveChosen = () => {
    const vals: Record<string, FieldValue> = Object.fromEntries(chosen.map((f) => [f.id, levels[f.id]]));
    for (const f of chosen) for (const d of detailsOf(tracker, f)) if (!isEmptyValue(details[d.id]) && conditionMet(d, tracker.fields, { ...details, ...levels })) vals[d.id] = details[d.id];
    const sd: Record<string, SymptomDetail> = {};
    for (const f of chosen) {
      const c = more[f.id] ? cleanDetail(more[f.id]) : undefined;
      if (c) sd[f.id] = c;
    }
    save(vals, sd);
  };
  const allGood = () => save(Object.fromEntries(sf.main.filter((f) => TILE[f.label]).map((f) => [f.id, 0])));
  const tap = (f: FieldDef) => {
    // T1: nach dem letzten Tipp (Pause 0,9 s) nur prüfen, ob „… genauer · ＋ Notiz“ zu sehen ist –
    // sonst erscheint der Hinweis-Knopf über der Leiste. Die Seite selbst bewegt sich nie.
    window.clearTimeout(revealTimer.current);
    revealFor.current = f.id;
    revealTimer.current = window.setTimeout(() => {
      revealTimer.current = 0;
      const id = revealFor.current;
      setPeek(rowHidden(id) && !peekOverTile() ? id : null);
    }, 900);
    lastTap.current = performance.now();
    setPeek(null);
    setLevels((s) => {
      const n = next(s[f.id]);
      const copy = { ...s };
      if (n === undefined) delete copy[f.id];
      else copy[f.id] = n;
      return copy;
    });
    // AUSKLAPPEN-6 (D-033): „… – genauer“ öffnet sich NICHT mehr von selbst (sonst stand ein langer Fragebogen
    // unsichtbar unter der Speichern-Leiste). Die Zeile darunter zeigt „antippen zum Ausfüllen“ und die Notiz.
  };

  const moodBlock = (
    <>
      <div className="qc-row-head">
        <span className="qc-label">Stimmung</span>
      </div>
      <LevelButtons label="Wie geht’s dir?" size="big" levels={MOODS.map((m) => ({ value: m.value, label: m.label }))} polarity="higher-better" value={mood} onChange={(v) => dispatch({ type: 'day/update', date: today, patch: momentMoodPatch(data.days?.[today], moodMoment, v) })} />
      {(mood !== undefined || momentFeelings(data.days?.[today], moodMoment).length > 0) && <MoodFeelings day={today} moment={moodMoment} compact />}
    </>
  );
  const count = chosen.length + extraCount;
  const peekField = peek ? chosen.find((f) => f.id === peek) : undefined;

  return (
    <div className="qc" ref={rootRef} data-dirty={chosen.length > 0 || extraCount > 0 ? 'true' : undefined}>
      {moodFirst && moodBlock}
      <div className="qc-row-head">
        <span className="qc-label">Beschwerden</span>
        <small className="muted">1 Tipp = sehr leicht · 4 Tipps = stark</small>
      </div>
      <div className="qc-tiles">
        {tiles.map((f) => {
          const v = levels[f.id];
          const t = tileOf(f);
          const step = v === undefined ? 0 : stepOf(v);
          return (
            <button
              key={f.id}
              type="button"
              className={`qc-tile ${v !== undefined ? 'on' : ''}`}
              style={{ '--cat': t.color, ...(v !== undefined ? { '--sev': severityColor(v / 3) } : {}) } as React.CSSProperties}
              aria-label={`${f.label}${v !== undefined ? `: ${STEP_NAME[v] ?? fmtLevel(v)}` : ''}`}
              onClick={() => tap(f)}
            >
              <Doodle className="qc-ticon" name={t.icon} size={34} />
              <span className="qc-tname">{t.name}</span>
              <span className="qc-steps" aria-hidden>
                {STEPS.map((_, i) => (
                  <i key={i} className={i < step ? 'on' : ''} />
                ))}
              </span>
              <span className="qc-level">{v !== undefined ? (STEP_NAME[v] ?? fmtLevel(v)) : ' '}</span>
            </button>
          );
        })}
      </div>

      <SymptomSearch tracker={tracker} taken={tiles.map((f) => f.label)} onAdded={addSymptom} />

      {/* „Keine Beschwerden“ bleibt eine eigene Wahl – direkt unter den Kacheln, ein Tipp speichert */}
      {!editing && chosen.length === 0 && (
        <button type="button" className="btn big qc-good qc-none" onClick={allGood} disabled={needTime}>
          ✓ Keine Beschwerden
        </button>
      )}

      {chosen.map((f) => {
        const ds = detailsOf(tracker, f).filter((d) => d.type !== 'timerange' && conditionMet(d, tracker.fields, { ...details, ...levels }));
        const open = openId === f.id;
        const summary = [
          ...ds.filter((d) => isAnswered(details[d.id])).map((d) => formatValue(d, details[d.id])),
          ...detailParts({ ...more[f.id], note: undefined }, refDate, new Date()),
        ].join(' · ');
        return (
          <div key={f.id} id={`qc-det-${f.id}`} className={`qc-details ${open ? 'open' : 'closed'}`} style={{ '--cat': tileOf(f).color } as React.CSSProperties}>
            <button type="button" className="qc-details-head" aria-expanded={open} onClick={(e) => toggleDetails(f.id, e.currentTarget)}>
              <span className="qc-details-title">{tileOf(f).name} – genauer</span>
              {!open && <small className="qc-details-sum">{summary || 'antippen zum Ausfüllen'}</small>}
              <span className={`mc-chev ${open ? 'open' : ''}`} aria-hidden>›</span>
            </button>
            {/* D-031: Notiz auch bei zugeklappten Angaben – direkt unter der Beschwerde */}
            <NoteLine id={`qc-note-${f.id}`} label={`Notiz zu ${f.label}`} value={more[f.id]?.note} onChange={(v) => setMore((m) => ({ ...m, [f.id]: { ...(m[f.id] ?? {}), note: v } }))} />
            {open && (
              <>
                {ds.map((d) => (
                  <div key={d.id} className="field quick-field">
                    <label htmlFor={`qc-${d.id}`}>{questionFor(d.label, d.description).ask}</label>
                    <FieldInput id={`qc-${d.id}`} field={d} value={details[d.id] ?? null} onChange={(val) => setDetails((s) => ({ ...s, [d.id]: val }))} />
                  </div>
                ))}
                <AnamnesisEditor
                  idPrefix={`qc-${f.id}`}
                  value={more[f.id] ?? {}}
                  refDate={refDate}
                  prev={lastSymptomOnset(data.entries, f.id, refDate)}
                  onChange={(v) => setMore((m) => ({ ...m, [f.id]: v }))}
                />
                <button
                  type="button"
                  className="btn small qc-details-done"
                  onClick={(e) => {
                    // zuklappen: der Kopf „… – genauer“ kommt dorthin zurück, wo man ihn sieht
                    stay(e.currentTarget.closest('.qc-details')?.querySelector('.qc-details-head'));
                    setOpenId(null);
                  }}
                >
                  Fertig ✓
                </button>
              </>
            )}
          </div>
        );
      })}

      {!moodFirst && (
        <div className={`qc-mood-fold ${moodOpen ? 'open' : ''}`}>
          <button
            type="button"
            className="qc-details-head"
            aria-expanded={moodOpen}
            onClick={(e) => {
              const head = e.currentTarget;
              stay(head, moodOpen ? undefined : { reveal: () => head.parentElement });
              setMoodOpen((o) => !o);
            }}
          >
            <span className="qc-details-title">Stimmung {moodWhen}</span>
            {!moodOpen && <small className="qc-details-sum qc-mood-sum">{mood !== undefined ? MOODS.find((m) => m.value === mood)?.label : 'freiwillig'}</small>}
            <span className={`mc-chev ${moodOpen ? 'open' : ''}`} aria-hidden>›</span>
          </button>
          {moodOpen && moodBlock}
        </div>
      )}

      {withExtras && (
        <ExtraBlocks
          key={blocksKey}
          tracker={tracker}
          moment={moment}
          keys={MIDDAY_EXTRAS}
          values={extra}
          onChange={(f, v) => setExtra((s) => ({ ...s, [f.id]: v }))}
          toilet={toilet}
          onToilet={setToilet}
          prev={(f) => lastValueBefore(entries, f.id, refDate)}
          errors={extraErrors}
        />
      )}

      {/* Gleiche Leiste wie bei Morgen, Abend, Essen …: klebt unten über der Tab-Leiste,
          sobald es etwas zu speichern gibt */}
      {(editing || count > 0 || moodOnly || needTime) && (
        <div className={`mc-save qc-actions ${moodOnly ? 'mood-only' : ''}`}>
          {peekField && (
            <button
              type="button"
              className="qc-peek"
              onClick={() => {
                if (performance.now() - lastTap.current < 600) return;
                const row = document.getElementById(`qc-det-${peekField.id}`);
                setPeek(null);
                revealBelow(null, row, { show: 120 });
              }}
            >
              ↓ {tileOf(peekField).name} genauer · ＋ Notiz
            </button>
          )}
          {!editing && !moodOnly && (
            <WhenSelect w={when} />
          )}
          {editing && onCancel && (
            <button type="button" className="btn ghost small mc-cancel" onClick={onCancel}>
              Abbrechen
            </button>
          )}
          {editing ? (
            <button type="button" className="btn primary" onClick={saveChosen}>
              Speichern
            </button>
          ) : count > 0 ? (
            // nur „Dazu eingetragen“ (z. B. Essen): speichern ohne Beschwerde
            <button type="button" className="btn primary" disabled={needTime} onClick={chosen.length ? saveChosen : () => save({})}>
              Speichern ({count})
            </button>
          ) : !moodOnly ? (
            // F2: beim Nachtragen erst die Uhrzeit wählen – die Leiste zeigt „um …“ schon vor der ersten Kachel
            <button type="button" className="btn primary" disabled>
              Speichern
            </button>
          ) : (
            // Mittag ist auch mit der Stimmung allein erledigt
            <button type="button" className="btn primary" disabled={needTime} onClick={() => save({})}>
              Nur Stimmung speichern
            </button>
          )}
        </div>
      )}
    </div>
  );
}
