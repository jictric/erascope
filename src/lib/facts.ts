// Steckbrief aus Wikidata: die Angaben, die man in der Schule zu einer Person, einem Ereignis, einem Bauwerk oder
// einem Reich aufschreibt (geboren in, Ämter, Beteiligte, Hauptstadt, Vorgänger …). Was davon auch im Atlas steht,
// lässt sich anklicken.
import type { Atlas, Polity } from './data';
import { civs, refs, wikidataFor, type RefKind, type Text } from './history';
import { LANG, LOCALE } from './lang';
import type { Selection } from './url';

export type FactKind = RefKind | 'state';

interface FactDef {
  label: Text;
  /** Eigenschaften, deren Werte zusammen in einer Zeile stehen. */
  props: string[];
  max: number;
  /** Nur die erste Eigenschaft mit Werten: der Ort der Schlacht, sonst das Land. */
  first?: boolean;
  /** Zahlen statt Verweise: Tote oder eine Höhe in Metern. */
  number?: 'count' | 'metre';
}

const DEFS: Record<FactKind, FactDef[]> = {
  person: [
    { label: { de: 'Geboren in', en: 'Born in' }, props: ['P19'], max: 1 },
    { label: { de: 'Gestorben in', en: 'Died in' }, props: ['P20'], max: 1 },
    { label: { de: 'Tätigkeit', en: 'Occupation' }, props: ['P106'], max: 3 },
    { label: { de: 'Ämter', en: 'Offices' }, props: ['P39'], max: 4 },
    { label: { de: 'Bekannte Werke', en: 'Notable works' }, props: ['P800'], max: 3 },
    { label: { de: 'Auszeichnungen', en: 'Awards' }, props: ['P166'], max: 2 },
    { label: { de: 'Vater', en: 'Father' }, props: ['P22'], max: 1 },
    { label: { de: 'Mutter', en: 'Mother' }, props: ['P25'], max: 1 },
  ],
  event: [
    { label: { de: 'Ort', en: 'Place' }, props: ['P276', 'P17'], max: 2, first: true },
    { label: { de: 'Beteiligte', en: 'Participants' }, props: ['P710'], max: 5 },
    { label: { de: 'Sieger', en: 'Winner' }, props: ['P1346'], max: 2 },
    { label: { de: 'Teil von', en: 'Part of' }, props: ['P361'], max: 2 },
    { label: { de: 'Ursache', en: 'Cause' }, props: ['P828'], max: 2 },
    { label: { de: 'Folgen', en: 'Effects' }, props: ['P1542'], max: 3 },
    { label: { de: 'Tote', en: 'Deaths' }, props: ['P1120'], max: 1, number: 'count' },
  ],
  building: [
    { label: { de: 'Ort', en: 'Place' }, props: ['P131', 'P17'], max: 1, first: true },
    { label: { de: 'Architekt', en: 'Architect' }, props: ['P84'], max: 2 },
    { label: { de: 'Bauherr', en: 'Commissioned by' }, props: ['P88'], max: 2 },
    { label: { de: 'Baustil', en: 'Style' }, props: ['P149'], max: 2 },
    { label: { de: 'Höhe', en: 'Height' }, props: ['P2048'], max: 1, number: 'metre' },
    { label: { de: 'Teil von', en: 'Part of' }, props: ['P361'], max: 2 },
    { label: { de: 'Ereignisse', en: 'Events' }, props: ['P793'], max: 3 },
  ],
  invention: [
    { label: { de: 'Erfunden von', en: 'Invented by' }, props: ['P61'], max: 3 },
    { label: { de: 'Herkunft', en: 'Origin' }, props: ['P495'], max: 2 },
    { label: { de: 'Teil von', en: 'Part of' }, props: ['P361'], max: 2 },
  ],
  state: [
    { label: { de: 'Hauptstadt', en: 'Capital' }, props: ['P36'], max: 4 },
    { label: { de: 'Staatsform', en: 'Government' }, props: ['P122'], max: 2 },
    { label: { de: 'Sprachen', en: 'Languages' }, props: ['P37'], max: 3 },
    { label: { de: 'Religion', en: 'Religion' }, props: ['P140'], max: 2 },
    { label: { de: 'Währung', en: 'Currency' }, props: ['P38'], max: 2 },
    { label: { de: 'Vorgänger', en: 'Preceded by' }, props: ['P1365', 'P155'], max: 3 },
    { label: { de: 'Nachfolger', en: 'Succeeded by' }, props: ['P1366', 'P156'], max: 3 },
  ],
};

/** Wikidata-Einheit Meter. */
const METRE = 'Q11573';

interface Claim {
  rank?: string;
  mainsnak?: { datavalue?: { value?: { id?: string; amount?: string; unit?: string } } };
}

/** Eine Zeile vor dem Nachschlagen der Namen: Verweise als IDs oder schon fertige Zahlen. */
export interface RawFact {
  label: Text;
  ids: string[];
  text?: string;
}

const formatNum = (n: number, digits = 0) => n.toLocaleString(LOCALE, { maximumFractionDigits: digits });

/**
 * Die Zeilen des Steckbriefs aus den Aussagen eines Eintrags: bevorzugte Werte zuerst, veraltete gar nicht,
 * keine doppelten und keiner, der der Eintrag selbst ist (das Frankenreich liegt nicht „in“ sich selbst).
 */
export function pickFacts(
  claims: Record<string, Claim[]>,
  kind: FactKind,
  self?: string,
  skip: string[] = [],
): RawFact[] {
  const out: RawFact[] = [];
  for (const def of DEFS[kind]) {
    if (def.props.every((p) => skip.includes(p))) continue;
    const all: Claim[] = [];
    for (const p of def.props) {
      const list = (claims[p] ?? []).filter((c) => c.rank !== 'deprecated');
      if (def.first && all.length) break;
      all.push(...list.filter((c) => c.rank === 'preferred'), ...list.filter((c) => c.rank !== 'preferred'));
    }
    if (def.number) {
      const v = all[0]?.mainsnak?.datavalue?.value;
      const n = v?.amount !== undefined ? Number(v.amount) : NaN;
      if (!Number.isFinite(n) || n <= 0) continue;
      if (def.number === 'metre') {
        if (!v?.unit?.endsWith(`/${METRE}`)) continue;
        out.push({ label: def.label, ids: [], text: `${formatNum(n, 1)} m` });
      } else out.push({ label: def.label, ids: [], text: formatNum(n) });
      continue;
    }
    const ids: string[] = [];
    for (const c of all) {
      const id = c.mainsnak?.datavalue?.value?.id;
      if (!id || id === self || ids.includes(id)) continue;
      ids.push(id);
      if (ids.length >= def.max) break;
    }
    if (ids.length) out.push({ label: def.label, ids });
  }
  return out;
}

export interface FactValue {
  label: string;
  qid?: string;
}

export interface Fact {
  label: Text;
  values: FactValue[];
}

/**
 * Namen in der Sprache der Oberfläche oder der sprachübergreifende (Namen von Orten und Menschen). Einen Wert nur auf
 * Englisch („early feudal monarchy“) lässt der deutsche Steckbrief weg, statt die Sprachen zu mischen.
 */
export function labelOf(labels: Record<string, { value: string }> | undefined): string | undefined {
  if (!labels) return undefined;
  return (labels[LANG] ?? labels.mul)?.value;
}

async function wbget(
  ids: string[],
  props: string,
): Promise<Record<string, { claims?: Record<string, Claim[]>; labels?: Record<string, { value: string }> }>> {
  const res = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=${props}` +
      `&languages=de|en|mul&ids=${ids.join('|')}`,
  );
  if (!res.ok) throw new Error(`wikidata ${res.status}`);
  return (await res.json()).entities ?? {};
}

const cache = new Map<string, Promise<Fact[]>>();

/** Der Steckbrief zu einem Wikidata-Eintrag: erst die Aussagen, dann die Namen aller Werte in einer Abfrage. */
export function wikiFacts(qid: string, kind: FactKind, skip: string[] = []): Promise<Fact[]> {
  const key = `${qid}|${kind}|${skip.join(',')}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      try {
        const entity = (await wbget([qid], 'claims'))[qid];
        const raw = pickFacts(entity?.claims ?? {}, kind, qid, skip);
        const ids = [...new Set(raw.flatMap((f) => f.ids))].slice(0, 50);
        const named = ids.length ? await wbget(ids, 'labels') : {};
        return raw
          .map((f) => ({
            label: f.label,
            values: f.text
              ? [{ label: f.text }]
              : f.ids.flatMap((id) => {
                  const label = labelOf(named[id]?.labels);
                  return label ? [{ label, qid: id }] : [];
                }),
          }))
          .filter((f) => f.values.length);
      } catch {
        return [];
      }
    })();
    cache.set(key, p);
  }
  return p;
}

/** Wohin ein Wert im Atlas führt: zuerst eine Zivilisation, dann ein Staat, dann ein Bezugspunkt. */
export interface Target {
  select: Selection;
  from: number;
  to: number;
}

const indexes = new WeakMap<Atlas, Map<string, Target>>();

export function atlasTargets(atlas: Atlas): Map<string, Target> {
  let m = indexes.get(atlas);
  if (m) return m;
  m = new Map();
  for (const r of refs) {
    const qid = r.sitelinks !== undefined ? r.id : wikidataFor('ref', r.id)?.qid;
    if (qid) m.set(qid, { select: { kind: 'ref', id: r.id }, from: r.when[0], to: r.when[1] });
  }
  for (const p of atlas.polities.values() as Iterable<Polity>) {
    if (p.wikidata && !p.relation)
      m.set(p.wikidata, { select: { kind: 'polity', name: p.name }, from: p.from, to: p.to });
  }
  for (const c of civs) {
    const qid = wikidataFor('civ', c.id)?.qid;
    if (qid) m.set(qid, { select: { kind: 'civ', id: c.id }, from: c.from, to: c.to });
  }
  indexes.set(atlas, m);
  return m;
}

/** Die Wikidata-ID eines Eintrags im Atlas: aus dem Import, der eigenen Tabelle oder Cliopatria. */
export function qidOf(kind: 'civ' | 'ref', id: string): string | undefined {
  if (kind === 'ref' && /^Q\d+$/.test(id)) return id;
  return wikidataFor(kind, id)?.qid;
}
