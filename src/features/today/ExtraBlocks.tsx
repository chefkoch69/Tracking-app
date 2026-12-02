import { useEffect, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import {
  MEASURE_HINT,
  TOILET_HINT,
  extraFields,
  extraFilled,
  helperItems,
  openExtras,
  type ExtraKey,
} from '../../core/diary/extras';
import type { Moment } from '../../core/diary/moments';
import { FIELD_TYPES } from '../../core/fields/fieldTypes';
import { fieldByLabel } from '../../core/fields/labels';
import type { FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { QuickField } from '../entry/EntryPage';
import { FieldRows } from './FieldsCard';
import { HelperPicker } from './HelperCard';

const BLOCKS: Record<ExtraKey, { label: string; icon: string; color: string }> = {
  symptom: { label: 'Beschwerde', icon: 'head', color: '#E06A78' },
  meal: { label: 'Essen & Trinken', icon: 'plate', color: '#E8835F' },
  med: { label: 'Medizin & was hilft', icon: 'pill', color: '#5E9FD8' },
  toilet: { label: 'Toilette', icon: 'toilet', color: '#B98D6A' },
  measure: { label: 'Messen', icon: 'heart', color: '#C95A66' },
};

type Prev = (f: FieldDef) => { v: FieldValue; t: Date } | null;

/**
 * „Dazu eintragen“ (D-025) in Morgen, Mittag und Abend: eine ruhige Reihe kleiner Knöpfe;
 * ein Tipp klappt den Block in derselben Karte auf. Die Werte gehören zum Formular der Karte
 * (`values`/`onChange`) – gespeichert wird alles zusammen mit einem „Speichern“.
 * Blöcke mit Angaben sind beim Öffnen (z. B. „Ändern“) gleich offen.
 */
export function ExtraBlocks({
  tracker,
  moment,
  keys,
  values,
  onChange,
  toilet,
  onToilet,
  prev,
  errors,
  symptoms,
  onClearSymptoms,
}: {
  tracker: Tracker;
  moment?: Moment;
  keys: ExtraKey[];
  values: Record<string, FieldValue>;
  onChange: (f: FieldDef, v: FieldValue) => void;
  /** „War auf der Toilette“ – auch ohne weitere Angaben. */
  toilet: boolean;
  onToilet: (on: boolean) => void;
  prev?: Prev;
  errors?: Record<string, string>;
  /** Inhalt des Blocks „Beschwerde“ (die Beschwerde-Zeilen der Karte samt „＋ Andere Beschwerde“). */
  symptoms?: React.ReactNode;
  onClearSymptoms?: () => void;
}) {
  const [open, setOpen] = useState<ExtraKey[]>(() => openExtras(tracker, values, keys, moment));
  const [focus, setFocus] = useState<ExtraKey | null>(null);

  // Neu aufgeklappten Block ins Bild holen (über der festen Speichern-Leiste, siehe scroll-margin)
  useEffect(() => {
    if (!focus) return;
    document.getElementById(`dz-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [focus]);

  const has = (k: ExtraKey) => extraFilled(tracker, k, values, moment) || (k === 'toilet' && toilet);
  const toggle = (k: ExtraKey) => {
    if (open.includes(k)) {
      setOpen(open.filter((x) => x !== k));
      return;
    }
    setOpen([...open, k]);
    setFocus(k);
    if (k === 'toilet') onToilet(true);
  };
  /** Block leeren und zuklappen – „doch nicht“. */
  const clear = (k: ExtraKey) => {
    for (const f of extraFields(tracker, k, moment)) onChange(f, FIELD_TYPES[f.type].emptyValue(f));
    if (k === 'toilet') onToilet(false);
    if (k === 'symptom') onClearSymptoms?.();
    setOpen(open.filter((x) => x !== k));
  };

  const quick = (f: FieldDef) => (
    <QuickField key={f.id} field={f} value={values[f.id] ?? null} prev={prev?.(f) ?? null} error={errors?.[f.id]} onChange={(v) => onChange(f, v)} />
  );

  const content = (k: ExtraKey): React.ReactNode => {
    const fields = extraFields(tracker, k, moment);
    if (k === 'symptom') return symptoms;
    if (k === 'meal')
      return (
        <>
          {fields.map(quick)}
        </>
      );
    if (k === 'med') {
      const help = fieldByLabel(tracker, 'Maßnahmen');
      const helped = fieldByLabel(tracker, 'Hat es geholfen?');
      return (
        <>
          {fields.filter((f) => f !== help && f !== helped).map(quick)}
          {help && fields.includes(help) && (
            <div className="dz-help">
              <h4 className="mc-sub">Was hilft?</h4>
              <HelperPicker
                tracker={tracker}
                chosen={helperItems(values[help.id])}
                onChosen={(c) => onChange(help, c.join(', '))}
                helped={helped && typeof values[helped.id] === 'string' ? (values[helped.id] as string) : undefined}
                onHelped={(h) => helped && onChange(helped, h ?? null)}
              />
            </div>
          )}
        </>
      );
    }
    return (
      <>
        <p className="muted small">{k === 'toilet' ? TOILET_HINT : MEASURE_HINT}</p>
        <FieldRows idPrefix={`dz-${k}`} fields={fields} values={values} errors={errors} onChange={onChange} />
      </>
    );
  };

  const shown = keys.filter((k) => k === 'symptom' || extraFields(tracker, k, moment).length > 0);
  if (!shown.length) return null;
  return (
    <div className="dz">
      <div className="dz-row" role="group" aria-label="Dazu eintragen">
        <span className="dz-label">Dazu eintragen:</span>
        {shown.map((k) => (
          <button
            key={k}
            type="button"
            className={`dz-chip ${open.includes(k) ? 'on' : ''} ${has(k) ? 'has' : ''}`}
            style={{ '--cat': BLOCKS[k].color } as React.CSSProperties}
            aria-expanded={open.includes(k)}
            aria-controls={`dz-${k}`}
            onClick={() => toggle(k)}
          >
            <Doodle name={BLOCKS[k].icon} size={18} /> {BLOCKS[k].label}
            {has(k) && <span className="dz-mark" aria-label="mit Angaben"> ✓</span>}
          </button>
        ))}
      </div>
      {shown
        .filter((k) => open.includes(k))
        .map((k) => (
          <section key={k} id={`dz-${k}`} className="dz-block" style={{ '--cat': BLOCKS[k].color } as React.CSSProperties} aria-label={BLOCKS[k].label}>
            <div className="dz-block-head">
              <h3 className="mc-sub">
                <Doodle name={BLOCKS[k].icon} size={20} /> {BLOCKS[k].label}
              </h3>
              {has(k) && (
                <button type="button" className="linkish dz-clear" onClick={() => clear(k)}>
                  Entfernen
                </button>
              )}
            </div>
            {content(k)}
          </section>
        ))}
    </div>
  );
}
