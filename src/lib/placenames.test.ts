import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LonLat } from './history';
import { distanceKm, nameAt, type Places } from './placenames';

describe('Namen für Orte', () => {
  const rows: Places = {
    towns: [
      [12.483, 41.893, 12, 344, 'Rom', 'Rome'],
      [12.453, 41.904, 1.2, 345, 'Vatikanstadt', 'Vatican City'],
      [23.728, 37.984, 6.3, 289, 'Athen', 'Athens'],
      [13.059, 52.401, 3.9, 152, 'Potsdam'],
      [13.383, 52.517, 13.8, 334, 'Berlin'],
    ],
    ruins: [
      [23.726, 37.972, 2.5, 97, 'Akropolis', 'Acropolis of Athens'],
      [26.239, 39.958, 2.5, 123, 'Troja', 'Troy'],
    ],
    sites: [
      [12.492, 41.89, 0, 148, 'Kolosseum', 'Colosseum'],
      [-1.826, 51.179, 0, 137, 'Stonehenge'],
    ],
  };

  it('misst Entfernungen auf der Kugel', () => {
    // Berlin–Potsdam etwa 26 km, ein Grad am Äquator etwa 111 km
    expect(distanceKm([13.383, 52.517], [13.059, 52.401])).toBeCloseTo(25.9, 0);
    expect(distanceKm([0, 0], [1, 0])).toBeCloseTo(111.2, 0);
  });

  it('nennt den Ort, in dem ein Punkt liegt, und den in der Nähe', () => {
    expect(nameAt([12.49, 41.89], rows)).toEqual({ name: { de: 'Rom', en: 'Rome' }, near: false });
    // Im Vatikan der Vatikan, auf der Akropolis Athen, in Potsdam Potsdam, auch wenn Berlin bekannter ist
    expect(nameAt([12.454, 41.903], rows)?.name.de).toBe('Vatikanstadt');
    expect(nameAt([23.726, 37.972], rows)?.name.de).toBe('Athen');
    expect(nameAt([13.06, 52.4], rows)?.name.de).toBe('Potsdam');
    // 20 km vor Rom: bei Rom; 100 km weg: kein Name
    expect(nameAt([12.72, 41.9], rows)).toMatchObject({ name: { de: 'Rom' }, near: true });
    expect(nameAt([13.7, 41.9], rows)).toBeUndefined();
  });

  it('nennt eine Stätte nur, wo kein Ort ist', () => {
    expect(nameAt([12.492, 41.89], rows)?.name.de).toBe('Rom');
    expect(nameAt([-1.83, 51.18], rows)).toEqual({ name: { de: 'Stonehenge' }, near: false });
    expect(nameAt([-1.7, 51.18], rows)).toBeUndefined();
  });

  it('nennt Orte ohne Einwohner hinter bewohnten', () => {
    expect(nameAt([26.24, 39.96], rows)).toEqual({ name: { de: 'Troja', en: 'Troy' }, near: false });
    expect(nameAt([26.3, 39.96], rows)).toMatchObject({ name: { de: 'Troja' }, near: true });
  });
});

const FILE = 'public/data/places.json';

describe.skipIf(!existsSync(FILE))('Namen aus Wikidata', () => {
  const rows: Places = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { towns: [], ruins: [], sites: [] };
  const at = (p: LonLat) => {
    const n = nameAt(p, rows);
    return n && `${n.near ? 'bei ' : ''}${n.name.de}`;
  };

  it('kennt die Orte, nach denen man fragt', () => {
    // Altstadt von Jerusalem, Kolosseum, Brandenburger Tor, Akropolis
    expect(at([35.234, 31.777])).toBe('Jerusalem');
    expect(at([12.492, 41.89])).toBe('Rom');
    expect(at([13.378, 52.516])).toBe('Berlin');
    expect(at([23.726, 37.972])).toBe('Athen');
    // Alexanderplatz und Times Square: die Stadt, nicht Ost-Berlin oder Manhattan
    expect(at([13.413, 52.522])).toBe('Berlin');
    expect(at([-73.985, 40.758])).toBe('New York City');
    // Ausgrabungen: Troja, Karthago, Babylon, Stonehenge; die Pyramiden liegen im Großraum Kairo
    expect(at([26.239, 39.958])).toBe('Troja');
    expect(at([-1.826, 51.179])).toBe('Stonehenge');
    expect(at([31.134, 29.979])).toBe('Kairo');
    expect(at([10.323, 36.853])).toBe('Karthago');
    expect(at([44.424, 32.523])).toBe('Babylon');
  });

  it('schweigt, wo nichts ist', () => {
    // Mitten im Atlantik, in der Sahara
    expect(at([-35, 30])).toBeUndefined();
    expect(at([12, 23])).toBeUndefined();
  });
});
