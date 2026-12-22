// Prüft die aus Wikidata importierten Bezugspunkte (npm run refs) und wie sie sich zu den eigenen fügen.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import wikidataJson from '../data/wikidata.json';
import { addRefs, refs, search, type Ref } from './history';
import { momentsAt, NOW, QUIET } from './sametime';
import { MAX_YEAR, MIN_YEAR } from './year';

const FILE = 'public/data/references-wikidata.json';
const imported: Ref[] = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : [];
const own = [...refs];

describe.skipIf(!imported.length)('Bezugspunkte aus Wikidata', () => {
  it('sind gültig: eindeutig, im Zeitraum, mit Ort und Namen', () => {
    const ids = new Set<string>();
    for (const r of imported) {
      expect(r.id, r.id).toMatch(/^Q\d+$/);
      expect(ids.has(r.id), r.id).toBe(false);
      ids.add(r.id);
      expect(['building', 'person', 'invention', 'event']).toContain(r.kind);
      expect(r.name.de.length, r.id).toBeGreaterThan(0);
      expect(r.when[0], r.id).toBeGreaterThanOrEqual(MIN_YEAR);
      expect(r.when[1], r.id).toBeLessThanOrEqual(MAX_YEAR);
      expect(r.when[0], r.id).toBeLessThanOrEqual(r.when[1]);
      expect(r.when).not.toContain(0);
      const [lon, lat] = r.at;
      expect(Math.abs(lon), r.id).toBeLessThanOrEqual(180);
      expect(Math.abs(lat), r.id).toBeLessThanOrEqual(90);
      // Naturereignisse und Raumflüge ab 30 Sprachen, alle übrigen ab 40
      expect(r.sitelinks, r.id).toBeGreaterThanOrEqual(30);
      expect(r, r.id).not.toHaveProperty('classes');
    }
  });

  it('doppeln keine eigenen Bezugspunkte', () => {
    const curated = new Set(Object.values(wikidataJson as Record<string, { qid: string }>).map((e) => e.qid));
    const ownIds = new Set(own.map((r) => r.id));
    for (const r of imported) {
      expect(curated.has(r.id), r.id).toBe(false);
      expect(ownIds.has(r.id), r.id).toBe(false);
    }
  });

  it('datieren vor Christus richtig: Wikidata zählt ein Jahr 0 mit', () => {
    const when = (de: string) => imported.find((r) => r.name.de === de)?.when[0];
    expect(when('Schlacht bei Marathon')).toBe(-490);
    expect(when('Schlacht bei Actium')).toBe(-31);
    expect(when('Schlacht von Cannae')).toBe(-216);
    expect(when('Westfälischer Friede')).toBe(1648);
  });

  it('haben Naturereignisse und Raumflüge, diese an ihrem Startplatz', () => {
    const find = (de: string) => imported.find((r) => r.name.de === de);
    expect(find('Erdbeben von Lissabon 1755')?.when[0]).toBe(1755);
    expect(find('Ausbruch des Vesuvs 79 n. Chr.')?.when[0]).toBe(79);
    // Wostok 1 startete in Baikonur, nicht in der Mitte der Sowjetunion
    const [lon, lat] = find('Wostok 1')!.at;
    expect(lon).toBeCloseTo(63.3, 0);
    expect(lat).toBeCloseTo(45.9, 0);
    // Ab 30 Sprachen kämen gut 50 Flüge des Space Shuttle; es bleiben nur die Meilensteine
    expect(imported.filter((r) => /^STS-/.test(r.name.de)).length).toBeLessThanOrEqual(3);
  });

  it('lassen Himmelskörper, Elemente, Länder und Stadien weg', () => {
    const names = new Set(imported.map((r) => r.name.de));
    for (const n of ['Uranus', 'Sauerstoff', 'Brasilien', 'Grönland', 'Elektron', 'Eilat', 'Vatikanstadt'])
      expect(names.has(n), n).toBe(false);
    for (const n of ['Computer', 'Fotografie', 'Chinesische Mauer', 'Karthago', 'Burj Khalifa'])
      expect(names.has(n), n).toBe(true);
  });

  it('sind nach dem Laden in der Suche und zur selben Zeit', () => {
    addRefs(imported);
    expect(refs.length).toBe(own.length + imported.length);
    // Eigene gehen vor: ein zweites Mal ändert nichts
    addRefs(imported);
    expect(refs.length).toBe(own.length + imported.length);
    expect(search('westfälischer friede')[0]).toMatchObject({
      type: 'ref',
      ref: { name: { de: 'Westfälischer Friede' } },
    });
    expect(search('marathon').some((h) => h.type === 'ref' && h.ref.name.de === 'Schlacht bei Marathon')).toBe(true);
    expect(momentsAt(-490).some((m) => m.type === 'ref' && m.ref.name.de === 'Schlacht bei Marathon')).toBe(true);
  });

  it('zeigen Personen zu der Zeit, in der man sie kannte', () => {
    addRefs(imported);
    const at = (year: number) => new Set(momentsAt(year).map((m) => m.key));
    // Trump, Putin und Bush mit ihrer heutigen Bekanntheit noch nicht 1970, Reagan nach seinem Tod nicht mehr
    for (const id of ['Q22686', 'Q7747', 'Q207']) expect(at(1970).has(`ref:${id}`), id).toBe(false);
    expect(at(2013).has('ref:Q9960')).toBe(false);
    expect(at(2010).has('ref:Q76')).toBe(true);
    for (const id of ['Q352', 'Q855', 'Q8016']) expect(at(1942).has(`ref:${id}`), id).toBe(true);
  });

  it('zeigen in der Gegenwart nur, was für sie steht', () => {
    addRefs(imported);
    const ids = new Set(imported.map((r) => r.id));
    for (const id of [...NOW, ...QUIET]) expect(ids.has(id), id).toBe(true);
    const refsNow = momentsAt(MAX_YEAR).filter((m) => m.type === 'ref');
    expect(refsNow.length).toBeGreaterThan(5);
    for (const m of refsNow) expect(m.type === 'ref' && NOW.has(m.ref.id), m.key).toBe(true);
    // Unauffällige Einträge nie, auch nicht zu ihrer Zeit
    expect(momentsAt(-801).some((m) => m.key === 'ref:Q13666')).toBe(false);
  });
});
