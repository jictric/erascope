// Ströme: Zivilisationen als Bänder durch die Zeit, wie das „Histomap“-Poster von 1931.
// Die Zeit läuft wie auf dem Regler (Epochen-Abschnitte), jede Region hat eine feste Bahn,
// darin fließen ihre Zivilisationen nebeneinander. Die Dicke folgt der Fläche aus Cliopatria.
import type { PolityRow } from './data';
import { posToYear } from './eras';
import { REGIONS, type CivData, type RegionId } from './history';
import { isCollective } from './names';

/** Stichjahre über die Reglerbreite. */
export const SAMPLES = 480;
/** Grunddicke jeder bestehenden Zivilisation in Pixeln, auch ohne bekannte Grenzen. */
const MIN_PX = 6;
/** Mindesthöhe einer Bahn in Pixeln, damit auch kleine Regionen lesbar bleiben. */
const MIN_LANE = 16;
/** Flächen wirken gestaucht: Ein zehnmal so großes Reich wird nicht zehnmal so dick. */
const EXPONENT = 0.5;
/** Glättung der Fläche über so viele Stichjahre zu jeder Seite. */
const SMOOTH = 3;
/** Anfang und Ende laufen über so viele Stichjahre spitz zu. */
const TAPER = 3;
/** Abstand zwischen den Bahnen in Pixeln. */
export const LANE_GAP = 5;

/** Stichjahre an gleichmäßig verteilten Reglerpositionen, aufsteigend. */
export function sampleYears(n = SAMPLES): number[] {
  return Array.from({ length: n }, (_, i) => posToYear(i / (n - 1)));
}

/** Erstes Stichjahr ≥ y. */
export function sampleIndex(years: number[], y: number): number {
  let lo = 0;
  let hi = years.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (years[mid] < y) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Fläche einer Zivilisation in jedem Stichjahr. Sammelgebilde („(British Empire)“) enthalten ihre
 * Mitglieder schon, darum zählt das größere von beidem: Summe der Staaten oder größtes Sammelgebilde.
 */
export function civAreas(civ: CivData, rows: PolityRow[], years: number[]): number[] {
  const sum = new Array<number>(years.length).fill(0);
  const big = new Array<number>(years.length).fill(0);
  for (const r of rows) {
    if (r.civ !== civ.id || r.relation) continue;
    const collective = isCollective(r.name);
    for (let i = sampleIndex(years, r.from); i < years.length && years[i] <= r.to; i++) {
      if (collective) big[i] = Math.max(big[i], r.area);
      else sum[i] += r.area;
    }
  }
  return sum.map((s, i) => Math.max(s, big[i]));
}

export interface StreamBand<C extends CivData = CivData> {
  civ: C;
  /** Erstes und letztes Stichjahr, in dem die Zivilisation besteht. */
  i0: number;
  i1: number;
  /** Ober- und Unterkante in Pixeln, je Stichjahr. */
  top: number[];
  bottom: number[];
}

export interface StreamLane {
  region: RegionId;
  y0: number;
  y1: number;
}

export interface StreamLayout<C extends CivData = CivData> {
  years: number[];
  lanes: StreamLane[];
  bands: StreamBand<C>[];
}

/** Legt alle Bänder in eine Fläche der Höhe `height`. */
export function layoutStreams<C extends CivData>(
  civs: C[],
  rows: PolityRow[],
  height: number,
  n = SAMPLES,
): StreamLayout<C> {
  const years = sampleYears(n);

  // Rohe Dicke je Zivilisation und Stichjahr, noch ohne Maßstab
  const raw = civs.map((c) => {
    const areas = civAreas(c, rows, years).map((a) => a ** EXPONENT);
    const i0 = sampleIndex(years, c.from);
    let i1 = sampleIndex(years, c.to + 1) - 1;
    // Auch sehr kurze Zivilisationen bekommen zwei Stichjahre, sonst wären sie unsichtbar
    if (i1 <= i0) i1 = Math.min(n - 1, i0 + 1);
    return { c, areas, i0, i1 };
  });
  const maxArea = Math.max(1, ...raw.flatMap((r) => r.areas));
  // Je Stichjahr: Grundanteil (wird mit MIN_PX malgenommen) und Flächenanteil (mit dem Maßstab)
  const parts = raw.map(({ c, areas, i0, i1 }) => {
    const base = new Array<number>(n).fill(0);
    const area = new Array<number>(n).fill(0);
    for (let i = i0; i <= i1; i++) {
      let acc = 0;
      let cnt = 0;
      for (let j = Math.max(i0, i - SMOOTH); j <= Math.min(i1, i + SMOOTH); j++) {
        acc += areas[j];
        cnt++;
      }
      const ramp = 0.35 + 0.65 * Math.min(1, (Math.min(i - i0, i1 - i) + 1) / (TAPER + 1));
      base[i] = ramp;
      area[i] = (ramp * acc) / cnt / maxArea;
    }
    return { c, base, area, i0, i1 };
  });

  // Bahnen in der Reihenfolge der Regionen, je Region die Zivilisationen nach Beginn
  const lanesRaw = REGIONS.map((r) => ({
    region: r.id,
    members: parts.filter((x) => x.c.region === r.id).sort((a, b) => a.c.from - b.c.from),
  })).filter((l) => l.members.length);
  const free = Math.max(0, height - LANE_GAP * (lanesRaw.length - 1));
  // In kleinen Fenstern schrumpft auch die Mindesthöhe, damit alle Bahnen Platz haben
  const minLane = Math.min(MIN_LANE, (free / lanesRaw.length) * 0.75);

  // Eine Bahn ist so hoch wie ihr dichtester Moment, mindestens minLane
  const needOf = (members: typeof parts, unit: number, k: number) => {
    let need = minLane;
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (const m of members) t += m.base[i] * unit + m.area[i] * k;
      need = Math.max(need, t);
    }
    return need;
  };
  const total = (unit: number, k: number) => lanesRaw.reduce((t, l) => t + needOf(l.members, unit, k), 0);
  // Passt schon die Grunddicke nicht, wird sie so weit kleiner, dass sie passt
  let unit = MIN_PX;
  if (total(unit, 0) > free) {
    let a = 0;
    let b = MIN_PX;
    for (let step = 0; step < 30; step++) {
      const mid = (a + b) / 2;
      if (total(mid, 0) <= free) a = mid;
      else b = mid;
    }
    unit = a;
  }
  // Dann den größten Flächenmaßstab, der noch passt
  let lo = 0;
  let hi = free;
  for (let step = 0; step < 30; step++) {
    const mid = (lo + hi) / 2;
    if (total(unit, mid) <= free) lo = mid;
    else hi = mid;
  }
  const k = lo;
  const thick = (m: (typeof parts)[number], i: number) => m.base[i] * unit + m.area[i] * k;

  const lanes: StreamLane[] = [];
  const bands: StreamBand<C>[] = [];
  let y = 0;
  for (const l of lanesRaw) {
    const h = needOf(l.members, unit, k);
    lanes.push({ region: l.region, y0: y, y1: y + h });
    const center = y + h / 2;
    const tops = l.members.map(() => new Array<number>(n).fill(center));
    const bottoms = l.members.map(() => new Array<number>(n).fill(center));
    for (let i = 0; i < n; i++) {
      // Mittig gestapelt, die älteste Zivilisation oben
      let at = center - l.members.reduce((t, m) => t + thick(m, i), 0) / 2;
      l.members.forEach((m, j) => {
        tops[j][i] = at;
        at += thick(m, i);
        bottoms[j][i] = at;
      });
    }
    l.members.forEach((m, j) => bands.push({ civ: m.c, i0: m.i0, i1: m.i1, top: tops[j], bottom: bottoms[j] }));
    y += h + LANE_GAP;
  }
  return { years, lanes, bands };
}

/** Welche Zivilisation liegt bei Stichjahr `i` auf Höhe `y`? */
export function bandAt<C extends CivData>(layout: StreamLayout<C>, i: number, y: number): StreamBand<C> | undefined {
  return layout.bands.find((b) => i >= b.i0 && i <= b.i1 && y >= b.top[i] && y <= b.bottom[i]);
}
