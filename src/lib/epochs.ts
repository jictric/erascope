// Epochen, wie Schulbücher die Geschichte einteilen: die fünf Hauptepochen stehen auf dem Zeitregler, sie
// und ihre Zeitabschnitte (Völkerwanderung, Reformation, Industrialisierung …) findet die Suche. Die Einteilung
// kommt aus der Geschichte Europas; das Panel zeigt darum auch, was zur selben Zeit anderswo war.
import epochsJson from '../data/epochs.json';
import {
  civs,
  fame,
  matchScore,
  normalize,
  ref,
  refs,
  t,
  type CivData,
  type LonLat,
  type Ref,
  type Text,
} from './history';
import { LANG, tx } from './lang';
import { CIRCA, MAX_YEAR, MIN_YEAR } from './year';

export interface Epoch {
  id: string;
  name: Text;
  /** Kurzname, wenn der volle Name auf dem Regler keinen Platz hat. */
  short?: Text;
  /** Hauptepoche: steht auf dem Regler. */
  band?: boolean;
  /** Zeitabschnitt innerhalb dieser Epoche. */
  parent?: string;
  /** Übliche Grenzen, immer ungefähr. Bis MAX_YEAR heißt: bis heute. */
  from: number;
  to: number;
  /** Ein Anfang weit vor der Karte, in Worten: „vor 2,6 Millionen Jahren“. */
  since?: Text;
  /** Wo diese Einteilung gilt. */
  where: Text;
  text: Text;
  /** Das Jahr, das die Karte zeigt, wenn man die Epoche wählt. */
  show: number;
  /** Blickpunkt der Karte und Mitte der Gegend, aus der die Ereignisse kommen; ohne die ganze Welt. */
  at?: LonLat;
  /** Weitere Namen für die Suche, auch Stichwörter wie „Ritter“. */
  aka?: string[];
  /**
   * Von Hand gewählte Bezugspunkte (IDs, auch Wikidata-IDs der importierten), die für die Epoche stehen und
   * zuerst genannt werden: Bekanntheit allein brächte in die NS-Zeit Hitchcock statt Anne Frank.
   */
  keys?: string[];
}

export const epochs = epochsJson as Epoch[];
const byId = new Map(epochs.map((e) => [e.id, e]));
export const epoch = (id: string) => byId.get(id);

/** Die Hauptepochen in ihrer Folge, wie der Regler sie zeigt. */
export const BAND = epochs.filter((e) => e.band).sort((a, b) => a.from - b.from);

/** Die Hauptepoche, in der ein Jahr liegt. Eine Grenze gehört zur folgenden Epoche. */
export function bandAt(year: number): Epoch {
  return BAND.find((e) => year < e.to) ?? BAND[BAND.length - 1];
}

/** Die Zeitabschnitte einer Epoche, nach Beginn geordnet. */
export function partsOf(e: Epoch): Epoch[] {
  return epochs.filter((x) => x.parent === e.id).sort((a, b) => a.from - b.from || a.to - b.to);
}

/** „Epoche“ oder, innerhalb einer Epoche, „Zeitabschnitt“. */
export const epochKind = (e: Epoch) => (e.parent ? tx('Zeitabschnitt', 'Period') : tx('Epoche', 'Epoch'));

const yearText = (y: number) => (y < 0 ? `${-y} ${tx('v. Chr.', 'BC')}` : String(y));

/** Zeitspanne zum Lesen: „ca. 500 – 1500“, „vor 2,6 Millionen Jahren – 2200 v. Chr.“, „ca. 1800 – heute“. */
export function epochSpan(e: Epoch): string {
  const a = e.since ? t(e.since) : CIRCA[LANG] + yearText(e.from);
  const b = e.to >= MAX_YEAR ? tx('heute', 'today') : yearText(e.to);
  return `${a} – ${b}`;
}

// --- Suche ----------------------------------------------------------------------------------

/** Eine Epoche steht vor gleich gut passenden Einträgen: Wer „Antike“ sucht, meint die Epoche. */
const EPOCH_BONUS = 12;

export interface EpochHit {
  type: 'epoch';
  epoch: Epoch;
  score: number;
}

export function searchEpochs(query: string): EpochHit[] {
  const q = normalize(query);
  if (!q) return [];
  const out: EpochHit[] = [];
  for (const e of epochs) {
    const names: [string, number][] = [
      [normalize(e.name.de), 1],
      [normalize(e.name.en ?? ''), 1],
      ...(e.aka ?? []).map((a): [string, number] => [normalize(a), 0.9]),
    ];
    const best = Math.max(...names.map(([n, w]) => matchScore(n, q) * w));
    if (best > 0) out.push({ type: 'epoch', epoch: e, score: best + EPOCH_BONUS });
  }
  return out;
}

// --- Was in der Epoche geschah ---------------------------------------------------------------

/** Um diesen Ort herum, in Kilometern, liegen die Ereignisse einer Epoche, die für eine Gegend gilt. */
const AROUND_KM = 2600;
/** Weniger Ereignisse in der Gegend: Dann kommen die bekanntesten aus aller Welt dazu. */
const MIN_NEAR = 5;
/** So viele von Hand gewählte Menschen genügen einer Epoche. */
const PEOPLE_KEYED = 4;

function km([lon1, lat1]: LonLat, [lon2, lat2]: LonLat): number {
  const r = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Wann jemand in einer Zeit wirkte: mit etwa 35, sonst zählte Luther (geboren 1483) nicht zur Reformation. */
const anchor = (r: Ref) => (r.kind === 'person' ? Math.min(r.when[1], r.when[0] + 35) : r.when[0]);

/**
 * Die bekanntesten Bezugspunkte einer Epoche, über ihre Dauer verteilt: Die Zeit wird in gleiche Stücke
 * geteilt, reihum kommt aus jedem Stück das nächstbekannte. Neuere Ereignisse haben mehr Sprachausgaben und
 * drängten sonst die frühen Jahrhunderte hinaus.
 */
function spread(list: Ref[], from: number, to: number, limit: number, bins = 6): Ref[] {
  const byFame = (a: Ref, b: Ref) => fame('ref', b.id) - fame('ref', a.id);
  const lo = Math.max(from, MIN_YEAR - 8000);
  const size = Math.max(1, (to - lo) / bins);
  const groups = new Map<number, Ref[]>();
  for (const r of list) {
    const i = Math.min(bins - 1, Math.max(0, Math.floor((anchor(r) - lo) / size)));
    groups.set(i, [...(groups.get(i) ?? []), r]);
  }
  for (const g of groups.values()) g.sort(byFame);
  const out: Ref[] = [];
  for (let round = 0; out.length < limit; round++) {
    const next = [...groups.values()].map((g) => g[round]).filter((r): r is Ref => Boolean(r));
    if (!next.length) break;
    out.push(...next.sort(byFame).slice(0, limit - out.length));
  }
  return out.sort((a, b) => anchor(a) - anchor(b));
}

/**
 * Was als Ereignis zählt: Ereignisse und die kuratierten Bauwerke und Erfindungen. Importierte Bauwerke sind oft
 * Städte („Syrakus“), importierte Erfindungen meinen die Sache, nicht den Moment („Baseball“ 1900).
 */
const isEvent = (r: Ref) => r.kind !== 'person' && (r.sitelinks === undefined || r.kind === 'event');
const isPerson = (r: Ref) => r.kind === 'person' && !r.approx;

/**
 * Ereignisse (`events`) und Menschen (`people`) einer Epoche, nach der Zeit. Zuerst die von Hand gewählten,
 * den Rest füllen die bekanntesten aus ihrer Zeit, über die Dauer verteilt und bei einer Epoche, die für eine
 * Gegend gilt, aus dieser Gegend.
 */
export function epochHighlights(e: Epoch, events = 8, people = 6): { events: Ref[]; people: Ref[] } {
  const keyed = (e.keys ?? []).map((id) => ref(id)).filter((r): r is Ref => Boolean(r));
  const inside = refs.filter((r) => {
    const y = anchor(r);
    return y >= e.from && y <= e.to && !keyed.includes(r);
  });
  const near = e.at ? inside.filter((r) => km(r.at, e.at!) <= AROUND_KM) : inside;
  // Von Hand gewählt zählt jede Art; aufgefüllt wird nur mit dem, was sicher passt
  const pick = (person: boolean, fits: (r: Ref) => boolean, n: number, enough: number) => {
    const chosen = keyed.filter((r) => (r.kind === 'person') === person).slice(0, n);
    const here = near.filter(fits);
    const pool = here.length >= MIN_NEAR ? here : [...here, ...inside.filter((r) => fits(r) && !here.includes(r))];
    const rest = chosen.length < enough ? spread(pool, e.from, e.to, n - chosen.length) : [];
    return [...chosen, ...rest].sort((a, b) => a.when[0] - b.when[0] || a.when[1] - b.when[1]);
  };
  // Stehen genug Menschen fest, kommt niemand dazu: Bekanntheit allein passt bei Menschen am wenigsten
  return { events: pick(false, isEvent, events, events), people: pick(true, isPerson, people, PEOPLE_KEYED) };
}

/**
 * Zivilisationen, die es in der Epoche gab. Gilt die Epoche für Europa, nur die anderswo: Das Mittelalter ist
 * eine europäische Einteilung, in Amerika blühten zur selben Zeit die Maya.
 */
export function epochCivs(e: Epoch, limit = 8): CivData[] {
  const european = Boolean(e.at);
  return civs
    .filter((c) => c.from <= e.to && c.to >= e.from && (!european || c.region !== 'europe'))
    .map((c) => ({ c, shared: Math.min(c.to, e.to) - Math.max(c.from, e.from) }))
    .filter(({ shared }) => shared >= Math.min(100, (e.to - Math.max(e.from, MIN_YEAR)) / 3))
    .sort((a, b) => fame('civ', b.c.id) - fame('civ', a.c.id))
    .slice(0, limit)
    .map(({ c }) => c);
}
