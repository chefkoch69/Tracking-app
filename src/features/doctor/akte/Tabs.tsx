import { useMemo, useState } from 'react';
import { overlays } from '../../../core/clinical/complaints';
import { dayRange } from '../../../core/clinical/complaints';
import { kindLabel } from '../../../core/clinical/items';
import type { ClinicalSummary } from '../../../core/clinical/summary';
import { buildClinicalSummary } from '../../../core/clinical/summary';
import { addDays, dayKey, parseDayKey } from '../../../core/model/dates';
import type { AppData } from '../../../core/model/types';
import { BarRow, Curve, TickRow } from './Charts';
import { VisitPanel } from './Columns';
import { Facts, ItemList, NotRecorded, Panel, Prov, Tri } from './ui';

/** Reiter „Anamnese“: alle Abschnitte in der gelernten Reihenfolge (3.1–3.9). */
export function AnamneseTab({ s, onRegion }: { s: ClinicalSummary; onRegion: (r: string) => void }) {
  const m = s.medications;
  return (
    <div className="ak-tab-grid">
      <Panel title="1 · Sicherheitsrelevant (CAVE)" id="ak-a-cave">
        <dl className="ak-facts">
          <div>
            <dt>Allergien / Unverträglichkeiten</dt>
            <dd>
              <Tri tri={s.cave.allergies} noneText="keine bekannt" render={(i) => <><b>{i.title}</b> – {i.detail} – {i.whenText} <Prov tags={i.origin} /></>} />
            </dd>
          </div>
          <div>
            <dt>Gerinnungshemmer</dt>
            <dd>
              <Tri tri={s.cave.anticoagulants} noneText="keine Gerinnungshemmer" render={(i) => <><b>{i.title}</b> – {i.detail} <Prov tags={i.origin} /></>} />
            </dd>
          </div>
          <div>
            <dt>Implantate</dt>
            <dd>
              <Tri tri={s.cave.implants} noneText="keine Implantate" render={(i) => <><b>{i.title}</b> – {i.regionText} – {i.whenText}{i.detail ? ` – ${i.detail}` : ''} <Prov tags={i.origin} /></>} />
            </dd>
          </div>
        </dl>
        <Facts rows={[...(s.cave.pregnancy ? [s.cave.pregnancy] : []), ...s.cave.directives]} label="Verfügungen" />
      </Panel>
      <VisitPanel s={s} />
      <Panel title="2 · Jetzige Beschwerden" id="ak-a-now">
        {s.complaints.length ? (
          <ul className="ak-complaints">
            {s.complaints.map((c) => (
              <li key={c.key}>
                <div className="ak-c-head">
                  <button type="button" className="ak-region-link" onClick={() => onRegion(c.region)}>
                    {c.featureText} {c.regionText}
                  </button>
                  <span>{c.days} Tage · {c.avgText} · höchstens {c.maxText}</span>
                  <span className="ak-prov patient">Patientenangabe (Tagebuch)</span>
                </div>
                <dl className="ak-socrates">
                  <div><dt>Beginn</dt><dd>{c.onsetText ?? <NotRecorded />}</dd></div>
                  <div><dt>Charakter</dt><dd>{c.qualities.join(', ') || <NotRecorded />}</dd></div>
                  <div><dt>Ausstrahlung</dt><dd>{c.radiatesText ?? <NotRecorded />}</dd></div>
                  <div><dt>Muster</dt><dd>{[c.patternText, ...c.daytime].filter(Boolean).join(', ') || <NotRecorded />}</dd></div>
                  <div><dt>stärker bei</dt><dd>{c.worse.join(', ') || <NotRecorded />}</dd></div>
                  <div><dt>geringer bei</dt><dd>{c.better.join(', ') || <NotRecorded />}</dd></div>
                  <div><dt>Anlass laut Patient</dt><dd>{c.context.join(', ') || <NotRecorded />}</dd></div>
                  <div><dt>Begleitbeschwerden</dt><dd>{c.companions.join(', ') || <NotRecorded />}</dd></div>
                  <div><dt>Schübe</dt><dd>{c.flares ? `an ${c.flares} Tagen markiert` : 'keine markiert'}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ak-empty">keine Beschwerden im Zeitraum eingetragen</p>
        )}
      </Panel>
      <Panel title="3 · Vorgeschichte" id="ak-a-hist">
        <h3>Chronische Erkrankungen und Diagnosen (wie angegeben oder dokumentiert)</h3>
        <ItemList items={s.history.conditions} onRegion={onRegion} label="Erkrankungen" />
        <h3>Operationen und Eingriffe</h3>
        <ItemList items={s.history.surgeries} onRegion={onRegion} label="Operationen" />
        <h3>Unfälle, Brüche, Verletzungen</h3>
        <ItemList items={s.history.injuries} onRegion={onRegion} label="Verletzungen" />
        <h3>Krankenhaus und Reha</h3>
        <ItemList items={s.history.stays} onRegion={onRegion} label="Krankenhaus und Reha" />
        {s.history.other.length > 0 && (
          <>
            <h3>Weitere Untersuchungen und Behandlungen</h3>
            <ItemList items={s.history.other} onRegion={onRegion} label="Untersuchungen" />
          </>
        )}
      </Panel>
      <Panel title="4 · Medikation" id="ak-a-meds">
        {m.state.state === 'unrecorded' && <p><NotRecorded what="aktuelle Medikation" /></p>}
        {m.state.state === 'none' && <p className="ak-none">∅ keine Medikamente (Angabe vom {m.state.atText}) <Prov tags={m.state.origin} /></p>}
        {m.state.state === 'recorded' && (
          <>
            <h3>Dauermedikation</h3>
            <ItemList items={m.regular} empty="keine erfasst" />
            <h3>Bedarfsmedikation</h3>
            <ItemList items={m.asNeeded} empty="keine erfasst" />
            <h3>Nahrungsergänzung</h3>
            <ItemList items={m.supplements} empty="keine erfasst" />
          </>
        )}
        <h3>Frühere Medikation</h3>
        <ItemList items={m.past} empty="keine erfasst" />
        <h3>Laut Tagebuch eingenommen</h3>
        {m.diaryUse.length ? (
          <ul className="ak-plain">
            {m.diaryUse.map((u) => (
              <li key={u.name}>{u.name}: an {u.days} Tagen <span className="ak-prov patient">Patientenangabe (Tagebuch)</span></li>
            ))}
          </ul>
        ) : (
          <p className="ak-empty">keine Einträge im Zeitraum</p>
        )}
      </Panel>
      <Panel title="5 · Befunde (Kurzfassung)" id="ak-a-find">
        <p>
          Labor: {s.findings.labs.length ? `${s.findings.labs.length} Werte, außerhalb des Labor-Referenzbereichs zuletzt: ${s.findings.labs.filter((l) => l.outside).map((l) => l.name).join(', ') || 'keiner'}` : <NotRecorded />} · Dokumente: {s.findings.documents.length}
        </p>
        <Facts rows={s.findings.vitals} label="Vitalwerte" />
      </Panel>
      <Panel title="6 · Therapien" id="ak-a-ther">
        <ItemList items={s.therapies.map((t) => t.item)} onRegion={onRegion} />
      </Panel>
      <Panel title="7 · Vegetative Anamnese" id="ak-a-veg">
        <Facts rows={s.vegetative} label="Vegetative Anamnese" />
      </Panel>
      <Panel title="8 · Sozial- und Familienanamnese" id="ak-a-soc">
        <Facts rows={s.social} label="Sozialanamnese" />
        <h3>Familie (Patientenangabe)</h3>
        <Tri tri={s.family} noneText="nichts bekannt" render={(i) => <>{i.title} <Prov tags={i.origin} /></>} />
      </Panel>
      <Panel title="9 · Behandelnde" id="ak-a-team">
        {s.careTeam.length ? (
          <ul className="ak-plain">
            {s.careTeam.map((c) => (
              <li key={c.role + c.name}>
                <b>{c.role}:</b> {c.name}
                {c.place ? `, ${c.place}` : ''} {c.lastSeen ? `– zuletzt ${c.lastSeen}` : '– letzter Termin nicht erfasst'} <Prov tags={c.origin} />
              </li>
            ))}
          </ul>
        ) : (
          <p><NotRecorded /></p>
        )}
      </Panel>
      {s.inconsistencies.length > 0 && (
        <Panel title="Widersprüchliche Angaben (nicht korrigiert)" id="ak-a-inc">
          <ul className="ak-plain ak-inc" aria-label="Widersprüchliche Angaben">
            {s.inconsistencies.map((i) => (
              <li key={i.id}><span aria-hidden="true">⚠</span> {i.text}</li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

/** Reiter „Verlauf“: Beschwerdekurven mit Lücken; darunter Schmerzmitteltage, Therapie, Schlaf, Schritte – ohne Kausalität. */
export function VerlaufTab({ data, now }: { data: AppData; now: Date }) {
  const [days, setDays] = useState(90);
  const to = dayKey(now);
  const from = dayKey(addDays(parseDayKey(to), -(days - 1)));
  const s = useMemo(() => buildClinicalSummary(data, { now, from, to }), [data, now, from, to]);
  const o = useMemo(() => overlays(data, from, to), [data, from, to]);
  const range = dayRange(from, to);
  return (
    <Panel
      title="Verlauf"
      id="ak-verlauf"
      actions={
        <div className="ak-seg small" role="group" aria-label="Zeitraum">
          {[30, 90, 180].map((d) => (
            <button key={d} type="button" aria-pressed={days === d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>
              {d} Tage
            </button>
          ))}
        </div>
      }
    >
      <p className="ak-hint">
        {from.split('-').reverse().join('.')} – {to.split('-').reverse().join('.')}. Werte laut Tagebuch (Patientenangabe). Darunter stehen weitere Angaben nebeneinander – die App berechnet keinen Zusammenhang.
      </p>
      {s.complaints.slice(0, 5).map((c) => (
        <div key={c.key} className="ak-verlauf-row">
          <h3>
            {c.featureText} {c.regionText} <small>· {c.days} Tage · {c.avgText} · höchstens {c.maxText}</small>
          </h3>
          <Curve points={c.series} max={c.scale === 'score' ? 10 : 3} label={`${c.featureText} ${c.regionText}`} />
        </div>
      ))}
      {!s.complaints.length && <p className="ak-empty">keine Beschwerden im Zeitraum eingetragen</p>}
      <div className="ak-overlays">
        <TickRow days={range} dates={o.medDays} label="Medikament laut Tagebuch" />
        <TickRow days={range} dates={o.therapyDays} label="Therapie-Termine" />
        <BarRow points={o.sleep} label="Schlaf" unit="h" />
        <BarRow points={o.steps} label="Schritte" unit="" />
      </div>
    </Panel>
  );
}

/** Reiter „Befunde & Labor“: Laborwerte mit Referenz des Labors (D-012), Bildgebung/Briefe als Verweis, Vitalwerte mit Gerät. */
export function BefundeTab({ s, onRegion }: { s: ClinicalSummary; onRegion: (r: string) => void }) {
  const dates = [...new Set(s.findings.labs.flatMap((l) => l.values.map((v) => v.date)))].sort().reverse().slice(0, 4);
  const mark = (p: string) => (p.startsWith('über') ? '▲' : p.startsWith('unter') ? '▼' : p.startsWith('im') ? '●' : '○');
  return (
    <div className="ak-tab-grid">
      <Panel title="Laborwerte" id="ak-labs">
        {s.findings.labs.length ? (
          <div className="ak-table-wrap">
            <table className="ak-table" aria-label="Laborwerte">
              <thead>
                <tr>
                  <th>Wert</th>
                  <th>Referenz des Labors</th>
                  {dates.map((d) => (
                    <th key={d}>{d.split('-').reverse().join('.')}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.findings.labs.map((l) => (
                  <tr key={l.name} className={l.outside ? 'out' : ''}>
                    <th>{l.name}</th>
                    <td>{l.rangeText}</td>
                    {dates.map((d) => {
                      const v = l.values.find((x) => x.date === d);
                      return (
                        <td key={d} className={v && /über|unter/.test(v.position) ? 'out' : ''}>
                          {v ? (
                            <>
                              {v.text} <span className="ak-pos"><span aria-hidden="true">{mark(v.position)}</span> {v.position}</span>
                            </>
                          ) : (
                            '–'
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p><NotRecorded what="keine Laborwerte" /></p>
        )}
        <p className="ak-hint">Lage immer zum Referenzbereich des jeweiligen Labors; die App hinterlegt keine eigenen Grenzwerte. Herkunft: Dokument (Laborbefund).</p>
      </Panel>
      <Panel title="Bildgebung und Arztbriefe (Verweise)" id="ak-imaging">
        <ItemList items={s.findings.documents.filter((d) => d.detail && !/^Laborbefund/.test(d.title))} empty="keine Dokumente erfasst" onRegion={onRegion} />
      </Panel>
      <Panel title="Vitalwerte" id="ak-vitals">
        <Facts rows={s.findings.vitals} label="Vitalwerte" />
        <p className="ak-hint">Gerätewerte tragen den Gerätenamen; „nicht medizinisch validiert“ steht dabei, wenn das Gerät kein validiertes Messgerät ist.</p>
      </Panel>
    </div>
  );
}

/** Reiter „Therapien“: wann, wie oft, Wirkung laut Patient. */
export function TherapienTab({ s, onRegion }: { s: ClinicalSummary; onRegion: (r: string) => void }) {
  if (!s.therapies.length)
    return (
      <Panel title="Therapien" id="ak-ther">
        <p><NotRecorded what="keine Therapien" /></p>
      </Panel>
    );
  return (
    <div className="ak-tab-grid">
      {s.therapies.map((t) => (
        <Panel key={t.item.id} title={t.item.title} id={`ak-ther-${t.item.id.replace(/\W/g, '')}`}>
          <ItemList items={[t.item]} onRegion={onRegion} />
          <p>
            Wirkung laut Patient: {t.effects.better}× besser · {t.effects.same}× unverändert · {t.effects.worse}× schlechter{t.effects.unclear ? ` · ${t.effects.unclear}× unklar` : ''}
            {t.effects.none ? ` · ${t.effects.none}× ohne Angabe` : ''}
          </p>
          {t.sessions.length ? (
            <table className="ak-table" aria-label={`Termine ${t.item.title}`}>
              <thead>
                <tr>
                  <th>Datum</th>
                  <th>Wirkung laut Patient</th>
                  <th>Notiz</th>
                </tr>
              </thead>
              <tbody>
                {t.sessions.map((x) => (
                  <tr key={x.date}>
                    <td>{x.dateText}</td>
                    <td>{x.effectText}</td>
                    <td>{x.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="ak-empty">keine einzelnen Termine erfasst</p>
          )}
        </Panel>
      ))}
    </div>
  );
}

/** Reiter „Dokumente“: nur Verweise (Titel, Datum, Einrichtung, „liegt bei …“), verknüpft mit Körperstelle und Ereignissen. */
export function DokumenteTab({ s, onRegion }: { s: ClinicalSummary; onRegion: (r: string) => void }) {
  const docs = s.items.filter((i) => i.kind === 'document');
  return (
    <Panel title="Dokumente" id="ak-docs">
      {docs.length ? (
        <div className="ak-table-wrap">
          <table className="ak-table" aria-label="Dokumente">
            <thead>
              <tr>
                <th>Datum</th>
                <th>Titel</th>
                <th>Körperstelle</th>
                <th>Einrichtung · liegt bei</th>
                <th>verknüpft mit</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => {
                const docId = d.id.replace(/^document:/, '');
                const linked = s.items.filter((i) => i.kind !== 'document' && i.docs.some((x) => x.id === docId));
                return (
                  <tr key={d.id}>
                    <td>{d.whenText}</td>
                    <td>
                      <b>{d.title}</b>
                    </td>
                    <td>
                      {d.regions.length ? (
                        <button type="button" className="ak-region-link" onClick={() => onRegion(d.regions[0])}>
                          {d.regionText}
                        </button>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td>{d.detail}</td>
                    <td>{linked.map((i) => `${kindLabel(i.kind)}: ${i.title}`).join('; ') || '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p><NotRecorded what="keine Dokumente" /></p>
      )}
      <p className="ak-hint">Die App speichert hier nur Verweise; Inhalte der Dokumente werden nicht kopiert (D-013). Öffnen von Dateien folgt mit K1c.</p>
    </Panel>
  );
}
