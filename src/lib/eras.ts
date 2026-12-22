// Zeitregler in Epochen-Abschnitten: Jeder Abschnitt hat eine feste Breite, innerhalb eines
// Abschnitts läuft die Zeit linear. Die Breiten folgen der Datendichte, abgemildert, damit die
// frühe Geschichte nicht verschwindet (siehe ROADMAP.md, „Time slider in era sections“).
import { tx } from './lang';
import { MAX_YEAR, MIN_YEAR, normalizeYear } from './year';

export interface Era {
  from: number;
  to: number;
  /** Anteil an der Reglerbreite in Prozent. */
  weight: number;
  label: string;
}

export const ERAS: Era[] = [
  { from: MIN_YEAR, to: -1000, weight: 10, label: tx('3400–1000 v. Chr.', '3400–1000 BC') },
  { from: -1000, to: 1, weight: 15, label: tx('1000–1 v. Chr.', '1000–1 BC') },
  { from: 1, to: 500, weight: 10, label: '1–500' },
  { from: 500, to: 1000, weight: 12, label: '500–1000' },
  { from: 1000, to: 1500, weight: 15, label: '1000–1500' },
  { from: 1500, to: 1800, weight: 14, label: '1500–1800' },
  { from: 1800, to: 1900, weight: 10, label: '1800–1900' },
  { from: 1900, to: MAX_YEAR, weight: 14, label: tx('1900–heute', '1900–today') },
];

const TOTAL = ERAS.reduce((s, e) => s + e.weight, 0);

// Rechnen in astronomischen Jahren, dort folgt auf -1 (= 1 v. Chr.) die 0 (= 1 n. Chr. minus eins),
// so ist die Achse ohne Lücke.
const astro = (y: number) => (y < 0 ? y + 1 : y);
const fromAstro = (a: number) => (a <= 0 ? a - 1 : a);

const SECTIONS = (() => {
  let start = 0;
  return ERAS.map((e) => {
    const s = { a0: astro(e.from), a1: astro(e.to), p0: start / TOTAL, p1: (start + e.weight) / TOTAL };
    start += e.weight;
    return s;
  });
})();

/** Position eines Jahres auf dem Regler, 0 bis 1. */
export function yearToPos(year: number): number {
  const a = astro(normalizeYear(year));
  const s = SECTIONS.find((x) => a < x.a1) ?? SECTIONS[SECTIONS.length - 1];
  const t = Math.min(1, Math.max(0, (a - s.a0) / (s.a1 - s.a0)));
  return s.p0 + t * (s.p1 - s.p0);
}

/** Jahr an einer Reglerposition, 0 bis 1. */
export function posToYear(pos: number): number {
  const p = Math.min(1, Math.max(0, pos));
  const s = SECTIONS.find((x) => p < x.p1) ?? SECTIONS[SECTIONS.length - 1];
  const t = (p - s.p0) / (s.p1 - s.p0);
  return normalizeYear(fromAstro(Math.round(s.a0 + t * (s.a1 - s.a0))));
}


export function eraIndex(year: number): number {
  const p = yearToPos(year);
  const i = SECTIONS.findIndex((x) => p < x.p1);
  return i < 0 ? SECTIONS.length - 1 : i;
}

/**
 * Aktivitätskurve über dem Regler: wie viele Grenzänderungen auf jedes Stück Reglerbreite fallen.
 * Werte 0 bis 1, geglättet und mit Wurzel gestaucht, damit ruhige Zeiten nicht flach auf null liegen.
 */
export function activityCurve(changeYears: number[], bins = 200): number[] {
  const counts = new Array<number>(bins).fill(0);
  for (const y of changeYears) {
    const i = Math.min(bins - 1, Math.floor(yearToPos(y) * bins));
    counts[i]++;
  }
  const smooth = counts.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let j = i - 2; j <= i + 2; j++) {
      if (j < 0 || j >= bins) continue;
      s += counts[j];
      n++;
    }
    return Math.sqrt(s / n);
  });
  const max = Math.max(...smooth, 1e-9);
  return smooth.map((v) => v / max);
}
