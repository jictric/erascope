// Beziehungen zwischen zwei Staaten aus den RELATION-Einträgen von Cliopatria.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildAtlas } from './data';
import { parseRelation, relationTitle, relationVerb } from './relations';

describe('Beziehungen', () => {
  it('lesen die vier Arten aus dem Namen', () => {
    expect(parseRelation('(Alliance between Ayutthaya and Lan Xang)')).toEqual({
      kind: 'alliance',
      a: 'Ayutthaya',
      b: 'Lan Xang',
    });
    expect(parseRelation('(Joseon nominally subject to Ming Dynasty)')).toEqual({
      kind: 'nominal',
      a: 'Joseon',
      b: 'Ming Dynasty',
    });
    expect(parseRelation('(Kingdom of Kartli subject to Safavid Empire)')).toEqual({
      kind: 'subject',
      a: 'Kingdom of Kartli',
      b: 'Safavid Empire',
    });
    expect(parseRelation('(Personal union of Kingdom of Poland with Grand Duchy of Lithuania)')).toEqual({
      kind: 'union',
      a: 'Kingdom of Poland',
      b: 'Grand Duchy of Lithuania',
    });
    expect(parseRelation('(British Empire)')).toBeNull();
    expect(parseRelation('Kingdom of France')).toBeNull();
  });

  it('teilen ein Bündnis dort, wo beide Namen bekannte Staaten sind', () => {
    const name = '(Alliance between Kingdom of Hejaz and Nejd and Emirate of Transjordan)';
    expect(parseRelation(name)?.b).toBe('Emirate of Transjordan');
    const known = new Set(['Kingdom of Hejaz', 'Nejd and Emirate of Transjordan']);
    expect(parseRelation(name, (n) => known.has(n))).toEqual({
      kind: 'alliance',
      a: 'Kingdom of Hejaz',
      b: 'Nejd and Emirate of Transjordan',
    });
    // Keine Teilung passt: dann die gierige
    expect(parseRelation(name, () => false)?.a).toBe('Kingdom of Hejaz and Nejd');
  });

  it('benennen die Beziehung aus Sicht beider Seiten', () => {
    const r = parseRelation('(Joseon nominally subject to Ming Dynasty)')!;
    expect(relationTitle(r, (n) => (n === 'Joseon' ? 'Joseon-Dynastie' : 'Ming-Dynastie'))).toBe(
      'Joseon-Dynastie, nominell abhängig von Ming-Dynastie',
    );
    expect(relationVerb(r, 'Joseon')).toBe('Nominell abhängig von');
    expect(relationVerb(r, 'Ming Dynasty')).toBe('Nominelle Oberhoheit über');
    const s = parseRelation('(Kingdom of Kartli subject to Safavid Empire)')!;
    expect(relationVerb(s, 'Safavid Empire')).toBe('Oberhoheit über');
    const u = parseRelation('(Personal union of Kingdom of Poland with Grand Duchy of Lithuania)')!;
    expect(relationTitle(u, (n) => n)).toBe('Personalunion von Kingdom of Poland und Grand Duchy of Lithuania');
    expect(relationVerb(u, 'Grand Duchy of Lithuania')).toBe('Personalunion mit');
  });
});

const polities = 'public/data/polities.json';
const land = 'node_modules/world-atlas/land-50m.json';

describe('Beziehungen in den Kartendaten', () => {
  it.skipIf(!existsSync(polities))('werden alle gelesen und tragen einen lesbaren Titel', () => {
    const atlas = buildAtlas(JSON.parse(readFileSync(polities, 'utf8')), JSON.parse(readFileSync(land, 'utf8')), false);
    expect(atlas.relations.length).toBeGreaterThanOrEqual(40);
    let known = 0;
    for (const p of atlas.relations) {
      expect(p.relation).toBeDefined();
      expect(p.label).not.toMatch(/^\(/);
      const { a, b } = p.relation!;
      if (atlas.polities.has(a)) known++;
      if (atlas.polities.has(b)) known++;
    }
    // Fast alle Seiten sind Staaten der Karte; Ausnahmen wie „Delhi Sultanate“ heißen dort anders
    expect(known / (atlas.relations.length * 2)).toBeGreaterThan(0.9);
    const joseon = atlas.relations.find((p) => p.relation!.a === 'Joseon');
    expect(joseon?.relation?.b).toBe('Ming Dynasty');
  });
});
