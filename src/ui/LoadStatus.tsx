import { tx } from '../lib/lang';
import { Mark } from './Mark';

type LoadError = 'network' | 'missing';

/** Was vor der Karte steht: ein ruhiges Laden oder ein Fehler mit dem Weg zurück. */
export function LoadStatus({ error, onRetry }: { error: LoadError | null; onRetry: () => void }) {
  if (!error) {
    return (
      <div className="load-status" role="status">
        <p className="load-name">
          <Mark size={22} />
          <span className="wordmark">Erascope</span>
        </p>
        <p className="load-text">{tx('Die Karte wird geladen …', 'Loading the map …')}</p>
        <span className="load-bar" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="load-status" role="alert">
      <LoadFailed error={error} onRetry={onRetry} />
    </div>
  );
}

/** Die Karte kam nicht: woran es liegt und ein neuer Versuch. Auch auf dem Startbildschirm, der davor steht. */
export function LoadFailed({
  error,
  onRetry,
  heading: Heading = 'h1',
  className = '',
}: {
  error: LoadError;
  onRetry: () => void;
  heading?: 'h1' | 'h2';
  className?: string;
}) {
  return (
    <div className={`app-failed-card card ${className}`.trim()}>
      <Heading>{tx('Die Karte konnte nicht geladen werden', 'The map could not be loaded')}</Heading>
      <p>
        {error === 'network'
          ? tx(
              'Es gibt gerade keine Verbindung zu Erascope. Prüfe das Internet und versuche es noch einmal.',
              'There is no connection to Erascope right now. Check the internet and try again.',
            )
          : tx(
              'Ein Teil der Kartendaten fehlt auf dem Server. Versuche es in ein paar Minuten noch einmal.',
              'Part of the map data is missing on the server. Try again in a few minutes.',
            )}
      </p>
      <button type="button" className="detail-action is-primary" onClick={onRetry}>
        {tx('Noch einmal versuchen', 'Try again')}
      </button>
    </div>
  );
}
