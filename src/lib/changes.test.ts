import { describe, expect, it } from 'vitest';
import { changesBetween, indexChanges, markChanges, type Snapshot } from './changes';

const snap = (name: string, from: number, to: number, area: number, relation = false): Snapshot => ({
  name,
  from,
  to,
  area,
  relation,
});

describe('Echte Grenzänderungen', () => {
  it('erkennen Entstehen, echte Änderung, bloße neue Aufnahme und Ende', () => {
    const a = snap('A', 1200, 1209, 1000);
    const b = snap('A', 1210, 1219, 1005); // +0,5 %: nur neue Aufnahme
    const c = snap('A', 1220, 1229, 1500); // +49 %: echte Änderung
    const rows = [c, a, b];
    markChanges(rows);
    expect(a.startsChange).toBe(true);
    expect(b.startsChange).toBe(false);
    expect(c.startsChange).toBe(true);
    expect(a.endsState).toBe(false);
    expect(c.endsState).toBe(true);
  });

  it('zählen über das fehlende Jahr 0 hinweg als Folgeaufnahme', () => {
    const a = snap('B', -50, -1, 1000);
    const b = snap('B', 1, 30, 1000);
    markChanges([a, b]);
    expect(b.startsChange).toBe(false);
    expect(a.endsState).toBe(false);
  });

  it('werten eine Lücke als neues Entstehen', () => {
    const a = snap('C', 100, 150, 1000);
    const b = snap('C', 300, 350, 1000);
    markChanges([a, b]);
    expect(b.startsChange).toBe(true);
    expect(a.endsState).toBe(true);
  });

  it('lassen Staaten, die bis heute bestehen, nicht enden', () => {
    const a = snap('D', 1990, 2024, 1000);
    markChanges([a]);
    expect(a.endsState).toBe(false);
  });

  it('ignorieren Beziehungen', () => {
    const r = snap('E', 1000, 1100, 1000, true);
    markChanges([r]);
    expect(r.startsChange).toBeUndefined();
  });
});

describe('Änderungen zwischen zwei Jahren', () => {
  const a = snap('A', 1200, 1209, 1000);
  const b = snap('A', 1210, 1219, 1500);
  const rows = [a, b];
  markChanges(rows);
  const index = indexChanges(rows);

  it('finden Änderungen in beide Richtungen', () => {
    expect(changesBetween(index, 1205, 1212)).toEqual([b]);
    expect(changesBetween(index, 1212, 1205)).toEqual([b]);
    expect(changesBetween(index, 1219, 1220)).toEqual([b]);
  });

  it('lassen den Startwert aus und sind bei großen Sprüngen leer', () => {
    expect(changesBetween(index, 1210, 1215)).toEqual([]);
    expect(changesBetween(index, 1000, 1500)).toEqual([]);
  });
});
