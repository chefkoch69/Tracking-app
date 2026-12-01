import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Route } from '../../../app/router';
import { changesSince, lastVisitDate } from '../../../core/clinical/changes';
import type { SearchHit } from '../../../core/clinical/search';
import { memoryAccessLog, type AccessAction } from '../../../core/clinical/security';
import { filterBySpecialty, SPECIALTIES, type SpecialtyConfig } from '../../../core/clinical/specialty';
import { buildClinicalSummary } from '../../../core/clinical/summary';
import { timelineFromItems } from '../../../core/clinical/timeline';
import { addDays, dayKey, parseDayKey } from '../../../core/model/dates';
import { DEMO_PATIENTS, demoPatient, type DemoPatientId } from '../../../core/model/demoPatients';
import { BodyPanel } from './BodyPanel';
import { ChangesPanel, OverviewColumn, SpecialtyPanel } from './Columns';
import { MiniHeader, PatientHeader } from './Header';
import { ReportTab } from './Report';
import { SearchDialog } from './SearchDialog';
import { TimelinePanel } from './TimelinePanel';
import { AnamneseTab, BefundeTab, DokumenteTab, TherapienTab, VerlaufTab } from './Tabs';
import { useIdleLock } from './useIdleLock';
import '../../../styles/20-akte.css';

/**
 * Arztansicht („Ärzteportal“) – nur lesen, nur synthetische Demo-Patienten (D-019).
 * 30 Sekunden: Kopf mit CAVE. 2 Minuten: Körper und Vorgeschichte. 5 Minuten: „Seit letztem Termin“.
 * Alle Daten leben nur im Arbeitsspeicher dieser Komponente (D-024).
 */

type Mode = 'ueberblick' | 'seit' | 'fach';
type Tab = 'anamnese' | 'verlauf' | 'befunde' | 'therapien' | 'dokumente' | 'bericht';

const MODES: { id: Mode; label: string; key: string; code: string }[] = [
  { id: 'ueberblick', label: 'Überblick', key: 'Alt+1', code: 'Digit1' },
  { id: 'seit', label: 'Seit letztem Termin', key: 'Alt+2', code: 'Digit2' },
  { id: 'fach', label: 'Fachansicht', key: 'Alt+3', code: 'Digit3' },
];
const TABS: { id: Tab; label: string; key: string; code: string }[] = [
  { id: 'anamnese', label: 'Anamnese', key: 'Alt+A', code: 'KeyA' },
  { id: 'verlauf', label: 'Verlauf', key: 'Alt+V', code: 'KeyV' },
  { id: 'befunde', label: 'Befunde & Labor', key: 'Alt+B', code: 'KeyB' },
  { id: 'therapien', label: 'Therapien', key: 'Alt+T', code: 'KeyT' },
  { id: 'dokumente', label: 'Dokumente', key: 'Alt+D', code: 'KeyD' },
  { id: 'bericht', label: 'Bericht', key: 'Alt+R', code: 'KeyR' },
];
const asMode = (m?: string): Mode => (m === 'seit' || m === 'fach' ? m : 'ueberblick');
const asTab = (t?: string): Tab => (TABS.some((x) => x.id === t) ? (t as Tab) : 'anamnese');

export default function AkteRoute({ route }: { route: Extract<Route, { name: 'akte' }> }) {
  const [now] = useState(() => new Date());
  const [pid, setPid] = useState<DemoPatientId>('markus');
  const [mode, setMode] = useState<Mode>(asMode(route.mode));
  const [tab, setTab] = useState<Tab>(asTab(route.tab));
  const [region, setRegion] = useState<string | undefined>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [theme, setTheme] = useState<'hell' | 'dunkel'>('hell');
  const [specialty, setSpecialty] = useState<SpecialtyConfig>(SPECIALTIES[0]);
  const log = useRef(memoryAccessLog());
  const [, setLogTick] = useState(0);
  const focusItem = useRef<string | null>(null);
  const headRef = useRef<HTMLElement>(null);
  const [mini, setMini] = useState(false);

  const data = useMemo(() => demoPatient(pid, now), [pid, now]);
  const s = useMemo(() => buildClinicalSummary(data, { now }), [data, now]);
  const timeline = useMemo(() => timelineFromItems(s.items), [s]);
  const lastVisit = useMemo(() => lastVisitDate(data, now), [data, now]);
  const [since, setSince] = useState<string>(() => lastVisitDate(demoPatient('markus', now), now) ?? dayKey(addDays(parseDayKey(dayKey(now)), -30)));
  const changes = useMemo(() => changesSince(data, since, now), [data, since, now]);

  const record = useCallback(
    (action: AccessAction, detail?: string) => {
      log.current.record({ at: new Date().toISOString(), action, patientRef: `demo:${pid}`, actor: 'demo', detail });
      setLogTick((n) => n + 1);
    },
    [pid],
  );
  const { locked, lock, unlock } = useIdleLock(() => record('lock', 'Inaktivität oder Sperren'));

  // Öffnen und Schließen protokollieren; eigener heller Bereich ohne Tagebuch-Rahmen
  useEffect(() => {
    record('open', pid);
  }, [pid, record]);
  useEffect(() => {
    document.body.classList.add('akte-open');
    const prevTitle = document.title;
    document.title = 'Arztansicht (Demo)';
    return () => {
      document.body.classList.remove('akte-open');
      document.title = prevTitle;
    };
  }, []);

  // Neue Adresse von außen (Link, Zurück) → Reiter und Modus übernehmen
  useEffect(() => {
    setTab(asTab(route.tab));
    setMode(asMode(route.mode));
  }, [route.tab, route.mode]);

  // Adresse mitführen, ohne Seitenwechsel (kein Sprung nach oben)
  useEffect(() => {
    const hash = `#/arzt/akte/${tab}${mode !== 'ueberblick' ? `?m=${mode}` : ''}`;
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
  }, [tab, mode]);

  useEffect(() => {
    if (!focusItem.current) return;
    const el = document.querySelector(`[data-item="${CSS.escape(focusItem.current)}"]`);
    focusItem.current = null;
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.classList.add('ak-flash');
      window.setTimeout(() => el.classList.remove('ak-flash'), 1600);
    }
  });

  // Kopf aus dem Bild gescrollt → schmale feste Leiste mit Name, Geburtsdatum und CAVE
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setMini(!e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  });

  const chooseMode = useCallback((m: Mode) => {
    setMode(m);
    window.scrollTo({ top: 0 });
  }, []);

  const print = useCallback(() => {
    setTab('bericht');
    record('print');
    window.setTimeout(() => window.print(), 60);
  }, [record]);

  // Drucken über das Browsermenü: immer die Kurzfassung mit Kopfzeile („vertraulich“, Demo), nie der Bildschirm
  useEffect(() => {
    const before = () => {
      flushSync(() => setTab('bericht'));
      record('print', 'Browsermenü');
    };
    window.addEventListener('beforeprint', before);
    return () => window.removeEventListener('beforeprint', before);
  }, [record]);

  // Stelle wählen: Detail erscheint als feste Seitenleiste rechts – kein Springen auf der Seite
  const pickRegion = useCallback((r: string | undefined) => setRegion(r), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (locked) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        print();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const m = MODES.find((x) => x.code === e.code);
        const t = TABS.find((x) => x.code === e.code);
        if (m || t) {
          e.preventDefault();
          if (m) chooseMode(m.id);
          if (t) {
            setTab(t.id);
            window.setTimeout(() => document.getElementById(`ak-tab-${t.id}`)?.focus(), 0);
          }
        }
      }
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else setRegion(undefined);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [locked, print, searchOpen, chooseMode]);

  const switchPatient = (id: DemoPatientId) => {
    setPid(id);
    setRegion(undefined);
    setSince(lastVisitDate(demoPatient(id, now), now) ?? dayKey(addDays(parseDayKey(dayKey(now)), -30)));
    record('switch-patient', id);
  };

  const onHit = (h: SearchHit) => {
    setSearchOpen(false);
    record('search');
    if (h.target.region && (h.kind === 'Körperstelle' || !h.target.itemId)) {
      pickRegion(h.target.region);
      return;
    }
    setTab(h.target.tab);
    focusItem.current = h.target.itemId ?? null;
    if (!h.target.itemId) window.setTimeout(() => document.getElementById('ak-tabpanel')?.scrollIntoView({ block: 'start' }), 0);
  };

  const specialtyItems = useMemo(() => filterBySpecialty(timeline, specialty), [timeline, specialty]);
  const highlight = mode === 'seit' ? changes.newComplaints.map((c) => c.region) : mode === 'fach' ? [...new Set(specialtyItems.flatMap((i) => i.regions))] : undefined;

  return (
    <div className={`akte theme-${theme}`} data-akte-theme={theme}>
      <div className="ak-band" role="note">
        <b>Demo – erfundene Daten.</b> Keine echten Patientinnen und Patienten. Nur lesen.
      </div>
      {locked ? (
        <div className="ak-locked" role="dialog" aria-modal="true" aria-label="Akte gesperrt">
          <h1>Akte gesperrt</h1>
          <p>Nach 5 Minuten ohne Eingabe wird die Akte gesperrt, damit niemand an einem geteilten Rechner mitliest.</p>
          <p className="ak-hint">Mit der sicheren Freigabe (HT-24) wird hier der Zugangscode abgefragt. In der Demo genügt der Knopf.</p>
          <button
            type="button"
            className="ak-btn primary"
            onClick={() => {
              unlock();
              record('unlock');
            }}
          >
            Entsperren
          </button>{' '}
          <a className="ak-btn" href="#/arzt">
            Akte schließen
          </a>
        </div>
      ) : (
        <>
          <MiniHeader s={s} visible={mini} />
          <header className="ak-head" ref={headRef}>
            <div className="ak-toolbar">
              <span className="ak-title">Arztansicht</span>
              <label className="ak-field">
                Demo-Patient{' '}
                <select value={pid} onChange={(e) => switchPatient(e.target.value as DemoPatientId)} aria-label="Demo-Patient">
                  {DEMO_PATIENTS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} – {p.hint}
                    </option>
                  ))}
                </select>
              </label>
              <span className="ak-spacer" />
              <button type="button" className="ak-btn small" onClick={() => setSearchOpen(true)} aria-keyshortcuts="Control+K">
                Suche <kbd>Strg+K</kbd>
              </button>
              <button type="button" className="ak-btn small" onClick={() => setTheme(theme === 'hell' ? 'dunkel' : 'hell')}>
                {theme === 'hell' ? 'Dunkel' : 'Hell'}
              </button>
              <button type="button" className="ak-btn small" onClick={lock}>
                Sperren
              </button>
              <a className="ak-btn small" href="#/arzt" onClick={() => record('close')}>
                Schließen
              </a>
            </div>
            <PatientHeader s={s} />
            <div className="ak-modes" role="tablist" aria-label="Modus">
              {MODES.map((m) => (
                <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => chooseMode(m.id)} aria-keyshortcuts={m.key}>
                  {m.label} <kbd>{m.key}</kbd>
                </button>
              ))}
            </div>
          </header>

          <div className={`ak-grid mode-${mode}`}>
            <div className="ak-col ak-left">
              {mode === 'ueberblick' && <OverviewColumn s={s} onRegion={pickRegion} />}
              {mode === 'seit' && <ChangesPanel ch={changes} since={since} onSince={setSince} lastVisit={lastVisit} onRegion={pickRegion} />}
              {mode === 'fach' && <SpecialtyPanel s={s} config={specialty} onConfig={setSpecialty} onRegion={pickRegion} />}
            </div>
            <div className="ak-col ak-mid">
              <BodyPanel key={pid} s={s} region={region} onRegion={pickRegion} highlight={highlight} />
            </div>
            <div className="ak-col ak-right">
              <TimelinePanel
                key={`${pid}|${mode}|${mode === 'seit' ? since : ''}`}
                s={s}
                data={data}
                timeline={mode === 'fach' ? specialtyItems : timeline}
                from={mode === 'seit' ? since : undefined}
                title={mode === 'seit' ? `Zeitachse seit ${since.split('-').reverse().join('.')}` : mode === 'fach' ? `Zeitachse: ${specialty.label}` : 'Zeitachse'}
                onRegion={pickRegion}
              />
            </div>
          </div>

          <nav className="ak-tabs" role="tablist" aria-label="Reiter">
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`ak-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                aria-controls="ak-tabpanel"
                className={tab === t.id ? 'on' : ''}
                onClick={() => {
                  setTab(t.id);
                  record('view', t.id);
                }}
                aria-keyshortcuts={t.key}
              >
                {t.label} <kbd>{t.key}</kbd>
              </button>
            ))}
          </nav>
          <div className="ak-tabpanel" id="ak-tabpanel" role="tabpanel" aria-labelledby={`ak-tab-${tab}`}>
            {tab === 'anamnese' && <AnamneseTab s={s} onRegion={pickRegion} />}
            {tab === 'verlauf' && <VerlaufTab data={data} now={now} />}
            {tab === 'befunde' && <BefundeTab s={s} onRegion={pickRegion} />}
            {tab === 'therapien' && <TherapienTab s={s} onRegion={pickRegion} />}
            {tab === 'dokumente' && <DokumenteTab s={s} onRegion={pickRegion} />}
            {tab === 'bericht' && <ReportTab s={s} demo onPrint={print} onCopy={() => record('copy-text')} log={log.current.list()} />}
          </div>
          <footer className="ak-foot">
            Tastatur: <kbd>Alt+1</kbd>–<kbd>Alt+3</kbd> Modus · <kbd>Alt+A/V/B/T/D/R</kbd> Reiter · <kbd>Strg+K</kbd> Suche · <kbd>Esc</kbd> schließen. Herkunft steht an jeder Angabe; „nicht erfasst“ heißt: keine Angabe. Die App stellt keine Diagnose und bewertet nichts.
          </footer>
        </>
      )}
      {searchOpen && !locked && <SearchDialog s={s} onPick={onHit} onClose={() => setSearchOpen(false)} />}
    </div>
  );
}

