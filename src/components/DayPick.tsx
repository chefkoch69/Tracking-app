import { useState } from 'react';
import { DAY_CHOICES, choiceOfDay, dayOfChoice, type DayChoice } from '../core/diary/dayPick';

/**
 * K5 (D-039): Datum wählen mit „heute · gestern · Datum…“ – steht leer, bis man wählt (nichts still auf heute).
 * „Datum…“ zeigt ein Datumsfeld (leer, keine Zukunft). Ein zweiter Tipp auf den gewählten Chip nimmt die Wahl zurück.
 */
export function DayPick({ label, value, onChange, today }: { label: string; value: string; onChange: (day: string) => void; today: string }) {
  const [custom, setCustom] = useState(() => choiceOfDay(value, today) === 'date');
  const choice: DayChoice | undefined = custom ? 'date' : choiceOfDay(value, today);
  const pick = (k: DayChoice) => {
    if (k === choice) {
      setCustom(false);
      onChange('');
      return;
    }
    setCustom(k === 'date');
    onChange(k === 'date' ? '' : dayOfChoice(k, today) ?? '');
  };
  return (
    <div className="day-pick" role="group" aria-label={label}>
      <span className="chips">
        {DAY_CHOICES.map((c) => (
          <button key={c.key} type="button" className={`chip ${choice === c.key ? 'active' : ''}`} aria-pressed={choice === c.key} onClick={() => pick(c.key)}>
            {c.label}
          </button>
        ))}
      </span>
      {choice === 'date' && (
        <input
          type="date"
          aria-label={`${label}: Datum`}
          max={today}
          value={value}
          onChange={(e) => onChange(dayOfChoice('date', today, e.target.value) ?? '')}
        />
      )}
    </div>
  );
}
