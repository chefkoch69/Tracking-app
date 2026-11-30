import { useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { TEMPLATES, trackerFromTemplate } from '../../core/fields/templates';
import { useStore } from '../../state/store';
import { WeatherCard } from '../settings/WeatherCard';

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
export function Onboarding() {
  const { dispatch } = useStore();
  const [step, setStep] = useState(0);
  const [areas, setAreas] = useState<string[]>(AREAS.map((a) => a.key));

  const finish = () => {
    const t = trackerFromTemplate(TEMPLATES.find((x) => x.key === 'now')!);
    const hide = new Set(AREAS.filter((a) => !areas.includes(a.key)).flatMap((a) => a.groups));
    dispatch({ type: 'tracker/save', tracker: { ...t, fields: t.fields.map((f) => (f.group && hide.has(f.group) ? { ...f, hidden: true } : f)) } });
  };

  return (
    <div className="page onboarding">
      <header className="page-head">
        <h1>{step === 0 ? 'Willkommen' : step === 1 ? 'Was möchtest du festhalten?' : 'Wetter einbeziehen?'}</h1>
        <div className="ob-progress" aria-hidden>
          {[0, 1, 2].map((i) => (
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
        <>
          <WeatherCard />
          <div className="ob-actions">
            <button type="button" className="btn" onClick={() => setStep(1)}>Zurück</button>
            <button type="button" className="btn primary big" onClick={finish}>💙 Tagebuch starten</button>
          </div>
        </>
      )}
    </div>
  );
}
