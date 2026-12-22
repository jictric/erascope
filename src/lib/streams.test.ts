import { describe, expect, it } from 'vitest';
import type { PolityRow } from './data';
import { yearToPos } from './eras';
import { civs, REGIONS, type CivData } from './history';
import { bandAt, civAreas, layoutStreams, LANE_GAP, sampleIndex, sampleYears } from './streams';

const civ = (id: string) => civs.find((c) => c.id === id)!;

function row(name: string, civId: string, from: number, to: number, area: number, relation = false): PolityRow {
  return {
    id: 0,
    name,
    from,
    to,
    relation,
    area,
    civ: civId,
    tone: 0,
    feature: { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: {} },
  };
}

describe('Ströme', () => {
  it('nimmt die Stichjahre an gleichmäßigen Reglerpositionen', () => {
    const years = sampleYears(101);
    expect(years[0]).toBeLessThan(-3000);
    expect(years[100]).toBeGreaterThan(2000);
    for (let i = 1; i < years.length; i++) expect(years[i]).toBeGreaterThanOrEqual(years[i - 1]);
    expect(yearToPos(years[50])).toBeCloseTo(0.5, 1);
    expect(sampleIndex(years, years[30])).toBe(30);
  });

  it('zählt Sammelgebilde nicht doppelt zu ihren Mitgliedern', () => {
    const years = [1800, 1900, 1950];
    const c: CivData = { ...civ('england') };
    const rows = [
      row('United Kingdom', c.id, 1801, 2024, 250_000),
      row('India', c.id, 1858, 1947, 4_000_000),
      row('(British Empire)', c.id, 1858, 1947, 30_000_000),
      row('Gibraltar', c.id, 1800, 2024, 7, true),
    ];
    // 1800 noch nichts, 1900 das Sammelgebilde statt der Summe, 1950 nur das Königreich
    expect(civAreas(c, rows, years)).toEqual([0, 30_000_000, 250_000]);
    expect(civAreas(c, rows.slice(0, 2), years)).toEqual([0, 4_250_000, 250_000]);
  });

  it('gibt jeder Zivilisation ein Band in der Bahn ihrer Region', () => {
    const height = 300;
    const layout = layoutStreams(civs, [], height);
    expect(layout.bands).toHaveLength(civs.length);
    // Bahnen in der Reihenfolge der Regionen, mit Abstand, alle in der Fläche
    const order = REGIONS.map((r) => r.id).filter((id) => civs.some((c) => c.region === id));
    expect(layout.lanes.map((l) => l.region)).toEqual(order);
    for (let i = 1; i < layout.lanes.length; i++) {
      expect(layout.lanes[i].y0 - layout.lanes[i - 1].y1).toBeCloseTo(LANE_GAP);
    }
    expect(layout.lanes.at(-1)!.y1).toBeLessThanOrEqual(height + 0.01);
    for (const b of layout.bands) {
      expect(b.i1).toBeGreaterThan(b.i0);
      const lane = layout.lanes.find((l) => l.region === b.civ.region)!;
      for (let i = b.i0; i <= b.i1; i++) {
        expect(b.bottom[i]).toBeGreaterThan(b.top[i]);
        expect(b.top[i]).toBeGreaterThanOrEqual(lane.y0 - 0.01);
        expect(b.bottom[i]).toBeLessThanOrEqual(lane.y1 + 0.01);
      }
    }
  });

  it('passt auch in eine niedrige Fläche', () => {
    const layout = layoutStreams(civs, [], 160);
    expect(layout.lanes.at(-1)!.y1).toBeLessThanOrEqual(160.01);
  });

  it('macht große Reiche dicker als kleine', () => {
    const rows = [row('Roman Empire', 'rome', -27, 395, 4_500_000), row('Aksum', 'aksum', 100, 900, 1_200_000)];
    const layout = layoutStreams(civs, rows, 300);
    const i = sampleIndex(layout.years, 117);
    const thick = (id: string) => {
      const b = layout.bands.find((x) => x.civ.id === id)!;
      return b.bottom[i] - b.top[i];
    };
    expect(thick('rome')).toBeGreaterThan(thick('aksum'));
    expect(thick('aksum')).toBeGreaterThan(thick('maya'));
  });

  it('findet das Band unter dem Mauszeiger', () => {
    const layout = layoutStreams(civs, [], 300);
    const rome = layout.bands.find((b) => b.civ.id === 'rome')!;
    const i = sampleIndex(layout.years, 117);
    expect(bandAt(layout, i, (rome.top[i] + rome.bottom[i]) / 2)?.civ.id).toBe('rome');
    expect(bandAt(layout, i, -5)).toBeUndefined();
  });
});
