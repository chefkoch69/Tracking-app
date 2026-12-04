import type { CSSProperties } from 'react';
import { Doodle } from '../../components/Doodle';
import { moodColor, symptomColor } from '../../components/Curve';
import { MOODS, type DaySummary } from '../../core/diary/feedback';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { addDays, dayKey, diaryDay, parseDayKey } from '../../core/model/dates';

/** Punkte wie auf den Skala-Tasten: ½ = ●, 1 = ●●, 2 = ●●●, 3 = ●●●● */
const dotsOf = (v: number) => (v <= 0 ? 0 : v < 1 ? 1 : Math.min(4, Math.round(v) + 1));

export function dayTitle(key: string): string {
  const today = diaryDay(new Date());
  // „Gestern“ ist der Tagebuch-Tag davor (der Tag beginnt um 4 Uhr) – nicht der Kalendertag
  const y = dayKey(addDays(parseDayKey(today), -1));
  if (key === today) return 'Heute';
  if (key === y) return 'Gestern';
  // kurz, damit die Zeile auf dem Handy nicht umbricht
  return parseDayKey(key).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

/** Ein Tag als Zeile: Farbe und Gesicht = Befinden, Punkte = Beschwerden (wie auf den Tasten). */
export function DayRow({ s, onOpen }: { s: DaySummary; onOpen: (day: string) => void }) {
  const shown = s.symptoms.slice(0, 3);
  const style = (s.mood ? { '--mood': moodColor(s.mood) } : {}) as CSSProperties;
  return (
    <button className={`vl-day ${s.mood ? 'has-mood' : ''}`} style={style} onClick={() => onOpen(s.date)}>
      <span className="vl-face" aria-hidden>
        {s.mood ? <Doodle name={`face${s.mood}`} size={28} /> : <i className="vl-face-empty" />}
      </span>
      <span className="vl-main">
        <span className="vl-top">
          <b>{dayTitle(s.date)}</b>
          <small className="muted">
            {[s.mood && MOODS[s.mood - 1]?.label, s.sleepHours !== undefined && `☾ ${fmtLevel(Math.round(s.sleepHours * 10) / 10)} h`].filter(Boolean).join(' · ')}
          </small>
        </span>
        {shown.length > 0 ? (
          <span className="vl-syms">
            {shown.map((x, i) => {
              const sym = (
                <span key={x.label} className="vl-sym" style={{ '--lv': symptomColor(x.value) } as CSSProperties}>
                  <span className="lv-dots" aria-hidden>
                    {Array.from({ length: dotsOf(x.value) }, (_, k) => (
                      <i key={k} className="lv-dot" />
                    ))}
                  </span>
                  {x.label}
                </span>
              );
              // „+N“ bricht nicht allein in eine eigene Zeile um, sondern bleibt bei der letzten Beschwerde
              if (i < shown.length - 1 || s.symptoms.length <= 3) return sym;
              return (
                <span key={x.label} className="vl-sym-tail">
                  {sym}
                  <span className="vl-sym more">+{s.symptoms.length - 3}</span>
                </span>
              );
            })}
          </span>
        ) : (
          s.entries > 0 && <span className="vl-ok">✓ ohne Beschwerden</span>
        )}
        {s.note && <small className="vl-note">„{s.note}“</small>}
      </span>
      <span className="vl-chev" aria-hidden>›</span>
    </button>
  );
}
