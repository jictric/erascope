import { describe, expect, it } from 'vitest';
import { ago, civDistances, refDistances, roundYears } from './distances';
import { civ, ref } from './history';

const R = (id: string) => {
  const r = ref(id);
  if (!r) throw new Error(id);
  return r;
};
const C = (id: string) => {
  const c = civ(id);
  if (!c) throw new Error(id);
  return c;
};
const NOW = 2026;
const ids = (list: { select?: { kind: string } | null }[]) =>
  list.map((m) => (m.select && 'id' in m.select ? m.select.id : 'heute'));

describe('Abstände in der Zeit', () => {
  it('9. Kleopatra lebte näher an etwas Modernem als an der Cheops-Pyramide', () => {
    const near = refDistances(R('cleopatra'), NOW).find((c) => c.type === 'closer');
    expect(near).toBeDefined();
    const [back, ahead] = near!.bars;
    expect(ids(back.parts)).toEqual(['giza-pyramid', 'cleopatra']);
    expect(ahead.parts[1].year).toBeGreaterThanOrEqual(1900);
    expect(ahead.years).toBeLessThan(back.years);
  });

  it('nimmt für „gleich weit zurück“ etwas aus der eigenen Welt und ein ebenso altes Heute', () => {
    const same = refDistances(R('caesar'), NOW).find((c) => c.type === 'same');
    expect(same).toBeDefined();
    const [then, now] = same!.bars;
    // Für Caesar zählt Europa, nicht China
    expect(ids(then.parts)).toEqual(['alexander', 'caesar']);
    expect(now.parts[1].label).toBe('heute');
    expect(Math.abs(now.years - then.years)).toBeLessThanOrEqual(Math.max(10, then.years * 0.03));
  });

  it('zeigt nichts doppelt', () => {
    const list = refDistances(R('cleopatra'), NOW);
    const all = list
      .flatMap((c) => ids(c.bars.flatMap((b) => b.parts)))
      .filter((id) => id !== 'cleopatra' && id !== 'heute');
    expect(new Set(all).size).toBe(all.length);
  });

  it('14. vergleicht Roms Dauer mit dem Alten Ägypten, das mehr als doppelt so lange hielt', () => {
    const [length] = civDistances(C('rome'), NOW);
    expect(length.type).toBe('length');
    const [own, other] = length.bars;
    expect(ids(other.parts)).toEqual(['egypt']);
    expect(other.years).toBeGreaterThan(2 * own.years);
  });

  it('vergleicht mit einer Zivilisation derselben Zeit, aus derselben Region bevorzugt', () => {
    const [length] = civDistances(C('maya'), NOW);
    expect(ids(length.bars[1].parts)).toEqual(['aztec']);
  });

  it('rundet und zählt Generationen', () => {
    expect(roundYears(87)).toBe(87);
    expect(roundYears(274)).toBe(270);
    expect(roundYears(2528)).toBe(2500);
    expect(ago(-49, NOW)).toEqual({ years: 2074, generations: 83 });
  });
});
