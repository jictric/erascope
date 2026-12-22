// Zeichnet die Karte im gewählten Stil auf ein Canvas: ruhiges Meer, neutrales Land, Staaten mit
// Gewichtsausgleich, winzige Staaten als Punkte, Beschriftung und Auswahl.
import {
  geoArea,
  geoNaturalEarth1,
  geoPath,
  type GeoContext,
  type GeoPermissibleObjects,
  type GeoProjection,
} from 'd3-geo';
import type { Feature, MultiPoint, Polygon } from 'geojson';
import type { PolityRow } from '../lib/data';
import { isCollective } from '../lib/names';
import { DOT_AREA_PX, DOT_RADIUS, fillFor, mapStyle, strongFor } from '../theme';

/** Rechteck in Bildschirm- oder Kartenpixeln: [links, oben, rechts, unten]. */
export type Rect = [number, number, number, number];

export interface View {
  k: number;
  x: number;
  y: number;
}

interface RowGeo {
  path: Path2D;
  /** Fläche in Kartenpixeln bei Zoom 1. */
  area: number;
  /** Mitte und Rechteck des größten Teilstücks, damit Inseln das Etikett nicht ins Meer ziehen. */
  centroid: [number, number];
  box: Rect;
}

export interface Scene {
  projection: GeoProjection;
  width: number;
  height: number;
  land: Path2D;
  lakes: Path2D;
  /** Ausschnitt der ganzen Welt in Kartenpixeln. */
  world: Rect;
  rowGeo: Map<number, RowGeo>;
}

/** Kartenmitte bei 11° Ost: Der Pazifik rückt an die Ränder, die Naht liegt in der Beringstraße. */
export const CENTER_LON = 11;

function lonLatGrid(lon0: number, lon1: number, lat0: number, lat1: number, step: number): MultiPoint {
  const coordinates: [number, number][] = [];
  for (let lon = lon0; lon <= lon1; lon += step)
    for (let lat = lat0; lat <= lat1; lat += step) coordinates.push([lon, lat]);
  return { type: 'MultiPoint', coordinates };
}

/** Die Welt ohne Polkappen: von der Beringstraße einmal herum, von Feuerland bis Nordgrönland. */
const WORLD = lonLatGrid(CENTER_LON - 180, CENTER_LON + 180, -56, 76, 4);

function toPath(projection: GeoProjection, obj: GeoPermissibleObjects): Path2D {
  const p = new Path2D();
  // Path2D kennt moveTo/lineTo/closePath/arc – mehr braucht geoPath nicht
  geoPath(projection, p as unknown as GeoContext)(obj);
  return p;
}

/**
 * Projektion für eine Fenstergröße. `frame` ist der freie Bereich zwischen den Bedienelementen;
 * bei Zoom 1 passt die Welt genau hinein.
 */
export function createScene(width: number, height: number, land: Feature[], lakes: Feature[], frame: Rect): Scene {
  const projection = geoNaturalEarth1()
    .rotate([-CENTER_LON, 0])
    .fitExtent(
      [
        [frame[0], frame[1]],
        [frame[2], frame[3]],
      ],
      WORLD,
    );
  const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(WORLD);
  return {
    projection,
    width,
    height,
    land: toPath(projection, { type: 'FeatureCollection', features: land }),
    lakes: toPath(projection, { type: 'FeatureCollection', features: lakes }),
    world: [x0, y0, x1, y1],
    rowGeo: new Map(),
  };
}

function largestPart(feature: Feature): Feature {
  const g = feature.geometry;
  if (!g || g.type !== 'MultiPolygon') return feature;
  let best: Feature<Polygon> | null = null;
  let bestArea = -1;
  for (const coordinates of g.coordinates) {
    const part: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } };
    const a = geoArea(part);
    if (a > bestArea) {
      bestArea = a;
      best = part;
    }
  }
  return best ?? feature;
}

export function rowGeo(scene: Scene, row: PolityRow): RowGeo {
  let g = scene.rowGeo.get(row.id);
  if (!g) {
    const measure = geoPath(scene.projection);
    const main = largestPart(row.feature);
    const [[x0, y0], [x1, y1]] = measure.bounds(main);
    g = {
      path: toPath(scene.projection, row.feature),
      area: measure.area(row.feature),
      centroid: measure.centroid(main),
      box: [x0, y0, x1, y1],
    };
    scene.rowGeo.set(row.id, g);
  }
  return g;
}

/** Ist der Staat bei diesem Zoom so klein, dass er als Punkt erscheint? */
export function isDot(scene: Scene, row: PolityRow, k: number): boolean {
  return rowGeo(scene, row).area * k * k < DOT_AREA_PX;
}

export interface Dot {
  row: PolityRow;
  x: number;
  y: number;
}

export interface DrawState {
  ctx: CanvasRenderingContext2D;
  dpr: number;
  scene: Scene;
  view: View;
  rows: PolityRow[];
  isSelected: (row: PolityRow) => boolean;
  hoverId?: number;
  labelFor: (row: PolityRow) => string;
  /** Bereiche unter Bedienelementen: dort keine Beschriftung. */
  obstacles: Rect[];
  /** Beim Folgen einer Zivilisation: Staaten, die zurücktreten. */
  dimmed?: (row: PolityRow) => boolean;
}

/** So deckend zeichnen sich Staaten, die beim Folgen zurücktreten. */
const DIM_ALPHA = 0.3;

/** Zeichnet ein Bild und gibt die Punkte zurück, damit man sie anklicken kann. */
export function drawMap(s: DrawState): Dot[] {
  const { ctx, dpr, scene, view } = s;
  const { k } = view;
  const style = mapStyle();

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = style.sea;
  ctx.fillRect(0, 0, scene.width, scene.height);

  ctx.save();
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * view.x, dpr * view.y);
  const px = 1 / k; // eine Bildschirm-Einheit im Kartenraum

  ctx.fillStyle = style.land;
  ctx.fill(scene.land, 'evenodd');
  // Seen unter den Staaten: Sie zeigen sich nur, wo kein Staat sie bedeckt
  ctx.fillStyle = style.sea;
  ctx.fill(scene.lakes, 'evenodd');

  const areas = s.rows.filter((r) => !r.relation);
  const shapes: PolityRow[] = [];
  const tiny: PolityRow[] = [];
  for (const r of areas) (isDot(scene, r, k) ? tiny : shapes).push(r);

  // Große zuerst, kleinere liegen darüber
  ctx.lineJoin = 'round';
  for (const r of shapes) {
    const g = rowGeo(scene, r);
    const f = fillFor(r.tone, r.area, style);
    const dim = s.dimmed?.(r) ? DIM_ALPHA : 1;
    ctx.globalAlpha = dim;
    ctx.fillStyle = f.fill;
    ctx.fill(g.path, 'evenodd');
    ctx.globalAlpha = f.strokeAlpha * dim;
    ctx.strokeStyle = f.stroke;
    ctx.lineWidth = f.strokeWidth * px;
    ctx.stroke(g.path);
    ctx.globalAlpha = 1;
  }

  // Bündnisse und Oberherrschaften (Typ RELATION) nur als gestrichelte Umrisse
  ctx.setLineDash([4 * px, 3 * px]);
  ctx.strokeStyle = style.relation;
  ctx.lineWidth = 0.9 * px;
  for (const r of s.rows) if (r.relation) ctx.stroke(rowGeo(scene, r).path);
  ctx.setLineDash([]);

  // Hover und Auswahl
  for (const r of shapes) {
    const sel = s.isSelected(r);
    if (!sel && r.id !== s.hoverId) continue;
    const g = rowGeo(scene, r);
    if (sel) {
      ctx.strokeStyle = style.halo;
      ctx.lineWidth = 4.5 * px;
      ctx.stroke(g.path);
    }
    ctx.strokeStyle = style.outline;
    ctx.lineWidth = (sel ? 2.2 : 1.5) * px;
    ctx.stroke(g.path);
  }
  ctx.restore();

  // Ab hier in Bildschirmpixeln
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const dots: Dot[] = [];
  for (const r of tiny) {
    const g = rowGeo(scene, r);
    const x = g.centroid[0] * k + view.x;
    const y = g.centroid[1] * k + view.y;
    if (!Number.isFinite(x) || x < -10 || y < -10 || x > scene.width + 10 || y > scene.height + 10) continue;
    const strong = s.isSelected(r) || r.id === s.hoverId;
    ctx.globalAlpha = s.dimmed?.(r) && !strong ? DIM_ALPHA : 1;
    ctx.beginPath();
    ctx.arc(x, y, strong ? DOT_RADIUS + 1.9 : DOT_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = strongFor(r.tone, style);
    ctx.fill();
    ctx.lineWidth = strong ? 2 : 1.5;
    ctx.strokeStyle = strong ? style.outline : style.halo;
    ctx.stroke();
    ctx.globalAlpha = 1;
    dots.push({ row: r, x, y });
  }

  drawLabels(s, shapes, tiny);
  return dots;
}

type LetterCtx = CanvasRenderingContext2D & { letterSpacing: string };

/** Ab dieser Fläche (km²) kann ein Staat ein Etikett in Versalien bekommen. */
const CAPS_AREA = 400_000;

function drawLabels(s: DrawState, shapes: PolityRow[], tiny: PolityRow[]) {
  const { ctx, scene, view } = s;
  const { k } = view;
  const style = mapStyle();
  const placed: Rect[] = [...s.obstacles];
  const spacing = 'letterSpacing' in ctx;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  // Ausgewählte zuerst, dann nach echter Fläche. Ein Name steht nur einmal auf der Karte.
  const seen = new Set<string>();
  const candidates = [...tiny.filter(s.isSelected), ...shapes].sort(
    (a, b) => Number(s.isSelected(b)) - Number(s.isSelected(a)) || b.area - a.area,
  );
  let rank = 0;
  for (const r of candidates) {
    if (rank >= 50) break;
    const text = s.labelFor(r);
    if (seen.has(text)) continue;
    const sel = s.isSelected(r);
    const g = rowGeo(scene, r);
    const screenArea = g.area * k * k;
    if (!sel && screenArea < 1200) continue;
    if (!sel && isCollective(r.name) && inMember(ctx, scene, r, shapes)) continue;
    const cx = g.centroid[0] * k + view.x;
    // Bei Punkten steht das Etikett darüber
    const cy = g.centroid[1] * k + view.y - (screenArea < DOT_AREA_PX ? 14 : 0);
    if (!Number.isFinite(cx) || cx < 0 || cy < 0 || cx > scene.width || cy > scene.height) continue;

    // Die größten Staaten des Jahres in Versalien, sofern sie auf dem Schirm Platz dafür haben
    const caps = rank < 8 && r.area >= CAPS_AREA && screenArea > 2500;
    const size = (caps ? 12.5 : rank < 16 ? 11 : 10.5) + (sel ? 1.5 : 0);
    const label = caps ? text.toUpperCase() : text;
    ctx.font = `${sel ? 700 : caps ? 600 : 500} ${size}px ${style.labelFont}`;
    if (spacing) (ctx as LetterCtx).letterSpacing = caps ? style.capsSpacing : '0px';
    const w = ctx.measureText(label).width;
    const box: Rect = [cx - w / 2 - 4, cy - size / 2 - 3, cx + w / 2 + 4, cy + size / 2 + 3];
    if (!sel && placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    placed.push(box);
    seen.add(text);
    rank++;

    ctx.globalAlpha = s.dimmed?.(r) && !sel ? 0.5 : 1;
    ctx.strokeStyle = style.labelHalo;
    ctx.lineWidth = 3.5;
    ctx.strokeText(label, cx, cy);
    ctx.fillStyle = caps || sel ? style.ink : style.inkSoft;
    ctx.fillText(label, cx, cy);
    ctx.globalAlpha = 1;
  }
  if (spacing) (ctx as LetterCtx).letterSpacing = '0px';
}

/**
 * Liegt das größte Stück eines Sammelgebildes in einem eigenen Staat, etwa „(Commonwealth of Nations)“
 * auf Großbritannien, gehört das Etikett dort dem Staat. Sonst trüge Großbritannien den Namen des
 * Commonwealth, und „United Kingdom“ fände keinen Platz mehr.
 */
function inMember(ctx: CanvasRenderingContext2D, scene: Scene, row: PolityRow, shapes: PolityRow[]): boolean {
  const [x, y] = rowGeo(scene, row).centroid;
  ctx.save();
  // Pfade und Punkt in Kartenpixeln vergleichen
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const hit = shapes.some(
    (o) => o !== row && !isCollective(o.name) && ctx.isPointInPath(rowGeo(scene, o).path, x, y, 'evenodd'),
  );
  ctx.restore();
  return hit;
}
