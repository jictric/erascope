import { describe, expect, it } from 'vitest';
import { assignTones, type ToneNode } from './tones';

const node = (key: string, from: number, to: number, box: [number, number, number, number], size = 1): ToneNode => ({
  key,
  size,
  spans: [{ from, to, box }],
});

describe('Farbtöne', () => {
  it('geben Nachbarn zur selben Zeit verschiedene Töne', () => {
    const nodes = [
      node('A', 1000, 1100, [0, 0, 10, 10], 3),
      node('B', 1000, 1100, [10, 0, 20, 10], 2),
      node('C', 1000, 1100, [5, 5, 15, 15], 1),
    ];
    const t = assignTones(nodes, 8);
    expect(new Set([t.get('A'), t.get('B'), t.get('C')]).size).toBe(3);
  });

  it('bleiben im erlaubten Bereich, auch wenn die Töne knapp werden', () => {
    const nodes = Array.from({ length: 12 }, (_, i) => node(`N${i}`, 0, 50, [0, 0, 10, 10], 12 - i));
    const t = assignTones(nodes, 4);
    for (const v of t.values()) expect(v).toBeGreaterThanOrEqual(0);
    for (const v of t.values()) expect(v).toBeLessThan(4);
  });

  it('sind bei gleichen Daten immer gleich', () => {
    const nodes = [node('A', 0, 100, [0, 0, 5, 5]), node('B', 0, 100, [4, 4, 9, 9])];
    expect(assignTones(nodes, 8)).toEqual(assignTones(nodes, 8));
  });
});
