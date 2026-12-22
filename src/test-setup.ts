// Die Tests prüfen die deutschen Texte und Formate: Node meldet sonst die Sprache des Rechners.
Object.defineProperty(globalThis, 'navigator', {
  value: { language: 'de-DE', languages: ['de-DE', 'de'] },
  configurable: true,
});
