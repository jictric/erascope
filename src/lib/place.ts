// Wer herrschte hier? Alle Staaten, die einen Ort im Lauf der Zeit bedeckten, als Folge ohne Überlappung.
// Grundlage sind die Kartenstände aus Cliopatria; Sammelgebilde und Beziehungen zählen nicht.
import type { Position } from 'geojson';
import type { PolityRow } from './data';
import { AROUND, boxOf } from './find';
import type { LonLat } from './history';
import { astro, fromAstro } from './lifestory';
import { isCollective } from './names';
import { MAX_YEAR } from './year';

export interface Ruler {
  /** Cliopatria-Name des Staats; fehlt in einer Zeit, in der kein Staat den Ort bedeckt. */
  name?: string;
  from: number;
  to: number;
}

/** Kürzere Lücken zeigt die Liste nicht: Zwischen zwei Kartenständen liegen oft ein paar leere Jahre. */
const MIN_GAP = 10;

interface Span {
  name?: string;
  /** Durchgehende Jahre (ohne Lücke bei Christi Geburt), b ausschließlich. */
  a: number;
  b: number;
}

export interface Part {
  box: [number, number, number, number];
  rings: Position[][];
  /** Ungefähre Fläche in km² (Außenring, eben gerechnet). */
  km2: number;
}

/**
 * Splitter großer Staaten zählen nicht: Cliopatria hat etwa 1936 bis 1944 ein Stück „Nazi Germany“ von 7 mal 7 km
 * mitten in Istanbul, die Türkei dort ein Loch. Kleinstaaten wie der Vatikan sind eigene Einträge und bleiben.
 */
export const SCRAP_KM2 = 100;
export const BIG_KM2 = 10_000;
const KM_PER_DEG = 111.32;

const parts = new WeakMap<PolityRow, Part[]>();

/** Die Teilflächen eines Stands mit ihrem Rechteck, je Stand einmal berechnet. */
export function partsOf(r: PolityRow): Part[] {
  let list = parts.get(r);
  if (list) return list;
  const g = r.feature.geometry;
  const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
  list = polys.map((rings) => {
    const box: Part['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of rings[0]) {
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
    let twice = 0;
    const ring = rings[0];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) twice += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
    const cos = Math.cos((((box[1] + box[3]) / 2) * Math.PI) / 180);
    return { box, rings, km2: (Math.abs(twice) / 2) * cos * KM_PER_DEG ** 2 };
  });
  parts.set(r, list);
  return list;
}

/**
 * Liegt der Ort im Stand? Eben gerechnet (Strahl nach Osten, gerade-ungerade über alle Ringe samt Löchern),
 * nicht auf der Kugel wie `geoContains`: Für einen Punkt genügt das und ist ein Vielfaches schneller, denn
 * die meisten Teilflächen scheiden schon am Rechteck aus.
 */
export function contains(r: PolityRow, [px, py]: LonLat): boolean {
  let inside = false;
  const big = r.area > BIG_KM2;
  for (const { box, rings, km2 } of partsOf(r)) {
    if (px < box[0] || px > box[2] || py < box[1] || py > box[3]) continue;
    if (big && km2 < SCRAP_KM2) continue;
    for (const ring of rings)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
  }
  return inside;
}

const start = (r: PolityRow) => astro(r.from);
const end = (r: PolityRow) => astro(r.to) + 1;

/** Punkte im Kreis um einen Ort, innen zuerst; in Ost-West-Richtung nach der Breite gestreckt. */
function ring(at: LonLat): LonLat[][] {
  const stretch = 1 / Math.max(0.2, Math.cos((at[1] * Math.PI) / 180));
  return AROUND.map((d) =>
    Array.from({ length: 8 }, (_, k): LonLat => {
      const a = (k * Math.PI) / 4;
      return [at[0] + d * Math.cos(a) * stretch, at[1] + d * Math.sin(a)];
    }),
  );
}

/**
 * Alle Herrscher über einen Ort, in zeitlicher Folge. Wo mehrere Staaten den Ort bedecken, gilt der kleinste,
 * er ist der genauere (ein Fürstentum im Reich). Cliopatria zeichnet Küsten grob: Deckt in einer Zeit kein Stand
 * den Ort selbst, zählt der Staat, der die meisten Punkte in einem kleinen Kreis um ihn enthält, wie bei
 * `polityAt`. Aufeinanderfolgende Stände desselben Staats werden eins; Lücken von mindestens zehn Jahren stehen
 * als eigene Zeile ohne Namen da, auch nach dem letzten Staat bis heute.
 */
export function rulersAt(rows: PolityRow[], at: LonLat): Ruler[] {
  const m = AROUND[AROUND.length - 1] / Math.max(0.2, Math.cos((at[1] * Math.PI) / 180));
  const near = rows.filter((r) => {
    if (r.relation || isCollective(r.name)) return false;
    const [x0, y0, x1, y1] = boxOf(r);
    return at[0] >= x0 - m && at[0] <= x1 + m && at[1] >= y0 - m && at[1] <= y1 + m;
  });
  const here = near.filter((r) => contains(r, at));

  // Den Kreis nur für Stände prüfen, die in eine Zeit ohne eigenen Treffer reichen
  const union: [number, number][] = [];
  for (const r of [...here].sort((x, y) => start(x) - start(y))) {
    const last = union[union.length - 1];
    if (last && start(r) <= last[1]) last[1] = Math.max(last[1], end(r));
    else union.push([start(r), end(r)]);
  }
  const covered = (r: PolityRow) => union.some(([a, b]) => a <= start(r) && end(r) <= b);
  const open = near.filter((r) => !here.includes(r) && !covered(r));
  const hits = new Map<PolityRow, number>();
  if (open.length) {
    ring(at).forEach((points, i) => {
      // Der innere Kreis zählt doppelt: Er liegt näher am Ort
      const weight = AROUND.length - i;
      for (const p of points) for (const r of open) if (contains(r, p)) hits.set(r, (hits.get(r) ?? 0) + weight);
    });
  }

  const cands = [...here, ...hits.keys()];
  const cuts = [...new Set(cands.flatMap((r) => [start(r), end(r)]))].sort((x, y) => x - y);
  const spans: Span[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i];
    const active = (r: PolityRow) => start(r) <= a && a < end(r);
    let pick = here.filter(active).sort((x, y) => x.area - y.area)[0];
    if (!pick)
      pick = [...hits]
        .filter(([r]) => active(r))
        .sort(([x, nx], [y, ny]) => ny - nx || x.area - y.area)[0]?.[0];
    const last = spans[spans.length - 1];
    if (last && last.name === pick?.name) last.b = cuts[i + 1];
    else spans.push({ name: pick?.name, a, b: cuts[i + 1] });
  }

  // Kurze Lücken fallen weg; liegt derselbe Staat davor und danach, wird er wieder eins
  const out: Span[] = [];
  for (const s of spans) {
    if (!s.name && s.b - s.a < MIN_GAP) continue;
    const last = out[out.length - 1];
    if (last && last.name === s.name) last.b = s.b;
    else out.push({ ...s });
  }
  while (out.length && !out[0].name) out.shift();
  const final = out[out.length - 1];
  if (final?.name && final.b <= astro(MAX_YEAR) + 1 - MIN_GAP) out.push({ a: final.b, b: astro(MAX_YEAR) + 1 });
  else if (final && !final.name) final.b = astro(MAX_YEAR) + 1;
  return out.map((s) => ({ ...(s.name ? { name: s.name } : {}), from: fromAstro(s.a), to: fromAstro(s.b - 1) }));
}

/** Wer im Jahr `year` herrschte, oder undefined. */
export function rulerIn(rulers: Ruler[], year: number): Ruler | undefined {
  return rulers.find((r) => r.from <= year && year <= r.to);
}

/** Zuletzt gefragte Orte: Karte und Panel fragen denselben Ort in jedem Jahr wieder. */
const recent = new Map<string, Ruler[]>();
let recentRows: PolityRow[] | null = null;

/** Wie `rulersAt`, aber je Ort nur einmal gerechnet. */
export function placeRulers(rows: PolityRow[], at: LonLat): Ruler[] {
  if (recentRows !== rows) {
    recent.clear();
    recentRows = rows;
  }
  const key = at.join(',');
  let list = recent.get(key);
  if (!list) {
    list = rulersAt(rows, at);
    if (recent.size >= 20) recent.delete(recent.keys().next().value!);
    recent.set(key, list);
  }
  return list;
}
