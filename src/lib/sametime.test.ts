import { describe, expect, it } from 'vitest';
import { civs, midYear, ref, refs, type Ref } from './history';
import { activeSpan, mixKinds, momentsAt, sameTimeWindow, yieldCivs, type Moment } from './sametime';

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
    expect(keys).toEqual(
      expect.arrayContaining([
        'ref:giza-pyramid',
        'ref:stonehenge',
        'ref:mammoths',
        'civ:caral',
        'civ:indus',
        'civ:mesopotamia',
      ]),
    );
  });

  it('nennt bei Zivilisationen die Phase des Jahres und ordnet nach Bekanntheit', () => {
    const list = momentsAt(117);
    const maya = list.find((m) => m.key === 'civ:maya');
    expect(maya?.type === 'civ' && maya.phase?.name.de).toBe('Späte Präklassik');
    // Innerhalb einer Art die bekanntesten zuerst
    for (const kind of ['civ', 'person', 'building', 'event', 'invention']) {
      const same = list.filter((m) => (m.type === 'civ' ? 'civ' : m.ref.kind) === kind);
      for (let i = 1; i < same.length; i++) expect(same[i - 1].fame).toBeGreaterThanOrEqual(same[i].fame);
    }
  });

  it('mischt die Arten, statt nur die bekanntesten Personen zu zeigen', () => {
    const m = (key: string, kind: Ref['kind'] | 'civ', fame: number): Moment =>
      kind === 'civ'
        ? { key, type: 'civ', civ: civs[0], at: [0, 0], fame }
        : { key, type: 'ref', ref: { ...refs[0], id: key, kind }, at: [0, 0], fame };
    const list = [
      m('p1', 'person', 300),
      m('p2', 'person', 290),
      m('p3', 'person', 280),
      m('p4', 'person', 270),
      m('e1', 'event', 200),
      m('c1', 'civ', 150),
    ];
    expect(mixKinds(list).map((x) => x.key)).toEqual(['p1', 'p2', 'e1', 'p3', 'c1', 'p4']);
  });

  it('zählt Personen erst als Erwachsene zu einer Zeit', () => {
    const p: Ref = { ...refs[0], kind: 'person', when: [1946, 2024] };
    expect(activeSpan(p)).toEqual([1966, 2024]);
    expect(activeSpan({ ...p, when: [-10, 5] })).toEqual([5, 5]);
    expect(activeSpan({ ...p, kind: 'event', when: [1939, 1945] })).toEqual([1939, 1945]);
  });

  it('zählt Personen ab dem Jahr, ab dem man sie kannte', () => {
    const p: Ref = { ...refs[0], kind: 'person', when: [1961, 2024], known: 2004 };
    expect(activeSpan(p)).toEqual([2004, 2024]);
    // Wer jung bekannt wurde, auch vor dem 20. Geburtstag
    expect(activeSpan({ ...p, when: [2003, 2024], known: 2018 })).toEqual([2018, 2024]);
  });

  it('lässt eine Zivilisation hinter das Bauwerk an ihrem Ort zurücktreten', () => {
    const keys = momentsAt(-2560).map((m) => m.key);
    expect(keys.indexOf('ref:giza-pyramid')).toBeLessThan(keys.indexOf('civ:egypt'));
    // Nur hinter ein bekanntes Bauwerk am selben Ort, und nicht, wenn es ohnehin vorn steht
    const egypt = civs.find((c) => c.id === 'egypt')!;
    const civ: Moment = { key: 'civ:egypt', type: 'civ', civ: egypt, at: [31, 30], fame: 180 };
    const b = (key: string, at: [number, number], fame: number): Moment => ({
      key,
      type: 'ref',
      ref: { ...refs[0], id: key, kind: 'building', civ: undefined },
      at,
      fame,
    });
    const order = (list: Moment[]) => yieldCivs(list).map((m) => m.key);
    expect(order([civ, b('far', [2, 49], 150), b('near', [31.1, 30], 120)])).toEqual(['far', 'near', 'civ:egypt']);
    expect(order([civ, b('small', [31.1, 30], 40)])).toEqual(['civ:egypt', 'small']);
    expect(order([b('near', [31.1, 30], 120), civ, b('next', [31, 30], 100)])).toEqual(['near', 'civ:egypt', 'next']);
  });
});
