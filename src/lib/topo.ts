// Kleiner TopoJSON-Decoder für Polygone (genug für Cliopatria und world-atlas).
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position } from 'geojson';

type ArcRef = number;
interface TopoGeometry {
  type: string;
  arcs?: ArcRef[][] | ArcRef[][][];
  geometries?: TopoGeometry[];
  properties?: Record<string, unknown>;
  id?: string | number;
}
export interface Topology {
  type: 'Topology';
  transform?: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: Record<string, TopoGeometry>;
}

function decodeArcs(topo: Topology): Position[][] {
  const t = topo.transform;
  return topo.arcs.map((arc) => {
    if (!t) return arc.map((p) => [p[0], p[1]]);
    let x = 0;
    let y = 0;
    return arc.map((p) => {
      x += p[0];
      y += p[1];
      return [x * t.scale[0] + t.translate[0], y * t.scale[1] + t.translate[1]];
    });
  });
}

function ring(refs: ArcRef[], arcs: Position[][]): Position[] {
  const out: Position[] = [];
  for (const ref of refs) {
    const arc = ref < 0 ? arcs[~ref].slice().reverse() : arcs[ref];
    out.push(...(out.length ? arc.slice(1) : arc));
  }
  if (out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) {
    out.push(out[0]);
  }
  return out;
}

function toGeometry(g: TopoGeometry, arcs: Position[][]): Geometry | null {
  if (g.type === 'Polygon') {
    return { type: 'Polygon', coordinates: (g.arcs as ArcRef[][]).map((r) => ring(r, arcs)) } as Polygon;
  }
  if (g.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: (g.arcs as ArcRef[][][]).map((p) => p.map((r) => ring(r, arcs))),
    } as MultiPolygon;
  }
  return null;
}

/** Wandelt das erste (oder das genannte) Objekt einer Topologie in GeoJSON-Features um. */
export function topoFeatures(topo: Topology, objectName?: string): Feature[] {
  const arcs = decodeArcs(topo);
  const root = topo.objects[objectName ?? Object.keys(topo.objects)[0]];
  if (!root) return [];
  const geoms = root.type === 'GeometryCollection' ? (root.geometries ?? []) : [root];
  const out: Feature[] = [];
  for (const g of geoms) {
    const geometry = toGeometry(g, arcs);
    if (!geometry) continue;
    out.push({ type: 'Feature', id: g.id, properties: g.properties ?? {}, geometry });
  }
  return out;
}

/** Ein Objekt der Topologie: Eigenschaften und Rechteck sofort, die Geometrie erst, wenn jemand sie braucht. */
export interface LazyFeature {
  properties: Record<string, unknown>;
  /** [West, Süd, Ost, Nord] in Grad, ohne Rücksicht auf die Datumsgrenze. */
  box: [number, number, number, number];
  /** Baut die GeoJSON-Geometrie, bei jedem Aufruf neu. */
  geometry: () => Geometry;
}

/**
 * Wie `topoFeatures`, nur ohne alle Flächen auf einmal auszupacken: Aus 200.000 Punkten in den Bögen würden fast
 * vier Millionen in den Ringen, und das kostet beim Laden eine halbe Sekunde, obwohl ein Jahr nur ein paar hundert
 * Staaten zeigt. Das Rechteck kommt aus den Rechtecken der Bögen.
 */
export function lazyTopoFeatures(topo: Topology, objectName?: string): LazyFeature[] {
  const arcs = decodeArcs(topo);
  const arcBox = arcs.map((arc) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of arc) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  });
  const root = topo.objects[objectName ?? Object.keys(topo.objects)[0]];
  if (!root) return [];
  const geoms = root.type === 'GeometryCollection' ? (root.geometries ?? []) : [root];
  const out: LazyFeature[] = [];
  for (const g of geoms) {
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue;
    const box: LazyFeature['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    const polys = (g.type === 'Polygon' ? [g.arcs] : g.arcs) as ArcRef[][][];
    for (const p of polys)
      for (const r of p)
        for (const ref of r) {
          const b = arcBox[ref < 0 ? ~ref : ref];
          if (b[0] < box[0]) box[0] = b[0];
          if (b[1] < box[1]) box[1] = b[1];
          if (b[2] > box[2]) box[2] = b[2];
          if (b[3] > box[3]) box[3] = b[3];
        }
    out.push({ properties: g.properties ?? {}, box, geometry: () => toGeometry(g, arcs) as Geometry });
  }
  return out;
}

/** Nimmt TopoJSON oder GeoJSON und liefert immer GeoJSON-Features. */
export function anyToFeatures(data: unknown): Feature[] {
  const d = data as { type?: string };
  if (d?.type === 'Topology') return topoFeatures(data as Topology);
  if (d?.type === 'FeatureCollection') return (data as FeatureCollection).features;
  if (d?.type === 'Feature') return [data as Feature];
  throw new Error('Unbekanntes Datenformat (weder TopoJSON noch GeoJSON)');
}
