// Jahreslogik. Jahre vor Christus sind negativ, ein Jahr 0 gibt es nicht:
// auf -1 (1 v. Chr.) folgt direkt 1 (1 n. Chr.).
import { LANG, type Lang } from './lang';

export const MIN_YEAR = -3400;
/** Das letzte Jahr der Karte: Cliopatria reicht bis 2024. */
export const MAX_YEAR = 2024;
/** Heute, für Alter und „vor wie vielen Jahren“; kann nach dem letzten Jahr der Karte liegen. */
export const PRESENT = new Date().getFullYear();

/** Rundet, überspringt das Jahr 0 und begrenzt auf den Datenbereich. */
export function normalizeYear(year: number): number {
  let y = Math.round(year);
  if (y === 0) y = 1;
  return Math.min(MAX_YEAR, Math.max(MIN_YEAR, y));
}

/** Verschiebt ein Jahr um `delta` Jahre und zählt dabei kein Jahr 0 mit. */
export function stepYear(year: number, delta: number): number {
  const astro = year < 0 ? year + 1 : year;
  const next = astro + delta;
  return normalizeYear(next <= 0 ? next - 1 : next);
}

/** Anzahl der Jahre von `from` bis `to` (ohne Jahr 0). */
export function yearsBetween(from: number, to: number): number {
  return to - from - (from < 0 && to > 0 ? 1 : 0);
}

const BC = { de: 'v. Chr.', en: 'BC' };
const AD = { de: 'n. Chr.', en: 'AD' };
/** „ca.“ vor ungefähren Jahren. */
export const CIRCA = { de: 'ca. ', en: 'c. ' };

export function formatYear(year: number, lang: Lang = LANG): string {
  return year < 0 ? `${-year} ${BC[lang]}` : `${year} ${AD[lang]}`;
}

/** Kurzform für Achsen: „500 v.“ bzw. „500“ (englisch „500 BC“). */
export function formatYearShort(year: number, lang: Lang = LANG): string {
  return year < 0 ? `${-year} ${lang === 'en' ? 'BC' : 'v.'}` : String(year);
}

export function formatSpan(from: number, to: number, fromApprox = false, lang: Lang = LANG): string {
  const a = (fromApprox ? CIRCA[lang] : '') + (from < 0 ? `${-from} ${BC[lang]}` : String(from));
  const b = to < 0 ? `${-to} ${BC[lang]}` : String(to);
  return `${a} – ${b}`;
}

/** Zeitpunkt oder Zeitspanne eines Bezugspunkts: „ca. 2560 v. Chr.“ oder „100 – 44 v. Chr.“. */
export function formatWhen([from, to]: readonly [number, number], approx = false, lang: Lang = LANG): string {
  return from === to ? (approx ? CIRCA[lang] : '') + formatYear(from, lang) : formatSpan(from, to, approx, lang);
}

/**
 * Liest Eingaben wie „44 v. Chr.“, „-44“, „117“, „117 n. Chr.“, „753 BC“ oder „1066 AD“.
 * Gibt null zurück, wenn nichts Sinnvolles erkannt wird.
 */
export function parseYear(input: string): number | null {
  const m = input
    .trim()
    .toLowerCase()
    .match(/^(-)?\s*(\d{1,4})\s*(v\.?\s*chr\.?|n\.?\s*chr\.?|v\.?|n\.?|bce?|ad|ce)?$/);
  if (!m) return null;
  const n = Number(m[2]);
  if (n === 0) return null;
  const suffix = (m[3] ?? '').replace(/\s/g, '');
  const bc = m[1] === '-' || suffix.startsWith('v') || suffix.startsWith('bc');
  return normalizeYear(bc ? -n : n);
}

/** Geburtsjahre für „deine Lebenszeit“: Früher Geborene leben kaum noch, die Karte reicht bis MAX_YEAR. */
export const MIN_BORN = 1900;

export const validBorn = (y: number) => Number.isInteger(y) && y >= MIN_BORN && y <= MAX_YEAR;

/** Geburtsjahr aus der Adresse, oder null. */
export function parseBorn(s: string | null): number | null {
  if (!s || !/^\d{4}$/.test(s.trim())) return null;
  const y = Number(s);
  return validBorn(y) ? y : null;
}

/** „geboren 1990“, „born 1990“, „*1990“, „Jahrgang 1990“: ausdrücklich ein Geburtsjahr, oder null. */
export function parseBornQuery(query: string): number | null {
  const m = /^(?:geb(?:oren|\.)?|born|b\.|jahrgang|jg\.?|\*)\s*(?:in\s+|im\s+jahr\s+)?(\d{4})$/i.exec(query.trim());
  return m ? parseBorn(m[1]) : null;
}

/** Überlappung zweier Zeitspannen oder null. */
export function overlap(a: readonly [number, number], b: readonly [number, number]): [number, number] | null {
  const from = Math.max(a[0], b[0]);
  const to = Math.min(a[1], b[1]);
  return from <= to ? [from, to] : null;
}

const locale = (lang: Lang) => (lang === 'en' ? 'en-US' : 'de-DE');

/** Ganzzahlen mit Tausendertrennung der Sprache: „1.228“, englisch „1,228“. */
export function formatNumber(n: number, lang: Lang = LANG): string {
  return Math.round(n).toLocaleString(locale(lang));
}

/** Fläche gerundet, wie man sie liest: „1.400 km²“, „55.000 km²“, „24,0 Mio. km²“ (englisch „24.0 million km²“). */
export function formatArea(km2: number, lang: Lang = LANG): string {
  if (km2 >= 1_000_000) {
    const m = (km2 / 1_000_000).toLocaleString(locale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return `${m} ${lang === 'en' ? 'million' : 'Mio.'} km²`;
  }
  const step = km2 >= 10_000 ? 1000 : 100;
  return `${formatNumber(Math.max(step, Math.round(km2 / step) * step), lang)} km²`;
}

/** Jahreszahl ohne Zusatz für die große Anzeige, der Zusatz kommt getrennt. */
export function splitYear(year: number, lang: Lang = LANG): { num: string; era: string } {
  return year < 0 ? { num: String(-year), era: BC[lang] } : { num: String(year), era: AD[lang] };
}
