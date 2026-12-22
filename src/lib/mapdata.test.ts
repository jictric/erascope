// Prüft die gebauten Kartendaten (npm run data): Inseln dürfen beim Vereinfachen nicht verschwinden.
import { existsSync, readFileSync } from 'node:fs';
import type { Feature, Position } from 'geojson';
import { describe, expect, it } from 'vitest';
import { polityFeatures } from './data';
import { topoFeatures, type Topology } from './topo';

function inRing([x, y]: Position, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function contains(f: Feature, p: Position): boolean {
  const g = f.geometry;
  if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return false;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.some((rings) => inRing(p, rings[0]) && !rings.slice(1).some((hole) => inRing(p, hole)));
}

const polities = 'public/data/polities.json';
const lakes = 'public/data/lakes.json';

describe('Kartendaten', () => {
  it.skipIf(!existsSync(polities))('behält Inseln, die nicht das größte Teilstück ihres Staats sind', () => {
    const rows = polityFeatures(JSON.parse(readFileSync(polities, 'utf8')))
      .filter((f) => Number(f.properties.FromYear) <= 2024 && Number(f.properties.ToYear) >= 2024)
      .map((f): Feature => ({ type: 'Feature', properties: f.properties, geometry: f.geometry() }));
    const islands: [string, Position, string][] = [
      ['Korsika', [9.1, 42.1], 'French Fifth Republic'],
      ['Andamanen', [92.75, 11.9], 'Republic of India'],
      ['Samar', [125.0, 12.0], 'Republic of the Philippines'],
      ['Kanaren', [-15.6, 28.0], 'Kingdom of Spain'],
      ['Azoren', [-28.0, 38.6], 'Portugal'],
    ];
    for (const [island, at, state] of islands) {
      const names = rows.filter((f) => contains(f, at)).map((f) => f.properties?.Name);
      expect(names, island).toContain(state);
    }
  });

  it.skipIf(!existsSync(lakes))('hat die großen Seen, aber keine Stauseen', () => {
    const names = topoFeatures(JSON.parse(readFileSync(lakes, 'utf8')) as Topology).map((f) => f.properties?.name);
    for (const lake of ['Lake Victoria', 'Lake Baikal', 'Lake Superior', 'Lake Ladoga', 'Lago Titicaca'])
      expect(names, lake).toContain(lake);
    for (const reservoir of ['Lake Nasser', 'Lake Volta', 'Lake Kariba'])
      expect(names, reservoir).not.toContain(reservoir);
  });
});
