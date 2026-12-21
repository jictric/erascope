// Zeichnet die Atlas-Karte auf ein Canvas: Meer mit Schraffur, Gradnetz, Land,
// Reiche als Farbflächen, Küsten, Hervorhebung, Beschriftung und Kompassrose.
import {
  geoGraticule10,
  geoNaturalEarth1,
  geoPath,
  type GeoContext,
  type GeoPermissibleObjects,
  type GeoProjection,
} from 'd3-geo';
import type { Feature } from 'geojson';
import type { PolityRow } from '../lib/data';

export const INK = '#3E2A17';
export const PAPER = '#F2E8CC';
const PAGE = '#EADBB8';
const SEA = '#DCCB9F';
const HATCH = '#C4B07F';

interface RowGeo {
  path: Path2D;
  area: number;
  centroid: [number, number];
}

export interface Scene {
  projection: GeoProjection;
  width: number;
  height: number;
  sphere: Path2D;
  graticule: Path2D;
  land: Path2D;
  rowGeo: Map<number, RowGeo>;
}

function toPath(projection: GeoProjection, obj: GeoPermissibleObjects): Path2D {
  const p = new Path2D();
  // Path2D kennt moveTo/lineTo/closePath/arc – mehr braucht geoPath nicht
  geoPath(projection, p as unknown as GeoContext)(obj);
  return p;
}

export function createScene(width: number, height: number, land: Feature[]): Scene {
  const pad = 14;
  const projection = geoNaturalEarth1().fitExtent(
    [
      [pad, pad],
      [width - pad, height - pad],
    ],
    { type: 'Sphere' },
  );
  return {
    projection,
    width,
    height,
    sphere: toPath(projection, { type: 'Sphere' }),
    graticule: toPath(projection, geoGraticule10()),
    land: toPath(projection, { type: 'FeatureCollection', features: land }),
    rowGeo: new Map(),
  };
}

export function rowGeo(scene: Scene, row: PolityRow): RowGeo {
  let g = scene.rowGeo.get(row.id);
  if (!g) {
    const measure = geoPath(scene.projection);
    g = {
      path: toPath(scene.projection, row.feature),
      area: measure.area(row.feature),
      centroid: measure.centroid(row.feature),
    };
    scene.rowGeo.set(row.id, g);
  }
  return g;
}

export function createSeaPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 6;
  tile.height = 4;
  const t = tile.getContext('2d');
  if (!t) return null;
  t.fillStyle = SEA;
  t.fillRect(0, 0, 6, 4);
  t.fillStyle = HATCH;
  t.fillRect(0, 2, 6, 0.8);
  return ctx.createPattern(tile, 'repeat');
}

export interface DrawState {
  ctx: CanvasRenderingContext2D;
  dpr: number;
  scene: Scene;
  k: number;
  x: number;
  y: number;
  rows: PolityRow[];
  selectedName?: string;
  selectedCiv?: string;
  hoverName?: string;
  labelFor: (row: PolityRow) => string;
  seaPattern: CanvasPattern | null;
}

function isSelected(s: DrawState, r: PolityRow) {
  return r.name === s.selectedName || (s.selectedCiv !== undefined && r.civ === s.selectedCiv);
}

export function drawAtlas(s: DrawState): void {
  const { ctx, dpr, scene, k, x, y } = s;
  const { width: w, height: h } = scene;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
  const px = 1 / k; // eine Bildschirm-Einheit im Kartenraum

  // Meer mit waagerechter Schraffur, die beim Zoomen fein bleibt
  ctx.fillStyle = SEA;
  ctx.fill(s.scene.sphere);
  if (s.seaPattern) {
    s.seaPattern.setTransform(new DOMMatrix().scale(px));
    ctx.fillStyle = s.seaPattern;
    ctx.fill(s.scene.sphere);
  }

  ctx.strokeStyle = 'rgba(62,42,23,0.22)';
  ctx.lineWidth = 0.6 * px;
  ctx.stroke(scene.graticule);

  ctx.fillStyle = PAPER;
  ctx.fill(scene.land, 'evenodd');

  // Reiche: Flächen, dann Grenzlinien
  const areas = s.rows.filter((r) => !r.relation);
  ctx.lineJoin = 'round';
  for (const r of areas) {
    const g = rowGeo(scene, r);
    ctx.globalAlpha = r.civ ? 0.82 : 0.7;
    ctx.fillStyle = r.color;
    ctx.fill(g.path, 'evenodd');
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(62,42,23,0.55)';
  ctx.lineWidth = 0.7 * px;
  for (const r of areas) ctx.stroke(rowGeo(scene, r).path);

  // Bündnisse und Oberherrschaften (Typ RELATION) nur als gestrichelte Umrisse
  ctx.setLineDash([4 * px, 3 * px]);
  ctx.strokeStyle = 'rgba(62,42,23,0.6)';
  ctx.lineWidth = 0.9 * px;
  for (const r of s.rows) if (r.relation) ctx.stroke(rowGeo(scene, r).path);
  ctx.setLineDash([]);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9 * px;
  ctx.stroke(scene.land);

  // Hover und Auswahl
  for (const r of areas) {
    const sel = isSelected(s, r);
    if (!sel && r.name !== s.hoverName) continue;
    const g = rowGeo(scene, r);
    if (sel) {
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 4.5 * px;
      ctx.stroke(g.path);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = (sel ? 2.2 : 1.4) * px;
    ctx.stroke(g.path);
  }

  // Doppelter Rahmen um die Erdkugel
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3 * px;
  ctx.stroke(scene.sphere);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1.1 * px;
  ctx.stroke(scene.sphere);
  ctx.restore();

  drawLabels(s, areas);
  if (w > 520) drawCompass(ctx, dpr, 48, h - 52);
}

function drawLabels(s: DrawState, areas: PolityRow[]) {
  const { ctx, dpr, scene, k, x, y } = s;
  const placed: [number, number, number, number][] = [];
  const hasLetterSpacing = 'letterSpacing' in ctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  // Ausgewählte zuerst, dann nach Fläche
  const order = [...areas].sort(
    (a, b) => Number(isSelected(s, b)) - Number(isSelected(s, a)) || (b.area ?? 0) - (a.area ?? 0),
  );
  let count = 0;
  for (const r of order) {
    if (count >= 45) break;
    const g = rowGeo(scene, r);
    const screenArea = g.area * k * k;
    if (!isSelected(s, r) && screenArea < 1600) continue;
    const cx = g.centroid[0] * k + x;
    const cy = g.centroid[1] * k + y;
    if (!Number.isFinite(cx) || cx < 0 || cy < 0 || cx > scene.width || cy > scene.height) continue;

    const big = screenArea > 22000;
    const size = Math.max(11, Math.min(19, Math.sqrt(screenArea) / 9));
    const text = big ? s.labelFor(r).toUpperCase() : s.labelFor(r);
    ctx.font = big ? `${size}px "IM Fell English SC", serif` : `italic ${size}px "IM Fell English", serif`;
    if (hasLetterSpacing) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = big ? '2px' : '0px';
    const wText = ctx.measureText(text).width;
    const box: [number, number, number, number] = [cx - wText / 2 - 3, cy - size / 2 - 2, cx + wText / 2 + 3, cy + size / 2 + 2];
    if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    placed.push(box);
    count++;

    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3.2;
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = INK;
    ctx.fillText(text, cx, cy);
  }
  if (hasLetterSpacing) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
}

function drawCompass(ctx: CanvasRenderingContext2D, dpr: number, cx: number, cy: number) {
  ctx.setTransform(dpr, 0, 0, dpr, cx * dpr, cy * dpr);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.stroke();
  const spike = (angle: number, len: number, dark: boolean, side: 1 | -1) => {
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(4.5 * side, -4.5);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = dark ? INK : PAPER;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  for (let i = 0; i < 4; i++) {
    spike((i * Math.PI) / 2, 27, true, 1);
    spike((i * Math.PI) / 2, 27, false, -1);
  }
  ctx.fillStyle = INK;
  ctx.font = '11px "IM Fell English SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('N', 0, -31);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
