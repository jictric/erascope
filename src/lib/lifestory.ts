// Lebenslauf eines Reichs: seine Fläche über die Zeit, der größte Stand und die Zeitgenossen,
// alles auf einer gemeinsamen Zeitachse von Anfang bis Ende.
import type { PolityRow } from './data';
import { fame, type CivData } from './history';
import { isCollective } from './names';
import { yearsBetween } from './year';

export interface StoryPoint {
  year: number;
  /** Fläche in km², 0 wenn keine Grenzen bekannt sind. */
  area: number;
}

export interface LifeStory {
  from: number;
  to: number;
  points: StoryPoint[];
  /** Größte Fläche: das erste Jahr, in dem sie erreicht wird. Fehlt ohne bekannte Grenzen. */
  peak?: StoryPoint;
}

/** Stichjahre über die Lebensspanne, dazu jeder Wechsel in den Daten. */
const SAMPLES = 160;

/** Jahr auf einer durchgehenden Achse ohne Lücke bei Christi Geburt. */
export const astro = (y: number) => (y < 0 ? y + 1 : y);
/** Umkehrung von astro, gerundet auf ein ganzes Jahr. */
export const fromAstro = (a: number) => {
  const r = Math.round(a);
  return r <= 0 ? r - 1 : r;
};

/**
 * Fläche in einem Jahr. Sammelgebilde („(British Empire)“) enthalten ihre Mitglieder schon,
 * darum zählt das größere von beidem: Summe der Staaten oder größtes Sammelgebilde (wie bei den Strömen).
 */
export function areaAt(rows: PolityRow[], year: number): number {
  let sum = 0;
  let big = 0;
  for (const r of rows) {
    if (r.relation || year < r.from || year > r.to) continue;
    if (isCollective(r.name)) big = Math.max(big, r.area);
    else sum += r.area;
  }
  return Math.max(sum, big);
}

/** Fläche über die Spanne [from, to]: gleichmäßige Stichjahre plus jeder Anfang und jedes Ende in den Daten. */
export function lifeStory(rows: PolityRow[], from: number, to: number, n = SAMPLES): LifeStory {
  const own = rows.filter((r) => !r.relation && r.to >= from && r.from <= to);
  const years = new Set<number>([from, to]);
  const a0 = astro(from);
  const a1 = astro(to);
  for (let i = 1; i < n - 1; i++) years.add(fromAstro(a0 + ((a1 - a0) * i) / (n - 1)));
  for (const r of own) {
    // Am Rand eines Eintrags springt die Fläche: das letzte Jahr davor und das erste danach zählen beide
    for (const y of [r.from - 1, r.from, r.to, r.to + 1]) if (y >= from && y <= to && y !== 0) years.add(y);
  }
  const points = [...years].sort((a, b) => a - b).map((year) => ({ year, area: areaAt(own, year) }));
  let peak: StoryPoint | undefined;
  for (const p of points) if (p.area > 0 && (!peak || p.area > peak.area)) peak = p;
  return { from, to, points, peak };
}

/** Lebenslauf einer Zivilisation aus allen Cliopatria-Einträgen, die zu ihr gehören. */
export function civStory(civ: CivData, rows: PolityRow[]): LifeStory {
  return lifeStory(
    rows.filter((r) => r.civ === civ.id),
    civ.from,
    civ.to,
  );
}

export interface Contemporary<C extends CivData = CivData> {
  civ: C;
  /** Gemeinsame Jahre. */
  shared: number;
  /** Ihre eigene Spanne, nicht auf die Achse beschnitten. */
  from: number;
  to: number;
}

/**
 * Zivilisationen, die zur selben Zeit bestanden. Vorn stehen die bekannten, die einen großen Teil der Zeit
 * mit ihr teilen: Anteil an der eigenen Spanne mal Bekanntheit (Wikipedia-Sprachen), wie überall in Erascope.
 */
export function contemporaries<C extends CivData>(civs: C[], from: number, to: number, exclude?: string): Contemporary<C>[] {
  const span = Math.max(1, yearsBetween(from, to));
  return civs
    .filter((c) => c.id !== exclude && c.from <= to && c.to >= from)
    .map((c) => {
      const shared = yearsBetween(Math.max(from, c.from), Math.min(to, c.to));
      return { civ: c, from: c.from, to: c.to, shared, score: (shared / span) * Math.max(10, fame('civ', c.id)) };
    })
    .sort((a, b) => b.score - a.score || a.from - b.from)
    .map(({ score: _, ...c }) => c);
}

/**
 * Beschriftete Jahre für eine Achse von `from` bis `to`: runde Werte, höchstens `max` Stück, nicht näher
 * als `edge` (Anteil der Achse) an den Enden, denn die stehen selbst an der Achse. Ein Jahr 0 gibt es nicht.
 */
export function yearTicks(from: number, to: number, max = 3, edge = 0.16): number[] {
  const a0 = astro(from);
  const a1 = astro(to);
  const span = a1 - a0;
  if (span <= 0) return [];
  const steps = [1, 2, 5].flatMap((m) => [1, 10, 100, 1000].map((p) => m * p)).sort((a, b) => a - b);
  const margin = span * edge;
  for (const step of steps) {
    // Runde Jahre wie „500 v. Chr.“ liegen auf der durchgehenden Achse ein Jahr verschoben
    const years: number[] = [];
    for (let k = Math.floor(a0 / step) - 1; k * step <= a1 + step; k++) {
      // Statt eines Jahrs 0 steht das Jahr 1 an der Achse
      const y = k * step || 1;
      if (astro(y) >= a0 + margin && astro(y) <= a1 - margin) years.push(y);
    }
    if (years.length <= max) return years;
  }
  return [];
}
