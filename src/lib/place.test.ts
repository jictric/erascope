// Wer herrschte hier? Geprüft mit den gebauten Kartendaten (npm run data).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildAtlas } from './data';
import { rulerIn, rulersAt, type Ruler } from './place';
import { parsePlace, roundPlace } from './url';
import { MAX_YEAR } from './year';

const polities = 'public/data/polities.json';
const land = 'node_modules/world-atlas/land-50m.json';

describe('Ort in der Adresse', () => {
  it('liest Länge und Breite und lehnt Unsinn ab', () => {
    expect(parsePlace('35.23,31.78')).toEqual([35.23, 31.78]);
    expect(parsePlace('-74,40.71')).toEqual([-74, 40.71]);
    expect(parsePlace('200,10')).toBeNull();
    expect(parsePlace('abc')).toBeNull();
    expect(parsePlace(null)).toBeNull();
    expect(roundPlace([35.23456, 31.77789])).toEqual([35.23, 31.78]);
  });
});

describe.skipIf(!existsSync(polities))('Wer herrschte hier', () => {
  const atlas = existsSync(polities)
    ? buildAtlas(JSON.parse(readFileSync(polities, 'utf8')), JSON.parse(readFileSync(land, 'utf8')), false)
    : null;
  const names = (list: Ruler[]) => list.map((r) => r.name ?? '—');

  const ordered = (list: Ruler[]) => {
    for (let i = 0; i < list.length; i++) {
      expect(list[i].from).toBeLessThanOrEqual(list[i].to);
      if (i) expect(list[i].from).toBeGreaterThan(list[i - 1].to);
    }
  };

  it('folgen in Jerusalem einander von Ägypten bis Israel', () => {
    const list = rulersAt(atlas!.rows, [35.23, 31.78]);
    ordered(list);
    const n = names(list);
    for (const name of [
      'New Kingdom of Egypt',
      'Neo-Babylonian Empire',
      'Roman Empire',
      'Kingdom of Jerusalem',
      'Ottoman Empire',
    ])
      expect(n).toContain(name);
    expect(rulerIn(list, 1150)?.name).toBe('Kingdom of Jerusalem');
    expect(list[list.length - 1]).toMatchObject({ name: 'State of Israel', to: MAX_YEAR });
  });

  it('nehmen in Rom den Kirchenstaat und beginnen mit den Etruskern', () => {
    const list = rulersAt(atlas!.rows, [12.49, 41.89]);
    ordered(list);
    expect(list[0].name).toBe('Etruscans');
    expect(rulerIn(list, 1500)?.name).toBe('Papal States');
  });

  it('übergehen Splitter großer Staaten (Istanbul 1940 ist türkisch)', () => {
    const list = rulersAt(atlas!.rows, [28.98, 41.01]);
    expect(names(list)).not.toContain('Nazi Germany');
    expect(rulerIn(list, 1940)?.name).toMatch(/Turkey/);
    expect(rulerIn(list, 1600)?.name).toBe('Ottoman Empire');
  });

  it('finden Hafenstädte an groben Küsten und zeigen lange Lücken', () => {
    expect(rulerIn(rulersAt(atlas!.rows, [-74.0, 40.71]), 1900)?.name).toMatch(/United States/);
    expect(rulerIn(rulersAt(atlas!.rows, [-9.14, 38.71]), 1755)?.name).toMatch(/Portugal/);
    // Westsahara: nach dem Abzug Spaniens 1975 verzeichnet Cliopatria keinen Staat mehr
    const sahara = rulersAt(atlas!.rows, [-13.0, 24.5]);
    expect(sahara[sahara.length - 1]).toMatchObject({ to: MAX_YEAR });
    expect(sahara[sahara.length - 1].name).toBeUndefined();
    expect(rulersAt(atlas!.rows, [-30, 30])).toEqual([]);
  });

  it('sind schnell genug für einen Klick', () => {
    const t0 = performance.now();
    for (const at of [
      [116.4, 39.9],
      [31.24, 30.04],
      [77.2, 28.6],
      [-99.13, 19.43],
    ] as [number, number][])
      rulersAt(atlas!.rows, at);
    expect((performance.now() - t0) / 4).toBeLessThan(150);
  });
});
