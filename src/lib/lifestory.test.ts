import { describe, expect, it } from 'vitest';
import type { PolityRow } from './data';
import { civs } from './history';
import { areaAt, contemporaries, lifeStory, yearTicks } from './lifestory';

function row(name: string, from: number, to: number, area: number, relation = false): PolityRow {
  return {
    id: 0,
    name,
    from,
    to,
    relation,
    area,
    civ: 'x',
    tone: 0,
    feature: { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: {} },
  };
}

describe('Lebenslauf', () => {
  it('zählt Sammelgebilde nicht doppelt und lässt abhängige Gebiete weg', () => {
    const rows = [
      row('United Kingdom', 1801, 2024, 250_000),
      row('India', 1858, 1947, 4_000_000),
      row('(British Empire)', 1858, 1947, 30_000_000),
      row('Gibraltar', 1800, 2024, 7, true),
    ];
    expect(areaAt(rows, 1800)).toBe(0);
    expect(areaAt(rows, 1900)).toBe(30_000_000);
    expect(areaAt(rows, 1950)).toBe(250_000);
  });

  it('trifft jeden Wechsel genau und findet den größten Stand', () => {
    const rows = [row('A', -500, -201, 100_000), row('A', -200, 117, 2_000_000), row('A', 118, 400, 1_500_000)];
    const s = lifeStory(rows, -753, 476, 20);
    expect(s.points[0]).toEqual({ year: -753, area: 0 });
    expect(s.points.at(-1)).toEqual({ year: 476, area: 0 });
    expect(s.peak).toEqual({ year: -200, area: 2_000_000 });
    // Die Jahre vor und nach jedem Wechsel sind dabei, ein Jahr 0 nicht
    const years = s.points.map((p) => p.year);
    expect(years).toEqual(expect.arrayContaining([-501, -500, -201, -200, 117, 118, 400, 401]));
    expect(years).not.toContain(0);
    for (let i = 1; i < years.length; i++) expect(years[i]).toBeGreaterThan(years[i - 1]);
  });

  it('hat ohne bekannte Grenzen keinen größten Stand', () => {
    const s = lifeStory([], -3000, -1800, 10);
    expect(s.peak).toBeUndefined();
    expect(s.points.every((p) => p.area === 0)).toBe(true);
  });

  it('stellt bekannte Zeitgenossen mit viel gemeinsamer Zeit nach vorn', () => {
    const rome = civs.find((c) => c.id === 'rome')!;
    const list = contemporaries(civs, rome.from, rome.to, rome.id);
    const ids = list.map((c) => c.civ.id);
    expect(ids).not.toContain('rome');
    expect(ids.slice(0, 6)).toEqual(expect.arrayContaining(['china', 'egypt', 'greece']));
    // Die Hunnen kommen erst am Ende Roms und sind weniger bekannt
    expect(ids.indexOf('huns')).toBeGreaterThan(ids.indexOf('persia'));
    // Die Maya bestanden die ganze Zeit Roms
    expect(list.find((c) => c.civ.id === 'maya')!.shared).toBe(1228);
  });

  it('beschriftet runde Jahre, ohne Jahr 0 und nicht an den Enden', () => {
    expect(yearTicks(-753, 476)).toEqual([-500, 1]);
    const t = yearTicks(-3100, -30);
    expect(t.length).toBeGreaterThan(0);
    expect(t.length).toBeLessThanOrEqual(3);
    for (const y of t) expect(Math.abs(y % 500)).toBe(0);
    expect(yearTicks(1206, 1368)).toEqual([1250, 1300]);
  });
});
