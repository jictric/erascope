// Beziehungen zwischen zwei Staaten. Cliopatria führt sie als eigene Einträge vom Typ RELATION, mit einem Namen,
// der sagt, wer mit wem: Bündnisse, nominelle und echte Abhängigkeit, Personalunionen. Ihre Fläche ist die der
// beiden Staaten zusammen; die Karte zeichnet sie nur gestrichelt.
import { tx } from './lang';

export type RelationKind = 'alliance' | 'nominal' | 'subject' | 'union';

export interface Relation {
  kind: RelationKind;
  /** Cliopatria-Namen; bei Abhängigkeit ist `a` der abhängige Staat, `b` der Oberherr. */
  a: string;
  b: string;
}

// „nominally subject to“ vor „subject to“, sonst fiele das „nominally“ in den Namen
const PATTERNS: [RelationKind, RegExp][] = [
  ['alliance', /^\(Alliance between (.+) and (.+)\)$/],
  ['nominal', /^\((.+) nominally subject to (.+)\)$/],
  ['subject', /^\((.+) subject to (.+)\)$/],
  ['union', /^\(Personal union of (.+) with (.+)\)$/],
];

/**
 * Liest eine Beziehung aus dem Namen. Enthält ein Staatsname selbst „and“ („Kingdom of Hejaz and Nejd“), ist
 * ein Bündnis mehrdeutig; mit `known` gilt die Teilung, bei der beide Namen bekannte Staaten sind.
 */
export function parseRelation(name: string, known?: (n: string) => boolean): Relation | null {
  for (const [kind, re] of PATTERNS) {
    const m = re.exec(name);
    if (!m) continue;
    if (kind === 'alliance' && known) {
      const parts = name.slice('(Alliance between '.length, -1).split(' and ');
      for (let i = 1; i < parts.length; i++) {
        const a = parts.slice(0, i).join(' and ');
        const b = parts.slice(i).join(' and ');
        if (known(a) && known(b)) return { kind, a, b };
      }
    }
    return { kind, a: m[1], b: m[2] };
  }
  return null;
}

/** Titel der Beziehung selbst, mit den Anzeigenamen der beiden Staaten. */
export function relationTitle(r: Relation, label: (name: string) => string): string {
  const a = label(r.a);
  const b = label(r.b);
  switch (r.kind) {
    case 'alliance':
      return tx(`Bündnis zwischen ${a} und ${b}`, `Alliance between ${a} and ${b}`);
    case 'nominal':
      return tx(`${a}, nominell abhängig von ${b}`, `${a}, nominally subject to ${b}`);
    case 'subject':
      return tx(`${a}, abhängig von ${b}`, `${a}, subject to ${b}`);
    case 'union':
      return tx(`Personalunion von ${a} und ${b}`, `Personal union of ${a} and ${b}`);
  }
}

/** Die Beziehung aus Sicht eines der beiden Staaten, ohne den anderen Namen: „Nominell abhängig von“. */
export function relationVerb(r: Relation, self: string): string {
  const lower = r.b === self && r.a !== self;
  switch (r.kind) {
    case 'alliance':
      return tx('Bündnis mit', 'Alliance with');
    case 'nominal':
      return lower
        ? tx('Nominelle Oberhoheit über', 'Nominal overlord of')
        : tx('Nominell abhängig von', 'Nominally subject to');
    case 'subject':
      return lower ? tx('Oberhoheit über', 'Overlord of') : tx('Abhängig von', 'Subject to');
    case 'union':
      return tx('Personalunion mit', 'Personal union with');
  }
}
