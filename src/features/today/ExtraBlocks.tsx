import { useEffect, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import {
  HELPED_LABEL,
  HELP_LABEL,
  MEASURE_HINT,
  TOILET_HINT,
  extraFields,
  extraFilled,
  helperItems,
  openExtras,
  type ExtraKey,
} from '../../core/diary/extras';
import type { Moment } from '../../core/diary/moments';
import { DAY_HINT } from '../../core/diary/getUp';
import { FIELD_TYPES } from '../../core/fields/fieldTypes';
import { fieldByLabel } from '../../core/fields/labels';
import type { FieldDef, FieldValue, Tracker } from '../../core/model/types';
import { QuickField } from '../entry/EntryPage';
import { FieldRows } from './FieldsCard';
import { HelperPicker } from './HelperCard';
import { scrollBehavior } from '../../app/motion';

/**
 * „Speichern“ mit einem ungültigen Wert: nicht still nichts tun, sondern den ersten Hinweis ins Bild holen
 * und das Eingabefeld dazu fokussieren (Blöcke mit Fehlern sind ohnehin offen).
 */
export function revealFirstError(root: HTMLElement | null) {
  const el = root?.querySelector<HTMLElement>('.error');
  if (!el) return;
  // erst fokussieren, dann rollen – ein Fokuswechsel bricht sanftes Rollen sonst ab
  el.closest('.field')?.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
  el.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
}

const BLOCKS: Record<ExtraKey, { label: string; icon: string; color: string }> = {
  day: { label: 'Dein Tag', icon: 'calendar', color: '#7C93C9' },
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
 * Blöcke mit Angaben sind beim Öffnen (z. B. „Ändern“) gleich offen. Ein Block mit einem ungültigen Wert
 * bleibt offen, damit der Hinweis sichtbar ist (sonst schlüge „Speichern“ still fehl).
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
  symptomError = false,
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
  /** Eine Angabe im Block „Beschwerde“ ist ungültig (die Fehler der Beschwerde-Zeilen kennt nur die Karte). */
  symptomError?: boolean;
}) {
  const [open, setOpen] = useState<ExtraKey[]>(() => openExtras(tracker, values, keys, moment));
  const [focus, setFocus] = useState<ExtraKey | null>(null);
  // „Toilette“ nur angetippt (zum Ansehen): wieder zuklappen heißt „nein“ – ein schon gespeicherter Toilettengang bleibt
  const [peekToilet, setPeekToilet] = useState(false);

  // Neu aufgeklappten Block ins Bild holen (über der festen Speichern-Leiste, siehe scroll-margin)
  useEffect(() => {
    if (!focus) return;
    document.getElementById(`dz-${focus}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
  }, [focus]);

  const has = (k: ExtraKey) => extraFilled(tracker, k, values, moment) || (k === 'toilet' && toilet);
  /** Ein Wert im Block ist ungültig (z. B. Puls 500) – der Block bleibt offen, bis er stimmt oder entfernt ist. */
  const bad = (k: ExtraKey) => (k === 'symptom' ? symptomError : extraFields(tracker, k, moment).some((f) => !!errors?.[f.id]));
  const isOpen = (k: ExtraKey) => open.includes(k) || bad(k);
  const toggle = (k: ExtraKey) => {
    if (bad(k)) {
      if (!open.includes(k)) setOpen([...open, k]);
      document.getElementById(`dz-${k}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' });
      return;
    }
    if (open.includes(k)) {
      setOpen(open.filter((x) => x !== k));
      if (k === 'toilet' && peekToilet && !extraFilled(tracker, 'toilet', values, moment)) onToilet(false);
      if (k === 'toilet') setPeekToilet(false);
      return;
    }
    setOpen([...open, k]);
    setFocus(k);
    if (k === 'toilet' && !toilet) {
      onToilet(true);
      setPeekToilet(true);
    }
  };
  /** Block leeren und zuklappen – „doch nicht“. */
  const clear = (k: ExtraKey) => {
    for (const f of extraFields(tracker, k, moment)) onChange(f, FIELD_TYPES[f.type].emptyValue(f));
    if (k === 'toilet') {
      onToilet(false);
      setPeekToilet(false);
    }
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
      const help = fieldByLabel(tracker, HELP_LABEL);
      const helped = fieldByLabel(tracker, HELPED_LABEL);
      return (
        <>
          {fields.filter((f) => f !== help && f !== helped).map(quick)}
          {help && fields.includes(help) && (
            <div className="dz-help">
              <h4 className="mc-sub">Was hilft?</h4>
              <HelperPicker
                tracker={tracker}
                chosen={helperItems(values[help.id])}
                onChosen={(c) => {
                  onChange(help, c.join(', '));
                  // Ohne Maßnahme keine Antwort auf „Hat es geholfen?“ (wie in „Zwischendurch“)
                  if (!c.length && helped) onChange(helped, null);
                }}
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
        <p className="muted small">{k === 'toilet' ? TOILET_HINT : k === 'day' ? DAY_HINT : MEASURE_HINT}</p>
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
            className={`dz-chip ${isOpen(k) ? 'on' : ''} ${has(k) ? 'has' : ''} ${bad(k) ? 'bad' : ''}`}
            style={{ '--cat': BLOCKS[k].color } as React.CSSProperties}
            aria-expanded={isOpen(k)}
            aria-controls={`dz-${k}`}
            onClick={() => toggle(k)}
          >
            <Doodle name={BLOCKS[k].icon} size={18} /> {BLOCKS[k].label}
            {bad(k) ? (
              <span className="dz-mark bad" aria-label="bitte prüfen"> !</span>
            ) : (
              has(k) && <span className="dz-mark" aria-label="mit Angaben"> ✓</span>
            )}
          </button>
        ))}
      </div>
      {shown
        .filter(isOpen)
        .map((k) => (
          <section key={k} id={`dz-${k}`} className="dz-block" style={{ '--cat': BLOCKS[k].color } as React.CSSProperties} aria-label={BLOCKS[k].label}>
            <div className="dz-block-head">
              <h3 className="mc-sub">
                <Doodle name={BLOCKS[k].icon} size={20} /> {BLOCKS[k].label}
              </h3>
              {(has(k) || bad(k)) && (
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
