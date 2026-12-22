// Deine Lebenszeit: Geburtsjahr in Adresse und Suche, Ereignisse, Menschen, Vergleiche und die neuen Grenzen,
// diese geprüft mit den gebauten Kartendaten (npm run data) und den Einträgen aus Wikidata (npm run refs).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildAtlas } from './data';
import { lifeDistances } from './distances';
import { find } from './find';
import { addRefs, refs, t, type Ref } from './history';
import { borderChanges, eventIn, lifeEvents, lifePeople, type BorderChange } from './lifetime';
import { MAX_YEAR, parseBorn, parseBornQuery } from './year';

const polities = 'public/data/polities.json';
const imported = 'public/data/references-wikidata.json';
const land = 'node_modules/world-atlas/land-50m.json';

describe('Geburtsjahr', () => {
  it('steht in der Adresse als vierstellige Zahl seit 1900', () => {
    expect(parseBorn('1990')).toBe(1990);
    expect(parseBorn('1899')).toBeNull();
    expect(parseBorn(String(MAX_YEAR + 1))).toBeNull();
    expect(parseBorn('19x0')).toBeNull();
    expect(parseBorn(null)).toBeNull();
  });

  it('wird in der Suche ausdrücklich oder als Jahreszahl erkannt', () => {
    expect(parseBornQuery('geboren 1990')).toBe(1990);
    expect(parseBornQuery('Born in 1963')).toBe(1963);
    expect(parseBornQuery('*1975')).toBe(1975);
    expect(parseBornQuery('Jahrgang 1948')).toBe(1948);
    expect(parseBornQuery('1990')).toBeNull();
    expect(parseBornQuery('geboren 1492')).toBeNull();
    const none = new Map().values();
    expect(find('geboren 1990', none)[0]).toMatchObject({ type: 'life', born: 1990 });
    // Eine nackte Jahreszahl springt zuerst ins Jahr, die Lebenszeit steht gleich darunter
    const plain = find('1990', new Map().values());
    expect(plain.map((f) => f.type).slice(0, 2)).toEqual(['year', 'life']);
    expect(find('1492', new Map().values()).some((f) => f.type === 'life')).toBe(false);
  });
});

describe.skipIf(!existsSync(imported))('Was in einem Leben geschah', () => {
  if (existsSync(imported) && !refs.some((r) => r.sitelinks !== undefined))
    addRefs(JSON.parse(readFileSync(imported, 'utf8')) as Ref[]);

  it('sind die bekanntesten Ereignisse seit der Geburt, nach der Zeit geordnet und keine Personen', () => {
    const list = lifeEvents(1990);
    expect(list.length).toBe(14);
    for (let i = 1; i < list.length; i++) expect(list[i].when[0]).toBeGreaterThanOrEqual(list[i - 1].when[0]);
    for (const r of list) {
      expect(r.kind).not.toBe('person');
      expect(r.when[0]).toBeGreaterThanOrEqual(1990);
    }
    expect(list.map((r) => t(r.name, 'en'))).toContain('September 11 attacks');
    // Übernommene Erfindungen wie „Baseball“ zählen nicht als Moment eines Lebens
    expect(lifeEvents(1900).some((r) => r.kind === 'invention' && r.sitelinks !== undefined)).toBe(false);
  });

  it('verteilen sich über die Jahrzehnte', () => {
    const list = lifeEvents(1940);
    const forties = list.filter((r) => r.when[0] < 1950).length;
    expect(forties).toBeLessThanOrEqual(3);
  });

  it('das Ereignis eines Jahrs ist das bekannteste, das dann geschieht', () => {
    const list = lifeEvents(1990);
    expect(t(eventIn(list, 2001)!.name, 'en')).toBe('September 11 attacks');
    // Ein Jahr, in dem keins der Ereignisse der Liste geschieht, hat keins
    const quiet = Array.from({ length: 35 }, (_, i) => 1990 + i).find(
      (y) => !list.some((r) => r.when[0] <= y && y <= r.when[1]),
    );
    expect(quiet).toBeDefined();
    expect(eventIn(list, quiet!)).toBeUndefined();
  });

  it('nennt Menschen, die bei der Geburt schon über 60 waren und noch lebten', () => {
    const { elders, peers } = lifePeople(1940);
    expect(elders.length).toBeGreaterThan(0);
    for (const r of elders) {
      expect(r.when[0]).toBeLessThanOrEqual(1880);
      expect(r.when[1]).toBeGreaterThanOrEqual(1940);
    }
    expect(peers.map((r) => t(r.name, 'en'))).toContain('John Lennon');
  });

  it('vergleicht das Leben mit etwas gleich weit vor der Geburt und mit Leben bis weit zurück', () => {
    const list = lifeDistances(1990, 2026);
    const same = list.find((c) => c.type === 'same')!;
    expect(same.bars[1]).toMatchObject({ years: 36, own: true });
    expect(Math.abs(same.bars[0].years - 36)).toBeLessThanOrEqual(2);
    const lives = list.find((c) => c.type === 'lives')!;
    expect(lives.bars[0]).toMatchObject({ years: 36, own: true });
    expect(lives.bars.length).toBeGreaterThanOrEqual(3);
    for (const b of lives.bars.slice(1)) expect(b.note).toMatch(/\d+ Leben/);
  });
});

describe.skipIf(!existsSync(polities))('Neue Grenzen seit der Geburt', () => {
  const atlas = existsSync(polities)
    ? buildAtlas(JSON.parse(readFileSync(polities, 'utf8')), JSON.parse(readFileSync(land, 'utf8')), false)
    : null;
  const label = (n: string) => atlas!.polities.get(n)?.label ?? n;
  const row = (list: BorderChange[], from: string) => list.find((c) => label(c.from) === from);

  it('zeigen 1980 den Zerfall der Sowjetunion und Jugoslawiens und die Einheit Deutschlands', () => {
    const list = borderChanges(atlas!.rows, atlas!.polities, 1980);
    const ussr = row(list, 'Union of Soviet Socialist Republics')!;
    expect(ussr.year).toBe(1991);
    expect(ussr.seen).toBe(1992);
    expect(ussr.into.map(label)).toEqual(expect.arrayContaining(['Russia', 'Ukraine', 'Kazakhstan', 'Estonia']));
    expect(ussr.kind).toBe('split');
    expect(row(list, 'Socialist Federal Republic of Yugoslavia')!.into.map(label)).toEqual(
      expect.arrayContaining(['Serbia', 'Croatia', 'Slovenia', 'Bosnia and Herzegovina']),
    );
    const gdr = row(list, 'German Democratic Republic')!;
    expect(gdr.into.map(label)).toEqual(['Germany']);
    expect(gdr.year).toBe(1990);
    expect(gdr.kind).toBe('merge');
    // Ein Staat, der weiter besteht und einen Teil abgab, steht selbst vorn
    expect(row(list, 'Sudan')!.into.map(label)).toEqual(['Sudan', 'South Sudan']);
    expect(row(list, 'Sudan')!.kind).toBe('part');
    expect(row(list, 'Burma')!.into.map(label)).toEqual(['Myanmar']);
    expect(row(list, 'Burma')!.kind).toBe('rename');
    for (let i = 1; i < list.length; i++) expect(list[i].year).toBeGreaterThanOrEqual(list[i - 1].year);
  });

  it('lassen bloße Namenswechsel bei gleichem Anzeigenamen und verschobene Grenzen weg', () => {
    for (const born of [1940, 1960, 1980, 2000]) {
      for (const c of borderChanges(atlas!.rows, atlas!.polities, born)) {
        expect(
          c.into.some((n) => label(n) !== label(c.from)),
          `${born} ${c.from}`,
        ).toBe(true);
        expect(c.seen).toBeGreaterThanOrEqual(c.year);
        expect(c.seen).toBeLessThanOrEqual(MAX_YEAR);
      }
    }
  });

  it('finden die Tschechoslowakei trotz der Lücke in Cliopatria beim Jahr ihrer Teilung', () => {
    // Cliopatria zeichnet sie 1969 bis 1991 als Teil der Sowjetunion; ihr Ende 1968 wäre falsch
    const cs = row(borderChanges(atlas!.rows, atlas!.polities, 1960), 'Czechoslovakia')!;
    expect(cs.year).toBe(1992);
    expect(cs.into.map(label).sort()).toEqual(['Czech Republic', 'Slovakia']);
  });

  it('sind nach wenigen Jahren nur noch wenige und brauchen wenig Zeit', () => {
    const t0 = performance.now();
    const list = borderChanges(atlas!.rows, atlas!.polities, 2010);
    expect(performance.now() - t0).toBeLessThan(400);
    expect(list.length).toBeLessThan(6);
    expect(row(list, 'Sudan')).toBeDefined();
  });
});
