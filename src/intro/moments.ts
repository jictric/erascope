// Der Startbildschirm: welche Momente er anbietet, welche Karten hinter dem Titel wechseln und wann er erscheint.
// Die Bilder macht scripts/intro-maps.mjs, mit denselben Jahren.
import { formatYear, MAX_YEAR, normalizeYear, parseYear } from '../lib/year';

export interface IntroMoment {
  /** Das Kapitel der Weltgeschichte (Schlüssel aus worldStops), oder null für die Gegenwart. */
  chapter: string | null;
  /** Das Jahr des Kapitels; danach heißt sein Bild. */
  year: number;
}

/** Sechs Momente, die jemand ohne Vorwissen kennt; jeder führt in sein Kapitel der Tour. */
export const MOMENTS: IntroMoment[] = [
  { chapter: 'chapter:giza-pyramid', year: -2570 },
  { chapter: 'chapter:rome', year: 117 },
  { chapter: 'chapter:genghis-khan', year: 1206 },
  { chapter: 'chapter:columbus', year: 1492 },
  { chapter: 'chapter:ww1', year: 1914 },
  { chapter: null, year: MAX_YEAR },
];

/** Hinter dem Titel, in dieser Reihenfolge: zuerst Rom, das auch ohne Bewegung stehen bleibt. */
export const BACKDROPS = [117, 1206, 1492, 1914, 2024, -2570];

/** So lange steht eine Karte hinter dem Titel, bevor die nächste überblendet. */
export const BACKDROP_MS = 6000;

/** So lange nach den Kartendaten laden die übrigen Hintergründe: Die erste Karte soll vorher stehen. */
export const BACKDROP_DELAY_MS = 2000;

/** Jahreszahlen hier: „2570 v. Chr.“, „117 n. Chr.“, aber „1492“; ab 1000 braucht niemand den Zusatz. */
export const introYear = (year: number) => (year < 1000 ? formatYear(year) : String(year));

export const introImage = (year: number) => `${import.meta.env.BASE_URL}intro/${year}.webp`;

/**
 * Das Jahr aus dem Feld: Eine Zahl allein gilt in der gewählten Zeitrechnung, „44 v. Chr.“ oder „-44“ sagen es
 * selbst. Außerhalb der Karte wird auf ihren Rand begrenzt; null, wenn es kein Jahr ist.
 */
export function readYear(input: string, bc: boolean): number | null {
  const s = input.trim();
  if (/^\d{1,4}$/.test(s)) {
    const n = Number(s);
    return n ? normalizeYear(bc ? -n : n) : null;
  }
  return parseYear(s);
}

/**
 * Ob Erascope mit dem Startbildschirm beginnt: bei jedem Laden und Neuladen, außer ein geteilter Link wird frisch
 * geöffnet. Nach dem ersten Besuch trägt die Adresse immer ein Jahr, darum zählt beim Neuladen die Art des Ladens.
 * `pending`: Beim Sprachwechsel auf dem Startbildschirm lädt die Seite neu und soll dort bleiben.
 */
export function startsWithIntro({ shared, reload, pending }: { shared: boolean; reload: boolean; pending: boolean }) {
  return pending || reload || !shared;
}
