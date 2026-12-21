import { geoArea } from 'd3-geo';
import type { Feature, Geometry, Position } from 'geojson';
import civsJson from '../data/civilizations.json';
import landUrl from 'world-atlas/land-50m.json?url';
import { TONES } from '../theme';
import { indexChanges, markChanges, type ChangeIndex } from './changes';
import { assignTones, type ToneNode } from './tones';
import { displayName } from './names';
import { anyToFeatures } from './topo';
import { overlap } from './year';

export interface Civ {
  id: string;
  name: string;
  from: number;
  to: number;
  fromApprox?: boolean;
  peak?: number;
  /** Farbton, beim Laden vergeben (Index in die Palette des Kartenstils). */
  tone: number;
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
  /** Fläche in km². */
  area: number;
  civ?: string;
  /** Farbton, für alle Einträge eines Staats gleich, damit beim Blättern nichts flackert. */
  tone: number;
  feature: Feature;
  startsChange?: boolean;
  endsState?: boolean;
}

/** Alle Einträge mit demselben Namen zusammengefasst. */
export interface Polity {
  name: string;
  /** Kurzer Name für Karte und Panel. */
  label: string;
  from: number;
  to: number;
  rows: PolityRow[];
  civ?: string;
  tone: number;
  wikipedia?: string;
  wikidata?: string;
}

export interface Atlas {
  rows: PolityRow[];
  polities: Map<string, Polity>;
  civs: Civ[];
  land: Feature[];
  changes: ChangeIndex<PolityRow>;
  /** Jahre aller Momentaufnahmen, für die Aktivitätskurve am Zeitregler. */
  changeYears: number[];
  sample: boolean;
}

type CivJson = Omit<Civ, 'tone'>;

const EARTH_KM2 = 6371 * 6371;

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

/** Antarktis weglassen: Dort gab es nie Staaten, und die Pole sind ohnehin abgeschnitten. */
function withoutAntarctica(land: Feature[]): Feature[] {
  return land.flatMap((f) => {
    const g = f.geometry;
    if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return [f];
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return polys
      .filter((p) => p[0].reduce((s, c) => s + c[1], 0) / p[0].length > -60)
      .map((coordinates): Feature => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } }));
  });
}

/** Rechteck in Längen- und Breitengraden, ohne Rücksicht auf die Datumsgrenze. */
function lonLatBox(feature: Feature): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const g = feature.geometry;
  if (g && (g.type === 'Polygon' || g.type === 'MultiPolygon')) {
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const p of polys)
      for (const ring of p)
        for (const [x, y] of ring) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
  }
  return [x0, y0, x1, y1];
}

function civMatcher(civs: CivJson[]) {
  const compiled = civs.map((c) => ({
    civ: c,
    inc: c.match.map((m) => new RegExp(m, 'i')),
    exc: (c.exclude ?? []).map((m) => new RegExp(m, 'i')),
  }));
  return (name: string, from: number, to: number): CivJson | undefined =>
    compiled.find(
      ({ civ, inc, exc }) =>
        inc.some((r) => r.test(name)) &&
        !exc.some((r) => r.test(name)) &&
        overlap([from, to], [civ.from, civ.to]) !== null,
    )?.civ;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

export function buildAtlas(polityData: unknown, landData: unknown, sample: boolean): Atlas {
  const civJson = civsJson as CivJson[];
  const matchCiv = civMatcher(civJson);
  const rows: PolityRow[] = [];
  const boxes: [number, number, number, number][] = [];
  anyToFeatures(polityData).forEach((raw, i) => {
    const p = (raw.properties ?? {}) as Record<string, unknown>;
    const name = str(p.Name);
    const from = Number(p.FromYear);
    const to = Number(p.ToYear);
    if (!name || !Number.isFinite(from) || !Number.isFinite(to) || !raw.geometry) return;
    const feature = fixWinding(raw);
    const area = Number(p.Area);
    rows.push({
      id: i,
      name,
      from,
      to,
      relation: String(p.Type ?? '').toUpperCase() === 'RELATION',
      wikipedia: str(p.Wikipedia),
      wikidata: str(p.Wikidata),
      area: Number.isFinite(area) && area > 0 ? area : geoArea(feature) * EARTH_KM2,
      civ: matchCiv(name, from, to)?.id,
      tone: 0,
      feature,
    });
    boxes.push(lonLatBox(feature));
  });

  markChanges(rows);

  // Farbtöne: ein Knoten je Zivilisation bzw. je Staat, Nachbarn in Raum und Zeit bekommen
  // verschiedene Töne. So bleibt die Farbe eines Staats über alle Jahre gleich.
  const nodeOf = (r: PolityRow) => (r.civ ? `civ:${r.civ}` : r.name);
  const nodes = new Map<string, ToneNode>();
  rows.forEach((r, i) => {
    if (r.relation) return;
    const key = nodeOf(r);
    let n = nodes.get(key);
    if (!n) {
      n = { key, size: 0, spans: [] };
      nodes.set(key, n);
    }
    n.size = Math.max(n.size, r.area);
    n.spans.push({ from: r.from, to: r.to, box: boxes[i] });
  });
  const tones = assignTones([...nodes.values()], TONES);
  for (const r of rows) r.tone = tones.get(nodeOf(r)) ?? 0;

  const civs: Civ[] = civJson.map((c) => ({ ...c, tone: tones.get(`civ:${c.id}`) ?? 0 }));

  const polities = new Map<string, Polity>();
  for (const r of rows) {
    const p = polities.get(r.name);
    if (!p) {
      polities.set(r.name, {
        name: r.name,
        label: r.name,
        from: r.from,
        to: r.to,
        rows: [r],
        civ: r.civ,
        tone: r.tone,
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
  for (const p of polities.values()) p.label = displayName(p.name, p.to);

  const changeYears = rows.filter((r) => !r.relation).flatMap((r) => [r.from, r.to]);

  return {
    rows,
    polities,
    civs,
    land: withoutAntarctica(anyToFeatures(landData).map(fixWinding)),
    changes: indexChanges(rows),
    changeYears,
    sample,
  };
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
  return rows.filter((r) => r.from <= year && year <= r.to).sort((a, b) => b.area - a.area);
}
