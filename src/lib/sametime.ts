// „Zur selben Zeit“: was um ein Jahr herum bekannt ist, für die Karten auf der Karte und das Panel.
import { posToYear, yearToPos } from './eras';
import { civs, civAt, fame, phaseAt, refs, type CivData, type LonLat, type Phase, type Ref } from './history';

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

export const refMoment = (r: Ref): Moment => ({ key: `ref:${r.id}`, type: 'ref', ref: r, at: r.at, fame: fame('ref', r.id) });

export const civMoment = (c: CivData, year: number): Moment => ({
  key: `civ:${c.id}`,
  type: 'civ',
  civ: c,
  phase: phaseAt(c, year),
  at: civAt(c, year),
  fame: fame('civ', c.id),
});

/**
 * Bezugspunkte im Zeitfenster und Zivilisationen, die im Jahr bestehen (mit ihrer Phase),
 * die bekanntesten zuerst.
 */
export function momentsAt(year: number): Moment[] {
  const [from, to] = sameTimeWindow(year);
  const list: Moment[] = [
    ...refs.filter((r) => r.when[0] <= to && r.when[1] >= from).map(refMoment),
    ...civs.filter((c) => c.from <= year && year <= c.to).map((c) => civMoment(c, year)),
  ];
  return list.sort((a, b) => b.fame - a.fame);
}
