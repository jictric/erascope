// Prüft die Suche mit allen Daten (eigene und importierte Bezugspunkte, Cliopatria-Staaten): Was man eintippt, soll
// zuerst das bringen, was man meint, auf Deutsch wie auf Englisch.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildAtlas, type Polity } from './data';
import { find, type Found } from './find';
import { addRefs, type Ref } from './history';

const POLITIES = 'public/data/polities.json';
const REFS = 'public/data/references-wikidata.json';
const LAND = 'node_modules/world-atlas/land-50m.json';
const ready = existsSync(POLITIES) && existsSync(REFS);

function key(f: Found): string {
  switch (f.type) {
    case 'civ':
      return `civ:${f.civ.id}`;
    case 'phase':
      return `phase:${f.civ.id}`;
    case 'ref':
      return f.ref.id;
    case 'polity':
      return `polity:${f.polity.name}`;
    case 'epoch':
      return `epoch:${f.epoch.id}`;
    case 'year':
      return `year:${f.year}`;
    case 'life':
      return `life:${f.born}`;
  }
}

let polities: Polity[] | null = null;
function top(query: string, n = 8): string[] {
  if (!polities) {
    addRefs(JSON.parse(readFileSync(REFS, 'utf8')) as Ref[]);
    const names = JSON.parse(readFileSync('public/data/polity-names-de.json', 'utf8'));
    const atlas = buildAtlas(
      JSON.parse(readFileSync(POLITIES, 'utf8')),
      JSON.parse(readFileSync(LAND, 'utf8')),
      false,
      null,
      names,
    );
    polities = [...atlas.polities.values()];
  }
  return find(query, polities, 8).slice(0, n).map(key);
}

/** Anfrage → erster Treffer. */
const FIRST: [string, string][] = [
  // Deutsch
  ['Rom', 'civ:rome'],
  ['Römer', 'civ:rome'],
  ['Ägypten', 'civ:egypt'],
  ['Deutschland', 'civ:germany'],
  ['Preußen', 'civ:germany'],
  ['Athen', 'civ:greece'],
  ['Griechen', 'civ:greece'],
  ['Maya', 'civ:maya'],
  ['Chinesen', 'civ:china'],
  ['Babylon', 'civ:mesopotamia'],
  ['Perser', 'civ:persia'],
  ['Pyramiden', 'giza-pyramid'],
  ['Alexander', 'alexander'],
  ['Washington', 'washington'],
  ['Napoleon', 'napoleon'],
  ['Luther', 'luther'],
  ['Mohammed', 'muhammad'],
  ['Leonardo', 'leonardo'],
  ['Hitler', 'Q352'],
  ['Stalin', 'Q855'],
  ['Kennedy', 'Q9696'],
  ['Gandhi', 'gandhi'],
  ['Bismarck', 'bismarck'],
  ['Beethoven', 'Q255'],
  ['Caesar', 'caesar'],
  ['Cäsar', 'caesar'],
  ['Kolumbus', 'columbus'],
  ['Karl der Große', 'charlemagne'],
  ['Kleopatra', 'cleopatra'],
  ['Sokrates', 'socrates'],
  ['Goethe', 'goethe'],
  ['Einstein', 'einstein'],
  ['Tutanchamun', 'tutankhamun'],
  ['Pest', 'black-death'],
  ['Erster Weltkrieg', 'ww1'],
  ['Französische Revolution', 'french-revolution'],
  ['Mondlandung', 'moon-landing'],
  ['Konstantinopel', 'Q16869'],
  ['Alexandria', 'Q87'],
  ['Troja', 'Q22647'],
  ['Karthago', 'Q6343'],
  ['Reformation', 'epoch:reformation'],
  ['Steinzeit', 'epoch:steinzeit'],
  // Englisch
  ['Rome', 'civ:rome'],
  ['Romans', 'civ:rome'],
  ['Greeks', 'civ:greece'],
  ['Athens', 'civ:greece'],
  ['Egyptians', 'civ:egypt'],
  ['Pharaoh', 'civ:egypt'],
  ['Persians', 'civ:persia'],
  ['Sumerians', 'civ:mesopotamia'],
  ['Chinese', 'civ:china'],
  ['Prussia', 'civ:germany'],
  ['USSR', 'civ:russia'],
  ['Mongols', 'civ:mongols'],
  ['Incas', 'civ:inca'],
  ['Aztecs', 'civ:aztec'],
  ['Ottomans', 'civ:ottomans'],
  ['Vikings', 'civ:vikings'],
  ['Samurai', 'civ:japan'],
  ['Pyramids', 'giza-pyramid'],
  ['Crusades', 'crusade'],
  ['Moon landing', 'moon-landing'],
  ['First World War', 'ww1'],
  ['Great War', 'ww1'],
  ['WW2', 'ww2'],
  ['Black Death', 'black-death'],
  ['Charlemagne', 'charlemagne'],
  ['Berlin Wall', 'Q5086'],
  ['Cold War', 'Q8683'],
  ['Middle Ages', 'epoch:mittelalter'],
  ['Stone Age', 'epoch:steinzeit'],
  ['Renaissance', 'epoch:renaissance'],
  ['Industrial Revolution', 'epoch:industrialisierung'],
];

describe.skipIf(!ready)('Suche mit allen Daten', () => {
  it('bringt zuerst, was man meint', { timeout: 60_000 }, () => {
    const wrong = FIRST.map(([q, want]) => [q, want, top(q, 1)[0]]).filter(([, want, got]) => want !== got);
    expect(wrong).toEqual([]);
  });

  it('stellt Personen mit angefangenem Namen hinter Orte und Werke', { timeout: 60_000 }, () => {
    const rom = top('Rom', 4);
    expect(rom).toContain('colosseum');
    // Romain Rolland, Roman Polański, Clemens von Rom
    for (const id of ['Q47162', 'Q51552', 'Q42887']) expect(rom).not.toContain(id);
    // Beim Tippen findet sich Napoleon trotzdem
    expect(top('Napo', 4)).toContain('napoleon');
  });

  it('lässt Spitznamen aus Wikidata nicht vor die Sache', { timeout: 60_000 }, () => {
    const napoleon = top('Napoleon');
    expect(napoleon.slice(0, 2)).toEqual(['napoleon', 'Q7721']);
    // William McKinley heißt in Wikidata auch „Napoleon der Zölle“, das darf nicht vor die Napoleonischen Kriege
    const mckinley = napoleon.indexOf('Q35041');
    expect(mckinley === -1 || mckinley > napoleon.indexOf('Q78994')).toBe(true);
    // „Hitler“ bringt den Menschen vor dem Ereignis, das nach ihm heißt
    expect(top('Hitler', 2)).toEqual(['Q352', 'nazi-seizure']);
  });
});
