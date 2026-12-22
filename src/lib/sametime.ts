// „Zur selben Zeit“: was um ein Jahr herum bekannt ist, für die Karten auf der Karte und das Panel.
import { posToYear, yearToPos } from './eras';
import { civs, civAt, fame, phaseAt, refs, type CivData, type LonLat, type Phase, type Ref } from './history';
import { MAX_YEAR, stepYear } from './year';

/**
 * Halbe Breite des Zeitfensters als Anteil der Reglerbreite. Der Regler gibt dichten Epochen mehr
 * Platz, darum ist das Fenster in der Frühzeit Jahrhunderte breit und in der Neuzeit wenige Jahre:
 * um 2580 v. Chr. rund ±240 Jahre, um 1500 rund ±21, um 1950 rund ±9.
 */
export const WINDOW = 0.01;

/** Zeitspanne, die als „zur selben Zeit“ wie das Jahr gilt. */
export function sameTimeWindow(year: number): [number, number] {
  const p = yearToPos(year);
  return [posToYear(p - WINDOW), posToYear(p + WINDOW)];
}

export type Moment =
  | { key: string; type: 'ref'; ref: Ref; at: LonLat; fame: number }
  | { key: string; type: 'civ'; civ: CivData; phase?: Phase; at: LonLat; fame: number };

export const refMoment = (r: Ref): Moment => ({
  key: `ref:${r.id}`,
  type: 'ref',
  ref: r,
  at: r.at,
  fame: fame('ref', r.id),
});

export const civMoment = (c: CivData, year: number): Moment => ({
  key: `civ:${c.id}`,
  type: 'civ',
  civ: c,
  phase: phaseAt(c, year),
  at: civAt(c, year),
  fame: fame('civ', c.id),
});

/** Personen gehören erst ab diesem Alter zu einer Zeit: Als Kinder hat sie dort niemand gekannt. */
export const ACTIVE_AGE = 20;

/**
 * Die Spanne, in der ein Bezugspunkt zu einer Zeit gehört; bei Personen ab dem Jahr, ab dem man sie kannte, sonst
 * ohne die Kindheit. Wer ein Amt hatte, gehört erst ab kurz davor dazu: Sonst stünde Trump mit seiner heutigen
 * Bekanntheit schon bei 1970.
 */
export function activeSpan(r: Ref): readonly [number, number] {
  if (r.kind !== 'person') return r.when;
  const from = r.known ?? stepYear(r.when[0], ACTIVE_AGE);
  return [Math.min(r.when[1], from), r.when[1]];
}

/** Ab hier ist Gegenwart: die letzten zehn Jahre der Karte. */
export const PRESENT_FROM = MAX_YEAR - 10;

/**
 * Was in der Gegenwart von sich aus eine Karte bekommt; Zivilisationen dort keine. Nach Bekanntheit allein
 * stünden dort Amtierende, Unternehmer und wer zuletzt starb (Castro, Hawking, Gorbatschow), dazu eine Brücke auf
 * die Krim: eine Auswahl aus Nachrichten und Nachrufen. Stattdessen, was für diese Jahre steht: Pandemie, Kriege,
 * Klima, Rechte, Technik.
 */
export const NOW = new Set([
  'Q81068910', // COVID-19-Pandemie
  'Q15860072', // Russisch-Ukrainischer Krieg (2014)
  'Q110999040', // Russischer Überfall auf die Ukraine 2022
  'Q122962941', // Krieg in Israel und Gaza seit 2023
  'Q178810', // Syrischer Bürgerkrieg
  'Q33761', // Arabischer Frühling
  'Q171178', // Nuklearkatastrophe von Fukushima
  'Q21707860', // Übereinkommen von Paris
  'Q52843', // Vertrag von Lissabon
  'Q56434717', // Greta Thunberg
  'Q32732', // Malala Yousafzai
  'Q193002', // Gotthard-Basistunnel
  'Q3389152', // Artemis 1
]);

/**
 * Was nie von sich aus eine Karte bekommt, in der Suche aber bleibt. Heutige Gemeinden, die Wikidata ab ihrer
 * Gründung führt (Messina 801 v. Chr. als „Italienische Gemeinde“), und was nur viele Sprachausgaben hat, ohne für
 * seine Zeit zu stehen: eine Schule in Auckland, ein Hochhaus einer Modeschule, ein Datenformat. Nach dem Lesen aller
 * gut 700 Einträge, die zu irgendeinem Jahr unter die ersten 24 kämen.
 */
export const QUIET = new Set([
  // Heutige Gemeinden und Inseln ab ihrer Gründung
  'Q13666', // Messina
  'Q13670', // Syrakus
  'Q13498', // Tarent
  'Q39971', // Gela
  'Q13678', // Agrigent
  'Q158491', // Feodossija
  'Q170244', // Berat
  'Q3138', // Trier
  'Q43048', // Rhodos
  'Q29962', // Asyut
  'Q685414', // Dahschur, das Dorf; die Pyramiden dort sind eigene Einträge
  // Viele Sprachausgaben, aber nicht das, wofür die Zeit steht
  'Q1143049', // Schloss Montsoreau
  'Q36698440', // Schloss Montsoreau – Museum für zeitgenössische Kunst
  'Q37819', // Auckland Grammar School
  'Q1030463', // Mode Gakuen Cocoon Tower
  'Q126130', // Bible Lands Museum Jerusalem
  'Q46815', // Israel-Museum
  'Q84151', // Nationale Taras-Schewtschenko-Universität Kiew
  'Q189022', // Imperial College London
  'Q477675', // Nationale Parlamentsbibliothek
  'Q41068', // Avenida Paulista
  'Q184619', // New Scotland Yard
  'Q216344', // Nationalfriedhof Arlington
  'Q62939', // Burj al Arab
  'Q231140', // Friedensdenkmal in Hiroshima: bekannt für 1945, nicht für seinen Bau 1915
  'Q2063', // JSON
  'Q185612', // regulärer Ausdruck
  'Q5325', // Drossel
  'Q223061', // Réaumur-Skala
  'Q47719', // Pepsi
  'Q4543', // Beachvolleyball
]);

/** Ob ein Bezugspunkt von sich aus zu einem Jahr eine Karte bekommt. Gewählt oder gesucht bekommt er sie immer. */
export function speaksFor(r: Ref, year: number): boolean {
  if (QUIET.has(r.id)) return false;
  return year < PRESENT_FROM || NOW.has(r.id);
}

/**
 * Jeder weitere Eintrag derselben Art zählt so viel weniger. Sonst füllen in der Neuzeit die vielen
 * bekannten Personen alle Plätze, und Ereignisse, Bauwerke und Erfindungen kommen nicht mehr vor.
 */
export const SAME_KIND = 0.8;

const kindOf = (m: Moment) => (m.type === 'civ' ? 'civ' : m.ref.kind);

/** Ordnet nach Bekanntheit, mischt aber die Arten: Immer kommt der Eintrag mit dem höchsten gedämpften Wert. */
export function mixKinds(list: Moment[]): Moment[] {
  const queues = new Map<string, Moment[]>();
  for (const m of list) {
    const k = kindOf(m);
    const q = queues.get(k);
    if (q) q.push(m);
    else queues.set(k, [m]);
  }
  for (const q of queues.values()) q.sort((a, b) => b.fame - a.fame);
  const taken = new Map<string, number>();
  const out: Moment[] = [];
  while (out.length < list.length) {
    let best: string | undefined;
    let bestValue = -1;
    for (const [k, q] of queues) {
      const n = taken.get(k) ?? 0;
      if (n >= q.length) continue;
      const value = q[n].fame * SAME_KIND ** n;
      if (value > bestValue) {
        bestValue = value;
        best = k;
      }
    }
    const n = taken.get(best!) ?? 0;
    out.push(queues.get(best!)![n]);
    taken.set(best!, n + 1);
  }
  return out;
}

/** So nah (in Grad) liegt etwas am Ort einer Zivilisation, dass sich ihre Karten verdecken. */
export const SAME_SPOT = 6;

const nearby = (a: LonLat, b: LonLat) =>
  Math.hypot((a[0] - b[0]) * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180), a[1] - b[1]) < SAME_SPOT;

/** Ab diesem Anteil an der Bekanntheit einer Zivilisation geht ein Bauwerk an ihrem Ort vor. */
export const YIELD_FAME = 0.5;

/**
 * Eine Zivilisation tritt hinter das bekannteste Bauwerk oder den bekanntesten eigenen Eintrag an ihrem Ort zurück,
 * wenn er mindestens halb so bekannt ist: Ihr Name steht ohnehin auf der Karte, die Cheops-Pyramide sonst nirgends.
 * Sonst nähme Ägypten der Pyramide den Platz.
 */
export function yieldCivs(list: Moment[]): Moment[] {
  const out = [...list];
  for (const m of list) {
    if (m.type !== 'civ') continue;
    const j = out.findIndex(
      (o) =>
        o.type === 'ref' &&
        (o.ref.kind === 'building' || o.ref.civ === m.civ.id) &&
        o.fame >= m.fame * YIELD_FAME &&
        nearby(o.at, m.at),
    );
    const i = out.indexOf(m);
    if (j < i) continue;
    out.splice(i, 1);
    out.splice(j, 0, m);
  }
  return out;
}

/**
 * Bezugspunkte im Zeitfenster und Zivilisationen, die im Jahr bestehen (mit ihrer Phase),
 * die bekanntesten zuerst, die Arten gemischt.
 */
export function momentsAt(year: number): Moment[] {
  const [from, to] = sameTimeWindow(year);
  const list: Moment[] = [
    ...refs
      .filter((r) => {
        // Personen leben lange, darum zählt bei ihnen das Jahr selbst: Wer 2004 starb, gehört nicht zu 2013
        const [a, b] = activeSpan(r);
        return (r.kind === 'person' ? a <= year && year <= b : a <= to && b >= from) && speaksFor(r, year);
      })
      .map(refMoment),
    // In der Gegenwart stehen die Staaten mit Namen auf der Karte; ihre Karten nähmen dem, was für sie steht, den Platz
    ...civs.filter((c) => c.from <= year && year <= c.to && year < PRESENT_FROM).map((c) => civMoment(c, year)),
  ];
  return yieldCivs(mixKinds(list));
}
