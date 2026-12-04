import { useEffect, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { TEMPLATES, trackerFromTemplate } from '../../core/fields/templates';
import { useStore } from '../../state/store';
import { WeatherCard } from '../settings/WeatherCard';
import { SearchOrCreate } from '../../components/SearchOrCreate';
import { writeLayout } from './dashboardLayout';

/** Wie ausführlich? → welche Tageskarten anfangs sichtbar sind (später unter „Anpassen“ änderbar). */
const DETAIL: { key: 'wenig' | 'mittel' | 'viel'; label: string; text: string; hidden: string[] }[] = [
  { key: 'wenig', label: 'Wenig', text: 'Nur Stimmung, Beschwerden und Notiz – an schlechten Tagen in Sekunden.', hidden: ['inf', 'sleep', 'energy', 'measure', 'wc'] },
  { key: 'mittel', label: 'Mittel', text: 'Dazu Schlaf, Energie und Einflüsse.', hidden: ['measure', 'wc'] },
  { key: 'viel', label: 'Ausführlich', text: 'Alle Karten inkl. Messwerte und Toilette.', hidden: [] },
];
/** Mögliche Auslöser – werden als antippbare Ereignisse angelegt und in „Wirkungen“ ausgewertet. */
const TRIGGERS = ['Stress', 'Alkohol', 'Koffein', 'Arbeit', 'Bewegung', 'Wenig Schlaf', 'Bildschirm spät', 'Zucker', 'Scharfes Essen', 'Laktose', 'Reisen'];
/** Beispiel, wie „Wirkungen“ später aussehen – ausdrücklich als Beispiel gekennzeichnet. */
const EXAMPLE = [
  { label: 'Weniger als 6 h Schlaf', pct: -32 },
  { label: 'Alkohol am Vorabend', pct: -21 },
  { label: 'Spaziergang', pct: 14 },
  { label: 'Wärmflasche', pct: 9 },
];

/** Bereiche des Tagebuchs, die man beim Einrichten an- oder abwählt (Abschnitte der Vorlage). */
const AREAS: { key: string; label: string; icon: string; groups: string[] }[] = [
  { key: 'schlaf', label: 'Schlaf & Aufstehen', icon: 'moon', groups: ['Schlaf & Aufstehen'] },
  { key: 'bauch', label: 'Bauch & Verdauung', icon: 'belly', groups: ['Bauch & Verdauung'] },
  { key: 'kopf', label: 'Kopf', icon: 'head', groups: ['Kopf'] },
  { key: 'nase', label: 'Nase & Atmung', icon: 'nose', groups: ['Nacht & Nase', 'Nasenbluten'] },
  { key: 'ohr', label: 'Ohren (Tinnitus)', icon: 'ear', groups: ['Tinnitus'] },
  { key: 'kaelte', label: 'Kälte', icon: 'cold', groups: ['Kälte'] },
  { key: 'mess', label: 'Messwerte (Blutdruck, Gewicht …)', icon: 'heart', groups: ['Messwerte'] },
];

/**
 * Einrichten in drei kurzen Schritten: Willkommen → was festhalten → Wetter (optional).
 * Nicht gewählte Bereiche werden nur ausgeblendet – später unter „Einstellungen“ wieder einschaltbar.
 */
/** Begonnene Einrichtung (Schritt und Wahl) – übersteht Neuladen und einen versehentlichen Tipp. */
const DRAFT_KEY = 'mb:onboarding';
interface Draft {
  step: number;
  areas: string[];
  detail: (typeof DETAIL)[number]['key'];
  triggers: string[];
}
function readDraft(): Partial<Draft> {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    const d = raw ? (JSON.parse(raw) as Partial<Draft>) : {};
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}

export function Onboarding() {
  const { dispatch } = useStore();
  const [draft] = useState(readDraft);
  const [step, setStep] = useState(() => (typeof draft.step === 'number' && draft.step >= 0 && draft.step < 6 ? draft.step : 0));
  const [areas, setAreas] = useState<string[]>(() => (Array.isArray(draft.areas) ? draft.areas.filter((k) => AREAS.some((a) => a.key === k)) : AREAS.map((a) => a.key)));
  const [detail, setDetail] = useState<(typeof DETAIL)[number]['key']>(() => (DETAIL.some((d) => d.key === draft.detail) ? draft.detail! : 'mittel'));
  const [triggers, setTriggers] = useState<string[]>(() => (Array.isArray(draft.triggers) ? draft.triggers.filter((t) => typeof t === 'string') : ['Stress']));
  // Jeder Schritt beginnt oben mit seinem Titel
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ step, areas, detail, triggers } satisfies Draft));
    } catch {
      /* ohne Speicher geht es auch – nur ohne Merken */
    }
  }, [step, areas, detail, triggers]);
  const toggleTrigger = (t: string) => setTriggers((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));

  const finish = () => {
    const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
    const hide = new Set(AREAS.filter((a) => !areas.includes(a.key)).flatMap((a) => a.groups));
    const fields = t.fields.map((f) => {
      let g = f.group && hide.has(f.group) ? { ...f, hidden: true } : f;
      // gewählte Auslöser als antippbare Ereignisse ergänzen
      if (g.label === 'Was ist passiert?') {
        const opts = g.config.options ?? [];
        g = { ...g, config: { ...g.config, options: [...opts, ...triggers.filter((x) => !opts.some((o) => o.toLocaleLowerCase('de-DE') === x.toLocaleLowerCase('de-DE')))] } };
      }
      return g;
    });
    writeLayout({ order: [], hidden: DETAIL.find((x) => x.key === detail)!.hidden, trackers: [] });
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* egal */
    }
    dispatch({ type: 'tracker/save', tracker: { ...t, fields } });
  };
  const STEPS = 6;
  const TITLES = ['Willkommen', 'Was möchtest du festhalten?', 'Wie ausführlich?', 'Was könnte auslösen?', 'Das bekommst du', 'Wetter einbeziehen?'];

  return (
    <div className="page onboarding">
      <header className="page-head">
        <h1>{TITLES[step]}</h1>
        <div className="ob-progress" aria-hidden>
          {Array.from({ length: STEPS }, (_, i) => i).map((i) => (
            <i key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>
      </header>

      {step === 0 && (
        <section className="card ob-card">
          <p className="ob-lead">Dein ruhiges Körper-Tagebuch: kurz antippen oder erzählen – die App zeigt dir, was dir hilft und was dir schadet.</p>
          <ul className="ob-points">
            <li><Doodle name="check" size={20} /> Drei kurze Check-ins am Tag – oder nur, wenn etwas ist.</li>
            <li><Doodle name="check" size={20} /> Körperkarte, Wirkungen, Arztbericht.</li>
            <li><Doodle name="check" size={20} /> Deine Daten gehören dir: kein Konto bei Fremden, keine Werbung, jederzeit exportieren oder löschen.</li>
          </ul>
          <p className="muted small">Die Auswertungen zeigen Zusammenhänge, keine Diagnosen – sie ersetzen keinen ärztlichen Rat.</p>
          <button type="button" className="btn primary big" onClick={() => setStep(1)}>Los geht’s</button>
        </section>
      )}

      {step === 1 && (
        <section className="card ob-card">
          <p className="muted small">Essen, Medikamente, Stimmung und Notizen sind immer dabei. Alles lässt sich später ändern.</p>
          <div className="ob-areas">
            {AREAS.map((a) => {
              const on = areas.includes(a.key);
              return (
                <button key={a.key} type="button" className={`ob-area ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setAreas((x) => (on ? x.filter((k) => k !== a.key) : [...x, a.key]))}>
                  <Doodle name={a.icon} size={26} />
                  <span>{a.label}</span>
                  <span className="ob-tick" aria-hidden>{on ? '✓' : ''}</span>
                </button>
              );
            })}
          </div>
          <div className="ob-actions">
            <button type="button" className="btn" onClick={() => setStep(0)}>Zurück</button>
            <button type="button" className="btn primary" onClick={() => setStep(2)}>Weiter</button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="card ob-card">
          <p className="muted small">Du kannst das jederzeit unter „Anpassen“ ändern.</p>
          <div className="ob-areas" role="radiogroup" aria-label="Wie ausführlich">
            {DETAIL.map((d) => (
              <button key={d.key} type="button" role="radio" aria-checked={detail === d.key} className={`ob-area ob-detail ${detail === d.key ? 'on' : ''}`} onClick={() => setDetail(d.key)}>
                <span className="ob-level" aria-hidden>{d.key === 'wenig' ? '●○○' : d.key === 'mittel' ? '●●○' : '●●●'}</span>
                <span>
                  <b>{d.label}</b>
                  <small className="muted">{d.text}</small>
                </span>
                <span className="ob-tick" aria-hidden>{detail === d.key ? '✓' : ''}</span>
              </button>
            ))}
          </div>
          <div className="ob-actions">
            <button type="button" className="btn" onClick={() => setStep(1)}>Zurück</button>
            <button type="button" className="btn primary" onClick={() => setStep(3)}>Weiter</button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="card ob-card">
          <p className="muted small">Die App achtet darauf, ob diese Dinge mit besseren oder schlechteren Tagen zusammenhängen. Später kannst du sie mit einem Tipp eintragen.</p>
          <div className="chips">
            {[...TRIGGERS, ...triggers.filter((t) => !TRIGGERS.includes(t))].map((t) => (
              <button key={t} type="button" className={`chip ${triggers.includes(t) ? 'active' : ''}`} aria-pressed={triggers.includes(t)} onClick={() => toggleTrigger(t)}>
                {t}
              </button>
            ))}
          </div>
          <SearchOrCreate library={[]} own={[]} taken={triggers} placeholder="Eigenen Auslöser hinzufügen" onPick={(t) => setTriggers((x) => (x.includes(t) ? x : [...x, t]))} limit={0} />
          <div className="ob-actions">
            <button type="button" className="btn" onClick={() => setStep(2)}>Zurück</button>
            <button type="button" className="btn primary" onClick={() => setStep(4)}>Weiter</button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="card ob-card">
          <p className="muted small">Nach ein paar Wochen siehst du unter „Verlauf → Wirkungen“ so etwas – <b>hier nur ein Beispiel</b>, nicht deine Daten:</p>
          <p className="ob-ex-title">Wirkung auf deine Beschwerden am nächsten Tag</p>
          <ul className="imp-list">
            {EXAMPLE.map((e) => (
              <li key={e.label} className="imp-row">
                <div className="imp-row-head">
                  <span className="imp-label">{e.label}</span>
                  <b className={e.pct > 0 ? 'imp-good' : 'imp-bad'}>{e.pct > 0 ? '+' : '−'}{Math.abs(e.pct)} %</b>
                </div>
                <div className="imp-bar" aria-hidden>
                  <i className={e.pct > 0 ? 'good' : 'bad'} style={e.pct > 0 ? { left: '50%', width: `${e.pct / 2}%` } : { right: '50%', width: `${-e.pct / 2}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small">Das zeigt Zusammenhänge, keine Diagnose.</p>
          <div className="ob-actions">
            <button type="button" className="btn" onClick={() => setStep(3)}>Zurück</button>
            <button type="button" className="btn primary" onClick={() => setStep(5)}>Weiter</button>
          </div>
        </section>
      )}

      {step === 5 && (
        <>
          <WeatherCard />
          <div className="ob-actions">
            <button type="button" className="btn" onClick={() => setStep(4)}>Zurück</button>
            <button type="button" className="btn primary big" onClick={finish}>💙 Tagebuch starten</button>
          </div>
        </>
      )}
    </div>
  );
}
