
/** Text als Datei über einen normalen Browser-Download speichern. */
export function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type SaveOutcome = 'saved' | 'declined' | 'unavailable';

/**
 * Datei speichern als normaler Browser-Download.
 */
export async function saveFile(filename: string, content: string, mime: string): Promise<SaveOutcome> {
  download(filename, content, mime);
  return 'saved';
}

/**
 * Datei über das Teilen-Menü des Handys weitergeben (Mail, Nachrichten, Dateien …).
 * Geht das nicht, wird sie wie gewohnt gespeichert.
 */
export async function shareFile(filename: string, content: string, mime: string, title: string): Promise<SaveOutcome | 'shared'> {
  try {
    const file = new File([content], filename, { type: mime });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'declined';
  }
  return saveFile(filename, content, mime);
}

/** Text in die Zwischenablage; false, wenn das hier nicht erlaubt ist. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Alle Stylesheets der Seite als Text – damit ein exportierter Bericht gleich aussieht. */
export function collectCss(): string {
  return Array.from(document.styleSheets)
    .map((s) => {
      try {
        return Array.from(s.cssRules).map((r) => r.cssText).join('\n');
      } catch {
        return '';
      }
    })
    .join('\n');
}

/** Eigenständige HTML-Datei aus einem Bericht-Element (hell, druckfertig). */
export function standaloneHtml(title: string, element: HTMLElement): string {
  const esc = (s: string) => s.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
  return `<!doctype html><html lang="de" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${collectCss()}
body{background:#fff;padding:16px}.report{box-shadow:none;border:0}.no-print{display:none!important}</style></head><body><main>${element.outerHTML}</main></body></html>`;
}
