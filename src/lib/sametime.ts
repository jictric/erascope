// „Zur selben Zeit“: was um ein Jahr herum bekannt ist, für die Karten auf der Karte und das Panel.
import { posToYear, yearToPos } from './eras';
import { civs, civAt, fame, phaseAt, refs, type CivData, type LonLat, type Phase, type Ref } from './history';
import { stepYear } from './year';

/**
 * Halbe Breite des Zeitfensters als Anteil der Reglerbreite. Der Regler gibt dichten Epochen mehr
 * Platz, darum ist das Fenster in der Frühzeit Jahrhunderte breit und in der Neuzeit wenige Jahre:
 * um 2580 v. Chr. rund ±240 Jahre, um 1500 rund ±21, um 1950 rund ±9.
 */
export const WINDOW = 0.01;

/** Zeitspanne, die als „zur selben Zeit“ wie das Jahr gilt. */
export function sameTimeWindow(year: number): [number, number] {
  const p = yearToPos(year);
  return [posToYear(p - WINDOW), posToYear(p + WINDOW)];
}

export type Moment =
  | { key: string; type: 'ref'; ref: Ref; at: LonLat; fame: number }
  | { key: string; type: 'civ'; civ: CivData; phase?: Phase; at: LonLat; fame: number };

export const refMoment = (r: Ref): Moment => ({
  key: `ref:${r.id}`,
  type: 'ref',
  ref: r,
  at: r.at,
  fame: fame('ref', r.id),
});

export const civMoment = (c: CivData, year: number): Moment => ({
  key: `civ:${c.id}`,
  type: 'civ',
  civ: c,
  phase: phaseAt(c, year),
  at: civAt(c, year),
  fame: fame('civ', c.id),
});

/** Personen gehören erst ab diesem Alter zu einer Zeit: Als Kinder hat sie dort niemand gekannt. */
export const ACTIVE_AGE = 20;

/** Die Spanne, in der ein Bezugspunkt zu einer Zeit gehört; bei Personen ohne die Kindheit. */
export function activeSpan(r: Ref): readonly [number, number] {
  if (r.kind !== 'person') return r.when;
  return [Math.min(r.when[1], stepYear(r.when[0], ACTIVE_AGE)), r.when[1]];
}

/**
 * Jeder weitere Eintrag derselben Art zählt so viel weniger. Sonst füllen in der Neuzeit die vielen
 * bekannten Personen alle Plätze, und Ereignisse, Bauwerke und Erfindungen kommen nicht mehr vor.
 */
export const SAME_KIND = 0.8;

const kindOf = (m: Moment) => (m.type === 'civ' ? 'civ' : m.ref.kind);

/** Ordnet nach Bekanntheit, mischt aber die Arten: Immer kommt der Eintrag mit dem höchsten gedämpften Wert. */
export function mixKinds(list: Moment[]): Moment[] {
  const queues = new Map<string, Moment[]>();
  for (const m of list) {
    const k = kindOf(m);
    const q = queues.get(k);
    if (q) q.push(m);
    else queues.set(k, [m]);
  }
  for (const q of queues.values()) q.sort((a, b) => b.fame - a.fame);
  const taken = new Map<string, number>();
  const out: Moment[] = [];
  while (out.length < list.length) {
    let best: string | undefined;
    let bestValue = -1;
    for (const [k, q] of queues) {
      const n = taken.get(k) ?? 0;
      if (n >= q.length) continue;
      const value = q[n].fame * SAME_KIND ** n;
      if (value > bestValue) {
        bestValue = value;
        best = k;
      }
    }
    const n = taken.get(best!) ?? 0;
    out.push(queues.get(best!)![n]);
    taken.set(best!, n + 1);
  }
  return out;
}

/**
 * Bezugspunkte im Zeitfenster und Zivilisationen, die im Jahr bestehen (mit ihrer Phase),
 * die bekanntesten zuerst, die Arten gemischt.
 */
export function momentsAt(year: number): Moment[] {
  const [from, to] = sameTimeWindow(year);
  const list: Moment[] = [
    ...refs
      .filter((r) => {
        const [a, b] = activeSpan(r);
        return a <= to && b >= from;
      })
      .map(refMoment),
    ...civs.filter((c) => c.from <= year && year <= c.to).map((c) => civMoment(c, year)),
  ];
  return mixKinds(list);
}
