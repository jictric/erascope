// Sprache der Oberfläche: Englisch, außer der Browser bevorzugt Deutsch. Ein Wechsel lädt die Seite neu,
// so stehen alle Texte, Zahlen und Jahresangaben sofort in derselben Sprache.

export type Lang = 'de' | 'en';
export const LANGS: Lang[] = ['en', 'de'];

const KEY = 'erascope:lang';

const isLang = (s: string | null | undefined): s is Lang => s === 'de' || s === 'en';

/**
 * Reihenfolge: `?lang=` in der Adresse, dann die zuletzt gewählte Sprache, dann die Sprachen des Browsers.
 * Englisch ist die Vorgabe.
 */
export function detectLang(
  search = typeof location !== 'undefined' ? location.search : '',
  stored = safeStored(),
  browser: readonly string[] = typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [],
): Lang {
  const param = new URLSearchParams(search).get('lang');
  if (isLang(param)) return param;
  if (isLang(stored)) return stored;
  for (const l of browser) {
    const base = l.toLowerCase().slice(0, 2);
    if (isLang(base)) return base;
  }
  return 'en';
}

function safeStored(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  } catch {
    return null;
  }
}

export const LANG: Lang = detectLang();

// Eine Sprache aus der Adresse gilt auch nach dem Neuladen: Erascope schreibt die Adresse neu und lässt sie weg
if (typeof location !== 'undefined' && isLang(new URLSearchParams(location.search).get('lang'))) remember(LANG);

function remember(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // ohne Speicher gilt die Adresse
  }
}

/** Ein Oberflächentext in beiden Sprachen: `tx('Suche', 'Search')`. */
export const tx = (de: string, en: string): string => (LANG === 'en' ? en : de);

/** Zahlen und Daten im Format der Sprache. */
export const LOCALE = LANG === 'en' ? 'en-US' : 'de-DE';

/** Sitzung: Die Seite lädt gerade wegen eines Sprachwechsels neu, nicht weil jemand sie neu geöffnet hat. */
export const LANG_SWITCHED_KEY = 'erascope:lang-switched';

/** Wechselt die Sprache: merkt sie sich, setzt sie in die Adresse und lädt neu. */
export function switchLang(lang: Lang): void {
  remember(lang);
  try {
    sessionStorage.setItem(LANG_SWITCHED_KEY, '1');
  } catch {
    // Ohne Speicher beginnt die neu geladene Seite eben mit dem Startbildschirm
  }
  const url = new URL(location.href);
  url.searchParams.set('lang', lang);
  location.href = url.toString();
}
