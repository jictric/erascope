import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  civ,
  civs,
  civsAt,
  duration,
  fame,
  inPeak,
  matchScore,
  midYear,
  normalize,
  refWhen,
  phaseAt,
  ref,
  refs,
  refsBetween,
  REGIONS,
  search,
  t,
  yearsApart,
  type CivData,
  type Ref,
} from './history';

const must = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`fehlt: ${what}`);
  return v;
};
const C = (id: string) => must(civ(id), `Zivilisation ${id}`);
const R = (id: string) => must(ref(id), `Bezugspunkt ${id}`);
const phaseName = (c: CivData, y: number) => t(phaseAt(c, y)?.name);
const overlapsLife = (c: CivData, r: Ref) => c.from <= r.when[1] && c.to >= r.when[0];
const AMERICAS = new Set(['north-america', 'mesoamerica', 'andes']);

describe('Datensatz', () => {
  it('hat eindeutige IDs', () => {
    expect(new Set(civs.map((c) => c.id)).size).toBe(civs.length);
    expect(new Set(refs.map((r) => r.id)).size).toBe(refs.length);
  });

  it('hat stimmige Zivilisationen', () => {
    const regions = new Set(REGIONS.map((r) => r.id));
    for (const c of civs) {
      const at = `${c.id}`;
      expect(regions.has(c.region), at).toBe(true);
      expect(c.from, at).toBeLessThan(c.to);
      expect([c.from, c.to], at).not.toContain(0);
      expect(c.summary.de.length, at).toBeGreaterThan(20);
      expect(Math.abs(c.at[0]) <= 180 && Math.abs(c.at[1]) <= 90, at).toBe(true);
      if (c.peak) {
        expect(c.peak[0], at).toBeGreaterThanOrEqual(c.from);
        expect(c.peak[1], at).toBeLessThanOrEqual(c.to);
        expect(c.peak[0], at).toBeLessThan(c.peak[1]);
      }
      expect(c.phases.length, at).toBeGreaterThan(0);
      let last = -Infinity;
      for (const p of c.phases) {
        const ph = `${c.id}: ${p.name.de}`;
        expect(p.from, ph).toBeLessThanOrEqual(p.to);
        expect(p.from, ph).toBeGreaterThanOrEqual(c.from);
        expect(p.to, ph).toBeLessThanOrEqual(c.to);
        expect(p.from, `${ph} ist nicht nach Beginn sortiert`).toBeGreaterThanOrEqual(last);
        expect(p.text.de.length, ph).toBeGreaterThan(10);
        last = p.from;
      }
    }
  });

  it('hat stimmige Bezugspunkte', () => {
    const kinds = new Set(['building', 'person', 'invention', 'event']);
    for (const r of refs) {
      expect(kinds.has(r.kind), r.id).toBe(true);
      expect(r.when[0], r.id).toBeLessThanOrEqual(r.when[1]);
      expect(r.when, r.id).not.toContain(0);
      expect(r.text.de.length, r.id).toBeGreaterThan(20);
      expect(Math.abs(r.at[0]) <= 180 && Math.abs(r.at[1]) <= 90, r.id).toBe(true);
      if (r.civ) {
        const c = must(civ(r.civ), `${r.id} → ${r.civ}`);
        expect(overlapsLife(c, r), `${r.id} liegt außerhalb von ${c.id}`).toBe(true);
      }
    }
  });

  it('kennt für jeden Eintrag die Bekanntheit aus Wikidata', () => {
    for (const c of civs) expect(fame('civ', c.id), c.id).toBeGreaterThan(0);
    for (const r of refs) expect(fame('ref', r.id), r.id).toBeGreaterThan(0);
  });

  const polities = 'public/data/polities.json';
  it.skipIf(!existsSync(polities))('nennt nur Staaten, die es in Cliopatria gibt, und zur richtigen Zeit', () => {
    const topo = JSON.parse(readFileSync(polities, 'utf8'));
    const spans = new Map<string, [number, number]>();
    for (const o of Object.values(topo.objects) as { geometries: { properties: Record<string, unknown> }[] }[])
      for (const g of o.geometries) {
        const p = g.properties;
        const name = String(p.Name);
        const s = spans.get(name) ?? [Infinity, -Infinity];
        spans.set(name, [Math.min(s[0], Number(p.FromYear)), Math.max(s[1], Number(p.ToYear))]);
      }
    for (const c of civs)
      for (const s of c.states ?? []) {
        const name = typeof s === 'string' ? s : s.name;
        const span = spans.get(name);
        expect(span, `${c.id}: „${name}“ fehlt in Cliopatria`).toBeDefined();
        expect(span![0] <= c.to && span![1] >= c.from, `${c.id}: „${name}“ liegt außerhalb`).toBe(true);
      }
  });
});

describe('Suche', () => {
  it('normalisiert Akzente und Satzzeichen', () => {
    expect(normalize('Chichén Itzá')).toBe('chichen itza');
    expect(normalize('  Jeanne d’Arc ')).toBe('jeanne darc');
  });

  it('findet Dinge, deren Jahr niemand kennt', () => {
    const top = (q: string) => {
      const h = search(q)[0];
      return h.type === 'ref' ? h.ref.id : h.civ.id;
    };
    expect(top('Pyramiden')).toBe('giza-pyramid');
    expect(top('maya')).toBe('maya');
    expect(top('Kolumbus')).toBe('columbus');
    expect(top('caesar')).toBe('caesar');
    expect(top('Mittelalter')).toBe('fall-west-rome');
    expect(top('Angkor')).toBe('angkor-wat');
    expect(top('Ötzi')).toBe('oetzi');
  });

  it('findet Phasen wie Dynastien', () => {
    const hits = search('Tang-Dynastie');
    expect(hits[0].type).toBe('phase');
    expect(hits[0].type === 'phase' && hits[0].civ.id).toBe('china');
  });

  it('findet auch englische Namen', () => {
    const top = (q: string) => {
      const h = search(q)[0];
      return h.type === 'ref' ? h.ref.id : h.type === 'phase' ? `${h.civ.id}/${h.phase.name.en}` : h.civ.id;
    };
    expect(top('pyramids')).toBe('giza-pyramid');
    expect(top('Columbus')).toBe('columbus');
    expect(top('Black Death')).toBe('black-death');
    expect(top('Egypt')).toBe('egypt');
    expect(top('Tang dynast')).toBe('china/Sui and Tang dynasties');
    expect(top('battle hastings')).toBe('hastings');
    expect(top('Old Kingdom')).toBe('egypt/Old Kingdom');
  });

  it('stellt ganze Wörter vor angefangene', () => {
    expect(matchScore('adolf hitler', 'hitler')).toBeGreaterThan(matchScore('hitlerputsch', 'hitler'));
    expect(matchScore('karl der grosse', 'karl')).toBeGreaterThan(matchScore('karlsruhe', 'karl'));
    expect(matchScore('marsch auf rom', 'rom')).toBeGreaterThan(matchScore('romain rolland', 'rom'));
    expect(matchScore('rom', 'rom')).toBe(100);
  });

  it('liefert für Unsinn nichts', () => {
    expect(search('')).toEqual([]);
    expect(search('xqzv')).toEqual([]);
  });
});

// Die Testfragen aus ROADMAP.md, Phase 2: Erascope soll sie mit diesen Daten beantworten können.
describe('Testfragen', () => {
  it('1. Was passierte in der Welt, während die Pyramiden von Gizeh gebaut wurden?', () => {
    const p = R('giza-pyramid');
    const y = midYear(p.when);
    const others = civsAt(y).filter((c) => c.id !== 'egypt');
    expect(others.map((c) => c.id)).toEqual(
      expect.arrayContaining(['mesopotamia', 'indus', 'caral', 'minoan', 'china']),
    );
    expect(new Set(others.map((c) => c.region)).size).toBeGreaterThanOrEqual(5);
    for (const c of others) expect(phaseAt(c, y), c.id).toBeDefined();
    expect(refsBetween(...p.when).map((r) => r.id)).toEqual(expect.arrayContaining(['stonehenge', 'mammoths']));
  });

  it('2. Was machten die Maya, als das Römische Reich am größten war, und wie weit waren sie?', () => {
    const y = R('trajan').when[1];
    expect(inPeak(C('rome'), y)).toBe(true);
    expect(phaseName(C('maya'), y)).toBe('Späte Präklassik');
    expect(t(phaseAt(C('maya'), y)!.text)).toMatch(/Städte/);
  });

  it('3. Gab es Rom schon, als Buddha lebte? Wer herrschte damals in China?', () => {
    const b = R('buddha');
    expect(C('rome').from).toBeLessThan(b.when[0]);
    expect(phaseName(C('china'), midYear(b.when))).toBe('Frühlings- und Herbstperiode');
    expect(refsBetween(...b.when).map((r) => r.id)).toContain('confucius');
  });

  it('4. Was passierte in Amerika, als in Europa das Mittelalter begann?', () => {
    const y = R('fall-west-rome').when[0];
    const americas = civsAt(y).filter((c) => AMERICAS.has(c.region));
    expect(americas.length).toBeGreaterThanOrEqual(3);
    expect(phaseName(C('maya'), y)).toBe('Klassik');
  });

  it('5. Wer lebte zur gleichen Zeit wie Caesar, in China, Indien und Amerika?', () => {
    const c = R('caesar');
    const along = civs.filter((x) => overlapsLife(x, c));
    expect(phaseName(C('china'), c.when[1])).toBe('Han-Dynastie');
    expect(along.some((x) => x.region === 'south-asia')).toBe(true);
    expect(along.filter((x) => AMERICAS.has(x.region)).length).toBeGreaterThanOrEqual(2);
    expect(refsBetween(...c.when).map((r) => r.id)).toEqual(expect.arrayContaining(['cleopatra', 'augustus']));
  });

  it('6. Welche Reiche gab es zur Zeit von Dschingis Khan?', () => {
    const g = R('genghis-khan');
    const along = civs.filter((x) => overlapsLife(x, g));
    expect(along.length).toBeGreaterThanOrEqual(15);
    expect(new Set(along.map((x) => x.region)).size).toBeGreaterThanOrEqual(8);
    expect(phaseName(C('mongols'), 1210)).toBe('Eroberungen');
  });

  it('7. Wie alt war das Inkareich, als die Spanier kamen?', () => {
    const empire = must(
      C('inca').phases.find((p) => p.name.de === 'Inkareich'),
      'Phase Inkareich',
    );
    const arrival = R('inca-conquest').when[0];
    expect(yearsApart(empire.from, arrival)).toBeLessThan(100);
  });

  it('8. Was passierte in Afrika, während in Europa die großen Kathedralen gebaut wurden?', () => {
    const nd = R('notre-dame');
    const africa = civs.filter((x) => x.region === 'africa' && x.from <= nd.when[1] && x.to >= nd.when[0]);
    expect(africa.length).toBeGreaterThanOrEqual(4);
    expect(refsBetween(...nd.when).map((r) => r.id)).toEqual(expect.arrayContaining(['lalibela', 'chartres']));
    expect(search('Kathedrale').some((h) => h.type === 'ref' && h.ref.id === 'notre-dame')).toBe(true);
  });

  it('9. Lebte Kleopatra näher an der Mondlandung oder am Bau der Pyramiden?', () => {
    const cleo = midYear(R('cleopatra').when);
    const toMoon = yearsApart(cleo, R('moon-landing').when[0]);
    const toPyramid = yearsApart(midYear(R('giza-pyramid').when), cleo);
    expect(toMoon).toBeLessThan(toPyramid);
  });

  it('10. Was war in Japan los, als Kolumbus nach Amerika segelte?', () => {
    expect(phaseName(C('japan'), R('columbus').when[0])).toBe('Sengoku-Zeit');
  });

  it('11. Gab es das Byzantinische Reich noch, als die Azteken Tenochtitlan gründeten?', () => {
    const y = R('tenochtitlan').when[0];
    expect(civsAt(y).map((c) => c.id)).toContain('byzantium');
    expect(phaseName(C('byzantium'), y)).toBe('Spätbyzantinische Zeit');
  });

  it('12. Was passierte in China, während Alexander der Große eroberte?', () => {
    expect(phaseName(C('china'), -330)).toBe('Zeit der Streitenden Reiche');
    expect(phaseName(C('persia'), -331)).toBe('Achämeniden');
  });

  it('13. Wer lebte zur gleichen Zeit wie Shakespeare?', () => {
    const s = R('shakespeare');
    const people = refsBetween(...s.when).filter((r) => r.kind === 'person' && r.id !== s.id);
    expect(people.map((r) => r.id)).toEqual(
      expect.arrayContaining(['elizabeth', 'cervantes', 'galileo', 'akbar', 'ieyasu']),
    );
  });

  it('14. Wie lange hielt das Römische Reich im Vergleich zum Alten Ägypten?', () => {
    expect(duration(C('egypt'))).toBeGreaterThan(2 * duration(C('rome')));
  });

  it('15. Wie sah Europa aus, als Angkor Wat gebaut wurde?', () => {
    const a = R('angkor-wat');
    const europe = civsAt(midYear(a.when)).filter((c) => c.region === 'europe');
    expect(europe.map((c) => c.id)).toEqual(expect.arrayContaining(['byzantium', 'germany', 'france', 'england']));
  });

  it('16. Gab es noch Mammuts, als die Pyramiden gebaut wurden?', () => {
    expect(refsBetween(...R('giza-pyramid').when).map((r) => r.id)).toContain('mammoths');
  });
});

describe('Hilfen', () => {
  it('rechnen ohne Jahr 0', () => {
    expect(midYear([-101, 100])).toBe(-1);
    expect(midYear([-11, 12])).toBe(1);
    expect(midYear([-100, -44])).toBe(-72);
    expect(yearsApart(-44, 1969)).toBe(2012);
    expect(yearsApart(1969, -44)).toBe(2012);
  });
});

describe('refWhen', () => {
  const person = (when: [number, number], extra: Partial<Ref> = {}): Ref => ({
    id: 'x',
    kind: 'person',
    name: { de: 'X' },
    when,
    at: [0, 0],
    place: { de: '' },
    text: { de: '' },
    wiki: {},
    ...extra,
  });

  it('nennt bei Lebenden nur das Geburtsjahr, nicht das Ende der Karte', () => {
    expect(refWhen(person([1955, 2024], { alive: true }))).toBe('geb. 1955');
  });

  it('nennt bei nach der Karte Gestorbenen das echte Todesjahr', () => {
    expect(refWhen(person([1936, 2024], { died: 2025 }))).toBe('1936 – 2025');
  });

  it('bleibt sonst bei Spanne oder Zeitpunkt', () => {
    expect(refWhen(person([-100, -44]))).toBe('100 v. Chr. – 44 v. Chr.');
    expect(refWhen(person([1066, 1066], { kind: 'event', approx: true }))).toBe('ca. 1066 n. Chr.');
  });

  it('kennt Bill Gates als lebend', () => {
    const file = 'public/data/references-wikidata.json';
    if (!existsSync(file)) return;
    const gates = (JSON.parse(readFileSync(file, 'utf8')) as Ref[]).find((r) => r.id === 'Q5284');
    expect(gates?.alive).toBe(true);
  });
});
