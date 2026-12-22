// Prüft mit den gebauten Kartendaten (npm run data), auf welchem Staat ein Ort zu seiner Zeit liegt.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildAtlas } from './data';
import { polityAt } from './find';
import type { LonLat } from './history';

const polities = 'public/data/polities.json';
const land = 'node_modules/world-atlas/land-50m.json';

describe('Staat an einem Ort', () => {
  it.skipIf(!existsSync(polities))('findet Staat und Zivilisation, auch an groben Küsten', () => {
    const atlas = buildAtlas(JSON.parse(readFileSync(polities, 'utf8')), JSON.parse(readFileSync(land, 'utf8')), false);
    const at = (lonLat: LonLat, year: number) => polityAt(atlas.rows, lonLat, year);
    // Kolosseum: Rom, Kaiserzeit
    expect(at([12.49, 41.89], 80)?.civ).toBe('rome');
    // Angkor Wat
    expect(at([103.87, 13.41], 1130)?.civ).toBe('khmer');
    // Lissabon 1755 und New York 1970 liegen an der Küste
    expect(at([-9.14, 38.71], 1755)?.name).toMatch(/Portug/);
    expect(at([-74.0, 40.71], 1970)?.civ).toBe('usa');
    // Tenochtitlan 1500
    expect(at([-99.13, 19.43], 1500)?.civ).toBe('aztec');
    // Mitten im Atlantik liegt nichts
    expect(at([-35, 30], 1800)).toBeUndefined();
  });
});
