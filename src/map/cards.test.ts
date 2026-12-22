import { describe, expect, it } from 'vitest';
import { placeCards, PIN_GAP, type CardInput } from './cards';
import type { Rect } from './draw';

const screen: Rect = [0, 0, 1000, 800];
const card = (key: string, x: number, y: number): CardInput => ({ key, x, y, w: 120, h: 34 });

describe('Karten auf der Karte', () => {
  it('stehen über ihrem Ort', () => {
    const [p] = placeCards([card('a', 500, 400)], [], screen, 10);
    expect(p.side).toBe('above');
    expect(p.rect).toEqual([440, 400 - PIN_GAP - 34, 560, 400 - PIN_GAP]);
  });

  it('weichen nach unten aus und fallen weg, wenn beides belegt ist', () => {
    // Am selben Ort ist kein Platz für eine zweite Karte
    const places = placeCards([card('a', 500, 400), card('b', 501, 401)], [], screen, 10);
    expect(places.map((p) => [p.key, p.side])).toEqual([['a', 'above']]);
    // Etwas tiefer findet b unter seinem Ort Platz, über ihm läge a
    const lower = placeCards([card('a', 500, 400), card('b', 500, 420)], [], screen, 10);
    expect(lower.map((p) => [p.key, p.side])).toEqual([
      ['a', 'above'],
      ['b', 'below'],
    ]);
  });

  it('meiden Bedienelemente und den Bildrand', () => {
    const panel: Rect = [600, 0, 1000, 800];
    expect(placeCards([card('a', 700, 400)], [panel], screen, 10)).toEqual([]);
    // Am linken Rand rechts neben den Ort, außerhalb des Bilds gar nicht
    expect(placeCards([card('a', 30, 400)], [], screen, 10)[0].side).toBe('right');
    expect(placeCards([card('a', 1003, 400)], [], screen, 10)).toEqual([]);
    expect(placeCards([card('a', 500, 20)], [], screen, 10)[0].side).toBe('below');
  });

  it('weichen zur Seite aus, wenn über und unter dem Ort besetzt ist', () => {
    // Über und unter dem Ort liegt je etwas, rechts ist frei
    const above: Rect = [440, 357, 480, 380];
    const below: Rect = [440, 420, 480, 443];
    const [b] = placeCards([card('b', 500, 400)], [above, below], screen, 10);
    expect(b.side).toBe('right');
    expect(b.rect).toEqual([500 + PIN_GAP, 400 - 17, 500 + PIN_GAP + 120, 400 + 17]);
  });

  it('zeigen höchstens die gewünschte Zahl', () => {
    const many = Array.from({ length: 20 }, (_, i) => card(`k${i}`, 80 + (i % 5) * 200, 100 + Math.floor(i / 5) * 160));
    expect(placeCards(many, [], screen, 6)).toHaveLength(6);
  });
});
