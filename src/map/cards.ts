// Platziert die Karten „zur selben Zeit“: jede über ihrem Ort, sonst darunter, sonst gar nicht.
// Wichtigere zuerst; keine Karte verdeckt eine andere, einen Ort oder ein Bedienelement.
import type { Rect } from './draw';

export interface CardInput {
  key: string;
  /** Ort auf dem Bildschirm. */
  x: number;
  y: number;
  /** Größe der Karte. */
  w: number;
  h: number;
}

export type Side = 'above' | 'below';

export interface CardPlace {
  key: string;
  side: Side;
  rect: Rect;
}

/** Abstand zwischen Ortspunkt und Karte. */
export const PIN_GAP = 9;
/** Luft zwischen zwei Karten. */
const MARGIN = 6;
/** Halbe Größe des Ortspunkts samt Rand. */
const PIN = 5;

const overlaps = (a: Rect, b: Rect, m = 0) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;
const inside = (a: Rect, b: Rect) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];

export function cardRect(c: CardInput, side: Side): Rect {
  const x0 = c.x - c.w / 2;
  return side === 'above'
    ? [x0, c.y - PIN_GAP - c.h, x0 + c.w, c.y - PIN_GAP]
    : [x0, c.y + PIN_GAP, x0 + c.w, c.y + PIN_GAP + c.h];
}

/**
 * Legt die Karten in der gegebenen Reihenfolge, höchstens `max` Stück.
 * `bounds` ist die sichtbare Fläche, `obstacles` liegen unter Bedienelementen.
 */
export function placeCards(cards: CardInput[], obstacles: Rect[], bounds: Rect, max: number): CardPlace[] {
  const out: CardPlace[] = [];
  const taken: Rect[] = [];
  for (const c of cards) {
    if (out.length >= max) break;
    const pin: Rect = [c.x - PIN, c.y - PIN, c.x + PIN, c.y + PIN];
    if (!inside(pin, bounds) || obstacles.some((o) => overlaps(pin, o)) || taken.some((t) => overlaps(pin, t)))
      continue;
    for (const side of ['above', 'below'] as const) {
      const rect = cardRect(c, side);
      if (!inside(rect, bounds) || obstacles.some((o) => overlaps(rect, o))) continue;
      if (taken.some((t) => overlaps(rect, t, MARGIN))) continue;
      out.push({ key: c.key, side, rect });
      taken.push(rect, pin);
      break;
    }
  }
  return out;
}
