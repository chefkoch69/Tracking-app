import { useMemo } from 'react';
import { Curve, moodColor, symptomColor } from '../../components/Curve';
import { curveWords, levelWord, onePage, reportDate } from '../../core/analysis/onePage';
import { featureLabel } from '../../core/body/features';
import { regionName } from '../../core/body/regions';
import { historyStatusLabel, historyTypeLabel, periodText, sourceText } from '../../core/body/history';
import { labResultText, rangeText, labStatus } from '../../core/labs/labs';
import type { Tracker } from '../../core/model/types';
import { useStore } from '../../state/store';

/**
 * C1 – „Auf einen Blick“: der Arztbericht auf einer Seite.
 * Verlauf, häufigste Beschwerden, Körperstellen, Medikamente, auffällige Laborwerte.
 */
export function OnePageSummary({ trackers, from, to, showHistory = true }: { trackers: Tracker[]; from: string; to: string; showHistory?: boolean }) {
  const { data } = useStore();
  const p = useMemo(() => onePage(data, trackers, from, to), [data, trackers, from, to]);
  const n = p.curves.days.length;
  const { mood: moodWord, symptoms: symWord, sleep: sleepWord } = curveWords(p);
  // Stellen, die nur aus Tagebuch-Feldern abgeleitet sind (z. B. Kopfschmerz → Kopf), stehen schon bei den Beschwerden
  const spots = p.spots.filter((s) => !s.derived);

  return (
    <div className="one-page" aria-label="Auf einen Blick">
      <p className="op-lead">
        <b>{p.days} Tage</b>, davon an <b>{p.tracked}</b> etwas eingetragen.
      </p>

      <section className="report-section op-curves">
        <h3>Verlauf {n < p.days ? <small className="muted">(letzte {n} Tage)</small> : null}</h3>
        <Curve label="Befinden" summary={moodWord} values={p.curves.mood} min={1} max={5} color={moodColor} />
        <Curve label="Beschwerden (stärkste des Tages)" summary={symWord} values={p.curves.symptoms} min={0} max={3} color={symptomColor} invert />
        <Curve label="Schlaf" summary={sleepWord} values={p.curves.sleep} min={0} max={10} color={() => '#6F86C9'} />
        <div className="curve-axis muted small" aria-hidden>
          <span>{reportDate(p.curves.days[0])}</span>
          <span>{reportDate(p.curves.days[n - 1])}</span>
        </div>
      </section>

      <section className="report-section">
        <h3>Häufigste Beschwerden</h3>
        {p.complaints.length ? (
          <div className="op-table-wrap">
            {/* data-label: auf schmalen Bildschirmen wird jede Zeile zu einer kleinen Karte (21-p6-arzt.css) */}
            <table className="report-table op-table">
              <thead>
                <tr>
                  <th>Beschwerde</th>
                  <th>zuerst</th>
                  <th>an Tagen</th>
                  <th>meist</th>
                  <th>stärkste</th>
                  <th>ggü. davor</th>
                </tr>
              </thead>
              <tbody>
                {p.complaints.map((c) => (
                  <tr key={c.label}>
                    <th>{c.label}</th>
                    <td data-label="zuerst" className={c.first ? '' : 'op-none'}>{c.first ? reportDate(c.first) : '–'}</td>
                    <td data-label="an">
                      {c.daysWith} von {c.daysTracked}
                      <span className="op-stack-only"> Tagen</span>
                    </td>
                    <td data-label="meist">{levelWord(c.typical)}</td>
                    <td data-label="stärkste">{levelWord(c.max)}</td>
                    <td data-label="ggü. davor" className={c.trend ? `trend ${c.trend}` : 'op-none'}>
                      {c.trend === 'better' ? '▼ weniger' : c.trend === 'worse' ? '▲ mehr' : c.trend === 'same' ? '= gleich' : '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Keine Beschwerden eingetragen.</p>
        )}
      </section>

      <div className="op-columns">
        <section className="report-section">
          <h3>Körperstellen</h3>
          {spots.length ? (
            <ul className="op-list">
              {spots.map((s) => (
                <li key={`${s.region}|${s.feature}`}>
                  <b>{regionName(s.region)}</b> – {featureLabel(s.feature, data.bodyFeatures)} · {s.days} {s.days === 1 ? 'Tag' : 'Tage'}
                  {s.max !== undefined ? `, bis ${levelWord(s.max)}` : ''}
                  {s.since ? ` · ${s.since}` : ''}
                  {s.details.length ? <small className="op-detail">{s.details.join(' · ')}</small> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Keine Körperstellen eingetragen.</p>
          )}
        </section>
        <section className="report-section">
          <h3>Medikamente</h3>
          {p.meds.length ? (
            <ul className="op-list">
              {p.meds.map((m) => (
                <li key={m.name}>
                  <b>{m.name}</b> · {m.days} {m.days === 1 ? 'Tag' : 'Tage'}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Keine Medikamente eingetragen.</p>
          )}
        </section>
      </div>

      {p.labs.length > 0 && (
        <section className="report-section">
          <h3>Auffällige Laborwerte</h3>
          <ul className="op-list">
            {p.labs.map((l) => (
              <li key={l.id}>
                {reportDate(l.date)}: <b>{l.name}</b> {labResultText(l)} – {labStatus(l)}
                {rangeText(l.low, l.high) ? ` (Referenz des Labors ${rangeText(l.low, l.high)})` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showHistory && p.history.length > 0 && (
        <section className="report-section">
          <h3>Vorgeschichte</h3>
          <ul className="op-list">
            {p.history.map((h) => (
              <li key={h.id}>
                {periodText(h)}: <b>{h.title}</b>
                {h.regions?.length ? ` (${h.regions.map(regionName).join(', ')})` : ''} · {historyTypeLabel(h.type)}, {historyStatusLabel(h.status)} · <i>{sourceText(h)}</i>
                {h.docIds?.length ? ` · ${h.docIds.length} ${h.docIds.length === 1 ? 'Dokument' : 'Dokumente'} in der App` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="muted small op-note">Die App zählt nur – sie deutet nichts und stellt keine Diagnose.</p>
    </div>
  );
}
