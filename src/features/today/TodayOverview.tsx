import { useMemo, type CSSProperties } from 'react';
import { BodyFigure } from '../../components/BodyFigure';
import { Doodle } from '../../components/Doodle';
import { severityColor } from '../../components/fieldInputs';
import { navigate } from '../../app/router';
import { addDays, parseDayKey } from '../../core/model/dates';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { MOOD_WORD } from '../../core/diary/mood';
import { dayOverview, streakText } from '../../core/diary/overview';
import { observationsOf, regionStats } from '../../core/body/observations';
import { LEVEL_COLORS } from '../../core/fields/levelLook';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';
import { openCompose } from './compose';

const LEVEL_WORD: Record<string, string> = { '0.5': 'sehr leicht', '1': 'leicht', '2': 'mittel', '3': 'stark' };
const levelWord = (v: number) => LEVEL_WORD[String(v)] ?? fmtLevel(v);

/** Segmentbalken wie in der Vorlage: n Kästchen, die ersten `filled` leuchten. */
function Segments({ value, max, color, n = 10 }: { value: number | undefined; max: number; color: string; n?: number }) {
  const filled = value === undefined ? 0 : Math.round((Math.max(0, Math.min(max, value)) / max) * n);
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
      <circle cx="18" cy="18" r="15" className="tw-ring-fg" style={{ stroke: color, strokeDasharray: `${p * 94.25} 94.25` }} />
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
      {unit} zu gestern {v > 0 ? '↗' : '↘'}
    </small>
  );
}

/** Mini-Verlauf der Stimmung (7 Tage). */
function Spark({ week }: { week: (number | undefined)[] }) {
  const pts = week.map((v, i) => (v === undefined ? null : ([4 + i * 12, 30 - ((v - 1) / 9) * 24] as const)));
  const line = pts.filter((p): p is readonly [number, number] => !!p);
  return (
    <svg className="tw-spark" viewBox="0 0 80 34" aria-hidden>
      {line.length > 1 && <polyline points={line.map((p) => p.join(',')).join(' ')} />}
      {line.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.4" />
      ))}
    </svg>
  );
}

/** Karte in „Mein Tag“ öffnen (gleicher Eingabeablauf wie bisher). */
const openDayCard = (id: string) => {
  const head = document.querySelector<HTMLButtonElement>(`#dc-${id} .dc-head`);
  head?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  head?.click();
};

/**
 * Kopf von „Heute“ im Nacht-Design (D-016): Körper-Vorschau mit den Stellen des Tages,
 * Tageswerte als Balken, vier Kacheln, Beschwerdeliste und zwei große Knöpfe.
 * Eintragen läuft über die bestehenden Abläufe (openCompose, Körper-Seite, Tageskarten).
 */
export function TodayOverview({ tracker, day, isToday }: { tracker: Tracker | undefined; day: string; isToday: boolean }) {
  const { data } = useStore();
  const o = useMemo(() => dayOverview(data, tracker, day), [data, tracker, day]);
  const fills = useMemo(() => {
    const since = parseDayKey(day);
    const stats = regionStats(observationsOf(data.trackers, data.entries), { since, until: addDays(since, 1) });
    return Object.fromEntries(Object.entries(stats).map(([id, s]) => [id, { color: severityColor(s.max / 3), opacity: 0.55 + 0.4 * Math.min(1, s.max / 3) }]));
  }, [data.trackers, data.entries, day]);
  const spots = Object.keys(fills).length;
  const date = parseDayKey(day).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  const moodColor = o.moodScore === undefined ? 'var(--muted)' : LEVEL_COLORS[Math.min(4, Math.ceil(o.moodScore / 2) - 1)];
  const painColor = o.worst === undefined ? 'var(--muted)' : severityColor(o.worst / 3);

  const summary =
    o.moodScore === undefined && o.worst === undefined && o.sleepHours === undefined
      ? isToday
        ? 'Noch nichts eingetragen. Ein Tipp unten reicht für den Anfang.'
        : 'An diesem Tag ist nichts eingetragen.'
      : [
          o.moodScore !== undefined ? `Stimmung ${MOOD_WORD(o.moodScore)}` : null,
          o.worst === 0 ? 'keine Beschwerden' : o.complaints.length ? `${o.complaints.length === 1 ? 'eine Beschwerde' : `${o.complaints.length} Beschwerden`}, am stärksten ${o.complaints[0].label} (${levelWord(o.complaints[0].level)})` : null,
          spots ? `${spots === 1 ? 'eine Stelle' : `${spots} Stellen`} am Körper` : null,
        ]
          .filter(Boolean)
          .join(' · ') + '.';

  return (
    <div className="tw">
      <section className="tw-hero" aria-labelledby="tw-title">
        <button type="button" className="tw-body" onClick={() => navigate('/body')} aria-label={`Körperkarte öffnen${spots ? `, ${spots} Stellen heute` : ''}`}>
          <BodyFigure view="front" fills={fills} size="small" />
          <i className="tw-base" aria-hidden />
        </button>
        <div className="tw-status">
          <p className="tw-day">
            <Doodle name="calendar" size={18} /> <b>{isToday ? 'Heute' : 'Dieser Tag'}</b>
            <span>{date}</span>
          </p>
          <div className="tw-title-row">
            <h2 id="tw-title">Mein Befinden</h2>
            {o.moodScore !== undefined && (
              <span className="tw-badge" style={{ '--c': moodColor } as CSSProperties}>
                {MOOD_WORD(o.moodScore)}
              </span>
            )}
          </div>
          <p className="tw-summary">{summary}</p>
          <ul className="tw-rows">
            <li>
              <Doodle name="face4" size={18} />
              <span>Stimmung</span>
              <b>{o.moodScore !== undefined ? `${o.moodScore}/10` : '–'}</b>
              <Segments value={o.moodScore} max={10} color={moodColor} />
            </li>
            <li>
              <Doodle name="moon" size={18} />
              <span>Schlaf</span>
              <b>{o.sleepHours !== undefined ? `${fmtLevel(o.sleepHours)} h` : '–'}</b>
              <Segments value={o.sleepHours} max={10} color="var(--n-teal, #2ee6d6)" />
            </li>
            <li>
              <Doodle name="head" size={18} />
              <span>Beschwerden</span>
              <b>{o.worst !== undefined ? (o.worst === 0 ? 'keine' : levelWord(o.worst)) : '–'}</b>
              <Segments value={o.worst} max={3} color={painColor} />
            </li>
          </ul>
        </div>
      </section>

      <div className="tw-tiles">
        <button type="button" className="tw-tile" onClick={() => openDayCard('sleep')}>
          <Doodle name="moon" size={22} />
          <b>Schlaf</b>
          <span className="tw-val">
            <strong>{o.sleepHours !== undefined ? fmtLevel(o.sleepHours) : '–'}</strong>
            {o.sleepHours !== undefined && <small> h</small>}
            <Ring part={o.sleepHours === undefined ? undefined : o.sleepHours / 9} color="#2ee6d6" />
          </span>
          <Delta v={o.sleepDelta} unit=" h" better="up" />
        </button>
        <button type="button" className="tw-tile" onClick={() => openDayCard('energy')}>
          <Doodle name="battery" size={22} />
          <b>Energie</b>
          <span className="tw-val">
            <strong>{o.energy ?? '–'}</strong>
            {o.energy !== undefined && <small>/5</small>}
            <Ring part={o.energy === undefined ? undefined : o.energy / 5} color="#2ee6d6" />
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
        <button type="button" className="tw-tile" onClick={() => navigate('/data')}>
          <Doodle name="chart" size={22} />
          <b>Verlauf</b>
          <Spark week={o.week} />
          <small className="tw-delta">Stimmung, 7 Tage ›</small>
        </button>
      </div>

      <section className="tw-symptoms" aria-labelledby="tw-sym-title">
        <header>
          <h2 id="tw-sym-title">Beschwerden</h2>
          <span className="tw-count">
            {isToday ? 'heute' : 'an diesem Tag'} <b>{o.complaints.length}</b>
          </span>
        </header>
        {o.complaints.length ? (
          <ul>
            {o.complaints.slice(0, 5).map((c) => (
              <li key={c.fieldId}>
                <i className="tw-dot" style={{ background: severityColor(c.level / 3) }} />
                <span className="tw-name">{c.label}</span>
                <span className="tw-meter">
                  <Segments value={c.level} max={3} n={6} color={severityColor(c.level / 3)} />
                  <small>{streakText(c.streak)}</small>
                </span>
                <b className="tw-lvl">{levelWord(c.level)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="tw-empty">{o.worst === 0 ? 'Keine Beschwerden eingetragen – gut so.' : 'Noch keine Beschwerden eingetragen.'}</p>
        )}
        <button type="button" className="tw-link" onClick={() => navigate('/data')}>
          Alle im Verlauf ansehen <span aria-hidden>›</span>
        </button>
      </section>

      <div className="tw-actions">
        <button type="button" className="tw-act primary" onClick={() => openCompose('symptom')}>
          <span className="tw-plus" aria-hidden>＋</span>
          <span>
            <b>Beschwerde eintragen</b>
            <small>schnell &amp; einfach</small>
          </span>
        </button>
        <button type="button" className="tw-act" onClick={() => navigate('/body')}>
          <Doodle name="body" size={26} />
          <span>
            <b>Körperkarte öffnen</b>
            <small>Stellen am Körper</small>
          </span>
          <span aria-hidden>›</span>
        </button>
      </div>
    </div>
  );
}
