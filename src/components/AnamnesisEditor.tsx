import { useState } from 'react';
import { BETTER, DAYTIMES, EPISODES, PATTERNS, WORSE, onsetFrom, onsetText, type OnsetChoice } from '../core/body/anamnesis';
import { COMPANIONS } from '../core/body/features';
import { diaryDay } from '../core/model/dates';
import type { Onset, SymptomDetail } from '../core/model/types';

/**
 * B3 – genaue Angaben zu einer Beschwerde (Schema wie beim Körper, SOCRATES):
 * seit wann · wie angefangen · Verlauf · Tageszeit · schlimmer bei · besser durch · dazu.
 * Alles freiwillig; nur Gewähltes wird gespeichert.
 */
export function AnamnesisEditor({ value, onChange, refDate, prev, idPrefix }: { value: SymptomDetail; onChange: (next: SymptomDetail) => void; refDate: Date; prev?: Onset; idPrefix: string }) {
  const [choice, setChoice] = useState<OnsetChoice | 'same' | undefined>(value.onset ? 'date' : undefined);
  const [date, setDate] = useState(value.onset?.date ?? '');
  const [time, setTime] = useState(value.onset?.time ?? '');
  const [approx, setApprox] = useState(!!value.onset?.approx);
  const mode = value.onset?.mode;

  const setOnset = (c: OnsetChoice | 'same' | undefined, o: { date?: string; time?: string; approx?: boolean; mode?: Onset['mode'] } = {}) => {
    const d = o.date ?? date;
    const t = o.time ?? time;
    const a = o.approx ?? approx;
    const m = 'mode' in o ? o.mode : mode;
    // „wie zuletzt“ übernimmt nur das Datum – plötzlich/allmählich wählt man selbst
    const base = prev ? { date: prev.date, ...(prev.time ? { time: prev.time } : {}), ...(prev.approx ? { approx: true } : {}) } : undefined;
    const onset = c === 'same' && base ? { ...base, ...(m ? { mode: m } : {}) } : c && c !== 'same' ? onsetFrom(c, refDate, { date: d, time: t, approx: a, mode: m }) : undefined;
    onChange({ ...value, onset });
  };
  const toggle = (key: 'daytime' | 'worse' | 'better' | 'with', v: string) => {
    const list = value[key] ?? [];
    let next = list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
    if (key === 'better') next = v === 'nichts hilft' ? (list.includes(v) ? [] : [v]) : next.filter((x) => x !== 'nichts hilft');
    onChange({ ...value, [key]: next });
  };
  const chip = (on: boolean, label: string, onClick: () => void, key?: string) => (
    <button key={key ?? label} type="button" className={`chip small ${on ? 'active' : ''}`} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className="anam">
      <div className="anam-row">
        <span className="anam-q">Seit wann?</span>
        <div className="chips" role="group" aria-label="Seit wann">
          {prev && chip(choice === 'same', `wie zuletzt: ${onsetText({ ...prev, mode: undefined }, refDate)}`, () => { setChoice('same'); setOnset('same', { mode: undefined }); }, 'same')}
          {([['now', 'gerade eben'], ['today', 'heute'], ['yesterday', 'gestern'], ['date', 'Datum']] as [OnsetChoice, string][]).map(([k, l]) =>
            chip(choice === k, l, () => {
              setChoice(k);
              setOnset(k);
            }, k),
          )}
        </div>
        {choice === 'date' && (
          <input id={`${idPrefix}-date`} type="date" aria-label="Seit welchem Datum" max={diaryDay(refDate)} value={date} onChange={(e) => { setDate(e.target.value); setOnset('date', { date: e.target.value }); }} />
        )}
        {(choice === 'today' || choice === 'yesterday' || choice === 'date') && (
          <input type="time" aria-label="Uhrzeit (wenn bekannt)" value={time} onChange={(e) => { setTime(e.target.value); setOnset(choice, { time: e.target.value }); }} />
        )}
        {choice === 'date' && (
          <label className="check">
            <input type="checkbox" checked={approx} onChange={(e) => { setApprox(e.target.checked); setOnset('date', { approx: e.target.checked }); }} /> ungefähr
          </label>
        )}
        {value.onset && (
          <div className="chips" role="group" aria-label="Wie angefangen">
            {chip(mode === 'sudden', 'plötzlich', () => setOnset(choice, { mode: mode === 'sudden' ? undefined : 'sudden' }))}
            {chip(mode === 'gradual', 'allmählich', () => setOnset(choice, { mode: mode === 'gradual' ? undefined : 'gradual' }))}
          </div>
        )}
        {value.onset && <small className="anam-hint">{onsetText(value.onset, refDate)}</small>}
      </div>

      <div className="anam-row">
        <span className="anam-q">Verlauf</span>
        <div className="chips" role="group" aria-label="Verlauf">
          {PATTERNS.map((p) => chip(value.pattern === p.id, p.label, () => onChange({ ...value, pattern: value.pattern === p.id ? undefined : p.id }), p.id))}
        </div>
        {value.pattern === 'episodes' && (
          <small className="anam-sub">Wie lange jeweils?</small>
        )}
        {value.pattern === 'episodes' && (
          <div className="chips" role="group" aria-label="Wie lange jeweils">
            {EPISODES.map((x) => chip(value.episode === x.id, x.label, () => onChange({ ...value, episode: value.episode === x.id ? undefined : x.id }), x.id))}
          </div>
        )}
        <small className="anam-sub">Wann am Tag?</small>
        <div className="chips" role="group" aria-label="Tageszeit">
          {DAYTIMES.map((d) => chip(!!value.daytime?.includes(d), d, () => toggle('daytime', d)))}
        </div>
      </div>

      {([
        ['worse', 'Schlimmer bei', WORSE],
        ['better', 'Besser durch', BETTER],
        ['with', 'Dazu', COMPANIONS],
      ] as const).map(([key, label, options]) => {
        const n = value[key]?.length ?? 0;
        return (
          <details key={key} className="anam-more">
            <summary>
              <span className="anam-q">{label}</span>
              <small>{n ? value[key]!.join(', ') : 'antippen'}</small>
            </summary>
            <div className="chips" role="group" aria-label={label}>
              {options.map((w) => chip(!!value[key]?.includes(w), w, () => toggle(key, w)))}
            </div>
          </details>
        );
      })}
    </div>
  );
}
