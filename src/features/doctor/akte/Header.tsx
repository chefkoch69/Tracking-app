import type { ClinicalItem } from '../../../core/clinical/items';
import type { ClinicalSummary, TriState } from '../../../core/clinical/summary';
import { NotRecorded, Prov, Tri } from './ui';

/** Patientenkopf: Identität (zwei Merkmale) und CAVE – immer sichtbar, nie wegklickbar. */
export function PatientHeader({ s }: { s: ClinicalSummary }) {
  const p = s.patient;
  const cave = s.cave;
  return (
    <div className="ak-head-main">
      <div className="ak-identity" aria-label="Patient">
        <div className="ak-name">{p.name}</div>
        <div className="ak-birth">
          geb. {p.birthText}
          {p.age !== null && <span> · {p.age} Jahre</span>}
        </div>
        {!p.identityComplete && <div className="ak-flag">Identität: nur ein Merkmal erfasst</div>}
      </div>
      <section className="ak-cave" aria-label="CAVE – sicherheitsrelevant">
        <div className="ak-cave-title">CAVE</div>
        <dl>
          <div>
            <dt>Allergien</dt>
            <dd data-cave="allergien">
              <Tri
                tri={cave.allergies}
                noneText="keine bekannt"
                render={(i) => (
                  <>
                    <b>{i.title}</b> <span>{i.detail?.replace(/^(Allergie|Unverträglichkeit) · /, '')}</span> <small>{i.whenText}</small> <Prov tags={i.origin} />
                  </>
                )}
              />
            </dd>
          </div>
          <div>
            <dt>Gerinnung</dt>
            <dd data-cave="gerinnung">
              <Tri
                tri={cave.anticoagulants}
                noneText="keine Gerinnungshemmer"
                render={(i) => (
                  <>
                    <b>{i.title}</b> <small>{i.detail?.split(' · ').slice(1, 3).join(' · ')}</small> <Prov tags={i.origin} />
                  </>
                )}
              />
            </dd>
          </div>
          <div>
            <dt>Implantate</dt>
            <dd data-cave="implantate">
              <Tri
                tri={cave.implants}
                noneText="keine Implantate"
                render={(i) => (
                  <>
                    <b>{i.title}</b> <span className="ak-side">{i.regionText}</span> <small>{i.whenText}</small> <Prov tags={i.origin} />
                  </>
                )}
              />
            </dd>
          </div>
          {cave.pregnancy && (
            <div>
              <dt>Schwangerschaft</dt>
              <dd>
                {cave.pregnancy.text} <Prov tags={cave.pregnancy.origin} />
              </dd>
            </div>
          )}
          <div>
            <dt>Verfügung</dt>
            <dd className="ak-directives">
              {cave.directives.map((d) => (
                <span key={d.label}>
                  {d.label}: {d.recorded ? d.text : <NotRecorded />}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </section>
      <div className="ak-share" aria-label="Freigabe">
        <div className="ak-share-title">Freigegeben{s.share.demo ? ' (Demo)' : ''}</div>
        <div>{s.share.areas.join(', ')}</div>
        <div>Beschwerden {s.from.split('-').reverse().join('.')} – {s.to.split('-').reverse().join('.')}</div>
        <div>gültig bis {s.share.validUntil}</div>
        {s.inconsistencies.length > 0 && <div className="ak-flag">{s.inconsistencies.length} widersprüchliche Angaben</div>}
      </div>
    </div>
  );
}

const triShort = (t: TriState<ClinicalItem>, none: string, f: (i: ClinicalItem) => string) =>
  t.state === 'unrecorded' ? 'nicht erfasst' : t.state === 'none' ? none : `${t.items.map(f).join(', ')}${t.alsoNone ? ` (widersprüchlich: auch „${none}“)` : ''}`;

/** Schmale feste Leiste beim Scrollen: zwei Identitätsmerkmale und CAVE in einer Zeile. */
export function MiniHeader({ s, visible }: { s: ClinicalSummary; visible: boolean }) {
  return (
    <div className="ak-mini" hidden={!visible} aria-label="Patientenkopf (kurz)">
      <b>{s.patient.name}</b> · geb. {s.patient.birthText}
      <span className="ak-mini-cave">
        <b>CAVE</b> Allergien: {triShort(s.cave.allergies, 'keine bekannt', (i) => i.title)} · Gerinnung: {triShort(s.cave.anticoagulants, 'keine', (i) => i.title)} · Implantate:{' '}
        {triShort(s.cave.implants, 'keine', (i) => `${i.title}${i.regionText ? ` (${i.regionText})` : ''}`)}
      </span>
    </div>
  );
}
