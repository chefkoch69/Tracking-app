import { useState } from 'react';
import type { AccessEvent } from '../../../core/clinical/security';
import type { ClinicalItem } from '../../../core/clinical/items';
import type { ClinicalSummary, TriState } from '../../../core/clinical/summary';
import { toPlainTextSummary } from '../../../core/clinical/text';
import { PROVENANCE_SHORT } from '../../../core/clinical/provenance';
import { copyText } from '../../../platform/save';
import { Panel } from './ui';

/**
 * Reiter „Bericht“: druckbare Kurzfassung auf einer Seite (Kopfzeile mit Name, Geburtsdatum, Zeitpunkt,
 * „vertraulich“) und „Als Text kopieren“ für KIS oder Arztbrief.
 */

const short = (i: ClinicalItem) => `[${i.origin.map((o) => PROVENANCE_SHORT[o.kind]).join('/') || '?'}]`;
const triLine = (t: TriState<ClinicalItem>, none: string, fmt: (i: ClinicalItem) => string) =>
  t.state === 'unrecorded' ? 'NICHT ERFASST' : t.state === 'none' ? `${none} (Angabe vom ${t.atText})` : `${t.items.map(fmt).join('; ')}${t.alsoNone ? ` – außerdem „${none}“ (${t.alsoNone.atText}), widersprüchlich` : ''}`;

export function printStamp(now: Date) {
  return `${now.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}, ${now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}

export function ReportTab({ s, demo, onPrint, onCopy, log }: { s: ClinicalSummary; demo: boolean; onPrint: () => void; onCopy: () => void; log: readonly AccessEvent[] }) {
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState<'ok' | 'blocked' | null>(null);
  const copy = async () => {
    const t = toPlainTextSummary(s, { printedAt: printStamp(new Date()), demo });
    setText(t);
    onCopy();
    setCopied((await copyText(t)) ? 'ok' : 'blocked');
  };
  return (
    <div className="ak-report-wrap">
      <div className="ak-report-actions no-print">
        <button type="button" className="ak-btn primary" onClick={onPrint}>
          Drucken (eine Seite)
        </button>
        <button type="button" className="ak-btn" onClick={copy}>
          Als Text kopieren
        </button>
        {copied === 'ok' && <span role="status">Kopiert – gegliederter Text in der Zwischenablage. Er bleibt dort, bis etwas anderes kopiert wird – an geteilten Rechnern danach überschreiben.</span>}
        {copied === 'blocked' && <span role="status">Zwischenablage gesperrt – Text unten markieren und kopieren.</span>}
      </div>
      <ReportSheet s={s} demo={demo} />
      {text && (
        <Panel title="Text zum Einfügen (KIS, Arztbrief)" id="ak-text">
          <textarea className="ak-text no-print" readOnly value={text} rows={16} aria-label="Text zum Einfügen" />
        </Panel>
      )}
      <details className="ak-log no-print">
        <summary>Zugriffsprotokoll dieser Sitzung ({log.length})</summary>
        <p className="ak-hint">Nur im Arbeitsspeicher; die dauerhafte Speicherung folgt mit der sicheren Freigabe (HT-24).</p>
        <ol>
          {log.map((e, i) => (
            <li key={i}>
              {new Date(e.at).toLocaleTimeString('de-DE')} · {e.action}
              {e.detail ? ` · ${e.detail}` : ''}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

/** Die Seite selbst – auch Grundlage für den Druck. */
export function ReportSheet({ s, demo }: { s: ClinicalSummary; demo: boolean }) {
  const p = s.patient;
  const stamp = printStamp(new Date());
  const meds = s.medications;
  return (
    <article className="ak-report" aria-label="Kurzfassung zum Drucken">
      <header className="ak-r-head">
        <div>
          <b>VERTRAULICH</b>
          {demo && <span className="ak-r-demo"> · DEMO – erfundene Daten</span>}
        </div>
        <div>
          <b>{p.name}</b> · geb. {p.birthText}
          {p.age !== null ? ` (${p.age} J.)` : ''}
        </div>
        <div>Erstellt {stamp}</div>
      </header>
      <section>
        <h3>CAVE</h3>
        <p>
          <b>Allergien:</b> {triLine(s.cave.allergies, 'keine bekannt', (i) => `${i.title}${i.detail ? ` (${i.detail.replace(/^(Allergie|Unverträglichkeit) · /, '')})` : ''} ${short(i)}`)}
          <br />
          <b>Gerinnungshemmer:</b> {triLine(s.cave.anticoagulants, 'keine', (i) => `${i.title} ${short(i)}`)}
          <br />
          <b>Implantate:</b> {triLine(s.cave.implants, 'keine', (i) => `${i.title}, ${i.regionText}, ${i.whenText} ${short(i)}`)}
          <br />
          {s.cave.pregnancy && (
            <>
              <b>Schwangerschaft:</b> {s.cave.pregnancy.text}
              <br />
            </>
          )}
          <b>Verfügungen:</b> {s.cave.directives.map((d) => `${d.label}: ${d.text}`).join(' · ')}
        </p>
      </section>
      <section>
        <h3>Anlass und Fragen</h3>
        <p>
          {s.visit.reason ?? 'Anlass nicht erfasst'}
          {s.visit.questions.length > 0 && <> · Fragen: {s.visit.questions.map((q, i) => `(${i + 1}) ${q}`).join(' ')}</>}
        </p>
      </section>
      <section>
        <h3>Jetzige Beschwerden (Tagebuch, {s.from.split('-').reverse().join('.')} – {s.to.split('-').reverse().join('.')})</h3>
        <ul>
          {s.complaints.slice(0, 4).map((c) => (
            <li key={c.key}>
              <b>
                {c.featureText} {c.regionText}
              </b>
              : {c.days} Tage, {c.avgText}, höchstens {c.maxText}
              {c.onsetText ? `, ${c.onsetText}` : ''}
              {c.qualities.length ? `, ${c.qualities.join(', ')}` : ''}
              {c.worse.length ? `, stärker bei ${c.worse.join(', ')}` : ''}
            </li>
          ))}
          {!s.complaints.length && <li>{s.diaryDays ? 'keine Beschwerden im Zeitraum eingetragen' : 'Tagebuch im Zeitraum nicht geführt'}</li>}
          {meds.diaryUse.length > 0 && <li>Bedarfsmedikation laut Tagebuch: {meds.diaryUse.slice(0, 3).map((m) => `${m.name} an ${m.days} Tagen`).join(', ')}</li>}
        </ul>
      </section>
      <section>
        <h3>Medikation</h3>
        <p>
          {meds.state.state === 'unrecorded'
            ? 'NICHT ERFASST'
            : meds.state.state === 'none'
              ? `keine (Angabe vom ${meds.state.atText})`
              : [...meds.regular, ...meds.asNeeded, ...meds.supplements].map((m) => `${m.title}${m.detail ? ` (${m.detail.split(' · ').filter((x) => !/^Wirkstoff|medikation$/.test(x)).slice(0, 2).join(', ')})` : ''} ${short(m)}`).join('; ')}
        </p>
      </section>
      <section>
        <h3>Wichtige Vorgeschichte</h3>
        <ul className="ak-r-cols">
          {s.important.slice(0, 8).map((i) => (
            <li key={i.id}>
              {i.whenText}: {i.title}
              {i.regionText ? `, ${i.regionText}` : ''} {short(i)}
              {i.flags.length ? ' ⚠' : ''}
            </li>
          ))}
          {!s.important.length && <li>nicht erfasst</li>}
        </ul>
      </section>
      <section>
        <h3>Labor außerhalb des Labor-Referenzbereichs (letzter Wert)</h3>
        <p>
          {s.findings.labs.filter((l) => l.outside).map((l) => `${l.name} ${l.values[0].text} am ${l.values[0].dateText} (${l.values[0].position}, Ref. ${l.rangeText})`).join('; ') || (s.findings.labs.length ? 'keiner' : 'Labor nicht erfasst')}
        </p>
      </section>
      {s.therapies.length > 0 && (
        <section>
          <h3>Therapien</h3>
          <p>
            {s.therapies.map((t) => `${t.item.title} (${t.item.whenText}${t.sessions.length ? `, ${t.sessions.length} Termine, laut Patient ${t.effects.better}× besser, ${t.effects.same}× unverändert, ${t.effects.worse}× schlechter` : ''})`).join('; ')}
          </p>
        </section>
      )}
      {s.inconsistencies.length > 0 && (
        <section>
          <h3>Widersprüchliche Angaben (nicht korrigiert)</h3>
          <ul>
            {s.inconsistencies.slice(0, 5).map((i) => (
              <li key={i.id}>{i.text}</li>
            ))}
          </ul>
        </section>
      )}
      <footer className="ak-r-foot">
        Herkunft: [P] Patientenangabe · [D] Dokument liegt vor · [Ä] ärztlich bestätigt · [G] Gerät gemessen. Angaben wie erfasst, ohne Diagnose und ohne Bewertung durch die App. „NICHT ERFASST“ heißt: keine Angabe. · VERTRAULICH – {p.name}, geb. {p.birthText}
      </footer>
    </article>
  );
}
