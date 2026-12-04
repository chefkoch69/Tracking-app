import { memo, type CSSProperties } from 'react';
import { Doodle } from '../../components/Doodle';
import { moodColor, symptomColor } from '../../components/Curve';
import { MOODS, type DaySummary } from '../../core/diary/feedback';
import { fmtLevel } from '../../core/fields/fieldTypes';
import { addDays, dayKey, diaryDay, parseDayKey } from '../../core/model/dates';

/** Punkte wie auf den Skala-Tasten: ½ = ●, 1 = ●●, 2 = ●●●, 3 = ●●●● */
const dotsOf = (v: number) => (v <= 0 ? 0 : v < 1 ? 1 : Math.min(4, Math.round(v) + 1));

/** Schlaf überall gleich: „☾ 5,1 h“ (eine Nachkommastelle). */
export const sleepText = (h: number) => `☾ ${fmtLevel(Math.round(h * 10) / 10)} h`;

/**
 * Kurzer Tagesname. Smooth: Tage aus einem anderen Jahr bekommen die Jahreszahl („Do., 11.12.25“),
 * damit der Dezember des Vorjahres nicht wie nächste Woche aussieht.
 */
export function dayTitle(key: string): string {
  const today = diaryDay(new Date());
  // „Gestern“ ist der Tagebuch-Tag davor (der Tag beginnt um 4 Uhr) – nicht der Kalendertag
  const y = dayKey(addDays(parseDayKey(today), -1));
  if (key === today) return 'Heute';
  if (key === y) return 'Gestern';
  const otherYear = key.slice(0, 4) !== today.slice(0, 4);
  // kurz, damit die Zeile auf dem Handy nicht umbricht
  return parseDayKey(key).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', ...(otherYear ? { year: '2-digit' } : {}) });
}

/** Monatsüberschrift für lange Listen: „November 2026“. */
export const monthTitle = (key: string) => parseDayKey(key).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });

/**
 * Beschwerden eines Tages mit Punkten wie auf den Tasten. `stacked`: eine Beschwerde je Zeile
 * (Tag unter dem Kalender), sonst nebeneinander mit „+N“ (Tageszeile).
 */
export function SymptomChips({ symptoms, max = 3, stacked = false }: { symptoms: DaySummary['symptoms']; max?: number; stacked?: boolean }) {
  const shown = symptoms.slice(0, max);
  const chip = (x: DaySummary['symptoms'][number]) => (
    <span key={x.label} className="vl-sym" style={{ '--lv': symptomColor(x.value) } as CSSProperties}>
      <span className="lv-dots" aria-hidden>
        {Array.from({ length: dotsOf(x.value) }, (_, k) => (
          <i key={k} className="lv-dot" />
        ))}
      </span>
      {x.label}
    </span>
  );
  return (
    <span className={`vl-syms ${stacked ? 'stacked' : ''}`}>
      {shown.map((x, i) => {
        // „+N“ bricht nicht allein in eine eigene Zeile um, sondern bleibt bei der letzten Beschwerde
        if (i < shown.length - 1 || symptoms.length <= max) return chip(x);
        return (
          <span key={x.label} className="vl-sym-tail">
            {chip(x)}
            <span className="vl-sym more">+{symptoms.length - max}</span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Ein Tag als Zeile: Farbe und Gesicht = Befinden, Punkte = Beschwerden (wie auf den Tasten).
 * Mit `sentence` (D-037, „Letzte Tage“): Farbbalken links = Befinden, Datum fett, darunter der Tagessatz ungekürzt.
 */
export const DayRow = memo(function DayRow({ s, onOpen, sentence }: { s: DaySummary; onOpen: (day: string) => void; sentence?: { text: string; empty: boolean } }) {
  const style = (s.mood ? { '--mood': moodColor(s.mood) } : {}) as CSSProperties;
  if (sentence)
    return (
      <button type="button" className={`vl-day vl-day-sentence ${s.mood ? 'has-mood' : ''}`} style={style} onClick={() => onOpen(s.date)}>
        <span className="vl-main">
          <span className="vl-top">
            <b>{dayTitle(s.date)}</b>
            {s.mood ? <small className="muted">{MOODS[s.mood - 1]?.label}</small> : null}
          </span>
          <span className={`vl-sentence ${sentence.empty ? 'muted' : ''}`}>{sentence.text}</span>
          {s.note && <small className="vl-note vl-note-full">„{s.note}“</small>}
        </span>
        <span className="vl-chev" aria-hidden>›</span>
      </button>
    );
  return (
    <button className={`vl-day ${s.mood ? 'has-mood' : ''}`} style={style} onClick={() => onOpen(s.date)}>
      <span className="vl-face" aria-hidden>
        {s.mood ? <Doodle name={`face${s.mood}`} size={28} /> : <i className="vl-face-empty" />}
      </span>
      <span className="vl-main">
        <span className="vl-top">
          <b>{dayTitle(s.date)}</b>
          <small className="muted">
            {[s.mood && MOODS[s.mood - 1]?.label, s.sleepHours !== undefined && sleepText(s.sleepHours)].filter(Boolean).join(' · ')}
          </small>
        </span>
        {s.symptoms.length > 0 ? <SymptomChips symptoms={s.symptoms} /> : s.entries > (s.activityOnly ?? 0) && <span className="vl-ok">✓ ohne Beschwerden</span>}
        {s.activities && <small className="vl-act">🏃 {s.activities.join(' · ')}</small>}
        {s.note && <small className="vl-note">„{s.note}“</small>}
      </span>
      <span className="vl-chev" aria-hidden>›</span>
    </button>
  );
});
