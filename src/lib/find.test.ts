import { describe, expect, it } from 'vitest';
import type { Polity, PolityRow } from './data';
import { find, foundSelection, foundYear, largestYear } from './find';
import { civ, midYear, ref } from './history';

const row = (name: string, from: number, to: number, area: number): PolityRow =>
  ({ id: 0, name, from, to, area, relation: false, tone: 0 }) as unknown as PolityRow;
const polity = (name: string, label: string, rows: PolityRow[]): Polity => ({
  name,
  label,
  from: Math.min(...rows.map((r) => r.from)),
  to: Math.max(...rows.map((r) => r.to)),
  rows,
  tone: 0,
});

const polities: Polity[] = [
  polity('Kingdom of Kongo', 'Kingdom of Kongo', [
    row('Kingdom of Kongo', 1390, 1500, 120_000),
    row('Kingdom of Kongo', 1500, 1600, 200_000),
  ]),
  polity('Russian Federation', 'Russia', [row('Russian Federation', 1992, 2024, 17_000_000)]),
  polity('(Russian Federation)', 'Russia', [row('(Russian Federation)', 1992, 2024, 17_100_000)]),
  polity('Roman Empire', 'Roman Empire', [row('Roman Empire', -27, 395, 4_500_000)]),
];

describe('Suchfeld', () => {
  it('erkennt Jahre und stellt sie nach oben', () => {
    const [first] = find('1492', polities);
    expect(first).toMatchObject({ type: 'year', year: 1492 });
    expect(find('44 v. Chr.', polities)[0]).toMatchObject({ type: 'year', year: -44 });
  });

  it('findet Staaten aus Cliopatria, aber kuratierte Einträge zuerst', () => {
    expect(find('Kongo', polities)[0]).toMatchObject({ type: 'polity' });
    const rom = find('Roman', polities);
    expect(rom.some((f) => f.type === 'polity')).toBe(true);
    expect(find('Pyramiden', polities)[0]).toMatchObject({ type: 'ref' });
  });

  it('nennt einen Staat mit gleichem Anzeigenamen nur einmal, ohne Sammelgebilde', () => {
    const russia = find('Russia', polities).filter((f) => f.type === 'polity');
    expect(russia).toHaveLength(1);
    expect(russia[0].type === 'polity' && russia[0].polity.name).toBe('Russian Federation');
  });

  it('springt in ein passendes Jahr und wählt den Treffer aus', () => {
    const giza = find('Pyramiden von Gizeh', polities)[0];
    expect(foundYear(giza, [])).toBe(midYear(ref('giza-pyramid')!.when));
    expect(foundSelection(giza)).toEqual({ kind: 'ref', id: 'giza-pyramid' });

    const tang = find('Tang-Dynastie', polities)[0];
    expect(tang.type).toBe('phase');
    expect(foundSelection(tang)).toEqual({ kind: 'civ', id: 'china' });
    const y = foundYear(tang, []);
    expect(y).toBeGreaterThanOrEqual(618);
    expect(y).toBeLessThanOrEqual(907);

    const maya = find('Maya', polities)[0];
    const peak = civ('maya')!.peak!;
    expect(foundYear(maya, [])).toBe(midYear(peak));
    expect(largestYear(polities[0])).toBe(1550);
  });
});
