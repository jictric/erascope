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

/** Nimmt TopoJSON oder GeoJSON und liefert immer GeoJSON-Features. */
export function anyToFeatures(data: unknown): Feature[] {
  const d = data as { type?: string };
  if (d?.type === 'Topology') return topoFeatures(data as Topology);
  if (d?.type === 'FeatureCollection') return (data as FeatureCollection).features;
  if (d?.type === 'Feature') return [data as Feature];
  throw new Error('Unbekanntes Datenformat (weder TopoJSON noch GeoJSON)');
}
