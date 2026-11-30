import { useState } from 'react';
import { dayKey, parseDayKey } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { LabValue } from '../../core/model/types';
import { useStore } from '../../state/store';

/** Häufige Laborwerte mit üblicher Einheit (Referenzbereich steht auf dem Befund – bitte von dort übernehmen). */
export const COMMON_LABS: { name: string; unit: string }[] = [
  { name: 'CRP', unit: 'mg/l' },
  { name: 'Hämoglobin', unit: 'g/dl' },
  { name: 'Leukozyten', unit: 'G/l' },
  { name: 'Thrombozyten', unit: 'G/l' },
  { name: 'Ferritin', unit: 'ng/ml' },
  { name: 'Eisen', unit: 'µg/dl' },
  { name: 'Vitamin D', unit: 'ng/ml' },
  { name: 'Vitamin B12', unit: 'pg/ml' },
  { name: 'Folsäure', unit: 'ng/ml' },
  { name: 'TSH', unit: 'mU/l' },
  { name: 'Calprotectin (Stuhl)', unit: 'µg/g' },
  { name: 'Kreatinin', unit: 'mg/dl' },
  { name: 'GPT (ALT)', unit: 'U/l' },
  { name: 'GOT (AST)', unit: 'U/l' },
  { name: 'Gamma-GT', unit: 'U/l' },
  { name: 'Lipase', unit: 'U/l' },
  { name: 'Glukose (nüchtern)', unit: 'mg/dl' },
  { name: 'HbA1c', unit: '%' },
  { name: 'Cholesterin', unit: 'mg/dl' },
  { name: 'Natrium', unit: 'mmol/l' },
  { name: 'Kalium', unit: 'mmol/l' },
  { name: 'Magnesium', unit: 'mmol/l' },
];

export const labFlag = (l: LabValue) => (l.high !== undefined && l.value > l.high ? 'hoch' : l.low !== undefined && l.value < l.low ? 'niedrig' : null);

export function LabsCard() {
  const { data, dispatch } = useStore();
  const labs = data.labs ?? [];
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ date: dayKey(new Date()), name: '', value: '', unit: '', low: '', high: '' });
  const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')));
  const names = [...new Set(labs.map((l) => l.name))];
  const save = () => {
    const value = num(form.value);
    if (!form.name.trim() || value === undefined || Number.isNaN(value)) return;
    const l: LabValue = { id: uid(), date: form.date, name: form.name.trim(), value, unit: form.unit.trim() || undefined, low: num(form.low), high: num(form.high) };
    dispatch({ type: 'meta/patch', patch: { labs: [...labs, l] } });
    setForm((f) => ({ ...f, name: '', value: '', unit: '', low: '', high: '' }));
  };
  const remove = (id: string) => dispatch({ type: 'meta/patch', patch: { labs: labs.filter((l) => l.id !== id) } });

  return (
    <section className="card labs-card">
      <div className="section-head">
        <h2>Blut- & Laborwerte</h2>
        <button type="button" className="btn small" onClick={() => setOpen(!open)}>{open ? 'Schließen' : '＋ Wert eintragen'}</button>
      </div>
      {open && (
        <div className="labs-form">
          <label>
            Datum
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <label>
            Wert
            <input
              list="lab-names"
              value={form.name}
              placeholder="z. B. CRP"
              onChange={(e) => {
                const name = e.target.value;
                const known = COMMON_LABS.find((c) => c.name.toLocaleLowerCase('de-DE') === name.toLocaleLowerCase('de-DE'));
                const prev = [...labs].reverse().find((l) => l.name === name);
                setForm({ ...form, name, unit: prev?.unit ?? known?.unit ?? form.unit, low: prev?.low !== undefined ? String(prev.low) : form.low, high: prev?.high !== undefined ? String(prev.high) : form.high });
              }}
            />
            <datalist id="lab-names">
              {[...names, ...COMMON_LABS.map((c) => c.name).filter((n) => !names.includes(n))].map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
          <div className="labs-row">
            <label>
              Ergebnis
              <input inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </label>
            <label>
              Einheit
              <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </label>
          </div>
          <div className="labs-row">
            <label>
              Norm von
              <input inputMode="decimal" value={form.low} onChange={(e) => setForm({ ...form, low: e.target.value })} />
            </label>
            <label>
              Norm bis
              <input inputMode="decimal" value={form.high} onChange={(e) => setForm({ ...form, high: e.target.value })} />
            </label>
          </div>
          <small className="muted">Den Normbereich vom Befund abschreiben – er ist je Labor verschieden.</small>
          <button type="button" className="btn primary" disabled={!form.name.trim() || !form.value.trim()} onClick={save}>Speichern</button>
        </div>
      )}
      {names.length ? (
        <ul className="labs-list">
          {names.map((n) => {
            const rows = labs.filter((l) => l.name === n).sort((a, b) => a.date.localeCompare(b.date));
            const last = rows[rows.length - 1];
            const prev = rows[rows.length - 2];
            const flag = labFlag(last);
            return (
              <li key={n}>
                <div className="labs-head">
                  <b>{n}</b>
                  <span className={flag ? 'labs-flag' : ''}>
                    {last.value.toLocaleString('de-DE')} {last.unit}
                    {prev ? (last.value > prev.value ? ' ↑' : last.value < prev.value ? ' ↓' : ' →') : ''}
                    {flag && ` · ${flag}`}
                  </span>
                </div>
                <small className="muted">
                  {rows.map((r, i) => (
                    <span key={r.id}>
                      {i > 0 && ' · '}
                      {parseDayKey(r.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: '2-digit' })}: {r.value.toLocaleString('de-DE')}
                      <button type="button" className="linkish labs-del" aria-label="Wert löschen" onClick={() => remove(r.id)}>×</button>
                    </span>
                  ))}
                  {last.low !== undefined || last.high !== undefined ? ` (Norm ${last.low ?? '…'}–${last.high ?? '…'})` : ''}
                </small>
              </li>
            );
          })}
        </ul>
      ) : (
        !open && <p className="muted small">Trag Werte vom Befund ein – sie stehen dann im Arztbericht neben deinen Beschwerden.</p>
      )}
    </section>
  );
}
