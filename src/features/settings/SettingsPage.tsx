import { useEffect, useRef, useState } from 'react';
import { Doodle } from '../../components/Doodle';
import { SyncInfo, useSyncStatus } from '../../platform/cloudSync';
import { HealthSettings } from './HealthPanel';
import { RemindersPanel } from './RemindersPanel';
import { ZeppImport } from './ZeppImport';
import { SessionsCard } from './SessionsCard';
import { WeatherCard } from './WeatherCard';
import { dayKey, diaryDay, parseDayKey } from '../../core/model/dates';
import { questionList } from '../../core/diary/feedback';
import { saveFile } from '../../platform/save';
import { DATA_KEY, listUnreadable, loadRestorePoint, readRaw, removeUnreadable, saveRestorePoint, UNREADABLE_PREFIX, type RestorePoint } from '../../platform/localStore';
import { askConfirm } from '../../components/confirm';
import { APP_VERSION, IS_WORKER } from '../../app/env';
import { hardReload, serverHasNewer } from '../../platform/autoUpdate';
import { emptyData, exportJson, normalize } from '../../core/model/storage';
import { useStore } from '../../state/store';
import { DOCTOR_PATH, navigate } from '../../app/router';
import { useKeepInView } from '../../app/keepInView';
import { labReports, labSeries } from '../../core/labs/labs';
import { mainTracker } from '../../core/diary/mainTracker';
import { DataTable } from '../history/DataTable';
import { DocumentsCard } from './DocumentsCard';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Was „Alle Daten löschen“ wirklich löscht – alles, nicht nur Tracker und Einträge. */
const ERASE_TEXT = 'Löscht alles: Einträge, Befunde, Vorgeschichte und Dokumente, Name und Geburtsdatum, Termin und Fragen, Armband-Daten und Ausprobieren.';

/**
 * N1/D-028 – „Mehr“, der dritte Reiter: zuerst die Gesundheitsdaten (Arzttermin, Befunde,
 * Wirkungen, Ausprobieren, Armband & Schlaf), darunter die Einstellungen (Felder anpassen,
 * Erinnerungen, Daten & Sicherung, Lizenzen). Alles mit Erklärungen liegt eine Ebene tiefer.
 */
export function SettingsPage({ sub }: { sub?: string }) {
  const { data, dispatch } = useStore();
  const sync = useSyncStatus();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const online = sync.status !== 'local';

  const [restore, setRestore] = useState<RestorePoint | null>(null);
  const [table, setTable] = useState(false);
  const tableBtn = useRef<HTMLButtonElement>(null);
  const keep = useKeepInView();
  useEffect(() => {
    if (sub === 'data') setRestore(loadRestorePoint());
  }, [sub]);

  const onImport = async (file: File) => {
    try {
      const imported = normalize(JSON.parse(await file.text()));
      if (!(await askConfirm(`${imported.trackers.length} Tracker und ${plural(imported.entries.length, 'Eintrag', 'Einträge')} aus der Datei übernehmen? Deine jetzigen Daten werden dabei ersetzt. Der jetzige Stand wird vorher auf diesem Gerät aufgehoben – du findest ihn danach hier unter „Stand vor dem Einlesen“.`, { okLabel: 'Übernehmen' }))) return;
      // Schutz vor Datenverlust (V-46): ein Download kann still scheitern (z. B. in der Home-Bildschirm-App),
      // darum zuerst einen prüfbaren Wiederherstellungspunkt auf dem Gerät schreiben.
      const kept = saveRestorePoint('import', data);
      if (!kept && !(await askConfirm('Der jetzige Stand ließ sich auf diesem Gerät nicht aufheben (Speicher voll?). Sichere ihn zuerst mit „Als Datei sichern“ und prüfe, ob die Datei angekommen ist. Trotzdem jetzt ersetzen?', { okLabel: 'Trotzdem ersetzen' }))) {
        setMsg('Nichts geändert. Deine jetzigen Daten sind unverändert.');
        return;
      }
      dispatch({ type: 'data/replace', data: imported });
      setRestore(kept ? loadRestorePoint() : null);
      setMsg(kept ? 'Sicherung übernommen. Der vorherige Stand liegt unten unter „Stand vor dem Einlesen“.' : 'Sicherung übernommen.');
    } catch (e) {
      setMsg(`Die Datei ließ sich nicht lesen: ${(e as Error).message}`);
    }
  };

  const onEraseAll = async () => {
    if (!(await askConfirm(`Wirklich alles löschen? ${ERASE_TEXT} Vorher wird der jetzige Stand automatisch als Datei gesichert.`, { okLabel: 'Sichern und alles löschen' }))) return;
    // Schutz vor Datenverlust (wie beim Einlesen, R2-15): jetzigen Stand zuerst als Datei sichern
    await saveFile(`mein-befinden-vor-dem-loeschen-${new Date().toISOString().slice(0, 10)}.json`, exportJson(data), 'application/json');
    dispatch({ type: 'data/replace', data: emptyData() });
    setMsg('Alles gelöscht. Der vorherige Stand liegt als Datei „mein-befinden-vor-dem-loeschen-…“ bei deinen Downloads.');
  };

  if (sub === 'health')
    return (
      <div className="page">
        <WeatherCard />
        <ZeppImport />
        <HealthSettings />
      </div>
    );

  if (sub === 'reminders')
    return (
      <div className="page">
        <RemindersPanel />
      </div>
    );

  if (sub === 'lizenzen')
    return (
      <div className="page">
        <LicensesCard />
      </div>
    );

  if (sub === 'tracker')
    return (
      <div className="page">
      <section className="card">
        <div className="section-head">
          <h2>Deine Tracker</h2>
          <button className="btn small" onClick={() => navigate('/new')}>＋ Neuen bauen</button>
        </div>
        {data.trackers.length ? (
          <ul className="tracker-list">
            {data.trackers.map((t) => (
              <li key={t.id}>
                <button className="linkish tl-name" onClick={() => navigate(`/t/${t.id}`)}>
                  <span aria-hidden>{t.icon}</span> {t.name}
                  {t.archived && <small className="muted"> · archiviert</small>}
                </button>
                <button className="btn ghost small" onClick={() => navigate(`/t/${t.id}/edit`)}>Felder ändern</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Noch keine Tracker.</p>
        )}
        <p className="muted small">Im Baukasten kannst du Felder hinzufügen, umbenennen, verschieben oder ausblenden – deine Einträge bleiben dabei erhalten.</p>
      </section>
      </div>
    );

  if (sub === 'data')
    return (
      <div className="page">
      <LocalStorageNotes />
      <section className="card">
        <h2>Wo deine Daten liegen</h2>
        <SyncInfo />
        {IS_WORKER ? (
          <>
            <DbStatus />
            <SessionsCard />
            <p className="muted">
              Deine Einträge liegen in einer eigenen Datenbank in deinem kostenlosen Cloudflare-Konto (Rechenzentrum in Westeuropa) –
              nur mit deinem Passwort erreichbar und auf all deinen Geräten gleich. Bei jeder Änderung wird die vorige Fassung
              aufgehoben, und Cloudflare kann die ganze Datenbank bis zu 30 Tage zurück wiederherstellen. Eine Kopie bleibt auf diesem
              Gerät, damit die App auch ohne Netz startet.
            </p>
          </>
        ) : (
          <p className="muted">
            Deine Einträge liegen nur hier auf diesem Gerät – nichts geht an einen Server. Sichere sie ab und zu als Datei
            (unten bei „Sichern &amp; übertragen“), z. B. in iCloud Drive. Löschst du die App vom Home-Bildschirm, sind die Daten weg.
          </p>
        )}
      </section>
      <section className="card">
        <h2>Sichern & übertragen</h2>
        <p className="muted">
          {data.trackers.length} Tracker, {data.entries.length} Einträge. Eine Sicherung als Datei kannst du später hier wieder einlesen.
        </p>
        <div className="actions start">
          <button className="btn" onClick={() => void saveFile(`tracker-sicherung-${new Date().toISOString().slice(0, 10)}.json`, exportJson(data), 'application/json')}>
            Als Datei sichern
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Sicherung einlesen</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </div>
        {msg && <p className="info">{msg}</p>}
      </section>
      {/* D-028 Durchsicht: Dateien der ausgeblendeten Vorgeschichte bleiben hier zu öffnen, Papierkorb 30 Tage */}
      <DocumentsCard />
      {restore && <RestorePointCard point={restore} />}
      {/* D-028: Tabelle & Export gehören zu „Daten & Sicherung“, nicht in den Verlauf */}
      <section className="card all-entries">
        <h2>Alle Einträge</h2>
        <p className="muted">Als Tabelle ansehen, durchsuchen und als Tabelle (CSV) exportieren – auch Körperkarte und Tageswerte.</p>
        <div className="actions start">
          <button
            ref={tableBtn}
            className="btn"
            aria-expanded={table}
            onClick={(e) => {
              keep(e.currentTarget);
              setTable((v) => !v);
            }}
          >
            {table ? 'Tabelle ausblenden' : 'Alle Einträge als Tabelle & Export'}
          </button>
        </div>
      </section>
      {table && <DataTable />}
      {/* AUSKLAPPEN-11: auch am Ende der langen Tabelle ausblenden – danach steht man wieder beim Knopf oben */}
      {table && (
        <div className="dt-hide-end">
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              keep(tableBtn.current);
              setTable(false);
            }}
          >
            Tabelle ausblenden ↑
          </button>
        </div>
      )}
      {/* D-028: Name und Geburtsdatum stehen nicht mehr im Blatt für den Arzt. Alte Angaben bleiben lesbar und änderbar. */}
      {(data.profile?.name || data.profile?.birthdate) && (
      <section className="card profile-card">
        <h2>Name und Geburtsdatum</h2>
        <p className="muted">Steht nicht mehr im Blatt für den Arzt. Bleibt gespeichert, bis du es hier leerst.</p>
        <div className="cfg-grid">
          <label className="cfg-row">
            <span>Name</span>
            <input value={data.profile?.name ?? ''} autoComplete="name" onChange={(e) => dispatch({ type: 'profile/update', patch: { name: e.target.value } })} />
          </label>
          <label className="cfg-row">
            <span>Geburtsdatum</span>
            <input type="date" value={data.profile?.birthdate ?? ''} onChange={(e) => dispatch({ type: 'profile/update', patch: { birthdate: e.target.value } })} />
          </label>
        </div>
      </section>
      )}
      <section className="card danger-zone">
        <h2>Alles löschen</h2>
        <p className="muted small">{ERASE_TEXT} Vorher sichert die App den jetzigen Stand als Datei.</p>
        <button className="btn danger" onClick={() => void onEraseAll()}>
          Alle Daten löschen
        </button>
      </section>
      </div>
    );

  const main = mainTracker(data.trackers);
  const lastHealth = Object.values(data.health ?? {})
    .filter((h) => h.source === 'health')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const healthStatus = lastHealth
    ? `Verbunden · zuletzt ${lastHealth.date === dayKey(new Date()) ? 'heute' : parseDayKey(lastHealth.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}`
    : 'Noch nicht verbunden';

  const labs = data.labs ?? [];
  // dieselben Zahlen wie oben auf der Seite „Befunde“: Befunde (Datum + Labor) und verschiedene Werte
  const labCount = labs.length ? `${plural(labReports(labs).length, 'Befund', 'Befunde')} · ${plural(labSeries(labs).length, 'Wert', 'Werte')}` : '';
  const tries = (data.experiments ?? []).filter((x) => x.status === 'running').length;
  // D-028: Arzttermin als erste Zeile – Termin, bei wem, offene Fragen
  const appt = data.profile?.appointment && data.profile.appointment >= diaryDay(new Date()) ? data.profile.appointment : undefined;
  const asked = new Set(data.profile?.questionsDone ?? []);
  const openQ = questionList(data.profile?.questions).filter((q) => !asked.has(q)).length;
  // MEHR-7: das Wichtigste zuerst (offene Fragen), damit es bei schmalem Bildschirm nicht abgeschnitten wird
  const apptText = [
    openQ ? `${plural(openQ, 'Frage', 'Fragen')} offen` : '',
    appt ? parseDayKey(appt).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) : openQ ? '' : 'Termin eintragen, Fragen sammeln',
    appt && data.profile?.appointmentWith?.trim(),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="page more-page">
      <header className="page-head">
        <h1>Mehr</h1>
      </header>

      <SettingsGroup title="Gesundheitsdaten">
        <Row icon="🩺" title="Arzttermin" text={apptText} href={DOCTOR_PATH} />
        <Row icon="flask" title="Befunde" text={labCount || 'Laborbefunde eintragen oder einlesen'} href="/befunde" />
        <Row icon="chart" title="Wirkungen" text="Was mit deinem Befinden zusammen auftritt" href="/wirkungen" />
        <Row icon="sprout" title="Ausprobieren" text={tries ? `${tries} laufend` : 'Etwas gezielt testen, z. B. weniger Kaffee'} href="/try" />
        <Row icon="❤️" title="Armband & Schlaf" text={healthStatus} href="/settings/health" />
      </SettingsGroup>

      <SettingsGroup title="Einstellungen">
        {main && <Row icon="✏️" title="Felder anpassen" text={`Was „${main.name}“ abfragt`} href={`/t/${main.id}/edit`} />}
        <Row icon="🔔" title="Erinnerungen" text="Wenn du länger nichts eingetragen hast" href="/settings/reminders" />
        <Row icon="☁️" title="Daten & Sicherung" text={`${data.entries.length} ${data.entries.length === 1 ? 'Eintrag' : 'Einträge'} · ${online ? 'online gespeichert' : 'auf diesem Gerät'}`} href="/settings/data" />
        <Row icon="body" title="Lizenzen" text="Herkunft der 3D-Modelle" href="/settings/lizenzen" />
        {IS_WORKER && <Row icon="↩︎" title="Abmelden" text="Auf diesem Gerät abmelden" link="/logout" />}
      </SettingsGroup>

      <VersionCard />
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fileDay = () => new Date().toISOString().slice(0, 10);

/** „Stand vor dem Einlesen“: der Wiederherstellungspunkt dieses Geräts, als Datei abrufbar (V-46). */
function RestorePointCard({ point }: { point: RestorePoint }) {
  return (
    <section className="card restore-point">
      <h2>Stand vor dem Einlesen</h2>
      <p className="muted small">
        Vom {when(point.savedAt)}: {point.data.trackers.length} Tracker, {plural(point.data.entries.length, 'Eintrag', 'Einträge')}. Liegt nur auf diesem Gerät; es gibt immer nur den letzten.
      </p>
      <button className="btn" onClick={() => void saveFile(`mein-befinden-vor-dem-einlesen-${point.savedAt.slice(0, 10)}.json`, exportJson(point.data), 'application/json')}>
        Als Datei sichern
      </button>
    </section>
  );
}

/** Probleme mit dem Speicher dieses Geräts – sichtbar statt still (V-01). */
function LocalStorageNotes() {
  const { storage } = useStore();
  const [kept, setKept] = useState(listUnreadable);
  const stuck = storage.loadProblem?.keptAs === null;
  if (!storage.saveFailed && !stuck && !kept.length) return null;
  const saveRaw = (key: string) => {
    const raw = readRaw(key);
    if (raw !== null) void saveFile(`mein-befinden-unlesbar-${fileDay()}.txt`, raw, 'text/plain');
  };
  const drop = async (key: string) => {
    if (!(await askConfirm('Diesen unlesbaren Stand von diesem Gerät entfernen? Sichere ihn vorher als Datei, wenn du ihn noch brauchst.', { okLabel: 'Entfernen' }))) return;
    removeUnreadable(key);
    setKept(listUnreadable());
  };
  return (
    <section className="card storage-notes" aria-label="Speicher auf diesem Gerät">
      <h2>Speicher auf diesem Gerät</h2>
      {storage.saveFailed && !stuck && (
        <p className="warn">Speichern auf diesem Gerät ist zuletzt gescheitert (Speicher voll?). Sichere deine Daten als Datei.</p>
      )}
      {stuck && (
        <div className="storage-note">
          <p className="warn">
            Der gespeicherte Stand ließ sich nicht lesen und auch nicht beiseitelegen (Speicher voll?). Er bleibt unverändert; neue Änderungen werden auf diesem Gerät
            vorerst nicht gespeichert.
          </p>
          <button className="btn" onClick={() => saveRaw(DATA_KEY)}>Unlesbaren Stand als Datei sichern</button>
        </div>
      )}
      {kept.map((k) => (
        <div key={k.key} className="storage-note">
          <p className="muted small">
            Ein früher gespeicherter Stand ließ sich nicht lesen und wurde unverändert aufgehoben ({k.key.slice(UNREADABLE_PREFIX.length, UNREADABLE_PREFIX.length + 10).split('-').reverse().join('.')}, {Math.max(1, Math.round(k.size / 1024))} KB).
          </p>
          <div className="actions start">
            <button className="btn" onClick={() => saveRaw(k.key)}>Als Datei sichern</button>
            <button className="btn ghost" onClick={() => void drop(k.key)}>Entfernen</button>
          </div>
        </div>
      ))}
    </section>
  );
}

/**
 * D-028: Herkunft und Lizenzen der Anatomiemodelle (CC BY-SA 4.0 / CC BY 4.0) und der flachen Karte
 * (Apache-2.0). Stand früher als Link unter der 3D-Figur; die vollständige Seite bleibt erhalten.
 */
function LicensesCard() {
  return (
    <section className="card licenses-card">
      <h2>3D-Modelle und Körperkarte</h2>
      <p className="muted">
        Die 3D-Figur mit Muskeln und Knochen ist adaptiert aus „Écorché“ von Charleeh (CC BY-SA 4.0), mit Teilen aus BodyParts3D
        (© The Database Center for Life Science, CC BY 4.0) und Z-Anatomy von Gauthier Kervyn (CC BY-SA 4.0). Die Umrisse der flachen
        Karte stammen aus „body-muscles“ von Ivan Vulović (Apache License 2.0).
      </p>
      <a className="btn" href="./muscles-attribution.html" target="_blank" rel="noreferrer">
        3D-Modelle · Lizenzen
      </a>
    </section>
  );
}

/** Welche Fassung läuft hier – und gibt es eine neuere? „App neu laden“ holt sie sicher. */
function VersionCard() {
  const [state, setState] = useState<'checking' | 'current' | 'newer' | 'unknown'>('checking');
  // Smooth (GLOBAL-4): ohne Netz nicht neu laden – die App bliebe sonst als Fehlerseite stehen
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const [offline, setOffline] = useState(false);
  const [reloading, setReloading] = useState(false);
  useEffect(() => {
    const on = () => {
      setOnline(navigator.onLine !== false);
      setOffline(false);
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    void serverHasNewer().then((n) => alive && setState(n === null ? 'unknown' : n ? 'newer' : 'current'));
    return () => {
      alive = false;
    };
  }, []);
  const built = new Date(APP_VERSION.built).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <section className={`card version-card ${state}`} aria-label="App-Version">
      <div>
        <b>Version {APP_VERSION.sha}</b>
        <small className="muted">vom {built}</small>
        <small className={state === 'newer' ? 'version-newer' : 'muted'}>
          {state === 'checking' ? 'prüfe …' : state === 'current' ? '✓ neueste Fassung' : state === 'newer' ? 'Neue Fassung verfügbar' : 'Stand nicht prüfbar (offline?)'}
        </small>
      </div>
      <div className="version-actions">
        <button
          type="button"
          className={`btn ${state === 'newer' ? 'primary' : ''}`}
          disabled={!online || reloading}
          onClick={async () => {
            setReloading(true);
            setOffline((await hardReload()) === 'offline');
            setReloading(false);
          }}
        >
          {reloading ? 'Lädt …' : 'App neu laden'}
        </button>
        {(!online || offline) && (
          <small className="muted" role="status">
            Gerade ohne Verbindung – später nochmal.
          </small>
        )}
      </div>
    </section>
  );
}

/** Was in der Datenbank liegt – direkt vom Server. */
function DbStatus() {
  const [st, setSt] = useState<{ storage: string; docs?: number; lastSaved?: string; versions?: number } | null>(null);
  useEffect(() => {
    fetch('/api/status', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setSt)
      .catch(() => setSt(null));
  }, []);
  if (!st) return null;
  if (st.storage !== 'd1') return <p className="info small">Gespeichert im Cloudflare-Speicher.</p>;
  return (
    <ul className="db-status">
      <li>
        <span>Datenbank</span>
        <b>Cloudflare D1 · verbunden ✓</b>
      </li>
      <li>
        <span>Zuletzt gespeichert</span>
        <b>{st.lastSaved ? new Date(st.lastSaved).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–'}</b>
      </li>
      <li>
        <span>Gespeicherte Wochen</span>
        <b>{Math.max(0, (st.docs ?? 1) - 1)}</b>
      </li>
      <li>
        <span>Frühere Fassungen</span>
        <b>{st.versions ?? 0}</b>
      </li>
    </ul>
  );
}

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="set-group">
      <h2 className="set-group-title">{title}</h2>
      <div className="set-list">{children}</div>
    </section>
  );
}

const ROW_COLOR: Record<string, string> = { body: '#a78bfa', chart: '#2ee6d6', sprout: '#4FAF92', flask: '#F0B43C', '✏️': '#E8835F', '🔔': '#F0B43C', '❤️': '#E06A78', '🩺': '#4FAF92', '☁️': '#5E9FD8', '↩︎': '#A584D6' };

/** Laborkolben für „Befunde“ – gleiche Strichführung wie <Doodle> (die gemeinsame Skizze zu 🧪 ist ein Puzzleteil). */
const FLASK = ['M9.4 3.4c1.7-.1 3.5-.1 5.2 0', 'M10.2 3.6v5.2L5.4 18c-.6 1.2.2 2.6 1.6 2.6h10c1.4 0 2.2-1.4 1.6-2.6l-4.8-9.2V3.6', 'M7.4 14.6c2.9-.5 6.2-.5 9.2 0'];
function FlaskDoodle({ size }: { size: number }) {
  return (
    <svg className="doodle" width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" filter="url(#sketchy)">
        {FLASK.map((d, i) => (
          <path key={i} d={d} strokeWidth={1.7} />
        ))}
        {FLASK.map((d, i) => (
          <path key={`b${i}`} d={d} strokeWidth={0.8} opacity={0.35} transform="translate(0.35 -0.3)" />
        ))}
      </g>
    </svg>
  );
}

function Row({ icon, title, text, href, link }: { icon: string; title: string; text?: string; href?: string; link?: string }) {
  const inner = (
    <>
      <span className="set-icon" aria-hidden style={{ '--cat': ROW_COLOR[icon] ?? '#5E9FD8' } as React.CSSProperties}>{icon === 'flask' ? <FlaskDoodle size={24} /> : <Doodle name={icon} size={24} />}</span>
      <span className="set-text">
        <strong>{title}</strong>
        {text && <small className="muted">{text}</small>}
      </span>
      <span className="set-chev" aria-hidden>›</span>
    </>
  );
  if (link)
    return (
      <a className="set-row" href={link}>
        {inner}
      </a>
    );
  return (
    <a className="set-row" href={href ? `#${href}` : undefined}>
      {inner}
    </a>
  );
}
