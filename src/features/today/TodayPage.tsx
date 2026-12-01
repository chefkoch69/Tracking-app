import { useEffect, useMemo, useRef, useState } from 'react';
import { onCompose } from './compose';
import { Doodle } from '../../components/Doodle';
import { SetupCard } from './SetupCard';
import { askConfirm } from '../../components/confirm';
import { addDays, dayKey, formatClock, entryDay, diaryDay, parseDayKey } from '../../core/model/dates';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { FAVORITE_ICON, favoriteValues, favorites } from '../../core/diary/favorites';
import { uid } from '../../core/model/id';
import { slotKey } from '../../core/diary/schedule';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { DayRhythmChart } from '../../components/DayRhythm';
import { appointmentLabel, dayRhythm, daysUntil, questionList } from '../../core/diary/feedback';
import { experimentDay } from '../../core/diary/experiments';
import { MomentCard, type SavedNote } from './MomentCard';
import { QuickCheck } from './QuickCheck';
import { HelperCard } from './HelperCard';
import { FieldsCard } from './FieldsCard';
import { Onboarding } from './Onboarding';
import { DayCards } from './DayCards';
import { DashboardCards } from './DashboardCards';
import { TodayOverview } from './TodayOverview';
import { regionName } from '../../core/body/regions';
import { featureLabel } from '../../core/body/features';
import { checkinForHour, dayCheckins, type CheckinKey, type MomentKey } from '../../core/diary/moments';
import { FollowUpCard, SavedCard } from '../entry/EntryPage';
import { useDueTrackers, useNow } from '../../platform/reminders';
import { navigate } from '../../app/router';
import { EntryRow } from '../../components/EntryRow';
import { WeekReviewCard } from '../history/WeekReviewCard';
import { EntryDayProvider, useEntryTime } from './entryDay';


export function TodayPage() {
  const { data, dispatch } = useStore();
  const now = useNow();
  const [day, setDay] = useState(() => diaryDay(new Date()));
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const due = useDueTrackers(now);
  const active = data.trackers.filter((t) => !t.archived);

  if (!data.trackers.length) return <Onboarding />;

  // Haupt-Tracker: der Schnell-Check-in, sonst der mit den meisten Symptomen.
  const mainTracker =
    active.find((t) => t.quick && !t.demo) ??
    active.find((t) => t.quick) ??
    [...active].sort((a, b) => b.fields.filter((f) => f.type === 'scale').length - a.fields.filter((f) => f.type === 'scale').length).find((t) => t.fields.filter((f) => f.type === 'scale').length >= 2);

  const today = diaryDay(now);
  const isToday = day === today;
  const shift = (n: number) => {
    setDay((selected) => {
      const next = dayKey(addDays(parseDayKey(selected), n));
      return next <= today ? next : selected;
    });
  };

  return (
    <div className="page today">
      <header
        className="page-head today-head"
        onTouchStart={(e) => {
          const touch = e.touches[0];
          swipeStart.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchCancel={() => { swipeStart.current = null; }}
        onTouchEnd={(e) => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (!start) return;
          const touch = e.changedTouches[0];
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) >= 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) shift(dx > 0 ? -1 : 1);
        }}
      >
        <div className="day-nav">
          <button type="button" className="dn-btn" aria-label="Tag davor" onClick={() => shift(-1)}>‹</button>
          <h1>
            {isToday ? 'Heute, ' : ''}
            {parseDayKey(day).toLocaleDateString('de-DE', isToday ? { day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'long' })}
          </h1>
          <button type="button" className="dn-btn" aria-label="Tag danach" disabled={isToday} onClick={() => shift(1)}>›</button>
        </div>
        {isToday && today !== dayKey(now) && <p className="muted small">Nach Mitternacht – zählt noch zum Vortag (bis 4 Uhr).</p>}
        {!isToday && (
          <button type="button" className="btn small dn-today" onClick={() => setDay(today)}>Zurück zu heute</button>
        )}
        <BandLine now={now} day={day} onPick={setDay} />
      </header>

      <SetupCard />

      {data.trackers.some((t) => t.demo) && !data.entries.some((e) => data.trackers.find((t) => t.id === e.trackerId && !t.demo)) && (
        <div className="demo-banner">
          <span>
            <b>Beispieldaten</b> · Die mit „(Demo)“ markierten Tracker sind erfundene Beispiele.
          </span>
          <button className="btn small" onClick={async () => (await askConfirm('Alle Beispiel-Tracker und ihre Einträge entfernen? Deine eigenen Tracker bleiben erhalten.', { okLabel: 'Beispiele entfernen' })) && dispatch({ type: 'demo/remove' })}>
            Beispiele entfernen
          </button>
        </div>
      )}

      {due.length > 0 && (
        <section className="reminders">
          {due.map(({ tracker, slot, snoozedUntil }) => (
            <div key={tracker.id} className="reminder-card" style={{ '--accent': tracker.color } as React.CSSProperties}>
              <div className="rc-top">
                <span className="rc-icon">{tracker.icon}</span>
                <span>
                  <small className="muted">Erinnerung · {formatClock(slot)}{snoozedUntil && ` · geschlummert bis ${formatClock(snoozedUntil)}`}</small>
                  <strong>{tracker.name}</strong>
                </span>
              </div>
              <div className="rc-actions">
                <button className="btn ghost small" onClick={() => dispatch({ type: 'reminder/update', trackerId: tracker.id, patch: { skippedSlot: slotKey(slot) } })}>
                  Überspringen
                </button>
                <button
                  className="btn ghost small"
                  onClick={() =>
                    dispatch({
                      type: 'reminder/update',
                      trackerId: tracker.id,
                      patch: { snooze: { slot: slotKey(slot), until: new Date(now.getTime() + 15 * 60000).toISOString() } },
                    })
                  }
                >
                  Später (15 Min)
                </button>
                <button className="btn primary small" onClick={() => navigate(tracker.quick ? '/now' : `/t/${tracker.id}/entry`)}>Jetzt eintragen</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <TodayOverview tracker={mainTracker} day={day} isToday={isToday} />

      {mainTracker?.quick && <LogCard key={`log-${day}`} tracker={mainTracker} now={now} day={day} isToday={isToday} checks={dayCheckins(mainTracker, data.entries, day)} />}
      {isToday && mainTracker && !mainTracker.quick && <FollowUpCard tracker={mainTracker} />}

      {mainTracker?.quick ? (
        <section className="my-day" aria-labelledby="my-day-title">
          <h2 id="my-day-title" className="my-day-title">{isToday ? 'Mein Tag' : 'Dieser Tag'}</h2>
          <DayStory trackers={active} main={mainTracker} day={day} isToday={isToday} />
          <h3 className="my-day-sub">Tageswerte</h3>
          <DayCards key={day} tracker={mainTracker} day={day} />
        </section>
      ) : (
        <DashboardCards cards={[]} day={day} />
      )}

      <DayClose day={day} />

      {isToday && [0, 1].includes(now.getDay()) && <WeekReviewCard />}


      {!mainTracker?.quick && <TodayTimeline trackers={active} now={now} main={mainTracker} day={day} />}

      <RunningExperiments />

      <AppointmentHint now={now} />

    </div>
  );
}

/** Aufwachzeit, Schlaf und Schritte vom Armband – eine Zeile. */
function BandLine({ now, day, onPick }: { now: Date; day: string; onPick: (d: string) => void }) {
  const { data } = useStore();
  const h = data.health?.[day];
  const w = data.weather?.[day];
  const hasH = h && (h.wake !== undefined || h.sleepHours !== undefined || h.steps !== undefined);
  return (
    <>
      <WeekStrip now={now} selected={day} onPick={onPick} />
      {(hasH || w) && (
        <div className="band-line">
          {h?.wake && <span><Doodle name="sun" size={18} /> wach {h.wake}</span>}
          {h?.sleepHours !== undefined && <span><Doodle name="moon" size={18} /> {fmtLevel(h.sleepHours)} h Schlaf</span>}
          {h?.steps !== undefined && <span><Doodle name="steps" size={18} /> {h.steps.toLocaleString('de-DE')}</span>}
          {w?.tmax !== undefined && (
            <span>
              🌡 {Math.round(w.tmin ?? w.tmax)}–{Math.round(w.tmax)}°
              {w.pressureDelta !== undefined && Math.abs(w.pressureDelta) >= 4 ? ` · Luftdruck ${w.pressureDelta < 0 ? 'fällt' : 'steigt'}` : ''}
            </span>
          )}
        </div>
      )}
    </>
  );
}

/** „Tag abschließen“: Leiste unten – heißt „alles Wichtige ist eingetragen“. */
function DayClose({ day }: { day: string }) {
  const { data, dispatch } = useStore();
  const closed = !!data.days?.[day]?.closed;
  return (
    <div className={`day-close-bar ${closed ? 'done' : ''}`}>
      <button type="button" className={`day-close-switch ${closed ? 'on' : ''}`} role="switch" aria-checked={closed} aria-label="Tag abschließen" onClick={() => dispatch({ type: 'day/update', date: day, patch: { closed: !closed } })}>
        <i />
      </button>
      <span>
        <b>{closed ? 'Tag abgeschlossen ✓' : 'Tag abschließen'}</b>
        <small>{closed ? 'Was fehlt, gab es an diesem Tag nicht.' : 'Wenn alles Wichtige eingetragen ist'}</small>
      </span>
    </div>
  );
}


/**
 * Morgen · Mittag · Abend · zwischendurch (mit Uhrzeit) – immer offen oben auf „Heute“.
 * Eingaben öffnen sich direkt in der Karte (nicht im Fenster), wie vor dem Umbau.
 */
function LogCard({ tracker, now, day, isToday, checks }: { tracker: Tracker; now: Date; day: string; isToday: boolean; checks: ReturnType<typeof dayCheckins> }) {
  const at = (e?: { timestamp: string }) => (e ? formatClock(new Date(e.timestamp)) : 'offen');
  const dayName = parseDayKey(day).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <section className="log-card" aria-label="Eintragen mit Uhrzeit">
      <EntryDayProvider day={isToday ? null : day}>
        <TodayLog
          key={tracker.id}
          tracker={tracker}
          now={now}
          day={day}
          isToday={isToday}
          heading={isToday ? 'Eintragen' : `Nachtragen · ${dayName}`}
          status={`Morgen ${at(checks.morning)} · Mittag ${at(checks.midday)} · Abend ${at(checks.evening)}`}
        />
      </EntryDayProvider>
    </section>
  );
}

/** Woche im Band: je Tag ein Kreis, gefüllt nach erledigten Check-ins (0–3). */
function WeekStrip({ now, selected, onPick }: { now: Date; selected: string; onPick: (d: string) => void }) {
  const { data } = useStore();
  const today = diaryDay(now);
  const t = data.trackers.find((x) => x.quick && !x.archived && !x.demo);
  const start = addDays(parseDayKey(selected), -((parseDayKey(selected).getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(start, i)));
  return (
    <div className="week-strip" aria-label="Diese Woche">
      {days.map((k) => {
        const done = t ? Object.keys(dayCheckins(t, data.entries, k)).length : 0;
        const d = parseDayKey(k);
        const flare = data.entries.some((e) => e.flare && entryDay(e.timestamp) === k);
        const closed = !!data.days?.[k]?.closed;
        return (
          <button
            key={k}
            type="button"
            className={`ws-day ${k === selected ? 'today' : ''} ${k > today ? 'future' : ''}`}
            disabled={k > today}
            aria-pressed={k === selected}
            onClick={() => onPick(k)}
            aria-label={`${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}: ${done} von 3 Check-ins${flare ? ', Schub' : ''}`}
          >
            <small>{d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</small>
            <span className="ws-ring" style={{ '--p': `${(done / 3) * 100}%` } as React.CSSProperties}>
              {d.getDate()}
              {flare && <i className="ws-flare" />}
              {closed && <i className="ws-closed">✓</i>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

type Extra = 'symptom' | 'meal' | 'med' | 'help' | 'toilet' | 'measure';
type Tab = CheckinKey | Extra;

/**
 * Eintragen direkt auf „Heute“ – für Tage mit wenig Energie gebaut:
 * oben eine einzige Frage (ein Tipp reicht), darunter große Knöpfe für Essen, Medikament,
 * Morgen/Abend. Alles Weitere klappt nur auf, wenn man es antippt.
 */
function TodayLog({ tracker, now, day, isToday, heading = 'Eintragen', status }: { tracker: Tracker; now: Date; day: string; isToday: boolean; heading?: string; status?: string }) {
  const { data, dispatch } = useStore();
  const h = now.getHours();
  const today = day;
  const entryAt = useEntryTime();
  const checks = dayCheckins(tracker, data.entries, today);
  const [tab, setTab] = useState<Tab>(() => (isToday ? checkinForHour(h) : 'morning'));
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<SavedNote | null>(null);
  const [undone, setUndone] = useState(false);
  const favs = useMemo(() => favorites(tracker, data.entries, new Date(), 6), [tracker, data.entries]);

  const pick = (t: Tab) => {
    setTab(t);
    setEditing(false);
    setSaved(null);
  };
  // E1b: Karten aus „Mein Tag“ führen hierher (ein Ort zum Eintragen)
  useEffect(
    () =>
      onCompose((want) => {
        pick(want === 'mood' && !checks.midday ? 'midday' : 'symptom');
        window.setTimeout(() => document.querySelector('.composer')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [checks.midday],
  );
  const onSaved = (s: SavedNote) => {
    setSaved(s);
    setUndone(false);
    setEditing(false);
    window.setTimeout(() => document.querySelector('.composer')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };
  const at = (e?: { timestamp: string }) => (e ? formatClock(new Date(e.timestamp)) : '');
  const MAIN: { key: CheckinKey; icon: string; label: string; sub: string; color: string }[] = [
    { key: 'morning', icon: 'sun', label: 'Morgen', sub: 'Aufstehen, Nacht & Nase', color: '#F0B43C' },
    { key: 'midday', icon: 'face4', label: 'Mittag', sub: 'Stimmung & Beschwerden', color: '#4FAF92' },
    { key: 'evening', icon: 'moon', label: 'Abend', sub: 'Schlafen gehen', color: '#8C9BE0' },
  ];
  const EXTRA: { key: Extra; icon: string; label: string; color: string }[] = [
    { key: 'symptom', icon: 'head', label: 'Beschwerde', color: '#E06A78' },
    { key: 'meal', icon: 'plate', label: 'Essen', color: '#E8835F' },
    { key: 'med', icon: 'pill', label: 'Medizin', color: '#5E9FD8' },
    { key: 'help', icon: 'sprout', label: 'Was hilft', color: '#4FAF92' },
    { key: 'toilet', icon: 'toilet', label: 'Toilette', color: '#B98D6A' },
    { key: 'measure', icon: 'heart', label: 'Messen', color: '#C95A66' },
  ];
  const isMain = tab === 'morning' || tab === 'midday' || tab === 'evening';
  const doneEntry = isMain ? checks[tab as CheckinKey] : undefined;
  const favFor = tab === 'meal' || tab === 'med' ? favs.filter((f) => (tab === 'med') === (f.kind === 'med')) : [];
  const title = isMain ? MAIN.find((x) => x.key === tab)!.label : EXTRA.find((x) => x.key === tab)!.label;

  let body: React.ReactNode;
  if (saved) {
    body = (
      <div className="cp-done">
        <SavedCard
          saved={{ ...saved, rest: [] }}
          undone={undone}
          today={today}
          onClose={() => setSaved(null)}
          onUndo={() => {
            dispatch({ type: 'entry/delete', id: saved.entry.id });
            setUndone(true);
          }}
          onEdit={() => navigate(`/t/${tracker.id}/entry/${saved.entry.id}`)}
        />
        <p className="muted small">{undone ? 'Nichts gespeichert.' : isToday ? 'Steht jetzt unten unter „Mein Tag“ und im Verlauf.' : 'Steht jetzt bei diesem Tag und im Verlauf.'}</p>
        <button type="button" className="btn big" onClick={() => setSaved(null)}>
          Fertig
        </button>
      </div>
    );
  } else if (doneEntry && !editing) {
    body = (
      <div className="cp-summary">
        <p className="cp-summary-head">
          <Doodle name="check" size={22} />
          <span>
            {title} {isToday ? 'heute' : 'an diesem Tag'} um <b>{at(doneEntry)}</b> eingetragen
          </span>
        </p>
        <button type="button" className="btn small" onClick={() => setEditing(true)}>
          Ändern
        </button>
      </div>
    );
  } else if (tab === 'midday' && !editing) {
    body = <QuickCheck key="midday" tracker={tracker} momentKey="midday" onSaved={onSaved} />;
  } else if (tab === 'symptom') {
    body = <QuickCheck key="symptom" tracker={tracker} onSaved={onSaved} />;
  } else if (tab === 'help') {
    body = <HelperCard tracker={tracker} onSaved={onSaved} />;
  } else if (tab === 'toilet') {
    body = (
      <FieldsCard
        key="toilet"
        tracker={tracker}
        event="Toilette"
        labels={['Stuhl – Form (Bristol)', 'Stuhl – Auffälligkeiten']}
        hint="Bristol: 1–2 hart · 3–4 normal · 5–7 weich bis flüssig. Leer lassen geht auch – dann zählt nur „war auf der Toilette“."
        onSaved={onSaved}
      />
    );
  } else if (tab === 'measure') {
    body = <FieldsCard key="measure" tracker={tracker} labels={['Blutdruck oben', 'Blutdruck unten', 'Puls', 'Körpertemperatur', 'Gewicht', 'Sauerstoff']} hint="Nur ausfüllen, was du gerade gemessen hast." onSaved={onSaved} />;
  } else {
    body = (
      <>
        {favFor.length > 0 && (
          <div className="fav-inline">
            <small className="muted">{tab === 'med' ? 'Schon öfter genommen' : 'Schon öfter gegessen'} – antippen trägt es sofort ein:</small>
            <div className="fav-chips">
              {favFor.map((f) => (
                <button
                  key={`${f.fieldId}|${f.text}`}
                  type="button"
                  className="fav-chip"
                  onClick={() => {
                    const entry = { id: uid(), trackerId: tracker.id, timestamp: entryAt(tab).toISOString(), values: favoriteValues(tracker, f) };
                    dispatch({ type: 'entry/save', entry });
                    onSaved({ entry, changes: [], hint: null });
                  }}
                >
                  <Doodle name={FAVORITE_ICON[f.kind]} size={20} /> {f.text}
                </button>
              ))}
            </div>
          </div>
        )}
        <MomentCard
          key={`${tab}-${editing ? doneEntry?.id : 'new'}`}
          bare
          tracker={tracker}
          momentKey={tab as MomentKey}
          entry={editing ? doneEntry : undefined}
          icon=""
          title=""
          open
          closeOnSave={false}
          onSaved={onSaved}
        />
        {editing && (
          <button type="button" className="linkish cp-cancel" onClick={() => setEditing(false)}>
            Abbrechen
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <FollowUpCard tracker={tracker} onSymptoms={() => pick('symptom')} />

      <section className="card composer">
        <div className="cp-head">
          <div className="cp-titlebar">
            <h2 className="cp-title">{heading}</h2>
            {status && <small className="cp-status">{status}</small>}
          </div>
          <div className="cp-main" role="tablist" aria-label="Die drei Einträge des Tages">
            {MAIN.map((m) => {
              const d = checks[m.key];
              return (
                <button
                  key={m.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === m.key}
                  className={`cp-mode ${tab === m.key ? 'on' : ''} ${d ? 'done' : ''}`}
                  style={{ '--cat': m.color } as React.CSSProperties}
                  onClick={() => pick(m.key)}
                >
                  <Doodle name={d ? 'check' : m.icon} size={26} />
                  <span>{m.label}</span>
                  <small>{d ? `✓ ${at(d)}` : 'offen'}</small>
                </button>
              );
            })}
          </div>
          <div className="cp-extra" aria-label="Zwischendurch (freiwillig)">
            <span>Zwischendurch:</span>
            {EXTRA.map((x) => (
              <button
                key={x.key}
                type="button"
                className={`cp-chip ${tab === x.key ? 'on' : ''}`}
                style={{ '--cat': x.color } as React.CSSProperties}
                onClick={() => pick(x.key)}
              >
                <Doodle name={x.icon} size={18} /> {x.label}
              </button>
            ))}
            <button type="button" className="cp-chip" style={{ '--cat': '#A584D6' } as React.CSSProperties} onClick={() => navigate('/now/talk')}>
              <Doodle name="mic" size={18} /> Erzählen
            </button>
          </div>
        </div>
        <div className="cp-body">{body}</div>
        <div className="cp-foot">
          <button className="linkish" onClick={() => navigate('/now?m=all')}>Andere Uhrzeit oder alle Felder ›</button>
        </div>
      </section>

      {(data.bodyFavorites ?? []).length > 0 && (
        <section className="body-favs" aria-label="Körper-Favoriten">
          <small className="muted">Körper-Favoriten:</small>
          {(data.bodyFavorites ?? []).map((f) => (
            <button key={`${f.region}|${f.feature}`} type="button" className="cp-chip fav" onClick={() => navigate(`/body?r=${f.region}&f=${f.feature}`)}>
              ★ {regionName(f.region)} · {featureLabel(f.feature, data.bodyFeatures)}
            </button>
          ))}
        </section>
      )}

    </>
  );
}


/** Was gerade ausprobiert wird – mit Tag-Zähler. */
function RunningExperiments() {
  const { data } = useStore();
  const running = (data.experiments ?? []).filter((x) => x.status === 'running');
  if (!running.length) return null;
  return (
    <button className="card appt-hint" onClick={() => navigate('/try')}>
      <span aria-hidden>🧪</span>
      <span>
        <strong>{running.map((x) => x.title).join(', ')}</strong>
        <small className="muted">Ausprobieren · {running.map((x) => `Tag ${experimentDay(x, new Date())}`).join(', ')}</small>
      </span>
      <span aria-hidden>›</span>
    </button>
  );
}

/** Arzttermin nur als kurzer Hinweis, wenn er bald ist. */
function AppointmentHint({ now }: { now: Date }) {
  const { data } = useStore();
  const date = data.profile?.appointment;
  if (!date) return null;
  const n = daysUntil(date, now);
  if (n < 0 || n > 21) return null;
  const q = questionList(data.profile?.questions).length;
  return (
    <button className="card appt-hint" onClick={() => navigate('/arzt')}>
      <span aria-hidden>🩺</span>
      <span>
        <strong>Arzttermin {appointmentLabel(date, now)}</strong>
        <small className="muted">{q ? `${q} ${q === 1 ? 'Frage' : 'Fragen'} notiert · ` : ''}Bericht vorbereiten</small>
      </span>
      <span aria-hidden>›</span>
    </button>
  );
}

/**
 * „Mein Tag“: alle Einträge des Tages in zeitlicher Reihenfolge – wie eine Tagebuchseite
 * (Funktionsplan 2a). Antippen öffnet den Eintrag zum Ändern.
 */
function DayStory({ trackers, main, day, isToday }: { trackers: Tracker[]; main: Tracker; day: string; isToday: boolean }) {
  const { data } = useStore();
  const [showAll, setShowAll] = useState(false);
  const items = data.entries
    .filter((e) => entryDay(e.timestamp) === day && !e.daily)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .flatMap((e) => {
      const t = trackers.find((x) => x.id === e.trackerId);
      return t ? [{ e, t }] : [];
    });
  const rhythm = items.length > 1 ? dayRhythm(main, data.entries, parseDayKey(day)) : null;
  if (!items.length)
    return <p className="my-day-empty muted">{isToday ? 'Noch nichts eingetragen – oben bei „Eintragen“ anfangen.' : 'An diesem Tag gibt es noch keine Einträge mit Uhrzeit.'}</p>;
  const shown = showAll || items.length <= 6 ? items : items.slice(-6);
  return (
    <div className="my-day-story">
      {rhythm && <DayRhythmChart rhythm={rhythm} onPick={(id) => navigate(`/t/${main.id}/entry/${id}`)} />}
      {shown.length < items.length && (
        <button type="button" className="btn ghost small show-more" onClick={() => setShowAll(true)}>
          {items.length - shown.length} frühere Einträge zeigen
        </button>
      )}
      <ul className="entry-list my-day-list">
        {shown.map(({ e, t }) => (
          <EntryRow key={e.id} tracker={t} entry={e} showTracker={trackers.length > 1} />
        ))}
      </ul>
      <button type="button" className="linkish my-day-all" onClick={() => navigate(`/data?d=${day}`)}>Ganzer Tag als Tabelle ›</button>
    </div>
  );
}

function TodayTimeline({ trackers, now, main, day }: { trackers: Tracker[]; now: Date; main?: Tracker; day?: string }) {
  const { data } = useStore();
  const [showAll, setShowAll] = useState(false);
  const today = day ?? diaryDay(now);
  const rhythm = main ? dayRhythm(main, data.entries, parseDayKey(today)) : null;
  const items = data.entries
    .filter((e) => entryDay(e.timestamp) === today)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .flatMap((e) => {
      const t = trackers.find((x) => x.id === e.trackerId);
      return t ? [{ e, t }] : [];
    });
  if (!items.length) return null;
  const single = trackers.length === 1;
  return (
    <section className="card timeline-card">
      <div className="section-head">
        <h2>{today === diaryDay(now) ? 'Bisher heute' : 'Einträge an diesem Tag'}</h2>
        <button className="btn ghost small" onClick={() => navigate(`/data?d=${today}`)}>Ganzer Tag ›</button>
      </div>
      {rhythm && main && <DayRhythmChart rhythm={rhythm} onPick={(id) => navigate(`/t/${main.id}/entry/${id}`)} />}
      <ul className="entry-list">
        {(showAll ? items : items.slice(0, 4)).map(({ e, t }) => (
          <EntryRow key={e.id} tracker={t} entry={e} showTracker={!single} />
        ))}
      </ul>
      {items.length > 4 && (
        <button className="btn ghost small show-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Weniger zeigen' : `Alle ${items.length} Einträge von heute`}
        </button>
      )}
    </section>
  );
}
