import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isPacked, lazyPackedFeatures, type PackedPolities } from './packed';
import { lazyTopoFeatures, type Topology } from './topo';

// Dieselben zwei Flächen wie in topo.test.ts: ein Quadrat und dasselbe Quadrat andersherum, dazu eine zweite
// Aufnahme des Quadrats, die denselben Ring teilt
const packed: PackedPolities = {
  format: 'erascope-polities',
  version: 1,
  transform: { scale: [1, 1], translate: [0, 0] },
  arcs: { n: [3, 3], x: [0, 10, 0, 10, -10, 0], y: [0, 0, 10, 10, 0, -10] },
  rings: { n: [2, 2], refs: [0, 1, ~1, 1] },
  names: [
    ['Quadrat', 'Square', 'Q1'],
    ['Umgedreht', '', ''],
  ],
  rows: [
    [0, -100, 0, 0, 12.5],
    [1, -50, 50, 1, 300],
    [0, 1, 100, 0, 12.5, 'Square (later)', 'Q1'],
  ],
  shapes: [1, 1, 0, 1, 1, 1, 1, 1, -1],
};

describe('gepackte Karte', () => {
  it('erkennt das Format', () => {
    expect(isPacked(packed)).toBe(true);
    expect(isPacked({ type: 'Topology' })).toBe(false);
  });

  it('liest Ringe, umgedrehte Bögen, Eigenschaften und Rechtecke', () => {
    const [a, b, c] = lazyPackedFeatures(packed);
    expect(a.geometry()).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
      ],
    });
    expect(b.geometry()).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [0, 10],
          [10, 10],
          [10, 0],
          [0, 0],
        ],
      ],
    });
    expect(a.box).toEqual([0, 0, 10, 10]);
    expect(a.properties).toEqual({
      Name: 'Quadrat',
      FromYear: -100,
      ToYear: 0,
      Type: 'POLITY',
      Wikipedia: 'Square',
      Wikidata: 'Q1',
      Area: 12.5,
    });
    expect(b.properties).toMatchObject({ Type: 'RELATION', Wikipedia: undefined, Wikidata: undefined });
    expect(c.properties).toMatchObject({ Name: 'Quadrat', Wikipedia: 'Square (later)' });
  });

  it('packt einen geteilten Ring nur einmal aus', () => {
    const [a, , c] = lazyPackedFeatures(packed);
    const ringA = (a.geometry() as { coordinates: number[][][] }).coordinates[0];
    const ringC = (c.geometry() as { coordinates: number[][][] }).coordinates[0];
    expect(ringC).toBe(ringA);
  });

  // Die gepackte Datei muss dieselben Flächen liefern wie das TopoJSON, aus dem sie entstand (npm run data)
  const topoFile = 'data/raw/polities.topo.json';
  const packedFile = 'public/data/polities.json';
  it.skipIf(!existsSync(topoFile) || !existsSync(packedFile))('stimmt mit dem TopoJSON überein', () => {
    const topo = lazyTopoFeatures(JSON.parse(readFileSync(topoFile, 'utf8')) as Topology);
    const mine = lazyPackedFeatures(JSON.parse(readFileSync(packedFile, 'utf8')) as PackedPolities);
    expect(mine).toHaveLength(topo.length);
    for (let i = 0; i < topo.length; i++) {
      const t = topo[i].properties;
      const m = mine[i].properties;
      expect([m.Name, m.FromYear, m.ToYear, m.Type, m.Wikipedia, m.Wikidata], String(i)).toEqual([
        t.Name,
        t.FromYear,
        t.ToYear,
        t.Type,
        t.Wikipedia || undefined,
        t.Wikidata || undefined,
      ]);
      expect(Math.abs(Number(m.Area) - Number(t.Area)), String(i)).toBeLessThan(0.51);
      expect(mine[i].box, String(i)).toEqual(topo[i].box);
    }
    // Die Flächen selbst: jede 50. Aufnahme Punkt für Punkt
    for (let i = 0; i < topo.length; i += 50) {
      const t = topo[i].geometry();
      const m = mine[i].geometry();
      const polys = (g: typeof t) =>
        g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      expect(polys(m), String(i)).toEqual(polys(t));
    }
  });
});
