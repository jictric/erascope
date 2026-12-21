import { describe, expect, it } from 'vitest';
import { displayName, isCollective } from './names';

describe('Anzeigenamen', () => {
  it('kürzen formelle Namen heutiger Staaten', () => {
    expect(displayName("People's Republic of China", 2024)).toBe('China');
    expect(displayName('Republic of India', 2024)).toBe('India');
    expect(displayName("People's Democratic Republic of Algeria", 2024)).toBe('Algeria');
    expect(displayName('Republic of the Philippines', 2024)).toBe('Philippines');
    expect(displayName('Republic of The Gambia', 2024)).toBe('The Gambia');
    expect(displayName('Kingdom of Saudi Arabia', 2024)).toBe('Saudi Arabia');
    expect(displayName('Russian Federation', 2024)).toBe('Russia');
  });

  it('lassen historische Namen unverändert', () => {
    expect(displayName('Kingdom of France', 1792)).toBe('Kingdom of France');
    expect(displayName('Republic of Venice', 1797)).toBe('Republic of Venice');
  });

  it('entfernen Klammern und lassen Sonderfälle stehen', () => {
    expect(displayName('(Kingdom of Kongo)', 1914)).toBe('Kingdom of Kongo');
    expect(displayName('Commonwealth of Nations', 2024)).toBe('Commonwealth of Nations');
    // Gilt für das Festland bis 1949 und danach für Taiwan, darum kein Kurzname
    expect(displayName('Republic of China', 2024)).toBe('Republic of China');
  });

  it('erkennen Sammelgebilde an den Klammern', () => {
    expect(isCollective('(British Empire)')).toBe(true);
    expect(isCollective('United Kingdom')).toBe(false);
    expect(isCollective('Kingdom of Hawaii (Kamehameha)')).toBe(false);
  });
});
