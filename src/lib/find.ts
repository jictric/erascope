// Ein Suchfeld für alles: Jahre, Zivilisationen und ihre Phasen, Bezugspunkte und die Staaten aus
// Cliopatria. Dazu das Jahr, in das ein Treffer springt, und was danach ausgewählt ist.
import type { Polity, PolityRow } from './data';
import { midYear, normalize, search, type CivData, type Hit } from './history';
import { isCollective } from './names';
import type { Selection } from './url';
import { parseYear } from './year';

export type Found =
  | Hit
  | { type: 'polity'; polity: Polity; score: number }
  | { type: 'year'; year: number; score: number };

/** Staaten aus Cliopatria zählen weniger als kuratierte Einträge mit gleich gutem Namen. */
const POLITY_WEIGHT = 0.75;

function polityScore(p: Polity, q: string): number {
  let best = 0;
  for (const name of [normalize(p.label), normalize(p.name)]) {
    if (!name) continue;
    if (name === q) best = Math.max(best, 100);
    else if (name.startsWith(q)) best = Math.max(best, 80);
    else if (name.split(' ').some((w) => w.startsWith(q))) best = Math.max(best, 60);
    else if (q.length >= 3 && name.includes(q)) best = Math.max(best, 40);
  }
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
  out.push(...search(query, limit));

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
  }
}
