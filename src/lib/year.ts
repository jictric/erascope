// Jahreslogik. Jahre vor Christus sind negativ, ein Jahr 0 gibt es nicht:
// auf -1 (1 v. Chr.) folgt direkt 1 (1 n. Chr.).

export const MIN_YEAR = -3400;
export const MAX_YEAR = 2024;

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

export function formatYear(year: number): string {
  return year < 0 ? `${-year} v. Chr.` : `${year} n. Chr.`;
}

/** Kurzform für Achsen: „500 v.“ bzw. „500“. */
export function formatYearShort(year: number): string {
  return year < 0 ? `${-year} v.` : String(year);
}

export function formatSpan(from: number, to: number, fromApprox = false): string {
  const a = (fromApprox ? 'ca. ' : '') + (from < 0 ? `${-from} v. Chr.` : String(from));
  const b = to < 0 ? `${-to} v. Chr.` : String(to);
  return `${a} – ${b}`;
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

/** Überlappung zweier Zeitspannen oder null. */
export function overlap(
  a: readonly [number, number],
  b: readonly [number, number],
): [number, number] | null {
  const from = Math.max(a[0], b[0]);
  const to = Math.min(a[1], b[1]);
  return from <= to ? [from, to] : null;
}

/** Ganzzahlen mit deutschem Tausenderpunkt. */
export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('de-DE');
}
