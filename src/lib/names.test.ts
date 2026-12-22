import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildAtlas } from './data';
import { displayName, isCollective } from './names';

describe('Anzeigenamen', () => {
  it('kürzen formelle Namen heutiger Staaten', () => {
    expect(displayName("People's Republic of China", 2024)).toBe('China');
    expect(displayName('Republic of India', 2024)).toBe('India');
    expect(displayName("People's Democratic Republic of Algeria", 2024)).toBe('Algeria');
    expect(displayName('Republic of the Philippines', 2024)).toBe('Philippines');
    expect(displayName('Republic of The Gambia', 2024)).toBe('The Gambia');
    expect(displayName('Kingdom of Saudi Arabia', 2024)).toBe('Saudi Arabia');
    expect(displayName('Russian Federation', 2024)).toBe('Russia');
  });

  it('lassen historische Namen unverändert', () => {
    expect(displayName('Kingdom of France', 1792)).toBe('Kingdom of France');
    expect(displayName('Republic of Venice', 1797)).toBe('Republic of Venice');
  });

  it('entfernen Klammern und lassen Sonderfälle stehen', () => {
    expect(displayName('(Kingdom of Kongo)', 1914)).toBe('Kingdom of Kongo');
    expect(displayName('Commonwealth of Nations', 2024)).toBe('Commonwealth of Nations');
    // Gilt für das Festland bis 1949 und danach für Taiwan, darum kein Kurzname
    expect(displayName('Republic of China', 2024)).toBe('Republic of China');
  });

  it('erkennen Sammelgebilde an den Klammern', () => {
    expect(isCollective('(British Empire)')).toBe(true);
    expect(isCollective('United Kingdom')).toBe(false);
    expect(isCollective('Kingdom of Hawaii (Kamehameha)')).toBe(false);
  });
});

const DE = 'public/data/polity-names-de.json';

describe('Deutsche Staatsnamen', () => {
  it.skipIf(!existsSync(DE))('nimmt Wikidata-Namen nur, wo die ID zum Staat passt', () => {
    const de = JSON.parse(readFileSync(DE, 'utf8')) as Record<string, string>;
    expect(de['Roman Empire']).toBe('Römisches Kaiserreich');
    expect(de['Sumerian City-States']).toBeUndefined();
    // Die ID zeigt auf das Alte Reich, nicht auf Unterägypten
    expect(de['Lower Egypt']).toBeUndefined();
    // Die ID zeigt auf den Wettlauf um Afrika: Der Name steht von Hand im Skript
    expect(de['British Africa']).toBe('Britisch-Afrika');
    // Heutige Staaten kurz wie im Englischen, die Republik China nicht. Gleiche Namen stehen nicht in der Liste
    expect(de["People's Republic of China"]).toBeUndefined();
    expect(de['Republic of Poland']).toBe('Polen');
    expect(de['Republic of China']).toBe('Republik China');
    expect(de['Democratic Republic of the Congo']).toBe('DR Kongo');
    expect(de['Union of Soviet Socialist Republics']).toBe('Sowjetunion');
    for (const [name, label] of Object.entries(de)) {
      expect(isCollective(name)).toBe(false);
      expect(label[0]).toBe(label[0].toUpperCase());
      expect(label).not.toMatch(/\(/);
    }
  });

  it('gelten auch für Sammelgebilde mit gleichem Kern', () => {
    const square = (name: string) => ({
      type: 'Feature',
      properties: { Name: name, FromYear: 1900, ToYear: 1910, Type: 'POLITY', Area: 1 },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 0],
            [0, 0],
          ],
        ],
      },
    });
    const data = {
      type: 'FeatureCollection',
      features: [square('British Empire'), square('(British Empire)'), square('Elam')],
    };
    const atlas = buildAtlas(data, { type: 'FeatureCollection', features: [] }, true, null, {
      'British Empire': 'Britisches Weltreich',
    });
    expect(atlas.polities.get('British Empire')?.label).toBe('Britisches Weltreich');
    expect(atlas.polities.get('(British Empire)')?.label).toBe('Britisches Weltreich');
    expect(atlas.polities.get('Elam')?.label).toBe('Elam');
  });
});
