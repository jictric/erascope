import { describe, expect, it } from 'vitest';
import {
  chapters,
  civStops,
  holdMs,
  MAX_RATE,
  nextPlayYear,
  nextStopIndex,
  playRate,
  playStep,
  worldStops,
} from './documentary';
import { ERAS, eraIndex } from './eras';
import { civ, ref, spans } from './history';
import { MAX_YEAR, MIN_YEAR, stepYear } from './year';

describe('Abspielen als Doku', () => {
  it('hat rund 30 Kapitel, nach Jahr geordnet und über alle Abschnitte des Reglers verteilt', () => {
    expect(chapters.length).toBeGreaterThanOrEqual(25);
    expect(chapters.length).toBeLessThanOrEqual(40);
    for (let i = 1; i < chapters.length; i++) expect(chapters[i].year).toBeGreaterThan(chapters[i - 1].year);
    const sections = new Set(chapters.map((c) => eraIndex(c.year)));
    expect(sections.size).toBe(ERAS.length);
  });

  it('macht jedes Kapitel an einem Bezugspunkt oder einer Zivilisation fest, in deren Zeit', () => {
    for (const c of chapters) {
      expect(c.year).not.toBe(0);
      expect(c.year).toBeGreaterThanOrEqual(MIN_YEAR);
      expect(c.year).toBeLessThanOrEqual(MAX_YEAR);
      expect(c.title.de.length).toBeGreaterThan(5);
      expect(c.text.de.length).toBeGreaterThan(40);
      if (c.ref) {
        const r = ref(c.ref);
        expect(r, c.ref).toBeDefined();
        expect(spans(r!.when, c.year), `${c.ref} ${c.year}`).toBe(true);
      } else {
        const v = civ(c.civ!);
        expect(v, c.civ).toBeDefined();
        expect(spans([v!.from, v!.to], c.year), `${c.civ} ${c.year}`).toBe(true);
      }
    }
  });

  it('kennt für jeden Halt einen Ort', () => {
    for (const s of worldStops()) expect(s.at).not.toEqual([0, 0]);
  });

  it('hält beim Folgen zu Beginn jeder Phase', () => {
    const rome = civ('rome')!;
    const stops = civStops(rome);
    expect(stops.map((s) => s.year)).toEqual(rome.phases.map((p) => Math.max(p.from, rome.from)));
    expect(stops[0].year).toBe(rome.from);
    expect(stops.every((s) => s.civ === 'rome')).toBe(true);
  });

  it('findet den nächsten Halt und lässt Zeit zum Lesen', () => {
    const stops = worldStops();
    expect(stops[nextStopIndex(stops, -3400)].year).toBe(-3200);
    expect(stops[nextStopIndex(stops, -3200)].year).toBe(-2570);
    expect(nextStopIndex(stops, 2000)).toBe(-1);
    for (const s of stops) {
      expect(holdMs(s)).toBeGreaterThanOrEqual(6000);
      expect(holdMs(s)).toBeLessThanOrEqual(12000);
    }
  });
});

describe('Abspielen', () => {
  it('läuft früh schnell und in der Neuzeit langsam, nie mehr als ein Jahr je Bild', () => {
    expect(playRate(-3000)).toBe(MAX_RATE);
    expect(playRate(1600)).toBeCloseTo(13.4, 1);
    expect(playRate(1950)).toBeGreaterThan(5);
    expect(playRate(1950)).toBeLessThan(6);
    for (let y = MIN_YEAR; y < MAX_YEAR; y = stepYear(y, 1)) expect(playRate(y)).toBeLessThanOrEqual(MAX_RATE);
  });

  it('braucht ohne Halte gut drei Minuten bis heute', () => {
    let seconds = 0;
    for (let y = MIN_YEAR; y < MAX_YEAR; y = stepYear(y, 1)) seconds += 1 / playRate(y);
    expect(seconds).toBeGreaterThan(160);
    expect(seconds).toBeLessThan(220);
  });
});

describe('Bei „Bewegung reduzieren“ im Takt', () => {
  it('geht in runden Schritten, früh in großen, in der Neuzeit in kleinen', () => {
    expect(playStep(-3000)).toBe(250);
    expect(playStep(-500)).toBe(100);
    expect(playStep(1200)).toBe(50);
    expect(playStep(1600)).toBe(25);
    expect(playStep(1850)).toBe(10);
    expect(playStep(1990)).toBe(10);
  });

  it('springt auf das nächste runde Jahr, ohne Jahr 0', () => {
    expect(nextPlayYear(-3400)).toBe(-3250);
    expect(nextPlayYear(1600)).toBe(1625);
    expect(nextPlayYear(1612)).toBe(1625);
    expect(nextPlayYear(-50)).toBe(1);
    expect(nextPlayYear(1)).toBe(50);
    expect(nextPlayYear(1495)).toBe(1500);
    // Von Anfang bis heute in rund 80 Schritten, jeder weiter als der vorige
    let y = -3400;
    let n = 0;
    while (y < 2024) {
      const next = nextPlayYear(y);
      expect(next).toBeGreaterThan(y);
      y = next;
      n++;
    }
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThan(100);
  });
});
