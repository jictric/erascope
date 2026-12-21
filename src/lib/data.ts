import { geoArea } from 'd3-geo';
import type { Feature, Geometry, Position } from 'geojson';
import civsJson from '../data/civilizations.json';
import landUrl from 'world-atlas/land-50m.json?url';
import { anyToFeatures } from './topo';
import { overlap } from './year';

export interface Civ {
  id: string;
  name: string;
  from: number;
  to: number;
  fromApprox?: boolean;
  peak?: number;
  color: string;
  region: string;
  capital: string;
  wiki: string;
  text: string;
  match: string[];
  exclude?: string[];
}

/** Ein Eintrag aus Cliopatria: ein Gebiet in einer Zeitspanne. */
export interface PolityRow {
  id: number;
  name: string;
  from: number;
  to: number;
  relation: boolean;
  wikipedia?: string;
  wikidata?: string;
  area?: number;
  civ?: string;
  color: string;
  feature: Feature;
}

/** Alle Einträge mit demselben Namen zusammengefasst. */
export interface Polity {
  name: string;
  from: number;
  to: number;
  rows: PolityRow[];
  civ?: string;
  wikipedia?: string;
  wikidata?: string;
}

export interface Atlas {
  rows: PolityRow[];
  polities: Map<string, Polity>;
  civs: Civ[];
  land: Feature[];
  sample: boolean;
}

export const CIVS = civsJson as Civ[];

// Pastellfarben wie die Flächenkolorierung alter Atlanten
const WASHES = ['#D9B8A0', '#D8CC92', '#B9C7A0', '#A9BEC2', '#C9B3C9', '#D6BE9A', '#C2B7A0', '#BFC9B0'];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** d3 erwartet Außenringe im Uhrzeigersinn. Liegt eine Fläche „falsch herum“, wird sie gedreht. */
function fixWinding(feature: Feature): Feature {
  const g = feature.geometry;
  if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return feature;
  if (geoArea(feature) <= 2 * Math.PI) return feature;
  const rev = (r: Position[]) => r.slice().reverse();
  const geometry: Geometry =
    g.type === 'Polygon'
      ? { type: 'Polygon', coordinates: g.coordinates.map(rev) }
      : { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => p.map(rev)) };
  return { ...feature, geometry };
}

function civMatcher(civs: Civ[]) {
  const compiled = civs.map((c) => ({
    civ: c,
    inc: c.match.map((m) => new RegExp(m, 'i')),
    exc: (c.exclude ?? []).map((m) => new RegExp(m, 'i')),
  }));
  return (name: string, from: number, to: number): Civ | undefined =>
    compiled.find(
      ({ civ, inc, exc }) =>
        inc.some((r) => r.test(name)) &&
        !exc.some((r) => r.test(name)) &&
        overlap([from, to], [civ.from, civ.to]) !== null,
    )?.civ;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

export function buildAtlas(polityData: unknown, landData: unknown, sample: boolean): Atlas {
  const matchCiv = civMatcher(CIVS);
  const rows: PolityRow[] = [];
  anyToFeatures(polityData).forEach((raw, i) => {
    const p = (raw.properties ?? {}) as Record<string, unknown>;
    const name = str(p.Name);
    const from = Number(p.FromYear);
    const to = Number(p.ToYear);
    if (!name || !Number.isFinite(from) || !Number.isFinite(to) || !raw.geometry) return;
    const civ = matchCiv(name, from, to);
    rows.push({
      id: i,
      name,
      from,
      to,
      relation: String(p.Type ?? '').toUpperCase() === 'RELATION',
      wikipedia: str(p.Wikipedia),
      wikidata: str(p.Wikidata),
      area: Number.isFinite(Number(p.Area)) ? Number(p.Area) : undefined,
      civ: civ?.id,
      color: civ?.color ?? WASHES[hash(name) % WASHES.length],
      feature: fixWinding(raw),
    });
  });

  const polities = new Map<string, Polity>();
  for (const r of rows) {
    const p = polities.get(r.name);
    if (!p) {
      polities.set(r.name, {
        name: r.name,
        from: r.from,
        to: r.to,
        rows: [r],
        civ: r.civ,
        wikipedia: r.wikipedia,
        wikidata: r.wikidata,
      });
    } else {
      p.from = Math.min(p.from, r.from);
      p.to = Math.max(p.to, r.to);
      p.rows.push(r);
      p.civ ??= r.civ;
      p.wikipedia ??= r.wikipedia;
      p.wikidata ??= r.wikidata;
    }
  }

  return { rows, polities, civs: CIVS, land: anyToFeatures(landData).map(fixWinding), sample };
}

async function fetchJson(url: string): Promise<unknown | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  const type = res.headers.get('content-type') ?? '';
  // Der Vite-Dev-Server liefert für fehlende Dateien index.html aus
  if (type.includes('text/html')) return null;
  return res.json();
}

export async function loadAtlas(): Promise<Atlas> {
  const base = import.meta.env.BASE_URL;
  const [real, land] = await Promise.all([fetchJson(`${base}data/polities.json`), fetchJson(landUrl)]);
  if (!land) throw new Error('Küstenlinien (world-atlas) konnten nicht geladen werden.');
  if (real) return buildAtlas(real, land, false);
  const sample = await fetchJson(`${base}data/sample-polities.json`);
  if (!sample) throw new Error('Weder echte Daten noch Beispieldaten gefunden.');
  return buildAtlas(sample, land, true);
}

/** Einträge, die im gegebenen Jahr gelten; große Flächen zuerst. */
export function activeRows(rows: PolityRow[], year: number): PolityRow[] {
  return rows
    .filter((r) => r.from <= year && year <= r.to)
    .sort((a, b) => (b.area ?? 0) - (a.area ?? 0));
}
