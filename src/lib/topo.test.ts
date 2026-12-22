import { describe, expect, it } from 'vitest';
import { anyToFeatures, lazyTopoFeatures, topoFeatures, type Topology } from './topo';

const topo: Topology = {
  type: 'Topology',
  transform: { scale: [1, 1], translate: [0, 0] },
  // Zwei Bögen, delta-kodiert: (0,0)→(10,0)→(10,10) und (10,10)→(0,10)→(0,0)
  arcs: [
    [
      [0, 0],
      [10, 0],
      [0, 10],
    ],
    [
      [10, 10],
      [-10, 0],
      [0, -10],
    ],
  ],
  objects: {
    polities: {
      type: 'GeometryCollection',
      geometries: [
        { type: 'Polygon', arcs: [[0, 1]], properties: { Name: 'Quadrat' } },
        { type: 'MultiPolygon', arcs: [[[~1, ~0]]], properties: { Name: 'Umgedreht' } },
        { type: 'Point', properties: { Name: 'Ignoriert' } },
      ],
    },
  },
};

describe('TopoJSON', () => {
  it('dekodiert Polygone mit Delta-Kodierung', () => {
    const [a] = topoFeatures(topo);
    expect(a.properties).toEqual({ Name: 'Quadrat' });
    expect(a.geometry).toEqual({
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
  });

  it('dreht negative Bogenreferenzen um und überspringt Punkte', () => {
    const feats = topoFeatures(topo);
    expect(feats).toHaveLength(2);
    expect(feats[1].geometry).toEqual({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [0, 0],
            [0, 10],
            [10, 10],
            [10, 0],
            [0, 0],
          ],
        ],
      ],
    });
  });

  it('packt Flächen erst auf Nachfrage aus, das Rechteck kommt aus den Bögen', () => {
    const lazy = lazyTopoFeatures(topo);
    const full = topoFeatures(topo);
    expect(lazy).toHaveLength(2);
    expect(lazy.map((l) => l.properties)).toEqual(full.map((f) => f.properties));
    expect(lazy.map((l) => l.geometry())).toEqual(full.map((f) => f.geometry));
    expect(lazy[0].box).toEqual([0, 0, 10, 10]);
    expect(lazy[1].box).toEqual([0, 0, 10, 10]);
  });

  it('nimmt auch GeoJSON', () => {
    const fc = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: null }] };
    expect(anyToFeatures(fc)).toHaveLength(1);
  });
});
