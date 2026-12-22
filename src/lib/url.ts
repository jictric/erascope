// Jahr und Auswahl stehen in der Adresse, damit sich Links teilen lassen:
//   ?jahr=-44&zivi=rome   oder   ?jahr=117&reich=Roman%20Empire   oder   ?jahr=-2580&bezug=giza-pyramid
//   oder ein Ort: ?jahr=1500&ort=35.23,31.78 (Länge, Breite), aus einem Bezugspunkt heraus mit &bei=colosseum
//   oder eine Lebenszeit: ?jahr=1990&geboren=1990   oder eine Epoche: ?jahr=1200&epoche=mittelalter
import type { LonLat } from './history';
import { normalizeYear, parseBorn } from './year';

export type Selection =
  | { kind: 'civ'; id: string }
  | { kind: 'polity'; name: string }
  | { kind: 'ref'; id: string }
  /** Ein Ort: wer dort herrschte. `ref` nennt den Bezugspunkt, von dem aus er gewählt wurde. */
  | { kind: 'place'; at: LonLat; ref?: string }
  /** Eine Lebenszeit: was seit einem Geburtsjahr geschah. */
  | { kind: 'life'; born: number }
  /** Eine Epoche oder ein Zeitabschnitt aus src/data/epochs.json. */
  | { kind: 'epoch'; id: string }
  | null;

/** Ort aus „35.23,31.78“, oder null. */
export function parsePlace(s: string | null): LonLat | null {
  const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(s ?? '');
  if (!m) return null;
  const lon = Number(m[1]);
  const lat = Number(m[2]);
  return Math.abs(lon) <= 180 && Math.abs(lat) <= 90 ? [lon, lat] : null;
}

/** Auf zwei Nachkommastellen, etwa einen Kilometer: genug für einen Ort und kurz in der Adresse. */
export const roundPlace = ([lon, lat]: LonLat): LonLat => [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100];

export interface UrlState {
  year: number;
  selection: Selection;
}

/** Die Namen in der Adresse; die deutschen aus der ersten Zeit gelten weiter, damit alte Links funktionieren. */
const PARAMS = {
  year: ['year', 'jahr'],
  civ: ['civ', 'zivi'],
  polity: ['state', 'reich'],
  ref: ['ref', 'bezug'],
  place: ['place', 'ort'],
  near: ['near', 'bei'],
  born: ['born', 'geboren'],
  epoch: ['epoch', 'epoche'],
} as const;

/** Ob die Adresse schon ein Jahr oder eine Auswahl nennt, also ein geteilter Link ist. */
export function isSharedLink(search = window.location.search): boolean {
  const q = new URLSearchParams(search);
  return Object.values(PARAMS).some((names) => names.some((n) => q.has(n)));
}

export function readUrl(fallbackYear: number, search = window.location.search): UrlState {
  const q = new URLSearchParams(search);
  const get = (key: keyof typeof PARAMS) => PARAMS[key].map((n) => q.get(n)).find((v) => v !== null) ?? null;
  const rawYear = get('year');
  const y = Number(rawYear);
  const year = rawYear !== null && rawYear !== '' && Number.isFinite(y) ? normalizeYear(y) : fallbackYear;
  const civ = get('civ');
  const polity = get('polity');
  const ref = get('ref');
  const place = parsePlace(get('place'));
  const near = get('near');
  const born = parseBorn(get('born'));
  const epoch = get('epoch');
  const selection: Selection = civ
    ? { kind: 'civ', id: civ }
    : polity
      ? { kind: 'polity', name: polity }
      : ref
        ? { kind: 'ref', id: ref }
        : place
          ? { kind: 'place', at: place, ...(near ? { ref: near } : {}) }
          : born !== null
            ? { kind: 'life', born }
            : epoch
              ? { kind: 'epoch', id: epoch }
              : null;
  return { year, selection };
}

/** Die Adresse zu Jahr und Auswahl, ohne Pfad: „?year=117&civ=rome“. */
export function urlQuery({ year, selection }: UrlState): string {
  const q = new URLSearchParams();
  q.set('year', String(year));
  if (selection?.kind === 'civ') q.set('civ', selection.id);
  if (selection?.kind === 'polity') q.set('state', selection.name);
  if (selection?.kind === 'ref') q.set('ref', selection.id);
  if (selection?.kind === 'place') {
    q.set('place', selection.at.join(','));
    if (selection.ref) q.set('near', selection.ref);
  }
  if (selection?.kind === 'life') q.set('born', String(selection.born));
  if (selection?.kind === 'epoch') q.set('epoch', selection.id);
  return `?${q.toString()}`;
}

/**
 * Schreibt Jahr und Auswahl in die Adresse. Eine neue Auswahl wird ein neuer Eintrag im Verlauf, damit „Zurück“ zur
 * vorigen führt; ein anderes Jahr ersetzt nur den aktuellen, sonst hinterließe jedes Ziehen am Regler Hunderte.
 */
export function writeUrl(state: UrlState, push = false): void {
  const next = `${window.location.pathname}${urlQuery(state)}`;
  if (next === `${window.location.pathname}${window.location.search}`) return;
  if (push) window.history.pushState(null, '', next);
  else window.history.replaceState(null, '', next);
}
