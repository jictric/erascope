// Abspielen als Doku: Halte an Schlüsselmomenten der Weltgeschichte oder an den Phasen einer Zivilisation.
import chaptersJson from '../data/chapters.json';
import { ERAS, eraIndex } from './eras';
import { civ as civById, civAt, ref as refById, t, type CivData, type LonLat, type Text } from './history';
import { yearsBetween } from './year';

/** Ein Kapitel der Weltgeschichte, an einem Bezugspunkt oder einer Zivilisation festgemacht. */
export interface Chapter {
  year: number;
  ref?: string;
  civ?: string;
  title: Text;
  text: Text;
}

export const chapters = chaptersJson as Chapter[];

/** Ein Halt beim Abspielen. */
export interface Stop {
  key: string;
  year: number;
  title: Text;
  text: Text;
  /** Worum es geht: ein Bezugspunkt oder eine Zivilisation. */
  ref?: string;
  civ?: string;
  /** Wohin die Kamera blickt, wenn es keine Grenzen gibt. */
  at: LonLat;
}

/** Die Kapitel der Weltgeschichte als Halte, nach Jahr geordnet. */
export function worldStops(): Stop[] {
  return chapters
    .map((c): Stop => {
      const r = c.ref ? refById(c.ref) : undefined;
      const v = c.civ ? civById(c.civ) : undefined;
      return {
        key: `chapter:${c.ref ?? c.civ}`,
        year: c.year,
        title: c.title,
        text: c.text,
        ref: c.ref,
        civ: c.civ,
        at: r?.at ?? (v ? civAt(v, c.year) : [0, 0]),
      };
    })
    .sort((a, b) => a.year - b.year);
}

/** Einem Reich folgen: ein Halt zu Beginn jeder Phase. */
export function civStops(c: CivData): Stop[] {
  const stops: Stop[] = [];
  const phases = [...c.phases].sort((a, b) => a.from - b.from);
  phases.forEach((p, i) => {
    const year = Math.max(p.from, c.from);
    if (stops.some((s) => s.year === year)) return;
    stops.push({ key: `phase:${c.id}:${i}`, year, title: p.name, text: p.text, civ: c.id, at: p.at ?? c.at });
  });
  return stops;
}

/** Der erste Halt nach dem Jahr, oder -1. */
export function nextStopIndex(stops: Stop[], year: number): number {
  return stops.findIndex((s) => s.year > year);
}

/** So lange bleibt ein Halt stehen: Zeit zum Lesen, mindestens 6 und höchstens 12 Sekunden. */
export function holdMs(s: Stop): number {
  const chars = t(s.title).length + t(s.text).length;
  return Math.min(12_000, Math.max(6_000, 2_500 + chars * 45));
}

/**
 * Abspielen: Sekunden je Prozent Reglerbreite. Der Regler gleitet gleichmäßig, die Jahre laufen in dichten
 * Epochen langsamer. Ohne Halte dauert die ganze Geschichte gut drei Minuten.
 */
const SECONDS_PER_WEIGHT = 1.6;
/** Höchstens so viele Jahre je Sekunde: bei 60 Bildern je Sekunde ein Jahr je Bild, keines wird übersprungen. */
export const MAX_RATE = 60;

/** Tempo beim Abspielen in Jahren je Sekunde: in der Frühzeit 60, um 1600 gut 13, in der Neuzeit gut 5. */
export function playRate(year: number): number {
  const e = ERAS[eraIndex(year)];
  return Math.min(MAX_RATE, yearsBetween(e.from, e.to) / (e.weight * SECONDS_PER_WEIGHT));
}

/** Bei „Bewegung reduzieren“ bekommt jeder Abschnitt des Reglers etwa so viele Schritte. */
const STEPS_PER_ERA = 10;
/** Schrittweiten, die sich als Jahreszahl gut lesen. */
const NICE_STEPS = [1, 2, 5, 10, 25, 50, 100, 250, 500];

/** Schrittweite in Jahren im Abschnitt des Jahres: früh 250 Jahre, in der Neuzeit 10. */
export function playStep(year: number): number {
  const e = ERAS[eraIndex(year)];
  const raw = (e.to - e.from) / STEPS_PER_ERA;
  // Die nächstgelegene runde Weite, gemessen im Verhältnis
  return NICE_STEPS.reduce((best, n) => (Math.abs(Math.log(n / raw)) < Math.abs(Math.log(best / raw)) ? n : best));
}

/** Das nächste runde Jahr bei „Bewegung reduzieren“, etwa 1625 nach 1600. Ein Jahr 0 gibt es nicht. */
export function nextPlayYear(year: number): number {
  const step = playStep(year);
  const next = Math.floor(year / step) * step + step;
  return next === 0 ? 1 : next;
}
