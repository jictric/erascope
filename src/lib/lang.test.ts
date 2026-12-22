import { describe, expect, it } from 'vitest';
import { detectLang } from './lang';

describe('Sprache', () => {
  it('nimmt die Adresse, dann die gemerkte Wahl, dann den Browser, sonst Englisch', () => {
    expect(detectLang('?lang=de', 'en', ['en-US'])).toBe('de');
    expect(detectLang('?lang=fr', 'de', ['en-US'])).toBe('de');
    expect(detectLang('', null, ['fr-FR', 'de-CH', 'en'])).toBe('de');
    expect(detectLang('', null, ['en-GB', 'de'])).toBe('en');
    expect(detectLang('', null, ['fr-FR', 'es'])).toBe('en');
    expect(detectLang('', null, [])).toBe('en');
  });
});
