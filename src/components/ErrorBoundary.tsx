import { Component, type ErrorInfo, type ReactNode } from 'react';
import { navigate } from '../app/router';

/** Nach einer Veröffentlichung fehlt einem offenen Tab ein nachgeladener Programmteil. */
export function isChunkError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /ChunkLoadError|dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS/i.test(msg);
}

interface Props {
  children: ReactNode;
  /** Wechselt der Schlüssel (z. B. eine andere Seite), wird der Fehler vergessen. */
  resetKey?: string;
  /** Eigene Ersatzanzeige statt der Standard-Meldung. */
  fallback?: ReactNode;
}

interface State {
  error: unknown;
  key?: string;
}

/**
 * Fängt Fehler beim Anzeigen eines Bereichs ab: statt einer weißen Seite eine ruhige Meldung
 * mit „Neu laden“ und „Zur Übersicht“. Gespeicherte Daten sind davon nicht betroffen.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error ?? new Error('Unbekannter Fehler') };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // Nur Fehlertext und Bauteil-Pfad, keine Inhalte aus dem Tagebuch.
    console.error('Anzeige-Fehler', error instanceof Error ? error.message : error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    const chunk = isChunkError(this.state.error);
    const offline = chunk && typeof navigator !== 'undefined' && navigator.onLine === false;
    const [title, text] = offline
      ? ['Gerade ohne Verbindung', 'Dieser Teil der App ist noch nicht auf dem Gerät. Mit Internet einmal neu laden. Deine Einträge sind gespeichert.']
      : chunk
        ? ['Die App wurde aktualisiert', 'Dieser Teil muss neu geladen werden. Deine Einträge sind gespeichert.']
        : ['Hier ist etwas schiefgelaufen', 'Dieser Bereich konnte nicht angezeigt werden. Deine Einträge sind gespeichert – meistens hilft neu laden.'];
    return (
      <div className="page error-page" role="alert">
        <section className="card">
          <h2>{title}</h2>
          <p className="muted">{text}</p>
          <div className="inline wrap">
            <button type="button" className="btn primary" onClick={() => window.location.reload()}>Neu laden</button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                navigate('/');
                this.setState({ error: null });
              }}
            >
              Zur Übersicht
            </button>
          </div>
        </section>
      </div>
    );
  }
}
