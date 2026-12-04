import { useEffect, useMemo, useRef, useState } from 'react';
import { IS_WORKER } from '../../app/env';
import { Sheet } from '../../components/Sheet';
import { docKindLabel, docList, sizeText, trashLeftText, type TrashFile } from '../../core/docs/documents';
import type { DocFile } from '../../core/model/types';
import { fetchDoc, listTrash, restoreDoc, UploadError } from '../../platform/files';
import { useStore } from '../../state/store';

const SHOWN_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const icon = (type: string) => (type === 'application/pdf' ? '📄' : type.startsWith('image/') ? '🖼' : '📎');

/**
 * D-028 Durchsicht – Mehr › Daten & Sicherung › Dokumente: die Vorgeschichte ist ausgeblendet, ihre
 * Dateien (Arztbriefe, Befunde, Fotos) bleiben hier zu öffnen und zu speichern, gelöschte Dateien
 * 30 Tage im Papierkorb wiederherstellbar. Die Dateien liegen nur im Online-Speicher, nicht in der Sicherungsdatei.
 */
export function DocumentsCard() {
  const { data, dispatch } = useStore();
  const list = useMemo(() => docList(data.docs, data.history), [data.docs, data.history]);
  const [viewing, setViewing] = useState<DocFile | null>(null);
  // nur auf dem Gerät und nie etwas hochgeladen: keine Karte (Dateien gibt es nur online)
  if (!IS_WORKER && list.length === 0) return null;
  return (
    <section className="card docs-card" aria-label="Dokumente">
      <h2>Dokumente</h2>
      <p className="muted">
        Arztbriefe, Befunde und Fotos. Sie liegen im Online-Speicher, nicht in der Sicherungsdatei – zum Aufheben öffnen und speichern.
      </p>
      {list.length === 0 ? (
        <p className="muted small">Keine Dokumente gespeichert.</p>
      ) : (
        <ul className="docs-list">
          {list.map(({ doc, events }) => (
            <li key={doc.id}>
              <button type="button" className="docs-item" onClick={() => setViewing(doc)} aria-label={`${doc.name} öffnen`}>
                <span aria-hidden>{icon(doc.type)}</span>
                <span className="docs-main">
                  <b>{doc.name}</b>
                  <small className="muted">
                    {[docKindLabel(doc.kind), doc.size ? sizeText(doc.size) : '', doc.date ? new Date(doc.date).toLocaleDateString('de-DE') : '', events.length ? `zu „${events.join('“, „')}“` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
                <span aria-hidden className="docs-chev">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <DocTrash onRestore={(d) => dispatch({ type: 'doc/add', doc: d })} />
      {viewing && <DocViewer doc={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}

/**
 * V-15: Papierkorb – gelöschte Dateien bleiben 30 Tage im Online-Speicher. Die Liste lädt erst beim
 * Aufklappen; „Wiederherstellen“ legt die Datei wieder unter „Dokumente“ ab.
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
    <details className="docs-trash" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && items === null && load()}>
      <summary>Papierkorb (30 Tage)</summary>
      {items === null && !error && <p className="muted small">Wird geladen …</p>}
      {items?.length === 0 && <p className="muted small">Leer. Gelöschte Dateien bleiben hier 30 Tage, dann sind sie endgültig weg.</p>}
      {items?.map((t) => (
        <div key={t.id} className="docs-trash-item">
          <span aria-hidden>{icon(t.type)}</span>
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
            {SHOWN_TYPES.includes(doc.type) && <img src={url} alt={doc.name} className="doc-img" />}
            <div className="doc-actions">
              {!SHOWN_TYPES.includes(doc.type) && (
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
