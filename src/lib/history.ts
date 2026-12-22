// Zivilisationen und Bezugspunkte: die Einheiten, mit denen Erascope Zeiten ins Verhältnis setzt.
// Die Daten liegen in src/data, die Bekanntheit kommt aus src/data/wikidata.json (npm run wikidata).

import civsJson from '../data/civilizations.json';
import refsJson from '../data/references.json';
import wikidataJson from '../data/wikidata.json';
import { LANG, tx, type Lang } from './lang';
import { formatSpan, formatWhen, yearsBetween } from './year';

/** Text in mehreren Sprachen. Deutsch ist Pflicht, fehlt Englisch, steht dort der deutsche Text; ein leerer englischer Text heißt „keiner“. */
export interface Text {
  de: string;
  en?: string;
}

export function t(text: Text | undefined, lang: Lang = LANG): string {
  if (!text) return '';
  // Ein leerer Text heißt: In dieser Sprache gibt es keinen, etwa bei einer fehlenden Wikidata-Beschreibung
  return text[lang] ?? text.de;
}

/** [Länge, Breite] in Grad. */
export type LonLat = [number, number];

export type RegionId =
  | 'north-america'
  | 'mesoamerica'
  | 'andes'
  | 'europe'
  | 'africa'
  | 'near-east'
  | 'steppe'
  | 'south-asia'
  | 'east-asia'
  | 'southeast-asia'
  | 'oceania';

/** Regionen in der Reihenfolge der Ströme, grob von West nach Ost. */
export const REGIONS: { id: RegionId; name: Text }[] = [
  { id: 'north-america', name: { de: 'Nordamerika', en: 'North America' } },
  { id: 'mesoamerica', name: { de: 'Mesoamerika', en: 'Mesoamerica' } },
  { id: 'andes', name: { de: 'Anden', en: 'Andes' } },
  { id: 'europe', name: { de: 'Europa', en: 'Europe' } },
  { id: 'africa', name: { de: 'Afrika', en: 'Africa' } },
  { id: 'near-east', name: { de: 'Naher Osten', en: 'Near East' } },
  { id: 'steppe', name: { de: 'Steppe', en: 'Steppe' } },
  { id: 'south-asia', name: { de: 'Südasien', en: 'South Asia' } },
  { id: 'east-asia', name: { de: 'Ostasien', en: 'East Asia' } },
  { id: 'southeast-asia', name: { de: 'Südostasien', en: 'Southeast Asia' } },
  { id: 'oceania', name: { de: 'Ozeanien', en: 'Oceania' } },
];

export function regionName(id: RegionId): string {
  return t(REGIONS.find((r) => r.id === id)?.name);
}

export interface Phase {
  name: Text;
  from: number;
  to: number;
  /** Jahre sind ungefähr. */
  approx?: boolean;
  /** Was die Phase ausmacht und wie weit die Zivilisation war. */
  text: Text;
  /** Mittelpunkt in dieser Phase, falls er sich verschiebt (neue Hauptstadt). */
  at?: LonLat;
}

/** Ein Cliopatria-Staat, der zur Zivilisation gehört, wahlweise nur in einem Zeitfenster. */
export type StateRef = string | { name: string; from?: number; to?: number };

export interface CivData {
  id: string;
  name: Text;
  /** Kurzname für die Karte. */
  short?: Text;
  region: RegionId;
  from: number;
  to: number;
  /** Der Beginn ist ungefähr. */
  approx?: boolean;
  /** Höhepunkt als Zeitspanne. */
  peak?: [number, number];
  /** Mittelpunkt für Karten und Punkte, wenn es keine Grenzen gibt. */
  at: LonLat;
  capital?: Text;
  summary: Text;
  phases: Phase[];
  wiki: { en: string; de?: string };
  /** Weitere Namen für die Suche. */
  aka?: string[];
  /** Cliopatria-Staaten mit genauem Namen. */
  states?: StateRef[];
  /** Cliopatria-Staaten per Muster (für viele kleine Stadtstaaten). */
  match?: string[];
  exclude?: string[];
  /**
   * 'civ': Auf der Karte heißen alle Staaten wie die Zivilisation und teilen eine Farbe
   * (z. B. die Maya-Stadtstaaten). Sonst behält jeder Staat Namen und Farbe.
   */
  map?: 'civ' | 'states';
}

export type RefKind = 'building' | 'person' | 'invention' | 'event';

export const KIND_NAMES: Record<RefKind, Text> = {
  building: { de: 'Bauwerk', en: 'Building' },
  person: { de: 'Person', en: 'Person' },
  invention: { de: 'Erfindung', en: 'Invention' },
  event: { de: 'Ereignis', en: 'Event' },
};

export interface Ref {
  id: string;
  kind: RefKind;
  name: Text;
  aka?: string[];
  /** Personen: Lebenszeit. Bauwerke: Bauzeit. Ereignisse: Dauer. Gleiche Jahre: ein Zeitpunkt. */
  when: [number, number];
  approx?: boolean;
  at: LonLat;
  place: Text;
  text: Text;
  civ?: string;
  wiki: { en?: string; de?: string };
  /** Nur bei Einträgen aus dem Wikidata-Import: Zahl der Sprachausgaben, als Maß für Bekanntheit. */
  sitelinks?: number;
  /** Personen, die noch leben: when endet dann mit dem letzten Jahr der Karte. */
  alive?: boolean;
  /** Personen, die nach dem letzten Jahr der Karte starben: ihr Todesjahr, when endet mit der Karte. */
  died?: number;
  /** Personen, die man nicht ab dem 20. Geburtstag kannte: ab wann (aus dem ersten bekannten Amt oder von Hand). */
  known?: number;
}

/** Zeit eines Bezugspunkts zum Anzeigen: „geb. 1955“ für Lebende, sonst Spanne oder Zeitpunkt. */
export function refWhen(r: Ref): string {
  if (r.alive) return `${tx('geb.', 'born')} ${r.when[0]}`;
  if (r.died) return formatSpan(r.when[0], r.died, r.approx);
  return formatWhen(r.when, r.approx);
}

export interface WikidataEntry {
  qid: string;
  /** Anzahl der Wikipedia-Sprachausgaben mit einem Artikel. */
  sitelinks: number;
  de?: string;
}

const wikidata = wikidataJson as Record<string, WikidataEntry>;

export const civs = civsJson as CivData[];
/** Die eigenen Bezugspunkte; die aus Wikidata kommen mit `addRefs` dazu, sobald sie geladen sind. */
export const refs: Ref[] = [...(refsJson as Ref[])];

const civById = new Map(civs.map((c) => [c.id, c]));
const refById = new Map(refs.map((r) => [r.id, r]));

/** Bezugspunkte aus dem Wikidata-Import dazunehmen. Eigene gehen vor. */
export function addRefs(list: Ref[]): void {
  for (const r of list) {
    if (refById.has(r.id)) continue;
    refs.push(r);
    refById.set(r.id, r);
  }
  index = null;
}

export const civ = (id: string) => civById.get(id);
export const ref = (id: string) => refById.get(id);

export function wikidataFor(kind: 'civ' | 'ref', id: string): WikidataEntry | undefined {
  return wikidata[`${kind}:${id}`];
}

/** Bekanntheit: Zahl der Wikipedia-Sprachen. Fehlt der Wert, zählt der Eintrag als wenig bekannt. */
export function fame(kind: 'civ' | 'ref', id: string): number {
  return wikidataFor(kind, id)?.sitelinks ?? (kind === 'ref' ? refById.get(id)?.sitelinks : undefined) ?? 0;
}

/** Deutscher Wikipedia-Titel: von Hand gesetzt oder aus Wikidata. */
export function deTitle(kind: 'civ' | 'ref', item: { id: string; wiki: { de?: string } }): string | undefined {
  return item.wiki.de ?? wikidataFor(kind, item.id)?.de;
}

export function spans(a: readonly [number, number], year: number): boolean {
  return a[0] <= year && year <= a[1];
}

export function civsAt(year: number): CivData[] {
  return civs.filter((c) => c.from <= year && year <= c.to);
}

/** Die Phase, in der sich die Zivilisation im Jahr befindet; bei Überschneidung die jüngere. */
export function phaseAt(c: CivData, year: number): Phase | undefined {
  let found: Phase | undefined;
  for (const p of c.phases) if (p.from <= year && year <= p.to) found = p;
  return found;
}

export function inPeak(c: CivData, year: number): boolean {
  return c.peak !== undefined && spans(c.peak, year);
}

/** Mittelpunkt im Jahr: der der Phase, sonst der der Zivilisation. */
export function civAt(c: CivData, year: number): LonLat {
  return phaseAt(c, year)?.at ?? c.at;
}

/** Bezugspunkte, deren Zeit sich mit [from, to] überschneidet. */
export function refsBetween(from: number, to: number): Ref[] {
  return refs.filter((r) => r.when[0] <= to && r.when[1] >= from);
}

/** Mitte einer Zeitspanne, ohne Jahr 0. */
export function midYear([a, b]: readonly [number, number]): number {
  const astro = (y: number) => (y < 0 ? y + 1 : y);
  const m = Math.round((astro(a) + astro(b)) / 2);
  return m <= 0 ? m - 1 : m;
}

/** Abstand zweier Jahre in Jahren, immer positiv. */
export function yearsApart(a: number, b: number): number {
  return Math.abs(a <= b ? yearsBetween(a, b) : yearsBetween(b, a));
}

/** Dauer einer Zivilisation in Jahren. */
export function duration(c: CivData): number {
  return yearsBetween(c.from, c.to);
}

// --- Suche ----------------------------------------------------------------------------------

export type HitTarget =
  { type: 'civ'; civ: CivData } | { type: 'phase'; civ: CivData; phase: Phase } | { type: 'ref'; ref: Ref };

export type Hit = HitTarget & { score: number };

/** Kleinbuchstaben, ohne Akzente und Satzzeichen: „Chichén Itzá“ → „chichen itza“. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`´]/g, '')
    .replace(/[^a-z0-9ß]+/g, ' ')
    .trim();
}

/**
 * Wie gut passt ein Name zur Anfrage: ganz, als erste ganze Wörter, als ganzes Wort irgendwo, am Anfang, am
 * Wortanfang oder irgendwo. Ganze Wörter gehen vor angefangenen: „Hitler“ findet erst Adolf Hitler, dann den
 * Hitlerputsch.
 */
export function matchScore(name: string, q: string): number {
  if (!name) return 0;
  if (name === q) return 100;
  if (name.startsWith(q)) return name[q.length] === ' ' ? 90 : 80;
  if (` ${name} `.includes(` ${q} `)) return 85;
  const words = name.split(' ');
  if (words.some((w) => w.startsWith(q))) return 60;
  // Mehrere Wörter in beliebiger Reihenfolge, jedes als Wortanfang: „battle hastings“, „tang dynast“
  const parts = q.split(' ');
  if (parts.length > 1 && parts.every((p) => words.some((w) => w.startsWith(p)))) return 50;
  if (q.length >= 3 && name.includes(q)) return 40;
  return 0;
}

/** Ab dieser Passung trifft die Anfrage ganze Wörter (siehe matchScore). */
const WHOLE_WORDS = 85;
/**
 * Bei Personen zählt ein angefangenes Wort weniger: „Rom“ soll nicht Romain Rolland und Roman Polański vor das
 * Kolosseum bringen. Ein angefangener Name am Anfang („Napo“) zählt mehr als eines mitten im Namen („Rolla“), so
 * findet sich Napoleon beim Tippen gleich hinter den Napoleonischen Kriegen.
 */
const PERSON_PARTIAL = { start: 0.85, inside: 0.6 };
/** Passung, wenn der Name mit der Anfrage anfängt, aber nicht mit einem ganzen Wort (siehe matchScore). */
const NAME_START = 80;
/**
 * Der Nachname einer Person ist fast ihr Name: „Hitler“ findet Adolf Hitler vor „Hitler wird Reichskanzler“. Ein
 * Herkunftsname ist keiner: „Rom“ findet nicht Clemens von Rom vor dem Kolosseum.
 */
const SURNAME = 95;
const BY_PLACE = /\s(?:von|aus|of|from)$/;

function isSurname(name: string, q: string): boolean {
  return name.endsWith(` ${q}`) && !BY_PLACE.test(name.slice(0, -q.length - 1));
}
/** Von Hand gesetzte weitere Namen sind verlässlich, die aus Wikidata enthalten Spitznamen („Napoleon of Protection“). */
const OWN_AKA = 0.9;
const IMPORTED_AKA = 0.8;
/**
 * Von Hand gewählte Einträge (Zivilisationen und eigene Bezugspunkte) gehen bei gleicher Passung vor: Alexander der
 * Große vor Alexander Puschkin.
 */
const OWN_BONUS = 4;
/** Ein Ort, an dem etwas liegt: „Rom“ findet das Kolosseum. Personen sind dort nur geboren, das zählt weniger. */
const PLACE = { exact: 85, word: 70, person: 0.8 };
/** Englischer Plural: „Incas“, „Crusades“ finden Inka und Kreuzzug, etwas schwächer als ein genauer Treffer. */
const PLURAL = 0.95;

interface Entry {
  hit: HitTarget;
  names: [string, number][];
  /** Orte, normalisiert: ganz und der erste Teil vor dem Komma („rom italien“, „rom“). */
  places: string[];
  person: boolean;
  bonus: number;
  fame: number;
}

let index: Entry[] | null = null;

function buildIndex(): Entry[] {
  const names = (main: Text, aka: string[] = [], akaWeight = OWN_AKA, short?: Text): [string, number][] => [
    [normalize(main.de), 1],
    ...(main.en ? ([[normalize(main.en), 1]] as [string, number][]) : []),
    ...(short ? [short.de, short.en ?? ''].filter(Boolean).map((n): [string, number] => [normalize(n), 1]) : []),
    ...aka.map((a): [string, number] => [normalize(a), akaWeight]),
  ];
  const placesOf = (p: Text) =>
    [p.de, p.en ?? ''].filter(Boolean).flatMap((x) => [normalize(x), normalize(x.split(',')[0])]);
  const list: Entry[] = [];
  for (const c of civs) {
    const base = { places: [], person: false, bonus: OWN_BONUS, fame: fame('civ', c.id) };
    list.push({ ...base, hit: { type: 'civ', civ: c }, names: names(c.name, c.aka, OWN_AKA, c.short) });
    for (const p of c.phases)
      list.push({
        ...base,
        hit: { type: 'phase', civ: c, phase: p },
        names: names(p.name).map(([n]): [string, number] => [n, 0.85]),
      });
  }
  for (const r of refs) {
    const own = r.sitelinks === undefined;
    list.push({
      hit: { type: 'ref', ref: r },
      names: names(r.name, r.aka, own ? OWN_AKA : IMPORTED_AKA),
      places: placesOf(r.place),
      person: r.kind === 'person',
      bonus: own ? OWN_BONUS : 0,
      fame: fame('ref', r.id),
    });
  }
  return list;
}

/** Wie gut eine Anfrage zu einem Eintrag passt, über Namen und Ort. */
function entryScore(e: Entry, q: string): number {
  let best = 0;
  for (const [n, w] of e.names) {
    const m = e.person && isSurname(n, q) ? Math.max(SURNAME, matchScore(n, q)) : matchScore(n, q);
    const partial = m === NAME_START ? PERSON_PARTIAL.start : PERSON_PARTIAL.inside;
    best = Math.max(best, (e.person && m < WHOLE_WORDS ? m * partial : m) * w);
  }
  for (const p of e.places) {
    const m = p === q ? PLACE.exact : ` ${p} `.includes(` ${q} `) ? PLACE.word : 0;
    best = Math.max(best, e.person ? m * PLACE.person : m);
  }
  return best;
}

/** Findet Zivilisationen, Phasen und Bezugspunkte. Bei gleicher Passung gewinnt das Bekanntere. */
export function search(query: string, limit = 8): Hit[] {
  const q = normalize(query);
  if (!q) return [];
  index ??= buildIndex();
  const singular = q.length > 3 && q.endsWith('s') && !q.endsWith('ss') ? q.slice(0, -1) : undefined;
  const hits: Hit[] = [];
  for (const e of index) {
    const best = Math.max(entryScore(e, q), singular ? entryScore(e, singular) * PLURAL : 0);
    if (best > 0) hits.push({ ...e.hit, score: best + e.bonus + (Math.min(e.fame, 350) / 350) * 10 });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
