import { describe, expect, it, vi } from 'vitest';
import { fillFor, mapStyle, mix, setMapStyle, STYLES, subscribeStyle, swatchFor, TONES } from './theme';

/** Farbton in Grad und Sättigung (HSL) einer Hex-Farbe. */
function hueSat(hex: string): [number, number] {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (!d) return [0, 0];
  const l = (max + min) / 2;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s];
}

describe('Kartenstile', () => {
  it('haben je Stil gleich viele Töne', () => {
    for (const s of STYLES) {
      expect(s.pale).toHaveLength(TONES);
      expect(s.strong).toHaveLength(TONES);
    }
  });

  it('färben keinen Staat blau, Blau bleibt dem Wasser', () => {
    for (const s of STYLES)
      for (let tone = 0; tone < TONES; tone++)
        for (const size of ['big', 'mid', 'small'] as const) {
          const [h, sat] = hueSat(s.fill(tone, size).fill);
          // Türkis (um 170°) ist erlaubt, Blau (200° bis 250°) nicht, außer fast grau
          expect(sat < 0.2 || h < 195 || h > 250, `${s.id} Ton ${tone} ${size}`).toBe(true);
        }
  });

  it('gleichen das Gewicht aus: große Staaten blasser als kleine', () => {
    const light = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return (n >> 16) + ((n >> 8) & 255) + (n & 255);
    };
    for (const s of STYLES.filter((x) => x.id !== 'night'))
      for (let tone = 0; tone < TONES; tone++)
        expect(light(s.fill(tone, 'big').fill)).toBeGreaterThan(light(s.fill(tone, 'small').fill));
    // Nachts umgekehrt: große Staaten treten dunkel zurück, kleine leuchten
    const night = STYLES.find((x) => x.id === 'night')!;
    for (let tone = 0; tone < TONES; tone++)
      expect(light(night.fill(tone, 'big').fill)).toBeLessThan(light(night.fill(tone, 'small').fill));
  });

  it('wechseln und sagen Bescheid', () => {
    const seen = vi.fn();
    const off = subscribeStyle(seen);
    expect(mapStyle().id).toBe('clear');
    setMapStyle('night');
    expect(mapStyle().id).toBe('night');
    expect(swatchFor(0)).toBe(STYLES[2].pale[0]);
    expect(fillFor(0, 5_000_000).stroke).toBe(STYLES[2].strong[0]);
    setMapStyle('night');
    expect(seen).toHaveBeenCalledTimes(1);
    setMapStyle('clear');
    off();
  });

  it('mischen Farben', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mix('#123456', '#abcdef', 0)).toBe('#123456');
  });
});
