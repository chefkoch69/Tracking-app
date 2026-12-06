import { entryDay, formatClock } from '../core/model/dates';
import { useStore } from '../state/store';
import { Doodle } from './Doodle';
import { entryStory } from '../core/diary/story';
import type { Entry, Tracker } from '../core/model/types';
import { navigate } from '../app/router';
import { severityColor } from './fieldInputs';
import { useState } from 'react';
import { ACTIVITY_COLOR } from '../core/diary/activities';
import { ActivitySheet } from '../features/activity/ActivitySheet';

const ICON_COLOR: Record<string, string> = { '🚶': '#7C93C9', '☀️': '#F0B43C', '🌙': '#7F8FD6', '🙂': '#4FAF92', sprout: '#4FAF92', '❤️': '#C95A66', '🍽': '#E8835F', '🥤': '#5E9FD8', '💊': '#4FAF92', '🤕': '#E06A78', '😊': '#8DBA5E', '📝': '#A584D6' };

/** Ein Eintrag als lesbare Zeile – antippen öffnet ihn zum Bearbeiten (dort auch Löschen). */
export function EntryRow({ tracker, entry, showTracker, hideNotes }: { tracker: Tracker; entry: Entry; showTracker?: boolean; /** Notizen der Beschwerden stehen woanders (EINTRAG-10) */ hideNotes?: boolean }) {
  const { data } = useStore();
  // D-026: mit der Aufwachzeit des Tages steht auch die Liegedauer in der Zeile
  const s = entryStory(tracker, entry, { wake: data.health?.[entryDay(entry.timestamp)]?.wake, noNotes: hideNotes, now: new Date() });
  // D-030: eine Aktivität öffnet sich im Fenster (ändern, beenden, löschen)
  const [sheet, setSheet] = useState(false);
  const color = entry.activity ? ACTIVITY_COLOR : ICON_COLOR[s.icon] ?? '#8a8fa8';
  return (
    <li className="entry-row">
      <button className="er-btn" onClick={() => (entry.activity ? setSheet(true) : navigate(`/t/${tracker.id}/entry/${entry.id}`))} aria-label={`${formatClock(new Date(entry.timestamp))}: ${s.title} – bearbeiten`}>
        <span className="er-time">{formatClock(new Date(entry.timestamp))}</span>
        <span className="er-icon" style={{ '--cat': color } as React.CSSProperties}><Doodle name={s.icon} size={22} /></span>
        <span className="er-body">
          <strong className="er-title">
            {showTracker ? `${tracker.name}: ` : ''}
            {s.title}
          </strong>
          {s.symptoms.length > 0 && (
            <span className="er-symptoms">
              {s.symptoms.map((x) => (
                <span key={x.label} className="er-sym">
                  <b style={{ background: severityColor(x.level) }}>{x.word}</b>
                  {/* Name und Details in einem Textfluss: beim Umbruch kein loses „·“ am Zeilenanfang */}
                  <span className="er-sym-text">
                    {x.label}
                    {x.details.length > 0 && <small> · {x.details.join(', ')}</small>}
                  </span>
                </span>
              ))}
            </span>
          )}
          {s.body.map((b) => (
            <small key={b} className="er-body-line">📍 {b}</small>
          ))}
          {s.facts.length > 0 && <small className="er-facts">{s.facts.join(' · ')}</small>}
          {s.none.length > 0 && <small className="er-none">✓ keine: {s.none.join(', ')}</small>}
          {s.note && <small className="er-note">„{s.note}“</small>}
        </span>
        <span className="er-chev" aria-hidden>›</span>
      </button>
      {sheet && <ActivitySheet tracker={tracker} entry={data.entries.find((e) => e.id === entry.id) ?? entry} onClose={() => setSheet(false)} />}
    </li>
  );
}
