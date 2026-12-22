// Liest die gepackte Karte aus scripts/pack-polities.mjs: Bögen wie in TopoJSON, jeder Ring einmal, die
// Momentaufnahmen verweisen auf Ringe. Ausgepackt wird erst, wenn jemand eine Fläche braucht, und jeder Ring
// nur einmal, auch wenn hundert Aufnahmen ihn teilen.
import type { Geometry, Position } from 'geojson';
import type { LazyFeature } from './topo';

export const PACKED_FORMAT = 'erascope-polities';

export interface PackedPolities {
  format: typeof PACKED_FORMAT;
  version: number;
  transform: { scale: [number, number]; translate: [number, number] };
  /** Je Bogen die Zahl der Punkte, dazu alle Punkte als Differenzen wie in TopoJSON. */
  arcs: { n: number[]; x: number[]; y: number[] };
  /** Je Ring die Zahl der Bogenverweise, dazu alle Verweise als Differenz zum vorigen im selben Ring. */
  rings: { n: number[]; refs: number[] };
  /** Name, Wikipedia-Artikel und Wikidata-Eintrag; leer, wenn es keinen gibt. */
  names: [string, string, string][];
  /** Name (Index), von, bis, Merkmale (1 = Beziehung), Fläche in km², abweichend Wikipedia und Wikidata. */
  rows: [number, number, number, number, number, string?, string?][];
  /** Je Zeile: Polygone, je Polygon Ringe, dann die Ring-Nummern als Differenz zur vorigen. */
  shapes: number[];
}

export function isPacked(data: unknown): data is PackedPolities {
  return (data as { format?: string })?.format === PACKED_FORMAT;
}

export function lazyPackedFeatures(d: PackedPolities): LazyFeature[] {
  const [sx, sy] = d.transform.scale;
  const [tx, ty] = d.transform.translate;

  // Bögen: Punkte in Grad, je Bogen ein Rechteck
  const arcCount = d.arcs.n.length;
  const arcStart = new Int32Array(arcCount + 1);
  for (let i = 0; i < arcCount; i++) arcStart[i + 1] = arcStart[i] + d.arcs.n[i];
  const lon = new Float64Array(arcStart[arcCount]);
  const lat = new Float64Array(arcStart[arcCount]);
  const arcBox = new Float64Array(arcCount * 4);
  for (let a = 0; a < arcCount; a++) {
    let x = 0;
    let y = 0;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = arcStart[a]; k < arcStart[a + 1]; k++) {
      x += d.arcs.x[k];
      y += d.arcs.y[k];
      const px = x * sx + tx;
      const py = y * sy + ty;
      lon[k] = px;
      lat[k] = py;
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
    }
    arcBox.set([x0, y0, x1, y1], a * 4);
  }

  // Ringe: Verweise auf Bögen, je Ring ein Rechteck
  const ringCount = d.rings.n.length;
  const ringStart = new Int32Array(ringCount + 1);
  for (let i = 0; i < ringCount; i++) ringStart[i + 1] = ringStart[i] + d.rings.n[i];
  const refs = new Int32Array(ringStart[ringCount]);
  const ringBox = new Float64Array(ringCount * 4);
  for (let r = 0; r < ringCount; r++) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = ringStart[r]; k < ringStart[r + 1]; k++) {
      const ref = k === ringStart[r] ? d.rings.refs[k] : refs[k - 1] + d.rings.refs[k];
      refs[k] = ref;
      const b = (ref < 0 ? ~ref : ref) * 4;
      if (arcBox[b] < x0) x0 = arcBox[b];
      if (arcBox[b + 1] < y0) y0 = arcBox[b + 1];
      if (arcBox[b + 2] > x1) x1 = arcBox[b + 2];
      if (arcBox[b + 3] > y1) y1 = arcBox[b + 3];
    }
    ringBox.set([x0, y0, x1, y1], r * 4);
  }

  const ringCache: (Position[] | undefined)[] = new Array(ringCount);
  const ringAt = (r: number): Position[] => {
    const cached = ringCache[r];
    if (cached) return cached;
    const out: Position[] = [];
    for (let k = ringStart[r]; k < ringStart[r + 1]; k++) {
      const ref = refs[k];
      const a = ref < 0 ? ~ref : ref;
      const s = arcStart[a];
      const e = arcStart[a + 1];
      // Der erste Punkt eines Bogens ist der letzte des vorigen
      const skip = out.length ? 1 : 0;
      if (ref < 0) for (let i = e - 1 - skip; i >= s; i--) out.push([lon[i], lat[i]]);
      else for (let i = s + skip; i < e; i++) out.push([lon[i], lat[i]]);
    }
    const first = out[0];
    const last = out[out.length - 1];
    if (first && (first[0] !== last[0] || first[1] !== last[1])) out.push(first);
    ringCache[r] = out;
    return out;
  };

  const out: LazyFeature[] = [];
  let pos = 0;
  let ring = 0;
  for (const [i, from, to, flags, area, wp, wd] of d.rows) {
    const polys: number[][] = [];
    const box: LazyFeature['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    const polyCount = d.shapes[pos++];
    for (let p = 0; p < polyCount; p++) {
      const ids: number[] = [];
      const count = d.shapes[pos++];
      for (let k = 0; k < count; k++) {
        ring += d.shapes[pos++];
        ids.push(ring);
        const b = ring * 4;
        if (ringBox[b] < box[0]) box[0] = ringBox[b];
        if (ringBox[b + 1] < box[1]) box[1] = ringBox[b + 1];
        if (ringBox[b + 2] > box[2]) box[2] = ringBox[b + 2];
        if (ringBox[b + 3] > box[3]) box[3] = ringBox[b + 3];
      }
      polys.push(ids);
    }
    const [name, nameWp, nameWd] = d.names[i];
    out.push({
      properties: {
        Name: name,
        FromYear: from,
        ToYear: to,
        Type: flags & 1 ? 'RELATION' : 'POLITY',
        Wikipedia: (wp ?? nameWp) || undefined,
        Wikidata: (wd ?? nameWd) || undefined,
        Area: area,
      },
      box,
      geometry: (): Geometry =>
        polys.length === 1
          ? { type: 'Polygon', coordinates: polys[0].map(ringAt) }
          : { type: 'MultiPolygon', coordinates: polys.map((p) => p.map(ringAt)) },
    });
  }
  return out;
}
