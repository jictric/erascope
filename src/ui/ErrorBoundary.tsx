import { Component, type ErrorInfo, type ReactNode } from 'react';
import { tx } from '../lib/lang';

interface Props {
  children: ReactNode;
  /** Was statt des kaputten Teils erscheint; reset versucht es noch einmal. */
  fallback: (reset: () => void) => ReactNode;
  /** Ändert er sich, beginnt der Teil von vorn (eine neue Auswahl im Panel). */
  resetKey?: string;
}

interface State {
  failed: boolean;
  key?: string;
}

/** Fängt Fehler beim Zeichnen ab, damit nicht die ganze Seite leer wird. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children;
  }
}

/** Ganze Seite: eine Karte mitten auf dem Meer mit dem Weg zurück. */
export function AppFailed() {
  return (
    <div className="app-failed" role="alert">
      <div className="app-failed-card card">
        <h1>{tx('Da ist etwas schiefgegangen', 'Something went wrong')}</h1>
        <p>
          {tx(
            'Erascope ist auf einen Fehler gestoßen. Neu laden hilft meistens.',
            'Erascope ran into an error. Reloading usually helps.',
          )}
        </p>
        <button type="button" className="detail-action is-primary" onClick={() => location.reload()}>
          {tx('Neu laden', 'Reload')}
        </button>
      </div>
    </div>
  );
}

/** Nur das Panel: die Karte bleibt benutzbar. */
export function PanelFailed({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  return (
    <aside className="panel card panel-failed" role="alert">
      <h2>{tx('Das lässt sich gerade nicht anzeigen', 'This can’t be shown right now')}</h2>
      <p>{tx('Beim Aufbau dieser Ansicht ist ein Fehler passiert.', 'An error happened while building this view.')}</p>
      <div className="detail-actions">
        <button type="button" className="detail-action is-primary" onClick={onRetry}>
          {tx('Noch einmal versuchen', 'Try again')}
        </button>
        <button type="button" className="detail-action" onClick={onClose}>
          {tx('Schließen', 'Close')}
        </button>
      </div>
    </aside>
  );
}
