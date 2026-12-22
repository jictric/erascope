// Eine Lebenszeit: ein Geburtsjahr und was seitdem geschah. Die Ereignisse und Menschen kommen aus den
// Bezugspunkten, die neuen Grenzen aus dem Vergleich der Karte im Geburtsjahr mit der von heute.
import type { Polity, PolityRow } from './data';
import { fame, refs, type Ref } from './history';
import { displayName, isCollective } from './names';
import { BIG_KM2, partsOf, SCRAP_KM2 } from './place';
import { MAX_YEAR } from './year';

// --- Was geschah -----------------------------------------------------------------------------

/** So viele Ereignisse zeigt die Liste. */
const EVENTS = 14;

/**
 * Die bekanntesten Ereignisse, Bauwerke und Erfindungen seit der Geburt, nach der Zeit geordnet. Reihum je
 * Jahrzehnt das nächstbekannte: Neuere Ereignisse haben mehr Sprachausgaben und ließen sonst die ersten Jahre
 * eines Lebens leer, und der Zweite Weltkrieg füllte allein ein ganzes. Aus Wikidata übernommene Erfindungen
 * fehlen: Dort geht es um die Sache, nicht um den Moment („Baseball“ 1900).
 */
export function lifeEvents(born: number, limit = EVENTS): Ref[] {
  const byFame = (a: Ref, b: Ref) => fame('ref', b.id) - fame('ref', a.id);
  const decades = new Map<number, Ref[]>();
  for (const r of refs) {
    if (r.kind === 'person' || r.when[0] < born || r.when[0] > MAX_YEAR) continue;
    if (r.sitelinks !== undefined && r.kind === 'invention') continue;
    const d = Math.floor(r.when[0] / 10);
    const list = decades.get(d) ?? [];
    list.push(r);
    decades.set(d, list);
  }
  for (const list of decades.values()) list.sort(byFame);
  const out: Ref[] = [];
  for (let round = 0; out.length < limit; round++) {
    const next = [...decades.values()].map((list) => list[round]).filter((r): r is Ref => Boolean(r));
    if (!next.length) break;
    out.push(...next.sort(byFame).slice(0, limit - out.length));
  }
  return out.sort((a, b) => a.when[0] - b.when[0] || a.when[1] - b.when[1]);
}

/** Das bekannteste Ereignis der Liste, das im Jahr geschieht oder im Gange ist. */
export function eventIn(events: Ref[], year: number): Ref | undefined {
  return events
    .filter((r) => r.when[0] <= year && year <= r.when[1])
    .sort((a, b) => fame('ref', b.id) - fame('ref', a.id))[0];
}

/** Ab diesem Alter bei der Geburt zählt jemand zu denen, die damals schon lange lebten. */
const ELDER_AGE = 60;

/** Bekannte Menschen, die bei der Geburt schon alt waren und noch lebten, und die im selben Jahr Geborenen. */
export function lifePeople(born: number): { elders: Ref[]; peers: Ref[] } {
  const persons = refs
    .filter((r) => r.kind === 'person' && !r.approx)
    .sort((a, b) => fame('ref', b.id) - fame('ref', a.id));
  return {
    elders: persons.filter((r) => r.when[0] <= born - ELDER_AGE && r.when[1] >= born).slice(0, 4),
    peers: persons.filter((r) => r.when[0] === born).slice(0, 3),
  };
}

// --- Neue Grenzen ----------------------------------------------------------------------------

/**
 * Was aus einem Staat wurde: zerfallen in mehrere, aufgegangen in einem größeren, um einen Teil kleiner, der ein
 * eigener Staat wurde, oder nur ein anderer Name oder eine neue Ordnung auf derselben Fläche.
 */
export type ChangeKind = 'split' | 'merge' | 'part' | 'rename';

/** Ein Staat aus dem Geburtsjahr und was heute auf seiner Fläche liegt. */
export interface BorderChange {
  kind: ChangeKind;
  /** Cliopatria-Name des Staats im Geburtsjahr. */
  from: string;
  /** Was heute dort liegt, mit dem größten Anteil zuerst; der Staat selbst vorn, wenn er noch besteht. */
  into: string[];
  /** Wann es geschah: das letzte Jahr des alten Staats, oder das erste eines neuen, der sich abspaltete. */
  year: number;
  /** Das erste Jahr, in dem die Karte die neue Lage zeigt. */
  seen: number;
  /** Fläche des alten Staats im Raster, als Maß, wie groß die Änderung war. */
  size: number;
}

/** Ein halbes Grad: rund 55 km, genug für Staaten ab etwa der Größe Montenegros. */
const STEP = 0.5;
const W = 360 / STEP;
const H = 180 / STEP;
/** Mindestens so viel Fläche (in Zellen am Äquator) muss übergehen, damit es zählt; darunter ist es Zeichnung. */
const MIN_CELLS = 2;
/** Ein Nachfolger zählt, wenn er so viel vom alten Staat bekommt ... */
const SHARE_OF_OLD = 0.1;
/** ... oder selbst überwiegend aus ihm besteht (Osttimor aus Indonesien). */
const SHARE_OF_NEW = 0.5;
/** Ist der eine Nachfolger um so viel größer, ging der Staat in ihm auf (die DDR in Deutschland). */
const MERGE_RATIO = 1.5;

interface Raster {
  /** Je Zelle der Index des Staats in `names`, oder -1. */
  owner: Int32Array;
  names: string[];
}

/**
 * Die Karte eines Jahrs als Raster: je Zelle der Staat, der ihre Mitte bedeckt; überlagern sich Staaten, der
 * kleinere, wie bei „Wer herrschte hier?“. Gerechnet je Breitenzeile über die Schnittpunkte der Ränder, so kostet
 * ein Staat so viel, wie er Ecken und Zeilen hat, nicht Zellen mal Ecken.
 */
function raster(rows: PolityRow[], year: number): Raster {
  const owner = new Int32Array(W * H).fill(-1);
  const area = new Float64Array(W * H).fill(Infinity);
  const names: string[] = [];
  const index = new Map<string, number>();
  for (const r of rows) {
    if (r.relation || isCollective(r.name) || r.from > year || year > r.to) continue;
    let id = index.get(r.name);
    if (id === undefined) {
      id = names.length;
      names.push(r.name);
      index.set(r.name, id);
    }
    const big = r.area > BIG_KM2;
    for (const { box, rings, km2 } of partsOf(r)) {
      if (big && km2 < SCRAP_KM2) continue;
      const k0 = Math.max(0, Math.ceil((box[1] + 90) / STEP - 0.5));
      const k1 = Math.min(H - 1, Math.floor((box[3] + 90) / STEP - 0.5));
      for (let k = k0; k <= k1; k++) {
        const cy = -90 + (k + 0.5) * STEP;
        const xs: number[] = [];
        for (const ring of rings)
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [xi, yi] = ring[i];
            const [xj, yj] = ring[j];
            if (yi > cy !== yj > cy) xs.push(xi + ((cy - yi) / (yj - yi)) * (xj - xi));
          }
        xs.sort((a, b) => a - b);
        for (let p = 0; p + 1 < xs.length; p += 2) {
          const i0 = Math.max(0, Math.ceil((xs[p] + 180) / STEP - 0.5));
          const i1 = Math.min(W - 1, Math.floor((xs[p + 1] + 180) / STEP - 0.5));
          for (let i = i0; i <= i1; i++) {
            const c = k * W + i;
            if (r.area < area[c]) {
              area[c] = r.area;
              owner[c] = id;
            }
          }
        }
      }
    }
  }
  return { owner, names };
}

/** Das Raster von heute ändert sich nicht, je Datenstand einmal. */
const todays = new WeakMap<PolityRow[], Raster>();
const changes = new WeakMap<PolityRow[], Map<number, BorderChange[]>>();

/**
 * Welche Staaten aus dem Geburtsjahr heute anders dastehen: zerfallen (die Sowjetunion in 15 Staaten),
 * aufgegangen (die DDR in Deutschland), umbenannt (Burma in Myanmar) oder um ein Stück kleiner, das selbst
 * ein Staat wurde (Sudan und Südsudan). Dazu werden die Karte des Geburtsjahrs und die von heute übereinander
 * gelegt. Wechselt nur der Name bei gleichem Anzeigenamen (Bulgarien, Nepal), zählt das nicht.
 */
export function borderChanges(rows: PolityRow[], polities: Map<string, Polity>, born: number): BorderChange[] {
  let byBorn = changes.get(rows);
  if (!byBorn) changes.set(rows, (byBorn = new Map()));
  const hit = byBorn.get(born);
  if (hit) return hit;

  let now = todays.get(rows);
  if (!now) todays.set(rows, (now = raster(rows, MAX_YEAR)));
  const then = raster(rows, born);

  // Fläche je Paar (alt, neu), mit dem Kosinus der Breite gewichtet
  const pair = new Map<number, number>();
  const oldTotal = new Float64Array(then.names.length);
  const newTotal = new Float64Array(now.names.length);
  const N = now.names.length;
  for (let k = 0; k < H; k++) {
    const w = Math.cos(((-90 + (k + 0.5) * STEP) * Math.PI) / 180);
    for (let i = 0; i < W; i++) {
      const c = k * W + i;
      const a = then.owner[c];
      const b = now.owner[c];
      if (a >= 0) oldTotal[a] += w;
      if (b >= 0) newTotal[b] += w;
      if (a >= 0 && b >= 0) pair.set(a * N + b, (pair.get(a * N + b) ?? 0) + w);
    }
  }

  // Ein Name für den Vergleich, unabhängig von der Sprache: Bulgarien bleibt Bulgarien, auch unter anderem Eintrag
  const key = (name: string) => displayName(name, polities.get(name)?.to ?? MAX_YEAR);
  const into = new Map<number, { b: number; w: number }[]>();
  for (const [ab, w] of pair) {
    const a = Math.floor(ab / N);
    const b = ab % N;
    if (w < MIN_CELLS || (w < SHARE_OF_OLD * oldTotal[a] && w < SHARE_OF_NEW * newTotal[b])) continue;
    const list = into.get(a) ?? [];
    list.push({ b, w });
    into.set(a, list);
  }

  const merged = new Map<string, BorderChange>();
  for (const [a, list] of into) {
    const from = then.names[a];
    const own = key(from);
    const names = list.sort((x, y) => y.w - x.w).map((x) => now.names[x.b]);
    const others = names.filter((n) => key(n) !== own);
    if (!others.length) continue;
    const continues = others.length < names.length;
    const firsts = others.map((n) => polities.get(n)?.from ?? MAX_YEAR).filter((y) => y > born);
    // Besteht der Staat weiter und gab es die Nachbarn schon, hat sich nur eine Grenze verschoben (ein
    // besetztes Gebiet kam zurück); das ist keine neue Ordnung
    if (continues && !firsts.length) continue;
    const first = firsts.length ? Math.min(...firsts) : born;
    const end = polities.get(from)?.to ?? MAX_YEAR;
    // Liegt zwischen dem Ende und den Nachfolgern eine Lücke, zeigt die Karte dazwischen etwas anderes
    // (Cliopatria zeichnet die Tschechoslowakei 1969 bis 1991 als Teil der Sowjetunion): dann zählt der Beginn
    // Die Republik China besteht als Taiwan fort, ihr Festland ist trotzdem ein anderer Staat
    const gone = !continues && end < MAX_YEAR;
    const year = !gone || first > end + 2 ? first : end;
    const seen = Math.min(MAX_YEAR, gone ? Math.max(first, end + 1) : first);
    const ordered = continues ? [names.find((n) => key(n) === own)!, ...others] : others;
    const single = list.find((x) => now.names[x.b] === others[0])!;
    const kind: ChangeKind = continues
      ? 'part'
      : others.length > 1
        ? 'split'
        : newTotal[single.b] >= MERGE_RATIO * single.w
          ? 'merge'
          : 'rename';
    // Derselbe Anzeigename unter mehreren Einträgen wird eine Zeile
    const old = merged.get(own);
    if (old) {
      old.into = [...new Set([...old.into, ...ordered])];
      old.year = Math.min(old.year, year);
      old.seen = Math.min(old.seen, seen);
      old.size += oldTotal[a];
      if (old.kind === 'rename' && kind !== 'rename') old.kind = kind;
    } else merged.set(own, { kind, from, into: ordered, year, seen, size: oldTotal[a] });
  }
  const out = [...merged.values()].sort((x, y) => x.year - y.year || x.from.localeCompare(y.from));
  byBorn.set(born, out);
  return out;
}
