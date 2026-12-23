import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { worldStops } from '../lib/documentary';
import { MAX_YEAR, MIN_YEAR } from '../lib/year';
import { BACKDROPS, introYear, MOMENTS, readYear, startsWithIntro } from './moments';

describe('Startbildschirm', () => {
  it('jeder Moment ist ein Kapitel der Tour, im selben Jahr wie sein Bild', () => {
    const stops = worldStops();
    for (const m of MOMENTS) {
      if (!m.chapter) {
        expect(m.year).toBe(MAX_YEAR);
        continue;
      }
      const stop = stops.find((s) => s.key === m.chapter);
      expect(stop, m.chapter).toBeDefined();
      expect(stop!.year).toBe(m.year);
    }
  });

  it('zu jedem Moment und jedem Hintergrund gibt es ein Bild', () => {
    const years = new Set([...MOMENTS.map((m) => m.year), ...BACKDROPS]);
    for (const y of years) expect(fs.existsSync(`public/intro/${y}.webp`), `${y}.webp`).toBe(true);
  });

  it('liest das Jahr in der gewählten Zeitrechnung, ausdrückliche Angaben gehen vor', () => {
    expect(readYear('1492', false)).toBe(1492);
    expect(readYear(' 44 ', true)).toBe(-44);
    expect(readYear('44 v. Chr.', false)).toBe(-44);
    expect(readYear('-753', false)).toBe(-753);
    expect(readYear('9000', true)).toBe(MIN_YEAR);
    expect(readYear('3000', false)).toBe(MAX_YEAR);
    expect(readYear('0', false)).toBeNull();
    expect(readYear('', false)).toBeNull();
    expect(readYear('Rom', false)).toBeNull();
  });

  it('schreibt den Zusatz nur, wo er nötig ist', () => {
    expect(introYear(-2570)).toMatch(/^2570 (v\. Chr\.|BC)$/);
    expect(introYear(117)).toMatch(/^117 (n\. Chr\.|AD)$/);
    expect(introYear(1492)).toBe('1492');
  });

  it('erscheint beim Laden und Neuladen, nur ein frisch geöffneter geteilter Link führt direkt zur Ansicht', () => {
    expect(startsWithIntro({ shared: false, reload: false, pending: false })).toBe(true);
    expect(startsWithIntro({ shared: true, reload: true, pending: false })).toBe(true);
    expect(startsWithIntro({ shared: true, reload: false, pending: false })).toBe(false);
    expect(startsWithIntro({ shared: true, reload: false, pending: true })).toBe(true);
  });
});
