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

export function readUrl(fallbackYear: number): UrlState {
  const q = new URLSearchParams(window.location.search);
  const y = Number(q.get('jahr'));
  const year = q.has('jahr') && Number.isFinite(y) ? normalizeYear(y) : fallbackYear;
  const civ = q.get('zivi');
  const polity = q.get('reich');
  const ref = q.get('bezug');
  const place = parsePlace(q.get('ort'));
  const near = q.get('bei');
  const born = parseBorn(q.get('geboren'));
  const epoch = q.get('epoche');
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

export function writeUrl({ year, selection }: UrlState): void {
  const q = new URLSearchParams();
  q.set('jahr', String(year));
  if (selection?.kind === 'civ') q.set('zivi', selection.id);
  if (selection?.kind === 'polity') q.set('reich', selection.name);
  if (selection?.kind === 'ref') q.set('bezug', selection.id);
  if (selection?.kind === 'place') {
    q.set('ort', selection.at.join(','));
    if (selection.ref) q.set('bei', selection.ref);
  }
  if (selection?.kind === 'life') q.set('geboren', String(selection.born));
  if (selection?.kind === 'epoch') q.set('epoche', selection.id);
  const next = `${window.location.pathname}?${q.toString()}`;
  if (next !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, '', next);
  }
}
