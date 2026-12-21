import { describe, expect, it } from 'vitest';
import { midYear, ref } from './history';
import { momentsAt, sameTimeWindow } from './sametime';

describe('Zur selben Zeit', () => {
  it('ist in der Frühzeit Jahrhunderte breit und in der Neuzeit wenige Jahre', () => {
    const width = (y: number) => {
      const [a, b] = sameTimeWindow(y);
      return b - a;
    };
    expect(width(-2580)).toBeGreaterThan(300);
    expect(width(1500)).toBeLessThan(60);
    expect(width(1950)).toBeLessThan(25);
    const [a, b] = sameTimeWindow(1492);
    expect(a).toBeLessThan(1492);
    expect(b).toBeGreaterThan(1492);
  });

  it('zeigt beim Bau der Pyramiden, was sonst in der Welt geschah', () => {
    const keys = momentsAt(midYear(ref('giza-pyramid')!.when)).map((m) => m.key);
    expect(keys).toEqual(expect.arrayContaining(['ref:giza-pyramid', 'ref:stonehenge', 'ref:mammoths', 'civ:caral', 'civ:indus', 'civ:mesopotamia']));
  });

  it('nennt bei Zivilisationen die Phase des Jahres und ordnet nach Bekanntheit', () => {
    const list = momentsAt(117);
    const maya = list.find((m) => m.key === 'civ:maya');
    expect(maya?.type === 'civ' && maya.phase?.name.de).toBe('Späte Präklassik');
    for (let i = 1; i < list.length; i++) expect(list[i - 1].fame).toBeGreaterThanOrEqual(list[i].fame);
  });
});
