import { describe, expect, it } from 'vitest';
import { anyToFeatures, topoFeatures, type Topology } from './topo';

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

  it('nimmt auch GeoJSON', () => {
    const fc = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: null }] };
    expect(anyToFeatures(fc)).toHaveLength(1);
  });
});
