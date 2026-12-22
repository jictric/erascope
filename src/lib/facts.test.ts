import { describe, expect, it } from 'vitest';
import { labelOf, pickFacts, qidOf } from './facts';

const item = (id: string, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value: { id } } } });
const amount = (n: string, unit = '1') => ({ rank: 'normal', mainsnak: { datavalue: { value: { amount: n, unit } } } });
const row = (facts: ReturnType<typeof pickFacts>, de: string) => facts.find((f) => f.label.de === de);

describe('pickFacts', () => {
  it('nimmt bevorzugte Werte zuerst und lässt veraltete und doppelte weg', () => {
    const facts = pickFacts(
      {
        P19: [item('Q1'), item('Q2', 'preferred')],
        P106: [item('Q5', 'deprecated'), item('Q6'), item('Q6'), item('Q7')],
      },
      'person',
    );
    expect(row(facts, 'Geboren in')?.ids).toEqual(['Q2']);
    expect(row(facts, 'Tätigkeit')?.ids).toEqual(['Q6', 'Q7']);
    expect(row(facts, 'Gestorben in')).toBeUndefined();
  });

  it('nennt den Eintrag nicht als seinen eigenen Wert', () => {
    const facts = pickFacts(
      { P1366: [item('Q146246'), item('Q3')], P156: [item('Q3'), item('Q4')] },
      'state',
      'Q146246',
    );
    expect(row(facts, 'Nachfolger')?.ids).toEqual(['Q3', 'Q4']);
  });

  it('nimmt für den Ort nur die erste Eigenschaft mit Werten', () => {
    expect(row(pickFacts({ P276: [item('Q10')], P17: [item('Q11')] }, 'event'), 'Ort')?.ids).toEqual(['Q10']);
    expect(row(pickFacts({ P17: [item('Q11')] }, 'event'), 'Ort')?.ids).toEqual(['Q11']);
  });

  it('schreibt Zahlen aus und nimmt Höhen nur in Metern', () => {
    expect(row(pickFacts({ P1120: [amount('+47000')] }, 'event'), 'Tote')?.text).toMatch(/^47[.,]000$/);
    const wall = pickFacts({ P2048: [amount('+3.60', 'http://www.wikidata.org/entity/Q11573')] }, 'building');
    expect(row(wall, 'Höhe')?.text).toMatch(/^3[.,]6 m$/);
    expect(
      row(pickFacts({ P2048: [amount('+12', 'http://www.wikidata.org/entity/Q3710')] }, 'building'), 'Höhe'),
    ).toBeUndefined();
  });

  it('überspringt Zeilen, die der Atlas schon selbst hat', () => {
    expect(row(pickFacts({ P36: [item('Q220')] }, 'state', undefined, ['P36']), 'Hauptstadt')).toBeUndefined();
  });
});

describe('labelOf und qidOf', () => {
  it('nimmt den Namen in der eigenen Sprache oder den sprachübergreifenden', () => {
    expect(labelOf({ de: { value: 'Rom' }, en: { value: 'Rome' } })).toMatch(/^Rom/);
    expect(labelOf({ mul: { value: 'Aachen' } })).toBe('Aachen');
    expect(labelOf(undefined)).toBeUndefined();
  });

  it('kennt die IDs eigener und importierter Einträge', () => {
    expect(qidOf('ref', 'Q5086')).toBe('Q5086');
    expect(qidOf('civ', 'maya')).toBe('Q28567');
  });
});
