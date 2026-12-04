import { healthWithManual } from '../../core/analysis/manualHealth';
import { useMemo, useState } from 'react';
import { IMPACT_STAMP, factorsOf, impactText, impacts, outcomesOf, type Impact } from '../../core/analysis/impacts';
import { useStore } from '../../state/store';

const LAGS = [
  { v: 0 as const, label: 'am selben Tag' },
  { v: 1 as const, label: 'am nächsten Tag' },
];

/**
 * Wirkungen: Was geht mit besseren oder schlechteren Tagen einher?
 * Liste (ein Ergebnis, alle Faktoren) oder Raster (Faktoren × Ergebnisse).
 * D-035: „besser“ wächst nach links (grün), „schlechter“ nach rechts (rot).
 * D-036: Medikamente, Maßnahmen und (bei Bauch-Zielen) Toilette/Stuhl zählen nicht als Einfluss; jede Karte trägt „Hinweis, kein Beweis“.
 */
export function ImpactsPage() {
  const { data } = useStore();
  const outcomes = useMemo(() => outcomesOf(data.trackers, data.entries, data.days), [data.trackers, data.entries, data.days]);
  const factors = useMemo(
    () => factorsOf(data.trackers, data.entries, healthWithManual(data.health, data.days), data.weather).filter((f) => f.days.size >= 2),
    [data.trackers, data.entries, data.health, data.days, data.weather],
  );
  const [mode, setMode] = useState<'list' | 'grid'>('list');
  const [outcomeId, setOutcomeId] = useState<string | undefined>();
  const [lag, setLag] = useState<0 | 1>(0);
  const [group, setGroup] = useState<string>('alle');
  const outcome = outcomes.find((o) => o.id === outcomeId) ?? outcomes.find((o) => /bauch/i.test(o.label)) ?? outcomes[0];
  const groups = [...new Set(factors.map((f) => f.group))].sort();
  const shownFactors = group === 'alle' ? factors : factors.filter((f) => f.group === group);
  const list = outcome ? impacts(shownFactors, outcome, lag) : [];
  const trackedDays = outcome?.byDay.size ?? 0;

  return (
    <div className="page impacts-page">
      <header className="page-head imp-head">
        {/* Smooth: der Titel steht schon in der Leiste oben – hier nur für Vorlese-Programme */}
        <h1 className="sr-only">Wirkungen</h1>
        <div className="seg small imp-mode" role="tablist" aria-label="Darstellung">
          <button role="tab" aria-selected={mode === 'list'} className={mode === 'list' ? 'active' : ''} onClick={() => setMode('list')}>Liste</button>
          <button role="tab" aria-selected={mode === 'grid'} className={mode === 'grid' ? 'active' : ''} onClick={() => setMode('grid')}>Raster</button>
        </div>
      </header>

      {!outcomes.length || !factors.length ? (
        <section className="card">
          <p>Noch zu wenig Einträge. Nach ein paar Tagen mit Beschwerden, Essen, Schlaf und Medikamenten erscheint hier, was mit besseren oder schlechteren Tagen zusammenhängt.</p>
        </section>
      ) : mode === 'list' ? (
        <>
          <section className="card imp-question">
            <span>Was hängt</span>
            <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Welche Faktoren">
              <option value="alle">alles</option>
              {groups.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
            <span>mit</span>
            <select value={outcome?.id} onChange={(e) => setOutcomeId(e.target.value)} aria-label="Worauf">
              {outcomes.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
            <span>zusammen,</span>
            {/* das Fragezeichen hängt am letzten Feld, damit es nicht allein in eine Zeile rutscht */}
            <span className="imp-last">
              <select value={lag} onChange={(e) => setLag(Number(e.target.value) as 0 | 1)} aria-label="Wann">
                {LAGS.map((l) => (
                  <option key={l.v} value={l.v}>{l.label}</option>
                ))}
              </select>
              ?
            </span>
          </section>

          {list.length ? (
            <ul className="imp-list">
              {list.slice(0, 25).map((i) => (
                <ImpactRow key={i.factor.id} i={i} />
              ))}
            </ul>
          ) : (
            <p className="muted small">Für diese Auswahl gibt es noch zu wenige Tage zum Vergleichen.</p>
          )}
          <p className="muted small imp-note">
            Balken nach links, grün = an diesen Tagen ging es {outcome?.label === 'Stimmung' ? 'besser' : `dir mit „${outcome?.label}“ besser`}; nach rechts, rot = schlechter. Verglichen werden nur Tage, an denen du etwas eingetragen hast ({trackedDays} Tage). Medikamente und Maßnahmen zählen hier nicht mit – man nimmt sie bei Beschwerden. Das zeigt einen Zusammenhang, keinen Beweis.
          </p>
        </>
      ) : (
        <ImpactGrid factors={shownFactors} outcomes={outcomes} lag={lag} setLag={setLag} />
      )}
    </div>
  );
}


function ImpactRow({ i }: { i: Impact }) {
  const w = Math.min(50, Math.abs(i.pct) / 2);
  const good = i.pct > 0;
  return (
    <li className="imp-row card">
      <div className="imp-row-head">
        <span className="imp-label">
          {!i.solid && <span className="imp-tag">noch unsicher</span>}
          {i.factor.label}
        </span>
        {/* ohne Vorzeichen: „−30 %“ läse sich bei Schmerzen wie „30 % weniger Schmerz“ */}
        <b className={good ? 'imp-good' : 'imp-bad'}>{impactText(i)}</b>
      </div>
      <div className="imp-bar" aria-hidden>
        {/* D-035: besser nach links (grün), schlechter nach rechts (rot) */}
        <i className={good ? 'good' : 'bad'} style={good ? { right: '50%', width: `${w}%` } : { left: '50%', width: `${w}%` }} />
      </div>
      <small className="muted">
        {i.withDays} Tage mit · {i.withoutDays} ohne{i.outcome.higherBetter ? '' : ` · ${good ? 'weniger' : 'mehr'} ${i.outcome.label}`}
      </small>
      <small className="imp-stamp">{IMPACT_STAMP}</small>
    </li>
  );
}

function ImpactGrid({ factors, outcomes, lag, setLag }: { factors: ReturnType<typeof factorsOf>; outcomes: ReturnType<typeof outcomesOf>; lag: 0 | 1; setLag: (v: 0 | 1) => void }) {
  const all = outcomes.map((o) => new Map(impacts(factors, o, lag).map((i) => [i.factor.id, i])));
  const rows = factors.filter((f) => all.some((c) => c.has(f.id))).sort((a, b) => b.days.size - a.days.size).slice(0, 20);
  const cells = all;
  return (
    <>
      <div className="seg small" role="tablist" aria-label="Wann">
        {LAGS.map((l) => (
          <button key={l.v} role="tab" aria-selected={lag === l.v} className={lag === l.v ? 'active' : ''} onClick={() => setLag(l.v)}>
            {l.label}
          </button>
        ))}
      </div>
      <section className="card imp-grid-wrap">
        <table className="imp-grid">
          <thead>
            <tr>
              <th />
              {outcomes.map((o) => (
                <th key={o.id} scope="col">{o.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.id}>
                <th scope="row">
                  {f.label}
                  <small className="muted">{f.days.size} Tage</small>
                </th>
                {cells.map((c, ci) => {
                  const i = c.get(f.id);
                  return (
                    <td key={ci} className={i ? (i.pct > 0 ? 'good' : 'bad') : ''} style={i ? ({ '--a': Math.min(1, Math.abs(i.pct) / 40) } as React.CSSProperties) : undefined} title={i ? `${impactText(i)}${i.solid ? '' : ' (noch unsicher)'}` : undefined}>
                      {i ? <>{Math.abs(i.pct)}<span className="sr-only"> % {i.pct > 0 ? 'besser' : 'schlechter'}</span></> : '·'}
                      {i && !i.solid && <sup>?</sup>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="muted small imp-note">Zahlen = Unterschied in % der Skala: grün = besser, rot = schlechter. „?“ = noch zu wenige Tage. Zum Seitwärts-Schieben wischen. {IMPACT_STAMP}.</p>
    </>
  );
}
