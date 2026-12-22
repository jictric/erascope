// Abstände in der Zeit: Vergleiche, die einen Zeitpunkt greifbar machen. „Für Kleopatra lag die
// Cheops-Pyramide so weit zurück wie für uns die Demokratie in Athen“, „Kleopatra lebte näher an der
// Mondlandung als an der Cheops-Pyramide“, „Rom hielt halb so lange wie das Alte Ägypten“.
// Das Panel zeigt sie als beschriftete Balken; hier stehen nur Punkte und Längen, keine Sätze.
import { civ as civById, civAt, civs, fame, midYear, refs, t, type CivData, type LonLat, type Ref } from './history';
import { tx } from './lang';
import type { Selection } from './url';
import { formatNumber, MAX_YEAR, MIN_YEAR, stepYear, yearsBetween } from './year';

/** Ein Punkt in der Zeit, mit Namen und, wenn es ihn auf der Karte gibt, einer Auswahl. */
export interface Mark {
  label: string;
  year: number;
  select?: Selection;
}

/** Ein Balken: von einem Punkt zum nächsten (oder ein Name allein), so viele Jahre lang. */
export interface Bar {
  parts: Mark[];
  years: number;
  /** Der Balken des gewählten Eintrags. */
  own?: boolean;
  /** Steht neben den Jahren, etwa „15 Leben“. */
  note?: string;
}

export type ComparisonType = 'same' | 'closer' | 'length' | 'lives';

export interface Comparison {
  type: ComparisonType;
  bars: Bar[];
}

/** Abstand zweier Jahre, immer positiv, ohne Jahr 0. */
const apart = (a: number, b: number) => Math.abs(a <= b ? yearsBetween(a, b) : yearsBetween(b, a));

/** Mindestabstand, ab dem „gleich weit zurück“ etwas sagt. */
const SAME_MIN = 100;
/** Bei „was näher liegt“: so weit muss das Alte zurückliegen, und das Neue muss modern sein. */
const CLOSER_MIN = 1000;
const CLOSER_MODERN = 1900;
/** Bezugspunkte aus dem Import taugen nur als Anker, wenn sie sehr bekannt sind. */
const ANCHOR_FAME = 120;
/** Eigene Einträge sind von Hand gewählt und gehen als Anker vor. */
const OWN_BONUS = 100;
/** Ab diesem Verhältnis lohnt der Vergleich zweier Dauern. */
const LENGTH_RATIO = 1.5;
/** Vorsprung für Zivilisationen aus derselben Region beim Vergleich der Dauer. */
const LENGTH_REGION_BONUS = 60;
/** Jahre je Generation. */
export const GENERATION = 25;

/** Wie weit ein Anker vom gesuchten Jahr abweichen darf: 3 %, mindestens 10 Jahre. */
const tolerance = (years: number) => Math.max(10, Math.round(years * 0.03));

interface Anchor {
  ref: Ref;
  mark: Mark;
  score: number;
  /** Die Zivilisation, zu der der Anker gehört oder bei der er lag. */
  home?: string;
}

/** So weit darf ein Eintrag ohne Zivilisation von einer entfernt sein, um ihr zugerechnet zu werden. */
const HOME_KM = 1500;

/** Entfernung zweier Orte in Kilometern. */
function km([lon1, lat1]: LonLat, [lon2, lat2]: LonLat): number {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

const homes = new Map<string, string | undefined>();

/**
 * Wozu ein Eintrag gehört: seine Zivilisation, sonst die nächste, die zu seiner Zeit in der Nähe bestand.
 * Ötzi lag damit nicht in der Steppe, Leonardo in Europa.
 */
function homeOf(r: Ref): string | undefined {
  if (r.civ) return r.civ;
  if (homes.has(r.id)) return homes.get(r.id);
  const year = midYear(r.when);
  let best: { id: string; d: number } | undefined;
  for (const c of civs) {
    if (c.from > year || year > c.to) continue;
    const d = km(r.at, civAt(c, year));
    if (d <= HOME_KM && (!best || d < best.d)) best = { id: c.id, d };
  }
  homes.set(r.id, best?.id);
  return best?.id;
}

const refMark = (r: Ref, year = midYear(r.when)): Mark => ({
  label: t(r.name),
  year,
  select: { kind: 'ref', id: r.id },
});
const civMark = (c: CivData): Mark => ({
  label: t(c.short ?? c.name),
  year: c.from,
  select: { kind: 'civ', id: c.id },
});
const today = (now: number): Mark => ({ label: tx('heute', 'today'), year: now });

let cache: { n: number; list: Anchor[] } | null = null;

/**
 * Punkte, an denen man sich festhalten kann: Ereignisse, Bauwerke und Erfindungen von kurzer Dauer,
 * dazu die eigenen Personen; aus dem Wikidata-Import nur Ereignisse und Bauwerke. Die bekanntesten zuerst.
 */
function anchors(): Anchor[] {
  if (cache?.n === refs.length) return cache.list;
  const list: Anchor[] = [];
  for (const r of refs) {
    const own = r.sitelinks === undefined;
    const f = fame('ref', r.id);
    if (!own && f < ANCHOR_FAME) continue;
    // Bei übernommenen Erfindungen geht es im Artikel um die Sache, nicht um den Moment („Fußball“)
    if (!own && r.kind === 'invention') continue;
    if (r.kind === 'person' ? !own : apart(r.when[0], r.when[1]) > 30) continue;
    list.push({ ref: r, mark: refMark(r), score: f + (own ? OWN_BONUS : 0), home: homeOf(r) });
  }
  list.sort((a, b) => b.score - a.score);
  cache = { n: refs.length, list };
  return list;
}

/** Der bekannteste Anker nah an einem Jahr. */
function nearest(year: number, tol: number, skip: Set<string>): Anchor | undefined {
  return anchors().find((a) => !skip.has(a.ref.id) && apart(a.mark.year, year) <= tol);
}

const regionOf = (civ: string | undefined) => (civ ? civById(civ)?.region : undefined);

/**
 * Etwas Altes, das für den Eintrag so weit zurücklag wie für uns etwas anderes. Das Alte kommt aus der
 * eigenen Welt, aus derselben Zivilisation oder Region: Für Caesar zählt Alexander, nicht Konfuzius.
 */
function same(subject: Mark, civ: string | undefined, skip: Set<string>, now: number): Comparison | null {
  const room = yearsBetween(MIN_YEAR, now);
  const region = regionOf(civ);
  const older = anchors()
    .filter((a) => !skip.has(a.ref.id) && a.mark.year < subject.year && apart(a.mark.year, subject.year) >= SAME_MIN)
    .filter((a) => !region || regionOf(a.home) === region)
    .map((a) => ({ a, score: a.score + (civ && a.home === civ ? 200 : region ? 100 : 0) }))
    .sort((x, y) => y.score - x.score);
  for (const { a } of older.slice(0, 40)) {
    const d = apart(a.mark.year, subject.year);
    if (d > room) continue;
    const b = nearest(stepYear(now, -d), tolerance(d), new Set([...skip, a.ref.id]));
    if (!b) continue;
    return {
      type: 'same',
      bars: [
        { parts: [a.mark, subject], years: d, own: true },
        { parts: [b.mark, today(now)], years: apart(b.mark.year, now) },
      ],
    };
  }
  return null;
}

/** Der Eintrag liegt näher an etwas Modernem als am Ältesten seiner eigenen Zivilisation. */
function closer(subject: Mark, civ: string | undefined, skip: Set<string>): Comparison | null {
  if (!civ) return null;
  const old = anchors()
    .filter((a) => a.home === civ && !skip.has(a.ref.id) && apart(a.mark.year, subject.year) >= CLOSER_MIN)
    .filter((a) => a.mark.year < subject.year)
    .sort((x, y) => x.mark.year - y.mark.year)[0];
  if (!old) return null;
  const back = apart(old.mark.year, subject.year);
  // Unter den sehr bekannten modernen Ankern der jüngste, der noch näher liegt
  const modern = anchors()
    .filter((a) => !skip.has(a.ref.id) && a.mark.year >= CLOSER_MODERN && a.mark.year > subject.year)
    .filter((a) => apart(subject.year, a.mark.year) < back)
    .filter((a, _, all) => a.score >= Math.min(200, all[0]?.score ?? 0))
    .sort((x, y) => y.mark.year - x.mark.year)[0];
  if (!modern) return null;
  return {
    type: 'closer',
    bars: [
      { parts: [old.mark, subject], years: back },
      { parts: [subject, modern.mark], years: apart(subject.year, modern.mark.year), own: true },
    ],
  };
}

/** Eine Dauer, verglichen mit einer anderen Zivilisation und mit der Zeit von etwas bis heute. */
function length(
  subject: Mark,
  years: number,
  other: CivData | undefined,
  skip: Set<string>,
  now: number,
): Comparison | null {
  const bars: Bar[] = [{ parts: [subject], years, own: true }];
  if (other) bars.push({ parts: [civMark(other)], years: duration(other) });
  if (years <= yearsBetween(MIN_YEAR, now)) {
    const b = nearest(stepYear(now, -years), tolerance(years), skip);
    if (b) bars.push({ parts: [b.mark, today(now)], years: apart(b.mark.year, now) });
  }
  return bars.length > 1 ? { type: 'length', bars } : null;
}

const duration = (c: CivData) => yearsBetween(c.from, c.to);

/**
 * Eine bekannte Zivilisation, die zur selben Zeit bestand, schon vergangen ist und deutlich länger oder
 * kürzer hielt; aus derselben Region bevorzugt. Für Rom das Alte Ägypten, für die Maya die Azteken.
 */
function contrast(c: CivData): CivData | undefined {
  const own = duration(c);
  const score = (o: CivData) => fame('civ', o.id) + (o.region === c.region ? LENGTH_REGION_BONUS : 0);
  return civs
    .filter((o) => o.id !== c.id && o.to < MAX_YEAR && o.from <= c.to && c.from <= o.to)
    .filter((o) => {
      const r = duration(o) / own;
      return r >= LENGTH_RATIO || r <= 1 / LENGTH_RATIO;
    })
    .sort((a, b) => score(b) - score(a))[0];
}

/** Vergleiche für einen Bezugspunkt. */
export function refDistances(r: Ref, now = new Date().getFullYear()): Comparison[] {
  const skip = new Set([r.id]);
  const subject = refMark(r);
  const home = homeOf(r);
  const near = closer(subject, home, skip);
  // Was „näher“ schon zeigt, kommt nicht noch einmal
  for (const b of near?.bars ?? []) for (const m of b.parts) if (m.select?.kind === 'ref') skip.add(m.select.id);
  const out = [near, same(subject, home, skip, now)];
  const span = apart(r.when[0], r.when[1]);
  // Lange Ereignisse und Bauzeiten: wie lange, im Vergleich zu heute. Lebenszeiten nicht, die kennt man.
  if (r.kind !== 'person' && span >= 30) out.push(length({ ...subject, year: r.when[0] }, span, undefined, skip, now));
  return out.filter((c): c is Comparison => c !== null);
}

/** Vergleiche für eine Zivilisation: ihre Dauer neben einer anderen und neben der Zeit bis heute. */
export function civDistances(c: CivData, now = new Date().getFullYear()): Comparison[] {
  const out = length(civMark(c), duration(c), contrast(c), new Set(), now);
  return out ? [out] : [];
}

/** Wie oft ein Leben zurückreicht: einmal in die Neuzeit, einmal ins Altertum, einmal noch weiter. */
const LIVES_BANDS: [number, number][] = [
  [4, 25],
  [25, 100],
  [100, Infinity],
];

/**
 * Vergleiche für ein Leben: was bei der Geburt so weit zurücklag wie die Geburt heute (für 1990 der
 * Koreakrieg), und wie viele Leben dieser Länge bis zu bekannten Dingen zurückreichen.
 */
export function lifeDistances(born: number, now = new Date().getFullYear()): Comparison[] {
  const age = now - born;
  const out: Comparison[] = [];
  const birth: Mark = { label: tx('deine Geburt', 'your birth'), year: born };
  if (age >= 5) {
    // Enger als bei den Bezugspunkten: Bei 36 Jahren sind zwei Jahre Abweichung schon viel
    const b = nearest(born - age, Math.max(1, Math.round(age * 0.06)), new Set());
    if (b)
      out.push({
        type: 'same',
        bars: [
          { parts: [b.mark, birth], years: apart(b.mark.year, born) },
          { parts: [birth, today(now)], years: age, own: true },
        ],
      });
  }
  if (age >= 3) {
    const bars: Bar[] = [{ parts: [birth, today(now)], years: age, own: true }];
    for (const [lo, hi] of LIVES_BANDS) {
      const a = anchors().find((x) => {
        if (x.mark.year >= born) return false;
        const n = apart(x.mark.year, now) / age;
        return n >= lo && n < hi;
      });
      if (!a) continue;
      const years = apart(a.mark.year, now);
      const n = Math.round(years / age);
      bars.push({
        parts: [a.mark, today(now)],
        years,
        note: tx(`${formatNumber(n)} Leben`, `${formatNumber(n)} lives`),
      });
    }
    if (bars.length > 1) out.push({ type: 'lives', bars });
  }
  return out;
}

/** Wie lange etwas her ist, in Jahren und Generationen. */
export function ago(year: number, now = new Date().getFullYear()): { years: number; generations: number } {
  const years = apart(year, now);
  return { years, generations: Math.round(years / GENERATION) };
}

/** Rund gesagt: unter 100 genau, bis 1.000 auf zehn, darüber auf hundert Jahre. */
export function roundYears(n: number): number {
  if (n < 100) return n;
  if (n < 1000) return Math.round(n / 10) * 10;
  return Math.round(n / 100) * 100;
}
