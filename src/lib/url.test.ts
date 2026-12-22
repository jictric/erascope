import { describe, expect, it } from 'vitest';
import { isSharedLink, readUrl, urlQuery, type UrlState } from './url';

describe('Adresse', () => {
  const states: UrlState[] = [
    { year: 117, selection: { kind: 'civ', id: 'rome' } },
    { year: -2560, selection: { kind: 'ref', id: 'giza-pyramid' } },
    { year: 800, selection: { kind: 'polity', name: 'Frankish Kingdom' } },
    { year: 1200, selection: { kind: 'place', at: [35.23, 31.78], ref: 'Q1218' } },
    { year: 1990, selection: { kind: 'life', born: 1990 } },
    { year: 1200, selection: { kind: 'epoch', id: 'mittelalter' } },
    { year: 2024, selection: null },
  ];

  it('liest zurück, was sie schreibt', () => {
    for (const s of states) expect(readUrl(0, urlQuery(s))).toEqual(s);
  });

  it('schreibt englische Namen', () => {
    expect(urlQuery(states[0])).toBe('?year=117&civ=rome');
    expect(urlQuery(states[2])).toBe('?year=800&state=Frankish+Kingdom');
  });

  it('versteht die alten deutschen Namen', () => {
    expect(readUrl(0, '?jahr=117&zivi=rome')).toEqual(states[0]);
    expect(readUrl(0, '?jahr=1815&bezug=Q48314')).toEqual({ year: 1815, selection: { kind: 'ref', id: 'Q48314' } });
  });

  it('nimmt ohne Jahr das vorgegebene', () => {
    expect(readUrl(2024, '?lang=de').year).toBe(2024);
    expect(readUrl(2024, '?year=').year).toBe(2024);
  });

  it('erkennt geteilte Links, die Sprache allein ist keiner', () => {
    expect(isSharedLink('?lang=de')).toBe(false);
    expect(isSharedLink('?year=117')).toBe(true);
    expect(isSharedLink('?jahr=117')).toBe(true);
    expect(isSharedLink('?ort=35.23,31.78')).toBe(true);
  });
});
