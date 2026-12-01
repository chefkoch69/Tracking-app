import { fuzzyText } from '../../../core/body/history';
import { regionName } from '../../../core/body/regions';
import { courseText, type Changes } from '../../../core/clinical/changes';
import { ITEM_KINDS, type ClinicalItem, type ItemKind } from '../../../core/clinical/items';
import { filterBySpecialty, SPECIALTIES, type SpecialtyConfig } from '../../../core/clinical/specialty';
import type { ClinicalSummary } from '../../../core/clinical/summary';
import { REGIONS } from '../../../core/body/regions';
import { ItemList, NotRecorded, Panel, Prov } from './ui';

/** Linke Spalte im Überblick: Anlass & Fragen, aktive Probleme, aktuelle Medikation, wichtige Vorgeschichte. */
export function OverviewColumn({ s, onRegion }: { s: ClinicalSummary; onRegion: (r: string) => void }) {
  const meds = s.medications;
  return (
    <>
      <VisitPanel s={s} />
      <Panel title="Aktive Probleme" id="ak-problems">
        <p className="ak-hint">Auswahl nach Art, ohne Bewertung: Beschwerden der letzten 30 Tage und Vorgeschichte mit Status „aktiv“ oder „chronisch“.</p>
        <ItemList items={s.problems} empty="keine aktiven Probleme erfasst" onRegion={onRegion} compact label="Aktive Probleme" />
      </Panel>
      <Panel title="Aktuelle Medikation" id="ak-meds">
        {meds.state.state === 'unrecorded' ? (
          <p>
            <NotRecorded />
          </p>
        ) : meds.state.state === 'none' ? (
          <p className="ak-none">
            ∅ keine Medikamente <small>(Angabe vom {meds.state.atText})</small> <Prov tags={meds.state.origin} />
          </p>
        ) : (
          <>
            <h3>Dauer</h3>
            <ItemList items={meds.regular} empty="keine erfasst" label="Dauermedikation" />
            <h3>Bei Bedarf</h3>
            <ItemList items={meds.asNeeded} empty="keine erfasst" label="Bedarfsmedikation" />
            {meds.supplements.length > 0 && (
              <>
                <h3>Nahrungsergänzung</h3>
                <ItemList items={meds.supplements} label="Nahrungsergänzung" />
              </>
            )}
          </>
        )}
        {meds.diaryUse.length > 0 && (
          <p className="ak-hint">
            Laut Tagebuch ({s.from.split('-').reverse().join('.')} – {s.to.split('-').reverse().join('.')}): {meds.diaryUse.map((m) => `${m.name} an ${m.days} Tagen`).join(', ')}
          </p>
        )}
      </Panel>
      <Panel title="Wichtige Vorgeschichte" id="ak-important">
        <p className="ak-hint">Auswahl nach Art, ohne Bewertung: Operationen, Verletzungen, Implantate, chronische Erkrankungen, Krankenhaus und Reha.</p>
        <ItemList items={s.important.slice(0, 10)} empty="keine Operationen, Verletzungen, Implantate oder chronischen Erkrankungen erfasst" onRegion={onRegion} compact label="Wichtige Vorgeschichte" />
        {s.important.length > 10 && <p className="ak-hint">{s.important.length - 10} weitere im Reiter „Anamnese“</p>}
      </Panel>
    </>
  );
}

export function VisitPanel({ s }: { s: ClinicalSummary }) {
  return (
    <Panel title="Anlass & Fragen" id="ak-visit">
      <p>
        <b>Anlass:</b> {s.visit.reason ?? <NotRecorded />} {s.visit.reason && <span className="ak-prov patient">Patientenangabe</span>}
      </p>
      {s.visit.questions.length ? (
        <ol className="ak-questions" aria-label="Fragen des Patienten">
          {s.visit.questions.map((q, i) => (
            <li key={i}>{q}</li>
          ))}
        </ol>
      ) : (
        <p>
          <b>Fragen:</b> <NotRecorded />
        </p>
      )}
      {s.visit.lastVisit && (
        <p className="ak-hint">
          Letzter Termin: {s.visit.lastVisit.whenText} – {s.visit.lastVisit.title.replace(/^Termin: /, '')}
        </p>
      )}
    </Panel>
  );
}

/** Modus „Seit letztem Termin“. */
export function ChangesPanel({ ch, since, onSince, lastVisit, onRegion }: { ch: Changes; since: string; onSince: (d: string) => void; lastVisit?: string; onRegion: (r: string) => void }) {
  const fx = (e: Changes['therapies'][number]['effects']) =>
    [e.better && `${e.better}× besser`, e.same && `${e.same}× unverändert`, e.worse && `${e.worse}× schlechter`, e.unclear && `${e.unclear}× unklar`, e.none && `${e.none}× ohne Angabe`].filter(Boolean).join(', ');
  return (
    <Panel title={`Seit ${ch.sinceText} (${ch.days} Tage)`} id="ak-changes">
      <div className="ak-since">
        <label>
          Seit{' '}
          <input type="date" value={since} onChange={(e) => e.target.value && onSince(e.target.value)} aria-label="Seit Datum" />
        </label>
        {lastVisit ? (
          lastVisit !== since && (
            <button type="button" className="ak-btn small" onClick={() => onSince(lastVisit)}>
              letzter Termin
            </button>
          )
        ) : (
          <span className="ak-hint">letzter Termin nicht erfasst</span>
        )}
      </div>
      <h3>Neue Beschwerden</h3>
      {ch.newComplaints.length ? (
        <ul className="ak-plain" aria-label="Neue Beschwerden">
          {ch.newComplaints.map((c) => (
            <li key={c.key}>
              <button type="button" className="ak-region-link" onClick={() => onRegion(c.region)}>
                {c.title}
              </button>{' '}
              – erste Angabe {c.firstText}, an {c.days} Tagen <span className="ak-prov patient">Patientenangabe</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ak-empty">keine neue Körperstelle oder Beschwerde eingetragen</p>
      )}
      <h3>Verlauf bekannter Beschwerden</h3>
      {ch.course.length ? (
        <table className="ak-table" aria-label="Verlauf bekannter Beschwerden">
          <thead>
            <tr>
              <th>Beschwerde</th>
              <th>bis {ch.sinceText}</th>
              <th>seither</th>
            </tr>
          </thead>
          <tbody>
            {ch.course.map((c) => (
              <tr key={c.key}>
                <th>
                  <button type="button" className="ak-region-link" onClick={() => onRegion(c.region)}>
                    {c.title}
                  </button>
                </th>
                <td>{courseText(c.before)}</td>
                <td>{courseText(c.after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="ak-empty">keine Beschwerden vor und nach dem Datum eingetragen</p>
      )}
      <p className="ak-hint">Werte laut Tagebuch, nebeneinander gestellt; die App bewertet den Verlauf nicht.</p>
      <h3>Neue Befunde und Dokumente</h3>
      <ItemList items={ch.newFindings} empty="seit dem Datum keine Befunde oder Dokumente erfasst" compact onRegion={onRegion} label="Neue Befunde" />
      <h3>Medikamente geändert</h3>
      {ch.medicationChanges.length ? (
        <ul className="ak-plain" aria-label="Medikamente geändert">
          {ch.medicationChanges.map((m) => (
            <li key={m.item.id + m.change}>
              <b>{m.item.title}</b> – {m.change} {m.change === 'abgesetzt' && m.item.until ? `(${fuzzyText(m.item.until)})` : `(${m.item.whenText})`} <Prov tags={m.item.origin} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="ak-empty">keine Änderung erfasst</p>
      )}
      <p className="ak-hint">
        Medikamente laut Tagebuch – vorher: {ch.diaryUse.before.map((m) => `${m.name} ${m.days} Tage`).join(', ') || 'nicht im Tagebuch eingetragen'} · seither: {ch.diaryUse.after.map((m) => `${m.name} ${m.days} Tage`).join(', ') || 'nicht im Tagebuch eingetragen'}
      </p>
      <h3>Behandlungen</h3>
      {ch.therapies.length ? (
        <ul className="ak-plain" aria-label="Behandlungen seit dem Datum">
          {ch.therapies.map((t) => (
            <li key={t.item.id}>
              <b>{t.item.title}</b> – {t.sessions} Termine; Wirkung laut Patient: {fx(t.effects) || 'nicht erfasst'} <Prov tags={t.item.origin} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="ak-empty">keine Behandlung erfasst</p>
      )}
      {(ch.newHistory.length > 0 || ch.visits.length > 0) && (
        <>
          <h3>Weitere neue Einträge</h3>
          <ItemList items={[...ch.visits, ...ch.newHistory]} compact onRegion={onRegion} label="Weitere neue Einträge" />
        </>
      )}
    </Panel>
  );
}

/** Fachansicht: Filter als Konfiguration – Voreinstellung wählen und anpassen. */
export function SpecialtyPanel({ s, config, onConfig, onRegion }: { s: ClinicalSummary; config: SpecialtyConfig; onConfig: (c: SpecialtyConfig) => void; onRegion: (r: string) => void }) {
  const items = filterBySpecialty(s.items, config);
  const groups: { label: string; kinds: ItemKind[] }[] = [
    { label: 'Beschwerden und aktive Probleme', kinds: ['complaint'] },
    { label: 'Operationen, Verletzungen, Implantate', kinds: ['surgery', 'injury', 'implant'] },
    { label: 'Erkrankungen', kinds: ['condition'] },
    { label: 'Therapien und Behandlungen', kinds: ['therapy', 'treatment', 'exam', 'stay'] },
    { label: 'Medikamente', kinds: ['medication'] },
    { label: 'Befunde und Dokumente', kinds: ['document', 'lab', 'vital'] },
  ];
  const groupNames = [...new Set(REGIONS.map((r) => r.group))];
  const groupOn = (g: string) => REGIONS.filter((r) => r.group === g).every((r) => config.regions.includes(r.id));
  const toggleGroup = (g: string) => {
    const ids = REGIONS.filter((r) => r.group === g).map((r) => r.id);
    onConfig({ ...config, id: 'eigen', label: 'Eigene Auswahl', regions: groupOn(g) ? config.regions.filter((r) => !ids.includes(r)) : [...new Set([...config.regions, ...ids])] });
  };
  const toggleKind = (k: ItemKind) => onConfig({ ...config, id: 'eigen', label: 'Eigene Auswahl', kinds: config.kinds.includes(k) ? config.kinds.filter((x) => x !== k) : [...config.kinds, k] });
  return (
    <Panel title="Fachansicht" id="ak-specialty">
      <label className="ak-field">
        Fach{' '}
        <select value={SPECIALTIES.some((x) => x.id === config.id) ? config.id : 'eigen'} onChange={(e) => onConfig(SPECIALTIES.find((x) => x.id === e.target.value) ?? config)} aria-label="Fach">
          {SPECIALTIES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
          {!SPECIALTIES.some((x) => x.id === config.id) && <option value="eigen">Eigene Auswahl</option>}
        </select>
      </label>
      <details className="ak-config">
        <summary>Filter anpassen ({config.regions.length} Körperstellen, {config.kinds.length} Typen)</summary>
        <fieldset>
          <legend>Körperbereiche</legend>
          {groupNames.map((g) => (
            <label key={g}>
              <input type="checkbox" checked={groupOn(g)} onChange={() => toggleGroup(g)} /> {g}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Ereignistypen mit Körperstelle</legend>
          {ITEM_KINDS.filter((k) => k.id !== 'family').map((k) => (
            <label key={k.id}>
              <input type="checkbox" checked={config.kinds.includes(k.id)} onChange={() => toggleKind(k.id)} /> {k.label}
            </label>
          ))}
        </fieldset>
      </details>
      {groups.map((g) => {
        const list: ClinicalItem[] = items.filter((i) => g.kinds.includes(i.kind));
        if (!list.length) return null;
        return (
          <div key={g.label}>
            <h3>{g.label}</h3>
            <ItemList items={list} onRegion={onRegion} compact label={g.label} />
          </div>
        );
      })}
      {!items.length && <p className="ak-empty">keine Einträge für dieses Fach</p>}
      <p className="ak-hint">Ausgeblendet: {s.items.length - items.length} Einträge anderer Bereiche. CAVE bleibt immer sichtbar. Körperstellen: {config.regions.length ? `${config.regions.length} (z. B. ${config.regions.slice(0, 3).map(regionName).join(', ')})` : 'alle'}.</p>
    </Panel>
  );
}
