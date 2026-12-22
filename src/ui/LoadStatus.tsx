import { tx } from '../lib/lang';

/** Was vor der Karte steht: ein ruhiges Laden oder ein Fehler mit dem Weg zurück. */
export function LoadStatus({ error, onRetry }: { error: 'network' | 'missing' | null; onRetry: () => void }) {
  if (!error) {
    return (
      <div className="load-status" role="status">
        <p className="load-name">Erascope</p>
        <p className="load-text">{tx('Die Karte wird geladen …', 'Loading the map …')}</p>
        <span className="load-bar" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="load-status" role="alert">
      <div className="app-failed-card card">
        <h1>{tx('Die Karte konnte nicht geladen werden', 'The map could not be loaded')}</h1>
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
    </div>
  );
}
