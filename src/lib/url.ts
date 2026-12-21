// Jahr und Auswahl stehen in der Adresse, damit sich Links teilen lassen:
//   ?jahr=-44&zivi=rom   oder   ?jahr=117&reich=Roman%20Empire
import { normalizeYear } from './year';

export type Selection = { kind: 'civ'; id: string } | { kind: 'polity'; name: string } | null;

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
  const selection: Selection = civ
    ? { kind: 'civ', id: civ }
    : polity
      ? { kind: 'polity', name: polity }
      : null;
  return { year, selection };
}

export function writeUrl({ year, selection }: UrlState): void {
  const q = new URLSearchParams();
  q.set('jahr', String(year));
  if (selection?.kind === 'civ') q.set('zivi', selection.id);
  if (selection?.kind === 'polity') q.set('reich', selection.name);
  const next = `${window.location.pathname}?${q.toString()}`;
  if (next !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, '', next);
  }
}
