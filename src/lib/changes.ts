// Echte Grenzänderungen erkennen. Cliopatria speichert Grenzen als Momentaufnahmen, oft je Jahrzehnt.
// Eine neue Aufnahme heißt nicht immer, dass sich etwas geändert hat: 41 % aller Folgeaufnahmen
// ändern die Fläche um höchstens 1 %. Nur echte Änderungen sollen auf der Karte pulsieren.
import { MAX_YEAR } from './year';

export interface Snapshot {
  name: string;
  from: number;
  to: number;
  area?: number;
  relation: boolean;
  /** Mit diesem Eintrag ändert sich die Grenze wirklich (oder der Staat entsteht). */
  startsChange?: boolean;
  /** Nach diesem Eintrag verschwindet der Staat. */
  endsState?: boolean;
}

/** Ab dieser relativen Flächenänderung zählt eine neue Aufnahme als echte Grenzänderung. */
export const CHANGE_THRESHOLD = 0.01;

/** Folgt Jahr b direkt auf Jahr a? Ein Jahr 0 gibt es nicht. */
function follows(a: number, b: number): boolean {
  return b === a + 1 || (a === -1 && b === 1);
}

/** Setzt `startsChange` und `endsState` an allen Einträgen, die keine Beziehungen sind. */
export function markChanges(rows: Snapshot[]): void {
  const byName = new Map<string, Snapshot[]>();
  for (const r of rows) {
    if (r.relation) continue;
    const list = byName.get(r.name);
    if (list) list.push(r);
    else byName.set(r.name, [r]);
  }
  for (const list of byName.values()) {
    list.sort((a, b) => a.from - b.from);
    for (const r of list) {
      const prev = list.find((p) => follows(p.to, r.from));
      const next = list.find((n) => follows(r.to, n.from));
      if (!prev) r.startsChange = true;
      else if (prev.area && r.area !== undefined) r.startsChange = Math.abs(r.area - prev.area) / prev.area > CHANGE_THRESHOLD;
      else r.startsChange = false;
      r.endsState = !next && r.to < MAX_YEAR;
    }
  }
}

export interface ChangeIndex<T extends Snapshot> {
  /** Einträge, deren Grenze sich in genau diesem Jahr ändert. */
  starts: Map<number, T[]>;
  /** Einträge, deren Staat in diesem Jahr nicht mehr besteht. */
  ends: Map<number, T[]>;
}

export function indexChanges<T extends Snapshot>(rows: T[]): ChangeIndex<T> {
  const starts = new Map<number, T[]>();
  const ends = new Map<number, T[]>();
  const add = (m: Map<number, T[]>, y: number, r: T) => {
    const l = m.get(y);
    if (l) l.push(r);
    else m.set(y, [r]);
  };
  for (const r of rows) {
    if (r.startsChange) add(starts, r.from, r);
    if (r.endsState) add(ends, r.to === -1 ? 1 : r.to + 1, r);
  }
  return { starts, ends };
}

/** Größter Sprung, bei dem noch Pulse erscheinen. Bei größeren Sprüngen wird nur umgeblendet. */
export const MAX_PULSE_SPAN = 100;

/**
 * Echte Änderungen zwischen zwei Jahren, egal in welche Richtung der Regler läuft.
 * Bei großen Sprüngen leer: dann ist es ein Sprung, keine Veränderung, die man verfolgen könnte.
 */
export function changesBetween<T extends Snapshot>(index: ChangeIndex<T>, y0: number, y1: number): T[] {
  if (y0 === y1) return [];
  const lo = Math.min(y0, y1);
  const hi = Math.max(y0, y1);
  if (hi - lo > MAX_PULSE_SPAN) return [];
  const out: T[] = [];
  for (let y = lo + 1; y <= hi; y++) {
    if (y === 0) continue;
    out.push(...(index.starts.get(y) ?? []), ...(index.ends.get(y) ?? []));
  }
  return out;
}
