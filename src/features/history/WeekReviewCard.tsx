import { Doodle } from '../../components/Doodle';
import { weekReview, type WeekSymptom } from '../../core/diary/week';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { parseDayKey } from '../../core/model/dates';
import { useStore } from '../../state/store';
import { navigate } from '../../app/router';

const moodIcon = (m: number | null) => (m === null ? null : <Doodle name={`face${Math.round(m)}`} size={22} />);
/** Gleich viele Tage, aber andere Stärke: dann „stärker/schwächer“ statt „mehr/weniger“ (sonst „1 Tag statt 1 ▲ mehr“). */
const trendLabel = (s: WeekSymptom) => {
  if (s.direction === 'same') return '≈ gleich';
  const sameDays = s.days === s.prevDays;
  if (s.direction === 'better') return sameDays ? '▼ schwächer' : '▼ weniger';
  return sameDays ? '▲ stärker' : '▲ mehr';
};
const weekday = (k: string) => parseDayKey(k).toLocaleDateString('de-DE', { weekday: 'long' });

/**
 * Diese Woche bis heute im Vergleich zu denselben Tagen der Vorwoche.
 * Mit `now` = letzter Sonntag: die ganze letzte Woche (Mo–So) gegen die Woche davor (Verlauf am Montag).
 */
export function WeekReviewCard({ now, title = 'Diese Woche' }: { now?: Date; title?: string }) {
  const { data } = useStore();
  const trackers = data.trackers.filter((t) => !t.archived && !t.demo);
  const r = weekReview(trackers, data.entries, now ?? new Date(), data.days, data.health);
  if (!r.logged && r.mood === null) return null;
  const top = r.symptoms.slice(0, 4);
  return (
    <section className="card week-card">
      <div className="section-head">
        <h2>{title}</h2>
        <small className="muted">{r.span === 7 ? 'vs. Woche davor' : 'vs. gleiche Tage der Vorwoche'}</small>
      </div>
      <div className="wk-stats">
        <div>
          <b>
            {r.logged}/{r.span}
          </b>
          <small>Tage eingetragen</small>
        </div>
        {r.mood !== null && (
          <div>
            <b>
              {moodIcon(r.mood)} {fmtLevel(Math.round(r.mood * 10) / 10)}
            </b>
            <small>
              Stimmung{r.prevMood !== null ? ` (vorher ${fmtLevel(Math.round(r.prevMood * 10) / 10)})` : ''}
            </small>
          </div>
        )}
        {r.sleep !== null && (
          <div>
            <b>{fmtLevel(Math.round(r.sleep * 10) / 10)} h</b>
            <small>Schlaf{r.prevSleep !== null ? ` (vorher ${fmtLevel(Math.round(r.prevSleep * 10) / 10)} h)` : ''}</small>
          </div>
        )}
      </div>
      {top.length > 0 && (
        <ul className="wk-symptoms">
          {top.map((s) => (
            <li key={s.label} className={s.direction}>
              <span>{s.label}</span>
              <span className="wk-days">
                {s.days} {s.days === 1 ? 'Tag' : 'Tage'}
                <small> statt {s.prevDays}</small>
              </span>
              <b>{trendLabel(s)}</b>
            </li>
          ))}
        </ul>
      )}
      {(r.best || r.worst) && (
        <p className="wk-days-line">
          {r.best && (
            <button className="linkish" onClick={() => navigate(`/?d=${r.best}`)}>
              Bester Tag: {weekday(r.best)}
            </button>
          )}
          {r.worst && r.worst !== r.best && (
            <button className="linkish" onClick={() => navigate(`/?d=${r.worst}`)}>
              Schwerster Tag: {weekday(r.worst)}
            </button>
          )}
        </p>
      )}
    </section>
  );
}
