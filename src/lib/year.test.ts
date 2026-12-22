import { describe, expect, it } from 'vitest';
import {
  formatArea,
  formatNumber,
  formatSpan,
  formatWhen,
  formatYear,
  normalizeYear,
  overlap,
  parseYear,
  stepYear,
  yearsBetween,
} from './year';

describe('Jahreslogik', () => {
  it('überspringt das Jahr 0', () => {
    expect(normalizeYear(0)).toBe(1);
    expect(stepYear(-1, 1)).toBe(1);
    expect(stepYear(1, -1)).toBe(-1);
    expect(stepYear(-5, 10)).toBe(6);
  });

  it('zählt Jahre ohne Jahr 0', () => {
    expect(yearsBetween(-753, 1453)).toBe(2205);
    expect(yearsBetween(-206, 220)).toBe(425);
    expect(yearsBetween(1206, 1368)).toBe(162);
  });

  it('formatiert deutsch', () => {
    expect(formatYear(-44)).toBe('44 v. Chr.');
    expect(formatYear(117)).toBe('117 n. Chr.');
    expect(formatSpan(-2000, 1697, true)).toBe('ca. 2000 v. Chr. – 1697');
    expect(formatNumber(1228)).toBe('1.228');
    expect(formatArea(5_300_000)).toBe('5,3 Mio. km²');
  });

  it('formatiert englisch', () => {
    expect(formatYear(-44, 'en')).toBe('44 BC');
    expect(formatYear(117, 'en')).toBe('117 AD');
    expect(formatSpan(-2000, 1697, true, 'en')).toBe('c. 2000 BC – 1697');
    expect(formatWhen([-2560, -2560], true, 'en')).toBe('c. 2560 BC');
    expect(formatNumber(1228, 'en')).toBe('1,228');
    expect(formatArea(5_300_000, 'en')).toBe('5.3 million km²');
    expect(formatArea(55_400, 'en')).toBe('55,000 km²');
  });

  it('liest Jahreseingaben', () => {
    expect(parseYear('44 v. Chr.')).toBe(-44);
    expect(parseYear('44 v.Chr')).toBe(-44);
    expect(parseYear('-753')).toBe(-753);
    expect(parseYear('117')).toBe(117);
    expect(parseYear('117 n. Chr.')).toBe(117);
    expect(parseYear('753 BC')).toBe(-753);
    expect(parseYear('1066 AD')).toBe(1066);
    expect(parseYear('0')).toBeNull();
    expect(parseYear('Rom')).toBeNull();
    expect(parseYear('99999')).toBeNull();
  });

  it('berechnet Überlappungen', () => {
    expect(overlap([-753, 1453], [-206, 220])).toEqual([-206, 220]);
    expect(overlap([1, 10], [20, 30])).toBeNull();
  });
});
