import { useMemo, useState } from 'react';
import { regionName } from '../../../core/body/regions';
import { ITEM_KINDS, type ClinicalItem, type ItemKind } from '../../../core/clinical/items';
import { PROVENANCE_LABEL, type ProvenanceKind } from '../../../core/clinical/provenance';
import type { ClinicalSummary } from '../../../core/clinical/summary';
import { dayRows, filterTimeline, groupTimeline, type TimelineZoom } from '../../../core/clinical/timeline';
import { addDays, dayKey, parseDayKey } from '../../../core/model/dates';
import type { AppData } from '../../../core/model/types';
import { ItemLine, Panel } from './ui';

/**
 * Zeitachse (HT-04): Jahre ↔ Monate ↔ Tage. Filter nach Region, Typ, Herkunft und Zeitraum.
 * Ungenaue Daten bleiben ungenau („ca. 2006“); Tage ohne Einträge erscheinen als Lücke.
 */
export function TimelinePanel({ s, data, timeline, from: fixedFrom, title = 'Zeitachse', onRegion }: { s: ClinicalSummary; data: AppData; timeline: ClinicalItem[]; from?: string; title?: string; onRegion: (r: string) => void }) {
  const [zoom, setZoom] = useState<TimelineZoom>(fixedFrom ? 'days' : 'years');
  const [region, setRegion] = useState('');
  const [kinds, setKinds] = useState<ItemKind[]>([]);
  const [origins, setOrigins] = useState<ProvenanceKind[]>([]);
  const [from, setFrom] = useState(fixedFrom ?? '');
  const [to, setTo] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const effFrom = fixedFrom ?? from;

  const regions = useMemo(() => [...new Set(timeline.flatMap((i) => i.regions))].sort((a, b) => regionName(a).localeCompare(regionName(b), 'de')), [timeline]);
  const presentKinds = ITEM_KINDS.filter((k) => timeline.some((i) => i.kind === k.id));
  const filtered = useMemo(
    () => filterTimeline(timeline, { regions: region ? [region] : undefined, kinds, origins, from: effFrom || undefined, to: to || undefined }),
    [timeline, region, kinds, origins, effFrom, to],
  );
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const dayFrom = effFrom || dayKey(addDays(parseDayKey(s.to), -59));
  const rows = zoom === 'days' ? dayRows(data, filtered, dayFrom, to || s.to) : [];
  const activeFilters = (region ? 1 : 0) + kinds.length + origins.length + (from && !fixedFrom ? 1 : 0) + (to ? 1 : 0);

  return (
    <Panel
      title={title}
      id="ak-timeline"
      actions={
        <div className="ak-seg small" role="group" aria-label="Zoom">
          {(['years', 'months', 'days'] as const).map((z) => (
            <button key={z} type="button" aria-pressed={zoom === z} className={zoom === z ? 'on' : ''} onClick={() => setZoom(z)}>
              {z === 'years' ? 'Jahre' : z === 'months' ? 'Monate' : 'Tage'}
            </button>
          ))}
        </div>
      }
    >
      <div className="ak-tl-filterbar">
        <label>
          Körperstelle{' '}
          <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Filter Körperstelle">
            <option value="">alle</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {regionName(r)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="ak-btn small" aria-expanded={showFilter} onClick={() => setShowFilter(!showFilter)}>
          Filter{activeFilters ? ` (${activeFilters})` : ''}
        </button>
        {activeFilters > 0 && (
          <button type="button" className="ak-btn small ghost" onClick={() => { setRegion(''); setKinds([]); setOrigins([]); if (!fixedFrom) setFrom(''); setTo(''); }}>
            zurücksetzen
          </button>
        )}
      </div>
      {showFilter && (
        <div className="ak-tl-filters">
          <fieldset>
            <legend>Typ</legend>
            {presentKinds.map((k) => (
              <label key={k.id}>
                <input type="checkbox" checked={kinds.includes(k.id)} onChange={() => setKinds(toggle(kinds, k.id))} /> {k.label}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Herkunft</legend>
            {(Object.keys(PROVENANCE_LABEL) as ProvenanceKind[]).map((k) => (
              <label key={k}>
                <input type="checkbox" checked={origins.includes(k)} onChange={() => setOrigins(toggle(origins, k))} /> {PROVENANCE_LABEL[k]}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Zeitraum</legend>
            <label>
              von <input type="date" value={effFrom} disabled={!!fixedFrom} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              bis <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </fieldset>
        </div>
      )}
      <p className="ak-hint">
        {filtered.length} Einträge{effFrom ? ` seit ${effFrom.split('-').reverse().join('.')}` : ''}. Ungenaue Angaben stehen mit „ca.“ oder als Lebensabschnitt.
      </p>
      {zoom === 'days' ? (
        <ol className="ak-days" aria-label="Tage">
          {rows.map((r) =>
            r.kind === 'gap' ? (
              <li key={`g${r.from}`} className="ak-gap-row">
                {r.text}
              </li>
            ) : (
              <li key={r.date} className="ak-day">
                <span className="ak-when">{r.dateText}</span>
                <span className="ak-day-body">
                  {r.diary && <DiaryDay s={s} date={r.date} />}
                  {r.items.length > 0 && (
                    <ul className="ak-items">
                      {r.items.map((i) => (
                        <ItemLine key={i.id} item={i} onRegion={onRegion} compact />
                      ))}
                    </ul>
                  )}
                </span>
              </li>
            ),
          )}
        </ol>
      ) : (
        <div className="ak-tl-groups">
          {groupTimeline(filtered, zoom).map((g) => (
            <div key={g.label} className="ak-tl-group">
              <h3>{g.label}</h3>
              <ul className="ak-items">
                {g.items.map((i) => (
                  <ItemLine key={i.id} item={i} onRegion={onRegion} compact />
                ))}
              </ul>
            </div>
          ))}
          {!filtered.length && <p className="ak-empty">keine Einträge für diese Auswahl</p>}
        </div>
      )}
    </Panel>
  );
}

/** Tagebuch-Werte eines Tages (Patientenangabe), knapp. */
function DiaryDay({ s, date }: { s: ClinicalSummary; date: string }) {
  const vals = s.complaints
    .map((c) => ({ c, v: c.series.find((p) => p.date === date)?.value }))
    .filter((x) => x.v !== undefined && x.v !== null && x.v > 0);
  const meds = s.medications.diaryUse.filter((m) => m.dates.includes(date)).map((m) => m.name);
  return (
    <span className="ak-diary">
      <span className="ak-prov patient">Tagebuch</span>{' '}
      {vals.length ? vals.map(({ c, v }) => `${c.featureText} ${c.regionText} ${c.scale === 'score' ? `${v}/10` : v}`).join(' · ') : 'Eintrag ohne Beschwerde mit Körperstelle'}
      {meds.length > 0 && ` · Medikament: ${meds.join(', ')}`}
    </span>
  );
}
