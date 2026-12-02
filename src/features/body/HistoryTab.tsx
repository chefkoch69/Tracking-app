import { useEffect, useMemo, useRef, useState } from 'react';
import { BodyViewer } from '../../components/BodyViewer';
import { askConfirm } from '../../components/confirm';
import {
  defaultHistoryStatus,
  endBeforeStart,
  fuzzyDate,
  fuzzyParts,
  historyByRegion,
  historyStatusLabel,
  historyTimeline,
  historyTypeLabel,
  impossibleDay,
  ongoingButEnded,
  HISTORY_SOURCES,
  HISTORY_STATUS,
  HISTORY_TYPES,
  periodText,
  sourceText,
} from '../../core/body/history';
import { labReports } from '../../core/labs/labs';
import { REGIONS, regionName, viewsOf, type BodyView } from '../../core/body/regions';
import { diaryDay } from '../../core/model/dates';
import { uid } from '../../core/model/id';
import type { DocFile, FuzzyDate, HistoryEvent } from '../../core/model/types';
import { DOC_ACCEPT, DOC_KINDS, docKindLabel, docsOf, sizeText, trashLeftText, type TrashFile } from '../../core/docs/documents';
import { deleteDoc, fetchDoc, listTrash, restoreDoc, uploadDoc, UploadError } from '../../platform/files';
import { useStore } from '../../state/store';
import { Sheet } from '../../components/Sheet';

/** Eigene Farbe für frühere Ereignisse – deutlich anders als die Stärke-Farben von „Jetzt“. */
export const HISTORY_COLOR = '#a78bfa';

/**
 * K1b – Körper › Vorgeschichte: frühere Verletzungen, Operationen, Erkrankungen …
 * Oben der Körper mit Markierungen, darunter die Zeitachse (auch Ereignisse ohne Körperstelle).
 */
export function HistoryTab() {
  const { data } = useStore();
  const events = data.history ?? [];
  const [view, setView] = useState<BodyView>('front');
  const [region, setRegion] = useState<string | undefined>();
  const [editing, setEditing] = useState<HistoryEvent | 'new' | null>(null);
  const byRegion = useMemo(() => historyByRegion(events), [events]);
  const fills = Object.fromEntries(Object.keys(byRegion).map((id) => [id, { color: HISTORY_COLOR, opacity: 0.85 }]));
  const shown = region ? byRegion[region] ?? [] : events;
  const timeline = useMemo(() => historyTimeline(shown), [shown]);

  return (
    <div className="hist-tab">
      <section className="card body-card">
        <div className="body-stage">
          <BodyViewer
            view={view}
            onViewChange={setView}
            fills={fills}
            selected={region}
            onPick={(id) => {
              setRegion(region === id ? undefined : id);
              setView((v) => (viewsOf(id).includes(v) ? v : viewsOf(id)[0]));
            }}
          />
          <p className="body-selection" aria-live="polite">
            {region ? `${regionName(region)} · ${(byRegion[region] ?? []).length} ${(byRegion[region] ?? []).length === 1 ? 'Ereignis' : 'Ereignisse'}` : 'Violett = frühere Ereignisse. Stelle antippen zum Filtern.'}
          </p>
          {region && (
            <button type="button" className="btn ghost small" onClick={() => setRegion(undefined)}>
              Alle Ereignisse zeigen
            </button>
          )}
        </div>
      </section>

      <button type="button" className="btn primary big body-add" onClick={() => setEditing('new')}>
        ＋ Ereignis hinzufügen
      </button>

      <section className="card hist-timeline" aria-label="Zeitachse">
        <h2>Zeitachse</h2>
        {timeline.length === 0 ? (
          <p className="muted">
            {region
              ? 'An dieser Stelle ist noch nichts eingetragen.'
              : 'Hier erscheinen frühere Verletzungen, Operationen und Erkrankungen – z. B. „ca. 2018 Schlüsselbein gebrochen“. Ein ungefähres Jahr reicht.'}
          </p>
        ) : (
          timeline.map((y) => (
            <div key={y.year} className="hist-year">
              <h3>{y.year}</h3>
              <ul>
                {y.events.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="hist-item" onClick={() => setEditing(e)}>
                      <span className="hist-icon" aria-hidden>{HISTORY_TYPES.find((t) => t.id === e.type)?.icon}</span>
                      <span className="hist-main">
                        <b>{e.title}</b>
                        <small>
                          {periodText(e)} · {historyTypeLabel(e.type)}
                          {e.regions?.length ? ` · ${e.regions.map(regionName).join(', ')}` : ' · ohne Körperstelle'}
                          {` · ${historyStatusLabel(e.status)}`}
                        </small>
                        <span className={`hist-source ${e.verified ? 'ok' : ''}`}>{sourceText(e)}</span>
                        {e.labIds?.length ? <small className="muted">{e.labIds.length} Laborwerte verknüpft</small> : null}
                        {e.docIds?.length ? <small className="hist-doc-count">📎 {e.docIds.length} {e.docIds.length === 1 ? 'Dokument' : 'Dokumente'}</small> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
      <p className="muted small body-note">Eigene Angaben, ärztlich bestätigte Befunde und Dokumente sind an jedem Ereignis gekennzeichnet. Die App deutet nichts.</p>

      {editing && <HistoryForm event={editing === 'new' ? undefined : editing} presetRegion={editing === 'new' ? region : undefined} onClose={() => setEditing(null)} />}
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/**
 * Datum mit Genauigkeit: Jahr Pflicht, Monat und Tag optional, „ungefähr“ als Haken.
 * Einen Tag, den es im Monat nicht gibt (31. Februar), meldet sie über `onInvalid` – sonst würde still nur der Monat gespeichert.
 */
function FuzzyInput({ label, value, onChange, onInvalid, optional }: { label: string; value?: FuzzyDate; onChange: (d: FuzzyDate | undefined) => void; onInvalid: (bad: boolean) => void; optional?: boolean }) {
  const p = value ? fuzzyParts(value) : undefined;
  const [year, setYear] = useState(p ? String(p.year) : '');
  const [month, setMonth] = useState(p?.month ? String(p.month) : '');
  const [day, setDay] = useState(p?.day ? String(p.day) : '');
  const [approx, setApprox] = useState(!!value?.approx);
  const badDay = impossibleDay(Number(year), Number(month) || undefined, day);
  useEffect(() => {
    onInvalid(badDay);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [badDay]);
  const emit = (y: string, m: string, d: string, a: boolean) => onChange(fuzzyDate(Number(y), Number(m) || undefined, Number(d) || undefined, a) ?? undefined);
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <fieldset className="hist-date">
      <legend>
        {label} {optional && <small className="muted">(optional)</small>}
      </legend>
      <div className="hist-date-row">
        <label>
          <span>Jahr</span>
          <input id={`${id}-jahr`} inputMode="numeric" maxLength={4} placeholder="2018" value={year} onChange={(e) => { setYear(e.target.value); emit(e.target.value, month, day, approx); }} />
        </label>
        <label>
          <span>Monat</span>
          <select value={month} onChange={(e) => { setMonth(e.target.value); emit(year, e.target.value, e.target.value ? day : '', approx); if (!e.target.value) setDay(''); }}>
            <option value="">–</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Tag</span>
          <input inputMode="numeric" maxLength={2} placeholder="–" disabled={!month} value={day} onChange={(e) => { setDay(e.target.value); emit(year, month, e.target.value, approx); }} />
        </label>
      </div>
      {badDay && <p className="warn small">Diesen Tag gibt es in diesem Monat nicht.</p>}
      <label className="check">
        <input type="checkbox" checked={approx} onChange={(e) => { setApprox(e.target.checked); emit(year, month, day, e.target.checked); }} /> ungefähr („ca.“)
      </label>
    </fieldset>
  );
}

const sortedRegions = [...REGIONS].sort((a, b) => a.group.localeCompare(b.group, 'de') || a.label.localeCompare(b.label, 'de'));
const GROUPS = [...new Set(sortedRegions.map((r) => r.group))];

/** Ereignis anlegen oder bearbeiten: Art → Titel → Stelle → Wann → Status → Quelle → Befunde → Notiz. */
export function HistoryForm({ event, presetRegion, onClose }: { event?: HistoryEvent; presetRegion?: string; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const [type, setType] = useState<HistoryEvent['type']>(event?.type ?? 'injury');
  const [title, setTitle] = useState(event?.title ?? '');
  const [regions, setRegions] = useState<string[]>(event?.regions ?? (presetRegion ? [presetRegion] : []));
  const [start, setStart] = useState<FuzzyDate | undefined>(event?.start);
  const [end, setEnd] = useState<FuzzyDate | undefined>(event?.end);
  const [status, setStatus] = useState<HistoryEvent['status']>(event?.status ?? defaultHistoryStatus(type));
  // Neues Ereignis: „Stand heute“ folgt der Art (Untersuchung → „unbekannt“), bis man ihn selbst wählt
  const [statusChosen, setStatusChosen] = useState(!!event);
  const chooseType = (t: HistoryEvent['type']) => {
    setType(t);
    if (!statusChosen) setStatus(defaultHistoryStatus(t));
  };
  const [source, setSource] = useState<HistoryEvent['source']>(event?.source ?? 'patient');
  const [verified, setVerified] = useState(event?.verified ?? false);
  const [note, setNote] = useState(event?.note ?? '');
  const [labIds, setLabIds] = useState<string[]>(event?.labIds ?? []);
  const reports = useMemo(() => labReports(data.labs ?? []), [data.labs]);
  // K1c: Dokumente – neu hochgeladene werden beim Abbrechen wieder gelöscht, entfernte erst beim Speichern
  const [docIds, setDocIds] = useState<string[]>(event?.docIds ?? []);
  const [fresh, setFresh] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<DocFile | null>(null);
  // geänderte Art erst beim Speichern übernehmen (Abbrechen verwirft sie)
  const [kinds, setKinds] = useState<Record<string, DocFile['kind']>>({});
  const fileInput = useRef<HTMLInputElement>(null);
  // Formular geschlossen? Dann werden noch laufende Uploads nach Abschluss gleich wieder gelöscht.
  const closed = useRef(false);
  const usedElsewhere = (id: string) => (data.history ?? []).some((h) => h.id !== event?.id && h.docIds?.includes(id));
  const dropDoc = (id: string) => {
    dispatch({ type: 'doc/delete', id });
    void deleteDoc(id);
  };
  // Formular verschwindet ohne Abbrechen/Speichern (z. B. Zurück-Geste, anderer Reiter):
  // frisch Hochgeladenes nicht verwaist liegen lassen
  const freshRef = useRef<string[]>([]);
  freshRef.current = fresh;
  const savedRef = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      if (closed.current) return;
      closed.current = true;
      if (!savedRef.current) for (const id of freshRef.current) dropDoc(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const cancel = () => {
    // auch während eines Uploads: was danach noch fertig wird, löscht addFiles gleich wieder
    closed.current = true;
    for (const id of fresh) dropDoc(id);
    onClose();
  };
  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setDocError(null);
    for (const f of Array.from(files)) {
      if (closed.current) break; // Formular schon zu – restliche Dateien gar nicht erst hochladen
      try {
        const up = await uploadDoc(f);
        if (closed.current) {
          void deleteDoc(up.id);
          continue;
        }
        const d: DocFile = { ...up, ...(start?.precision === 'day' ? { date: start.date } : {}) };
        dispatch({ type: 'doc/add', doc: d });
        setDocIds((ids) => [...ids, d.id]);
        setFresh((ids) => [...ids, d.id]);
      } catch (e) {
        setDocError(e instanceof UploadError ? e.message : 'Hochladen fehlgeschlagen.');
      }
    }
    setBusy(false);
    if (fileInput.current) fileInput.current.value = '';
  };
  const badEnd = !!start && endBeforeStart(start, end);
  // Tag, den es im Monat nicht gibt (31. Februar) – erst korrigieren, dann speichern
  const [badDay, setBadDay] = useState({ start: false, end: false });
  const ready = !!title.trim() && !!start && !badEnd && !badDay.start && !badDay.end;

  const save = () => {
    if (!ready || !start || busy) return;
    closed.current = true;
    savedRef.current = true;
    const now = new Date().toISOString();
    dispatch({
      type: 'history/save',
      event: {
        id: event?.id ?? uid(),
        type,
        title: title.trim(),
        ...(regions.length ? { regions } : {}),
        start,
        ...(end ? { end } : {}),
        status,
        source,
        verified,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(docIds.length ? { docIds } : {}),
        ...(labIds.length ? { labIds } : {}),
        createdAt: event?.createdAt ?? now,
        updatedAt: now,
      },
    });
    // geänderte Art übernehmen
    for (const d of docsOf(data.docs, docIds)) if (kinds[d.id] && kinds[d.id] !== d.kind) dispatch({ type: 'doc/add', doc: { ...d, kind: kinds[d.id] } });
    // entfernte Dokumente löschen (gespeicherte und frisch hochgeladene), wenn kein anderes Ereignis sie nutzt
    for (const id of new Set([...(event?.docIds ?? []), ...fresh])) if (!docIds.includes(id) && !usedElsewhere(id)) dropDoc(id);
    onClose();
  };

  return (
    <Sheet title={event ? 'Ereignis bearbeiten' : 'Früheres Ereignis'} icon="body" onClose={cancel} hideFoot>
      <div className="hist-form">
        <fieldset>
          <legend>Was war es?</legend>
          <div className="chips">
            {HISTORY_TYPES.map((t) => (
              <button key={t.id} type="button" className={`chip ${type === t.id ? 'active' : ''}`} aria-pressed={type === t.id} onClick={() => chooseType(t.id)}>
                {t.icon} {t.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="hist-field">
          <span>Kurz beschrieben</span>
          <input value={title} placeholder="z. B. Schlüsselbein gebrochen" onChange={(e) => setTitle(e.target.value)} />
        </label>

        <fieldset>
          <legend>Wo am Körper? <small className="muted">(optional)</small></legend>
          {regions.length > 0 && (
            <div className="chips">
              {regions.map((r) => (
                <span key={r} className="chip small active">
                  {regionName(r)}
                  <button type="button" className="chip-x" aria-label={`${regionName(r)} entfernen`} onClick={() => setRegions(regions.filter((x) => x !== r))}>✕</button>
                </span>
              ))}
            </div>
          )}
          <select
            aria-label="Körperstelle hinzufügen"
            value=""
            onChange={(e) => e.target.value && !regions.includes(e.target.value) && setRegions([...regions, e.target.value])}
          >
            <option value="">{regions.length ? '＋ weitere Stelle' : 'keine Stelle (z. B. Erkrankung)'}</option>
            {GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {sortedRegions.filter((r) => r.group === g).map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <small className="muted">Schlüsselbein und Schulterblatt gehören zur Stelle „Schulter“.</small>
        </fieldset>

        <FuzzyInput label="Wann?" value={start} onChange={setStart} onInvalid={(bad) => setBadDay((b) => ({ ...b, start: bad }))} />
        <FuzzyInput label="Bis wann?" value={end} onChange={setEnd} onInvalid={(bad) => setBadDay((b) => ({ ...b, end: bad }))} optional />
        {badEnd && <p className="warn small">Das Ende liegt vor dem Beginn.</p>}

        <fieldset>
          <legend>Stand heute</legend>
          <div className="chips">
            {HISTORY_STATUS.map((s) => (
              <button key={s.id} type="button" className={`chip ${status === s.id ? 'active' : ''}`} aria-pressed={status === s.id} onClick={() => { setStatus(s.id); setStatusChosen(true); }}>
                {s.label}
              </button>
            ))}
          </div>
          {ongoingButEnded({ status, end }, diaryDay(new Date())) && <p className="warn small">„{historyStatusLabel(status)}“, aber schon vorbei? Bitte Stand oder „Bis wann?“ prüfen.</p>}
        </fieldset>

        <fieldset>
          <legend>Woher stammt die Angabe?</legend>
          <div className="chips">
            {HISTORY_SOURCES.map((s) => (
              <button key={s.id} type="button" className={`chip ${source === s.id ? 'active' : ''}`} aria-pressed={source === s.id} onClick={() => setSource(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> ärztlich bestätigt (z. B. Röntgen, Arztbrief)
          </label>
        </fieldset>

        {reports.length > 0 && (
          <fieldset>
            <legend>Befunde verknüpfen <small className="muted">(optional)</small></legend>
            {reports.map((r) => {
              const ids = r.values.map((v) => v.id);
              const on = ids.every((id) => labIds.includes(id));
              return (
                <label key={r.id} className="check">
                  <input type="checkbox" checked={on} onChange={() => setLabIds(on ? labIds.filter((id) => !ids.includes(id)) : [...new Set([...labIds, ...ids])])} />
                  {new Date(r.date).toLocaleDateString('de-DE')} {r.lab ? `· ${r.lab}` : ''} · {r.values.length} Werte
                </label>
              );
            })}
          </fieldset>
        )}

        <label className="hist-field">
          <span>Notiz <small className="muted">(optional)</small></span>
          <textarea rows={2} value={note} placeholder="z. B. konservativ behandelt, Rucksackverband" onChange={(e) => setNote(e.target.value)} />
        </label>

        <fieldset className="hist-docs" aria-label="Dokumente">
          <legend>Dokumente <small className="muted">(Arztbrief, Befund, MRT, Foto)</small></legend>
          {docsOf(data.docs, docIds).map((d) => (
            <div key={d.id} className="hist-doc">
              <button type="button" className="hist-doc-open" onClick={() => setViewing(d)}>
                <span aria-hidden>{d.type === 'application/pdf' ? '📄' : '🖼'}</span>
                <span>
                  <b>{d.name}</b>
                  <small className="muted">{sizeText(d.size)}</small>
                </span>
              </button>
              <select aria-label={`Art von ${d.name}`} value={kinds[d.id] ?? d.kind} onChange={(e) => setKinds((k) => ({ ...k, [d.id]: e.target.value as DocFile['kind'] }))}>
                {DOC_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>{k.label}</option>
                ))}
              </select>
              <button type="button" className="chip-x" aria-label={`${d.name} entfernen`} onClick={() => setDocIds(docIds.filter((x) => x !== d.id))}>✕</button>
            </div>
          ))}
          <input ref={fileInput} type="file" accept={DOC_ACCEPT} multiple hidden aria-label="Datei wählen" onChange={(e) => void addFiles(e.target.files)} />
          <button type="button" className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>
            {busy ? 'Wird hochgeladen …' : '＋ Foto oder PDF hinzufügen'}
          </button>
          {docError && <p className="warn small" role="alert">{docError}</p>}
          <small className="muted">Bis 10 MB je Datei. Fotos werden verkleinert. Die Dateien liegen in deinem Online-Speicher und sind nur nach deiner Anmeldung abrufbar.</small>
          <DocTrash
            onRestore={(d) => {
              // wie frisch hochgeladen: gehört nach dem Speichern zu diesem Ereignis, Abbrechen legt sie zurück in den Papierkorb
              dispatch({ type: 'doc/add', doc: d });
              setDocIds((ids) => (ids.includes(d.id) ? ids : [...ids, d.id]));
              setFresh((ids) => (ids.includes(d.id) ? ids : [...ids, d.id]));
            }}
          />
        </fieldset>

        <button type="button" className="btn primary big" disabled={!ready || busy} onClick={save}>
          {busy ? 'Wird hochgeladen …' : ready ? 'Speichern' : !title.trim() ? 'Kurz beschreiben' : !start ? 'Jahr angeben' : 'Datum prüfen'}
        </button>
        {event && (
          <button
            type="button"
            className="btn ghost danger"
            disabled={busy}
            onClick={async () => {
              const n = docIds.length;
              if (await askConfirm(`„${event.title}“ aus der Vorgeschichte löschen?${n ? ` Die ${n === 1 ? 'zugehörige Datei kommt' : `${n} zugehörigen Dateien kommen`} für 30 Tage in den Papierkorb.` : ''}`, { okLabel: 'Löschen', danger: true })) {
                closed.current = true;
                dispatch({ type: 'history/delete', id: event.id });
                for (const id of new Set([...docIds, ...(event.docIds ?? []), ...fresh])) if (!usedElsewhere(id)) dropDoc(id);
                onClose();
              }
            }}
          >
            Ereignis löschen
          </button>
        )}
      </div>
      {viewing && <DocViewer doc={viewing} onClose={() => setViewing(null)} />}
    </Sheet>
  );
}

/**
 * V-15: Papierkorb – gelöschte Dateien bleiben 30 Tage im Online-Speicher. Die Liste lädt erst beim
 * Aufklappen; „Wiederherstellen“ hängt die Datei an das gerade bearbeitete Ereignis.
 */
function DocTrash({ onRestore }: { onRestore: (d: DocFile) => void }) {
  const [items, setItems] = useState<TrashFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const load = () => {
    setError(null);
    listTrash()
      .then((l) => alive.current && setItems(l))
      .catch((e) => alive.current && setError(e instanceof UploadError ? e.message : 'Der Papierkorb ließ sich nicht laden.'));
  };
  const restore = async (t: TrashFile) => {
    setWorking(t.id);
    setError(null);
    try {
      const d = await restoreDoc(t);
      if (!alive.current) return;
      onRestore(d);
      setItems((l) => (l ?? []).filter((x) => x.id !== t.id));
    } catch (e) {
      if (alive.current) setError(e instanceof UploadError ? e.message : 'Wiederherstellen fehlgeschlagen.');
    } finally {
      if (alive.current) setWorking(null);
    }
  };
  const now = new Date();
  return (
    <details className="hist-trash" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && items === null && load()}>
      <summary>Papierkorb (30 Tage)</summary>
      {items === null && !error && <p className="muted small">Wird geladen …</p>}
      {items?.length === 0 && <p className="muted small">Leer. Gelöschte Dateien bleiben hier 30 Tage, dann sind sie endgültig weg.</p>}
      {items?.map((t) => (
        <div key={t.id} className="hist-trash-item">
          <span aria-hidden>{t.type === 'application/pdf' ? '📄' : '🖼'}</span>
          <span>
            <b>{t.name}</b>
            <small className="muted">
              {sizeText(t.size)}
              {t.deletedAt ? ` · gelöscht am ${new Date(t.deletedAt).toLocaleDateString('de-DE')}` : ''}
              {trashLeftText(t.expiresAt, now) ? ` · ${trashLeftText(t.expiresAt, now)}` : ''}
            </small>
          </span>
          <button type="button" className="btn" disabled={working !== null} aria-label={`${t.name} wiederherstellen`} onClick={() => void restore(t)}>
            {working === t.id ? '…' : 'Wiederherstellen'}
          </button>
        </div>
      ))}
      {error && <p className="warn small" role="alert">{error}</p>}
    </details>
  );
}

/** Dokument ansehen: Bild direkt, PDF öffnen oder speichern. Die Datei wird erst jetzt geladen. */
function DocViewer({ doc, onClose }: { doc: DocFile; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let alive = true;
    fetchDoc(doc.id)
      .then((b) => {
        if (!alive) return; // schon geschlossen – keine Objekt-Adresse anlegen
        u = URL.createObjectURL(b);
        setUrl(u);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : 'Die Datei ließ sich nicht laden.'));
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [doc.id]);
  return (
    <Sheet title={doc.name} onClose={onClose}>
      <div className="doc-viewer">
        <p className="muted small">
          {docKindLabel(doc.kind)} · {sizeText(doc.size)}
          {doc.date ? ` · ${new Date(doc.date).toLocaleDateString('de-DE')}` : ''}
        </p>
        {error ? (
          <p className="warn" role="alert">{error}</p>
        ) : !url ? (
          <p className="muted">Wird geladen …</p>
        ) : (
          <>
            {/* nur Formate, die jeder Browser anzeigen kann; HEIC & Co. zum Öffnen/Speichern */}
            {['image/jpeg', 'image/png', 'image/webp'].includes(doc.type) && <img src={url} alt={doc.name} className="doc-img" />}
            <div className="doc-actions">
              {!['image/jpeg', 'image/png', 'image/webp'].includes(doc.type) && (
                <a className="btn primary big" href={url} target="_blank" rel="noopener">
                  {doc.type === 'application/pdf' ? 'PDF öffnen' : 'Öffnen'}
                </a>
              )}
              <a className="btn" href={url} download={doc.name}>Speichern</a>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
