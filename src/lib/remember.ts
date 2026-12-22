// Abfragen bei Wikimedia: einmal fragen, das Ergebnis behalten, aber einen Fehlschlag nicht. Sonst bliebe nach einem
// kurzen Funkloch ein Eintrag bis zum Neuladen leer, und das Panel behauptete, es gebe dazu nichts.

/** Merkt sich laufende und fertige Abfragen; eine gescheiterte wird vergessen, der nächste Aufruf fragt neu. */
export function remember<T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
  const known = cache.get(key);
  if (known) return known;
  const p = make();
  cache.set(key, p);
  p.catch(() => {
    if (cache.get(key) === p) cache.delete(key);
  });
  return p;
}

/** So lange darf eine Antwort von Wikimedia dauern, bevor sie als gescheitert gilt. */
const TIMEOUT = 15_000;

/**
 * Holt JSON von Wikimedia. Null heißt „gibt es nicht“ (404); Netzfehler, Zeitüberschreitung und Serverfehler werfen,
 * damit sie nicht als „keine Angaben“ gemerkt werden.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- die Antworten der APIs sind lose Objekte
export async function getJson(url: string): Promise<any | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}
