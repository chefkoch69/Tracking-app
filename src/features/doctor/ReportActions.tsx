import type { RefObject } from 'react';
import { notify } from '../../components/confirm';
import { copyText, shareFile, standaloneHtml } from '../../platform/save';

/** Drucken / als Datei speichern / als Text kopieren – für jeden Bericht. */
export function ReportActions({ title, filename, sheet, text }: { title: string; filename: string; sheet: RefObject<HTMLElement | null>; text: () => string }) {
  const saveHtml = async () => {
    if (!sheet.current) return;
    const outcome = await shareFile(`${filename}.html`, standaloneHtml(title, sheet.current), 'text/html;charset=utf-8', title);
    if (outcome === 'saved') {
      await notify('Gespeichert. Öffne die Datei auf dem Handy oder Computer und drucke sie von dort (Teilen → Drucken bzw. als PDF sichern).');
    } else if (outcome === 'unavailable') {
      await notify('Speichern ist hier nicht möglich. Nutze „Als Text kopieren“ oder öffne die App im Browser.');
    }
  };
  const copy = async () => {
    const t = text();
    if (await copyText(t)) await notify('Kopiert. Du kannst den Text jetzt z. B. in eine Nachricht, Notiz oder in den Chat mit Claude einfügen.');
    else await notify('Die Zwischenablage ist hier gesperrt. Markiere den Text und kopiere ihn selbst:', t);
  };
  return (
    <div className="report-actions">
      <button className="btn primary big" onClick={() => window.print()}>Drucken / PDF</button>
      <button className="btn" onClick={saveHtml}>Teilen / Datei</button>
      <button className="btn" onClick={copy}>Als Text kopieren</button>
    </div>
  );
}
