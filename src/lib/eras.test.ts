import { describe, expect, it } from 'vitest';
import { ERAS, activityCurve, eraIndex, posToYear, yearToPos } from './eras';
import { MAX_YEAR, MIN_YEAR } from './year';

describe('Epochen-Abschnitte', () => {
  it('teilen den Regler vollständig auf', () => {
    expect(ERAS.reduce((s, e) => s + e.weight, 0)).toBe(100);
    expect(yearToPos(MIN_YEAR)).toBe(0);
    expect(yearToPos(MAX_YEAR)).toBe(1);
  });

  it('setzen die Grenzen der Abschnitte an die vorgesehenen Stellen', () => {
    expect(yearToPos(-1000)).toBeCloseTo(0.1);
    expect(yearToPos(1)).toBeCloseTo(0.25);
    expect(yearToPos(1000)).toBeCloseTo(0.47);
    expect(yearToPos(1900)).toBeCloseTo(0.86);
  });

  it('geben jedes Jahr nach Hin- und Rückweg unverändert zurück', () => {
    for (let y = MIN_YEAR; y <= MAX_YEAR; y++) {
      if (y === 0) continue;
      expect(posToYear(yearToPos(y))).toBe(y);
    }
  });

  it('laufen ohne Rücksprung und ohne Jahr 0', () => {
    let prev = -Infinity;
    for (let i = 0; i <= 2000; i++) {
      const y = posToYear(i / 2000);
      expect(y).not.toBe(0);
      expect(y).toBeGreaterThanOrEqual(prev);
      prev = y;
    }
    expect(yearToPos(1)).toBeGreaterThan(yearToPos(-1));
  });

  it('finden den Abschnitt eines Jahres', () => {
    expect(ERAS[eraIndex(1250)].label).toBe('1000–1500');
    expect(ERAS[eraIndex(1500)].label).toBe('1500–1800');
    expect(ERAS[eraIndex(MAX_YEAR)].label).toBe('1900–heute');
    expect(ERAS[eraIndex(-44)].label).toBe('1000–1 v. Chr.');
  });
});

describe('Aktivitätskurve', () => {
  it('liegt zwischen 0 und 1 und zeigt, wo viel passiert', () => {
    const years = [...Array.from({ length: 50 }, () => 1950), -3000];
    const c = activityCurve(years, 100);
    expect(c).toHaveLength(100);
    expect(Math.max(...c)).toBe(1);
    expect(Math.min(...c)).toBeGreaterThanOrEqual(0);
    expect(c[Math.floor(yearToPos(1950) * 100)]).toBe(1);
    expect(c[Math.floor(yearToPos(-3000) * 100)]).toBeLessThan(0.5);
  });
});
