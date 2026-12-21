// Anzeigenamen: Cliopatria führt heutige Staaten unter ihrem formellen Namen
// („People's Republic of China“). Auf der Karte stehen kurze Namen.

const ALIAS: Record<string, string> = {
  'Russian Federation': 'Russia',
  'United States of America': 'United States',
  'Argentine Republic': 'Argentina',
  'French Fifth Republic': 'France',
  'Second Republic of Austria': 'Austria',
  'Third Hellenic Republic': 'Greece',
  'Swiss Confederation': 'Switzerland',
  'Syrian Arab Republic': 'Syria',
  'Union of Myanmar': 'Myanmar',
  'Communist Cuba': 'Cuba',
  'Communist Laos': 'Laos',
  Éire: 'Ireland',
  "People's Republic of China": 'China',
  // Galt bis 1949 für das Festland und danach für Taiwan, darum bleibt der volle Name
  'Republic of China': 'Republic of China',
  "Democratic People's Republic of Korea": 'North Korea',
  'Republic of Korea': 'South Korea',
  'Republic of the Congo': 'Congo',
  'Democratic Republic of the Congo': 'DR Congo',
  'Former Yugoslav Republic of Macedonia': 'North Macedonia',
  'Federated Republic of Germany': 'Germany',
  'Turkish Republic of Northern Cyprus': 'Northern Cyprus',
  'Commonwealth of Nations': 'Commonwealth of Nations',
  // In Indien heißt die erste Dynastie des Sultanats von Delhi „Mamluk Dynasty“
  'Mamluk Dynasty': 'Delhi Sultanate',
};

// Nur bei Staaten, die bis in die Gegenwart reichen; „Kingdom of France“ bleibt, wie es ist.
const FORMAL_PREFIX =
  /^(?:(?:Islamic|Federal|People's|People's Democratic|Socialist|Arab|Oriental) Republic of|Republic of|Kingdom of|Commonwealth of|State of|Sultanate of|Principality of)\s+(?:the\s+(?=[A-Z]))?/;

/** Wie lange ein Name als „heutiger Staat“ gilt. */
const MODERN_FROM = 1945;

/**
 * Sammelgebilde stehen bei Cliopatria in Klammern: ein Staat mit seinen Besitzungen, etwa
 * „(British Empire)“ oder heute „(Commonwealth of Nations)“. Ihre Mitglieder sind eigene Einträge.
 */
export function isCollective(name: string): boolean {
  return /^\(.*\)$/.test(name);
}

/** Kurzer Anzeigename für einen Staat aus Cliopatria. `to` ist das letzte Jahr, in dem er besteht. */
export function displayName(name: string, to: number): string {
  // Einige Einträge stehen in Klammern, etwa „(Kingdom of Kongo)“
  const clean = name.replace(/^\((.*)\)$/, '$1');
  if (ALIAS[clean]) return ALIAS[clean];
  if (to >= MODERN_FROM) return clean.replace(FORMAL_PREFIX, '');
  return clean;
}
