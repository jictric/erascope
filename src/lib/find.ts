// Ein Suchfeld für alles: Jahre, Epochen, Zivilisationen und ihre Phasen, Bezugspunkte und die Staaten aus
// Cliopatria. Dazu das Jahr, in das ein Treffer springt, und was danach ausgewählt ist.
import { geoContains } from 'd3-geo';
import type { Polity, PolityRow } from './data';
import { searchEpochs, type EpochHit } from './epochs';
import { matchScore, midYear, normalize, search, type CivData, type Hit, type LonLat } from './history';
import { isCollective } from './names';
import type { Selection } from './url';
import { parseBornQuery, parseYear, validBorn } from './year';

export type Found =
  | Hit
  /** Eine Epoche oder ein Zeitabschnitt wie im Schulbuch: Mittelalter, Reformation. */
  | EpochHit
  | { type: 'polity'; polity: Polity; score: number }
  | { type: 'year'; year: number; score: number }
  /** Eine Lebenszeit: was seit diesem Geburtsjahr geschah. */
  | { type: 'life'; born: number; score: number };

/** Staaten aus Cliopatria zählen weniger als kuratierte Einträge mit gleich gutem Namen. */
const POLITY_WEIGHT = 0.75;

function polityScore(p: Polity, q: string): number {
  const best = Math.max(matchScore(normalize(p.label), q), matchScore(normalize(p.name), q));
  if (!best) return 0;
  // Größere Reiche sind bekannter: bis zu 8 Punkte, logarithmisch nach der größten Fläche
  const area = Math.max(...p.rows.map((r) => r.area));
  return best * POLITY_WEIGHT + Math.min(8, Math.max(0, Math.log10(area) - 3) * 2);
}

/** Durchsucht alles; ein erkanntes Jahr steht oben. */
export function find(query: string, polities: Iterable<Polity>, limit = 8): Found[] {
  const q = normalize(query);
  if (!q) return [];
  const out: Found[] = [];
  const year = parseYear(query);
  if (year !== null) out.push({ type: 'year', year, score: 200 });
  // „geboren 1990“ meint die Lebenszeit; eine Jahreszahl der letzten gut hundert Jahre bietet sie gleich darunter an
  const born = parseBornQuery(query);
  if (born !== null) out.push({ type: 'life', born, score: 210 });
  else if (year !== null && validBorn(year)) out.push({ type: 'life', born: year, score: 199 });
  out.push(...search(query, limit), ...searchEpochs(query));

  // Staaten mit gleichem Anzeigenamen nur einmal, Sammelgebilde („(Russian Federation)“) zuletzt
  type Entry = { p: Polity; score: number };
  const better = (a: Entry, b: Entry) =>
    isCollective(a.p.name) !== isCollective(b.p.name) ? !isCollective(a.p.name) : a.score > b.score;
  const seen = new Map<string, Entry>();
  for (const p of polities) {
    const e = { p, score: polityScore(p, q) };
    if (!e.score) continue;
    const old = seen.get(p.label);
    if (!old || better(e, old)) seen.set(p.label, e);
  }
  for (const { p, score } of seen.values()) out.push({ type: 'polity', polity: p, score });
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Jahr für „Zum Höhepunkt“: dort, wo die Zivilisation in ihrer Blüte am größten ist. */
export function peakYear(civ: CivData, rows: PolityRow[]): number | undefined {
  if (!civ.peak) return undefined;
  const [a, b] = civ.peak;
  let best: PolityRow | undefined;
  for (const r of rows)
    if (r.civ === civ.id && !r.relation && r.from <= b && r.to >= a && (!best || r.area > best.area)) best = r;
  if (!best) return midYear(civ.peak);
  return Math.min(b, Math.max(a, midYear([best.from, best.to])));
}

/** Das Jahr, in dem ein Staat am größten war. */
export function largestYear(p: Polity): number {
  const rows = p.rows.filter((r) => !r.relation);
  if (!rows.length) return midYear([p.from, p.to]);
  const best = rows.reduce((a, b) => (b.area > a.area ? b : a));
  return midYear([best.from, best.to]);
}

/** Wohin ein Treffer springt. */
export function foundYear(f: Found, rows: PolityRow[]): number {
  switch (f.type) {
    case 'year':
      return f.year;
    case 'civ':
      return peakYear(f.civ, rows) ?? midYear([f.civ.from, f.civ.to]);
    case 'phase':
      return midYear([f.phase.from, f.phase.to]);
    case 'ref':
      return midYear(f.ref.when);
    case 'polity':
      return largestYear(f.polity);
    case 'life':
      return f.born;
    case 'epoch':
      return f.epoch.show;
  }
}

/** Was nach dem Sprung ausgewählt ist. */
export function foundSelection(f: Found): Selection {
  switch (f.type) {
    case 'year':
      return null;
    case 'civ':
    case 'phase':
      return { kind: 'civ', id: f.civ.id };
    case 'ref':
      return { kind: 'ref', id: f.ref.id };
    case 'polity':
      return { kind: 'polity', name: f.polity.name };
    case 'life':
      return { kind: 'life', born: f.born };
    case 'epoch':
      return { kind: 'epoch', id: f.epoch.id };
  }
}

/** Abstände in Grad, in denen um einen Ort gesucht wird, der knapp neben jeder Fläche liegt. */
export const AROUND = [0.15, 0.35];

const boxes = new WeakMap<PolityRow, [number, number, number, number]>();

/** Rechteck in Längen- und Breitengraden (nur Außenringe), je Eintrag einmal berechnet. */
export function boxOf(r: PolityRow): [number, number, number, number] {
  let box = boxes.get(r);
  if (box) return box;
  box = [Infinity, Infinity, -Infinity, -Infinity];
  const g = r.feature.geometry;
  if (g && (g.type === 'Polygon' || g.type === 'MultiPolygon'))
    for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
      for (const [x, y] of poly[0]) {
        if (x < box[0]) box[0] = x;
        if (y < box[1]) box[1] = y;
        if (x > box[2]) box[2] = x;
        if (y > box[3]) box[3] = y;
      }
  boxes.set(r, box);
  return box;
}

/**
 * Der Staat, auf dessen Gebiet ein Ort in einem Jahr liegt. Cliopatria zeichnet Küsten gröber als Natural
 * Earth, darum fallen Hafenstädte (Lissabon, New York) oft knapp ins Meer; dann zählt der Staat, der die
 * meisten Punkte in einem kleinen Kreis um den Ort enthält. Liegt der Ort in mehreren Staaten, gewinnt einer
 * mit kuratierter Zivilisation, sonst der kleinste: Er ist der genauere.
 */
export function polityAt(rows: PolityRow[], at: LonLat, year: number): PolityRow | undefined {
  // Nur Staaten, deren Rechteck den Ort samt Suchkreis enthält, werden genau geprüft
  const m = AROUND[AROUND.length - 1] / Math.max(0.2, Math.cos((at[1] * Math.PI) / 180));
  const active = rows.filter((r) => {
    if (r.from > year || year > r.to || r.relation || isCollective(r.name)) return false;
    const [x0, y0, x1, y1] = boxOf(r);
    return at[0] >= x0 - m && at[0] <= x1 + m && at[1] >= y0 - m && at[1] <= y1 + m;
  });
  const best = (list: PolityRow[]) =>
    list.reduce<PolityRow | undefined>(
      (a, b) => (!a ? b : Boolean(b.civ) !== Boolean(a.civ) ? (b.civ ? b : a) : b.area < a.area ? b : a),
      undefined,
    );
  const here = active.filter((r) => geoContains(r.feature, at));
  if (here.length) return best(here);
  for (const d of AROUND) {
    const hits = new Map<PolityRow, number>();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const p: LonLat = [at[0] + (d * Math.cos(a)) / Math.cos((at[1] * Math.PI) / 180), at[1] + d * Math.sin(a)];
      for (const r of active) if (geoContains(r.feature, p)) hits.set(r, (hits.get(r) ?? 0) + 1);
    }
    if (!hits.size) continue;
    const most = Math.max(...hits.values());
    return best([...hits].filter(([, n]) => n === most).map(([r]) => r));
  }
  return undefined;
}
