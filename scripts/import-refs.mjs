// Holt bekannte Ereignisse, Personen, Bauwerke und Erfindungen aus Wikidata, damit die Suche mehr findet als
// die 145 eigenen Bezugspunkte. Bekanntheit ist die Zahl der Wikipedia-Sprachausgaben (Sitelinks).
//
//   npm run refs              schreibt public/data/references-wikidata.json; fragt nur ab, was in data/raw/ fehlt
//   npm run refs -- --refresh  fragt alles neu ab
//
// Quelle: Wikidata, CC0. Abgefragt über QLever (Universität Freiburg), weil der Wikidata Query Service
// solche Abfragen nach 60 Sekunden abbricht. QLever erlaubt 600 Sekunden Rechenzeit je Stunde. Die englischen
// Texte zu den übernommenen Kennungen kommen vom Wikidata Query Service: Dafür reicht er, und QLevers Budget
// bleibt für die großen Abfragen.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const ENDPOINT = 'https://qlever.dev/api/wikidata';
const WDQS = 'https://query.wikidata.org/sparql';
const HEADERS = {
  'User-Agent': 'history-atlas-data/0.1 (Node.js)',
  Accept: 'application/sparql-results+json',
  'Content-Type': 'application/x-www-form-urlencoded',
};
const RAW = 'data/raw/wikidata-refs';
const OUT = 'public/data/references-wikidata.json';
const MIN_YEAR = -3400;
const MAX_YEAR = 2024;

const PREFIX = `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX psv: <http://www.wikidata.org/prop/statement/value/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
`;

/** Was alle Arten gemeinsam haben: Namen, Kurzbeschreibung, Wikipedia-Titel, deutsche Zweitnamen, Klassen. */
const COMMON_SELECT = `
  (MAX(?sl0) AS ?sl) (SAMPLE(?de0) AS ?de) (SAMPLE(?en0) AS ?en) (SAMPLE(?ds0) AS ?desc)
  (SAMPLE(?wd0) AS ?wde) (SAMPLE(?we0) AS ?wen)
  (GROUP_CONCAT(DISTINCT ?al; separator="|") AS ?aka) (GROUP_CONCAT(DISTINCT STR(?cls); separator="|") AS ?classes)
  (GROUP_CONCAT(DISTINCT STR(?flag); separator="|") AS ?flags)`;
const COMMON_WHERE = `
  OPTIONAL { ?i rdfs:label ?de0 . FILTER(LANG(?de0) = "de") }
  OPTIONAL { ?i rdfs:label ?en0 . FILTER(LANG(?en0) = "en") }
  OPTIONAL { ?i schema:description ?ds0 . FILTER(LANG(?ds0) = "de") }
  OPTIONAL { ?a1 schema:about ?i ; schema:isPartOf <https://de.wikipedia.org/> ; schema:name ?wd0 }
  OPTIONAL { ?a2 schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?we0 }
  OPTIONAL { ?i skos:altLabel ?al . FILTER(LANG(?al) = "de") }
  OPTIONAL { ?i wdt:P31 ?cls }`;

/** Ort samt deutschem Namen über eine Eigenschaft, z. B. Geburtsort. */
const place = (prop, key) => `
  OPTIONAL { ?i wdt:${prop} ?${key}x . ?${key}x wdt:P625 ?${key}c0 .
    OPTIONAL { ?${key}x rdfs:label ?${key}l0 . FILTER(LANG(?${key}l0) = "de") } }`;
const placeSelect = (key) => `(SAMPLE(?${key}c0) AS ?${key}c) (SAMPLE(?${key}l0) AS ?${key}l)`;

/** Datum mit Genauigkeit (9 = Jahr, 8 = Jahrzehnt, 7 = Jahrhundert). */
const dated = (prop, key) =>
  `?i p:${prop}/psv:${prop} [ wikibase:timeValue ?${key}0 ; wikibase:timePrecision ?${key}p0 ] .`;

// Wurzelklassen der Ereignisse; Unterklassen zählen mit
const EVENT_ROOTS = {
  Q198: 'Krieg',
  Q178561: 'Schlacht',
  Q188055: 'Belagerung',
  Q645883: 'Militäroperation',
  Q467011: 'Invasion',
  Q10931: 'Revolution',
  Q124734: 'Aufstand',
  Q45382: 'Staatsstreich',
  Q131569: 'Vertrag',
  Q3839081: 'Katastrophe',
  Q44512: 'Epidemie',
  Q3199915: 'Massaker',
  Q2223653: 'Anschlag',
  Q3882219: 'Attentat',
  Q2401485: 'Expedition',
  Q273120: 'Protest',
  Q13418847: 'historisches Ereignis',
};

/**
 * Naturereignisse und Raumflüge: Sie hängen in Wikidata nicht unter „Katastrophe“ oder „historisches
 * Ereignis“, darum fehlten das Erdbeben von Lissabon und die Mondlandung. Als eigene, kleine Abfrage ab 30
 * Sprachen, weil sie in der großen das Budget von QLever sprengten. Im Ergebnis sind es Ereignisse.
 */
const NATURE_ROOTS = {
  Q7944: 'Erdbeben',
  Q7692360: 'Vulkanausbruch',
  Q8070: 'Tsunami',
  Q8068: 'Überschwemmung',
  Q8092: 'tropischer Wirbelsturm',
  Q168247: 'Hungersnot',
  Q5916: 'Raumflug',
};

/**
 * Oberklassen, die bei einer Art aussortiert werden (oder bei Siedlungen nur unter Bedingungen bleiben).
 * Die Abfrage meldet je Eintrag, unter welche davon er fällt; entschieden wird erst in toRef, so lässt sich
 * die Auswahl ändern, ohne neu abzufragen.
 */
const FLAGS = {
  event: {},
  nature: { Q5916: 'Raumflug' },
  person: {},
  building: {
    Q486972: 'Siedlung',
    Q839954: 'Ausgrabungsstätte',
    Q15661340: 'antike Stadt',
    Q148837: 'Polis',
    Q483110: 'Stadion',
    Q1076486: 'Sportstätte',
    Q2338524: 'Rennstrecke',
    Q1248784: 'Flughafen',
    Q62447: 'Flugplatz',
    Q6256: 'Land',
    Q3624078: 'souveräner Staat',
    Q3024240: 'Mikronation',
  },
  invention: {
    Q6999: 'Himmelskörper',
    Q8928: 'Sternbild',
    Q11344: 'chemisches Element',
    Q618123: 'geografisches Objekt',
    Q2221906: 'geografischer Ort',
    Q82794: 'Region',
    Q56061: 'Verwaltungseinheit',
    Q6256: 'Land',
    Q16521: 'Taxon',
    Q22675015: 'Teilchenart',
    Q43116: 'Elementarteilchen',
    Q17737: 'Theorie',
  },
};

/** Fragt ab, unter welche der Oberklassen einer Art ein Eintrag fällt. */
const flagWhere = (kind) =>
  Object.keys(FLAGS[kind]).length
    ? `OPTIONAL { VALUES ?flag { ${Object.keys(FLAGS[kind])
        .map((q) => `wd:${q}`)
        .join(' ')} } ?i wdt:P31/wdt:P279* ?flag }`
    : '';

const QUERIES = {
  event: `SELECT ?i ${COMMON_SELECT}
  (MIN(?t0) AS ?t) (MIN(?tp0) AS ?tp) (MAX(?e0) AS ?end)
  (SAMPLE(?c0) AS ?c) ${placeSelect('loc')} ${placeSelect('cty')}
WHERE {
  VALUES ?root { ${Object.keys(EVENT_ROOTS)
    .map((q) => `wd:${q}`)
    .join(' ')} }
  ?i wdt:P31/wdt:P279* ?root .
  ?i wikibase:sitelinks ?sl0 . FILTER(?sl0 >= 40)
  { ${dated('P585', 't')} } UNION { ${dated('P580', 't')} }
  OPTIONAL { ?i wdt:P582 ?e0 }
  OPTIONAL { ?i wdt:P625 ?c0 }
  ${place('P276', 'loc')}
  ${place('P17', 'cty')}
  ${COMMON_WHERE}
} GROUP BY ?i`,

  // Raumflüge haben oft nur ein Startdatum (P619) und als Ort den Startplatz (P1427, Startpunkt)
  nature: `SELECT ?i ${COMMON_SELECT}
  (MIN(?t0) AS ?t) (MIN(?tp0) AS ?tp) (MAX(?e0) AS ?end)
  (SAMPLE(?c0) AS ?c) ${placeSelect('loc')} ${placeSelect('site')} ${placeSelect('cty')}
WHERE {
  VALUES ?root { ${Object.keys(NATURE_ROOTS)
    .map((q) => `wd:${q}`)
    .join(' ')} }
  ?i wdt:P31/wdt:P279* ?root .
  ?i wikibase:sitelinks ?sl0 . FILTER(?sl0 >= 30)
  { ${dated('P585', 't')} } UNION { ${dated('P580', 't')} } UNION { ${dated('P619', 't')} }
  OPTIONAL { ?i wdt:P582 ?e0 }
  OPTIONAL { ?i wdt:P625 ?c0 }
  ${place('P276', 'loc')}
  ${place('P1427', 'site')}
  ${place('P17', 'cty')}
  ${flagWhere('nature')}
  ${COMMON_WHERE}
} GROUP BY ?i`,

  person: `SELECT ?i ${COMMON_SELECT}
  (MIN(?b0) AS ?t) (MIN(?bp0) AS ?tp) (MIN(?d0) AS ?end)
  ${placeSelect('born')} ${placeSelect('died')} ${placeSelect('cit')}
WHERE {
  ?i wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl0 . FILTER(?sl0 >= 100)
  ${dated('P569', 'b')}
  OPTIONAL { ?i wdt:P570 ?d0 }
  ${place('P19', 'born')}
  ${place('P20', 'died')}
  ${place('P27', 'cit')}
  ${COMMON_WHERE}
} GROUP BY ?i`,

  building: `SELECT ?i ${COMMON_SELECT}
  (MIN(?t0) AS ?t) (MIN(?tp0) AS ?tp)
  (SAMPLE(?c0) AS ?c) ${placeSelect('adm')} ${placeSelect('cty')}
WHERE {
  VALUES ?root { wd:Q811979 wd:Q839954 }
  ?i wdt:P31/wdt:P279* ?root .
  ?i wikibase:sitelinks ?sl0 . FILTER(?sl0 >= 40)
  ${dated('P571', 't')}
  ?i wdt:P625 ?c0 .
  ${place('P131', 'adm')}
  ${place('P17', 'cty')}
  ${flagWhere('building')}
  ${COMMON_WHERE}
} GROUP BY ?i`,

  invention: `SELECT ?i ${COMMON_SELECT}
  (MIN(?t0) AS ?t) (MIN(?tp0) AS ?tp)
  (SAMPLE(?c0) AS ?c) ${placeSelect('by')} ${placeSelect('orig')}
WHERE {
  ?i wikibase:sitelinks ?sl0 . FILTER(?sl0 >= 40)
  ${dated('P575', 't')}
  OPTIONAL { ?i wdt:P625 ?c0 }
  OPTIONAL { ?i wdt:P61/wdt:P19 ?byx . ?byx wdt:P625 ?byc0 .
    OPTIONAL { ?byx rdfs:label ?byl0 . FILTER(LANG(?byl0) = "de") } }
  ${place('P495', 'orig')}
  ${flagWhere('invention')}
  ${COMMON_WHERE}
} GROUP BY ?i`,
};

/**
 * Schickt eine Abfrage, an QLever oder den Wikidata Query Service. Ist QLevers Zeitbudget aufgebraucht (600 s
 * Rechenzeit je Stunde), nennt die Antwort, wann es wieder geht; der Query Service sagt es im Kopf
 * `Retry-After`. So lange wird gewartet, höchstens eine Stunde, dann noch einmal gefragt. Fehler des Servers
 * werden zweimal nach einer halben Minute wiederholt.
 */
async function sparql(label, body, endpoint = ENDPOINT) {
  for (let waited = 0, failed = 0; ;) {
    const res = await fetch(endpoint, { method: 'POST', headers: HEADERS, body: new URLSearchParams({ query: body }) });
    if (res.ok) return res.json();
    const text = await res.text();
    const hint = Number(res.headers.get('retry-after') ?? /retry in (\d+)\s*s/i.exec(text)?.[1] ?? 60);
    const wait = res.status === 429 ? hint + 5 : res.status >= 500 && failed++ < 2 ? 30 : 0;
    if (!wait || waited + wait > 3600) throw new Error(`${label}: HTTP ${res.status} ${text.slice(0, 400)}`);
    console.log(`${label}: HTTP ${res.status}, warte ${wait} s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
    waited += wait;
  }
}

async function query(kind) {
  const file = `${RAW}/${kind}.json`;
  if (existsSync(file) && !process.argv.includes('--refresh')) return JSON.parse(readFileSync(file, 'utf8'));
  const t0 = Date.now();
  const j = await sparql(kind, PREFIX + QUERIES[kind]);
  const rows = j.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
  mkdirSync(RAW, { recursive: true });
  writeFileSync(file, JSON.stringify(rows));
  console.log(`${kind}: ${rows.length} Zeilen in ${Math.round((Date.now() - t0) / 1000)} s`);
  return rows;
}

/**
 * Jahr aus einem Wikidata-Datum. Die RDF-Ausgabe zählt wie XSD 1.1 mit einem Jahr 0 (= 1 v. Chr.):
 * „-0043-03-15“ ist der 15. März 44 v. Chr. Erascope kennt kein Jahr 0.
 */
export function yearOf(value) {
  const m = /^(-?)(\d+)-/.exec(value ?? '');
  if (!m) return null;
  const astro = Number(m[2]) * (m[1] ? -1 : 1);
  return astro <= 0 ? astro - 1 : astro;
}

/**
 * „Point(13.4 52.5)“ → [13.4, 52.5], auf zwei Nachkommastellen. Koordinaten auf anderen Himmelskörpern tragen
 * ihren Himmelskörper vorneweg („<…/Q405> Point(…)“ für den Mond): Sie zählen nicht, sonst stünde der
 * Landeplatz einer Mondsonde irgendwo auf der Erde.
 */
function lonLat(wkt) {
  if (wkt?.startsWith('<') && !wkt.startsWith('<http://www.wikidata.org/entity/Q2>')) return null;
  const m = /Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i.exec(wkt ?? '');
  if (!m) return null;
  return [Math.round(Number(m[1]) * 100) / 100, Math.round(Number(m[2]) * 100) / 100];
}

const qid = (uri) => uri.slice(uri.lastIndexOf('/') + 1);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Kurzbeschreibung ohne doppelte Leerzeichen; Verwaltungstexte von Wikidata („Index of lists …“) zählen nicht. */
const describe = (s) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return /^(Index of lists|Wikimedia)/i.test(t) ? '' : cap(t);
};

/** Der erste Ort mit Koordinaten; als Name der erste deutsche Ortsname, etwa der des Landes. */
function firstPlace(row, keys) {
  for (const k of keys) {
    const at = lonLat(row[`${k}c`]);
    if (!at) continue;
    const own = row[`${k}l`];
    const hospital = own && HOSPITAL.test(own);
    if (own && !hospital) return { at, name: own };
    if (hospital && BIRTH_CITIES[own]) return { at, ...BIRTH_CITIES[own] };
    // Ohne eigenen Namen der einer Fläche, in der der Punkt liegt (Land, Region); nie der eines anderen
    // Punkts: Dostojewskis Geburtsort hieße sonst wie sein Sterbeort, Sankt Petersburg
    return {
      at,
      name: keys
        .filter((x) => AREAS.has(x))
        .map((x) => row[`${x}l`])
        .find(Boolean),
    };
  }
  return null;
}

/** Orte, die eine Fläche nennen, in der die anderen liegen: Land, Region, Herkunftsland. */
const AREAS = new Set(['loc', 'cty', 'adm', 'site', 'cit', 'orig']);

/** Wikidata nennt bei manchen Geburten das Krankenhaus; dann zählt die Stadt, sonst das Land. */
const HOSPITAL = /hospital|klinik|krankenhaus|medical cent|hôpital|spital|maternity|clinic|charité/i;
const BIRTH_CITIES = {
  'Liverpool Maternity Hospital': { name: 'Liverpool', en: 'Liverpool' },
  'San Francisco Chinese Hospital': { name: 'San Francisco', en: 'San Francisco' },
  'Yale – New Haven Hospital': { name: 'New Haven', en: 'New Haven' },
  'Mountainside Medical Center': { name: 'Glen Ridge', en: 'Glen Ridge' },
  'Saint Francis Memorial Hospital': { name: 'San Francisco', en: 'San Francisco' },
  'Harper University Hospital': { name: 'Detroit', en: 'Detroit' },
  'Klinik Maingau vom Roten Kreuz': { name: 'Frankfurt am Main', en: 'Frankfurt' },
  'Krankenhaus Elim': { name: 'Hamburg', en: 'Hamburg' },
  'Edgewater Hospital': { name: 'Chicago', en: 'Chicago' },
  'Kapiolani Medical Center for Women and Children': { name: 'Honolulu', en: 'Honolulu' },
  'Mount Auburn Hospital': { name: 'Cambridge (Massachusetts)', en: 'Cambridge, Massachusetts' },
};

const PLACES = {
  event: ['', 'loc', 'cty'],
  // Erst die eigene Koordinate (Epizentrum, Vulkan). Der genannte Ort zuerst wäre für Lissabon 1755 besser,
  // dessen Epizentrum zwei Grad draußen im Atlantik liegt, setzte aber andere falsch (Shaanxi 1556 nach Henan)
  nature: ['', 'loc', 'site', 'cty'],
  person: ['born', 'died', 'cit'],
  building: ['', 'adm', 'cty'],
  invention: ['', 'by', 'orig'],
};

/**
 * Einträge mit Erfindungsdatum, die keine Erfindungen sind. Wikidatas Eigenschaft gilt auch für Entdeckungen,
 * und die Klassen sind zu uneinheitlich, um sie sicher auszusortieren (59 der Einträge haben gar keine). Darum
 * von Hand, nach dem Lesen aller 216. Erfundenes bleibt, auch Verfahren, Sportarten, Speisen, Algorithmen und
 * Schreibweisen (das Semikolon 1494, das Gleichheitszeichen 1557).
 */
const NOT_INVENTIONS = new Set([
  // Funde: das Jahr ist der Fund, der Text beschreibt das alte Stück
  'Q151952',
  'Q131397',
  'Q216402',
  'Q157094',
  'Q368138',
  'Q405008',
  'Q465338',
  'Q856544',
  'Q245388',
  'Q179234',
  // Natur, Körper und Krankheiten: entdeckt oder beschrieben, nicht erfunden
  'Q37187',
  'Q43478',
  'Q187181',
  'Q47051',
  'Q207551',
  'Q412563',
  'Q17153',
  'Q188154',
  'Q116907',
  'Q122043',
  'Q159683',
  'Q37129',
  'Q2270',
  'Q102296',
  'Q71969',
  'Q190564',
  'Q917357',
  'Q535364',
  'Q642598',
  'Q258450',
  'Q841408',
  'Q647574',
  // Himmel und Erde; das Tunguska-Ereignis ist ein Ereignis
  'Q4360',
  'Q15605',
  'Q194256',
  'Q193223',
  'Q42523',
  'Q202145',
  'Q125953',
  'Q33558',
  // Physikalische Effekte, Gesetze und Konstanten
  'Q12969754',
  'Q123300',
  'Q76436',
  'Q171516',
  'Q25424022',
  'Q201805',
  'Q244040',
  'Q220620',
  'Q178036',
  'Q988780',
  'Q83152',
  'Q122894',
  'Q35875',
  'Q179380',
  'Q177045',
  'Q179916',
  'Q212986',
  'Q220060',
  'Q182333',
  'Q5997',
  'Q327158',
  'Q217785',
  'Q40590',
  'Q504186',
  'Q464794',
  // Mathematik
  'Q173853',
  'Q184871',
  'Q226843',
  'Q23638',
  'Q12141',
  'Q182505',
  'Q273023',
  'Q270513',
  'Q694114',
  'Q622679',
  'Q179692',
  'Q208416',
  'Q33401',
  'Q215169',
  // Begriffe, Theorien, Schachzüge, ein Buchstabe und ein Fabelwesen
  'Q978',
  'Q131246',
  'Q212737',
  'Q304726',
  'Q154619',
  'Q182667',
  'Q215551',
  'Q214270',
  'Q2545446',
  'Q9739',
  'Q188215',
  'Q188566',
  'Q194506',
]);

/**
 * Raumflüge brauchen mehr Sprachen als Naturereignisse: Ab 30 kämen gut 50 Flüge des Space Shuttle, fast alle
 * ohne Ortsnamen, und füllten die Jahre 1981 bis 2011. Darunter bleiben nur Meilensteine.
 */
const SPACE_MIN = 40;
const SPACE_KEEP = new Set([
  'Q19050', // STS-51-L, Challenger
  'Q178836', // STS-107, Columbia
  'Q217543', // STS-1, erster Flug des Space Shuttle
  'Q378417', // Shenzhou 5, erster bemannter Flug Chinas
  'Q722791', // Woschod 2, erster Weltraumausstieg
]);

/**
 * Von Hand berichtigt: Die Abfrage nimmt das früheste Datum, und manche Einträge führen neben dem genauen ein
 * grobes. Der Gazakrieg hat neben dem 7. Oktober 2023 „2020er Jahre“ und als Ort auch den Jemen.
 */
const FIXES = {
  Q122962941: { when: [2023, MAX_YEAR], at: [34.45, 31.45], place: { de: 'Gazastreifen', en: 'Gaza Strip' } },
};

/** Stichwörter aus dem Schulunterricht, unter denen ein Eintrag auch zu finden sein soll. */
const AKA = {
  Q87779: ['Germanen', 'Arminius'],
};

/**
 * Namen, unter denen man Personen kennt, wo Wikidata den vollen Namen mit Titel führt. Deutsch, dazu englisch, wo
 * sich auch der englische Name ändert.
 */
const COMMON_NAMES = {
  'Charles de Secondat, Baron de Montesquieu': { de: 'Montesquieu', en: 'Montesquieu' },
  'Armand-Jean du Plessis, duc de Richelieu': { de: 'Kardinal Richelieu', en: 'Cardinal Richelieu' },
  'Arthur Wellesley, 1. Duke of Wellington': { de: 'Duke of Wellington', en: 'Duke of Wellington' },
  'Horatio Nelson, 1. Viscount Nelson': { de: 'Horatio Nelson', en: 'Horatio Nelson' },
  'Alfred Tennyson, 1. Baron Tennyson': { de: 'Alfred Tennyson' },
  'Erzherzog Franz Ferdinand, Erzherzog von Österreich-Este': {
    de: 'Franz Ferdinand von Österreich-Este',
    en: 'Archduke Franz Ferdinand',
  },
  'Heinrich IV., König von Frankreich': { de: 'Heinrich IV. von Frankreich' },
  'Philip, Duke of Edinburgh': { de: 'Prinz Philip', en: 'Prince Philip' },
  'Donatien Alphonse François de Sade': { de: 'Marquis de Sade', en: 'Marquis de Sade' },
  'Michelangelo Merisi da Caravaggio': { de: 'Caravaggio' },
  'Marcus Porcius Cato der Ältere': { de: 'Cato der Ältere' },
  'Karl V., Kaiser': { de: 'Karl V.', en: 'Charles V' },
  'Robert Baden-Powell': { de: 'Robert Baden-Powell', en: 'Robert Baden-Powell' },
  'Al-Chwarizmi': { de: 'Al-Chwarizmi', en: 'Al-Khwarizmi' },
};

/** Russische Vatersnamen, deutsch und englisch: „Wladimir Wladimirowitsch Putin“ heißt im Alltag „Wladimir Putin“. */
const PATRONYM = /(?:witsch|itsch|owna|ewna|jewna|itschna|ichna|ovich|evich|ovna|evna)$/;

/** Der deutsche Name, unter dem man eine Person kennt. */
function commonName(name) {
  return COMMON_NAMES[name]?.de ?? withoutPatronym(name);
}

/** Lässt den Vatersnamen in der Mitte eines dreiteiligen Namens weg. */
function withoutPatronym(name) {
  const parts = name.split(' ');
  if (parts.length === 3 && !/[.,]/.test(name) && PATRONYM.test(parts[1])) return `${parts[0]} ${parts[2]}`;
  return name;
}

/**
 * Nach 1960 Geborene, die trotzdem zur Geschichte gehören: Obama, Diana, Malala Yousafzai, Greta Thunberg und
 * Wolodymyr Selenskyj.
 */
const YOUNG_HISTORY = new Set(['Q76', 'Q9685', 'Q32732', 'Q56434717', 'Q3874799']);

/**
 * Weitere Namen, die keine sind: Einträge tschechischer Bibliotheken („válka v Kongu (1998-2003)“, klein
 * geschrieben mit Jahren in Klammern, oder „(1968 : Vietnam)“) und einzelne falsche („mansa“ bei Malala Yousafzai).
 * „Pariser Frieden (1783)“ bleibt.
 */
const NOT_ALIASES = /^\p{Ll}.*\(\d{3,4}|\(\d{3,4}[^)]* : [^)]*\)$|^(?:mansa|deutsche Schlacht)$/u;

/** Ab dieser Länge passt ein Name kaum auf eine Karte; das Skript listet solche zum Durchsehen. */
const LONG_NAME = 28;

/** Direkte Klassen, mit denen eine Siedlung als antike Stadt oder Ausgrabungsstätte gilt. */
const ANCIENT = ['Q839954', 'Q15661340', 'Q148837', 'Q93342462'];

/** Ob ein Eintrag zu seiner Art passt: keine Stadien und heutigen Städte als Bauwerk, keine Planeten als Erfindung. */
function fits(kind, row, start) {
  const flags = new Set((row.flags ?? '').split('|').filter(Boolean).map(qid));
  if (kind === 'invention') return flags.size === 0 && !NOT_INVENTIONS.has(qid(row.i));
  if (kind === 'nature' && flags.has('Q5916')) return Number(row.sl) >= SPACE_MIN || SPACE_KEEP.has(qid(row.i));
  if (kind === 'building') {
    // Über Unterklassen gilt fast jede Stadt irgendwie als Ausgrabungsstätte, darum zählen hier nur die
    // direkten Klassen: Antike Städte (Troja, Karthago, Alexandria) bleiben, heutige Städte nicht
    const classes = (row.classes ?? '').split('|').map(qid);
    const ancient = start < 1000 && ANCIENT.some((q) => classes.includes(q));
    if (flags.has('Q486972') && !ancient) return false;
    return !['Q483110', 'Q1076486', 'Q2338524', 'Q1248784', 'Q62447', 'Q6256', 'Q3624078', 'Q3024240'].some((q) =>
      flags.has(q),
    );
  }
  return true;
}

function toRef(kind, row, curated) {
  const id = qid(row.i);
  if (curated.has(id)) return null;
  const full = row.de ?? row.en;
  if (!full || /^Q\d+$/.test(full)) return null;
  const name = kind === 'person' ? commonName(full) : full;
  const start = yearOf(row.t);
  if (start === null || start < MIN_YEAR || start > MAX_YEAR || !fits(kind, row, start)) return null;
  // Personen ab 1961 sind (noch) keine Geschichte, sonst füllen Sportler und Stars die Gegenwart; außer denen,
  // die im Unterricht vorkommen
  if (kind === 'person' && start > 1960 && !YOUNG_HISTORY.has(id)) return null;
  // Ohne Todesjahr lebt eine Person noch, außer sie ist vor 1900 geboren: Dann fehlt nur die Angabe
  if (kind === 'person' && !row.end && start < 1900) return null;
  let end = kind === 'person' ? (yearOf(row.end) ?? MAX_YEAR) : (yearOf(row.end) ?? start);
  if (end < start) end = start;
  // Die Karte endet MAX_YEAR; wer danach starb, behält sein Todesjahr für die Anzeige
  const died = kind === 'person' ? yearOf(row.end) : null;
  end = Math.min(end, MAX_YEAR);
  const where = firstPlace(row, PLACES[kind]);
  if (!where) return null;
  const precision = Number(row.tp ?? 9);
  // Gröber als ein Jahrhundert sagt das Jahr zu wenig
  if (precision < 7) return null;
  // Englische Namen von Begriffen stehen bei Wikidata klein („penicillin“); als Titel groß, außer „iPhone“
  const enRaw = kind === 'person' ? (COMMON_NAMES[full]?.en ?? (row.en && withoutPatronym(row.en))) : row.en;
  const enName = enRaw && /^[a-z][A-Z]/.test(enRaw) ? enRaw : cap(enRaw ?? '');
  // Der volle Name bleibt in der Suche, gleich wie lang
  const others = (row.aka ?? '')
    .split('|')
    .filter((a) => a && a !== name && a !== full && a.length <= 40 && !NOT_ALIASES.test(a))
    .slice(0, 4);
  const aka = name !== full ? [full, ...others] : others;
  return {
    id,
    kind: kind === 'nature' ? 'event' : kind,
    name: enName && enName !== name ? { de: name, en: enName } : { de: name },
    ...(aka.length ? { aka } : {}),
    when: [start, end],
    ...(kind === 'person' && !row.end ? { alive: true } : {}),
    ...(died !== null && died > MAX_YEAR ? { died } : {}),
    ...(precision < 9 ? { approx: true } : {}),
    at: where.at,
    place: { de: where.name ?? '', ...(where.en ? { en: where.en } : {}) },
    text: { de: describe(row.desc) },
    wiki: { ...(row.wen ? { en: row.wen } : {}), ...(row.wde ? { de: row.wde } : {}) },
    sitelinks: Number(row.sl),
  };
}

/**
 * Englische Kurzbeschreibung und englische Ortsnamen für die übernommenen Einträge. Eine eigene, kleine
 * Abfrage über die Kennungen, damit die großen Abfragen nicht teurer werden; 150 Kennungen brauchen beim
 * Query Service etwa 20 Sekunden, unter seiner Grenze von 60. Je Ort kommt das Paar
 * „deutscher Name§englischer Name“, so passt der englische Name sicher zum deutschen. Zwischengespeichert
 * je Kennung: Neu gefragt wird nur, was fehlt.
 */
const EN_FILE = `${RAW}/en.json`;
const EN_BATCH = 150;
const PLACE_PATH = 'wdt:P19|wdt:P20|wdt:P27|wdt:P276|wdt:P1427|wdt:P17|wdt:P131|wdt:P495|wdt:P61/wdt:P19';

async function english(ids) {
  const cache =
    existsSync(EN_FILE) && !process.argv.includes('--refresh') ? JSON.parse(readFileSync(EN_FILE, 'utf8')) : {};
  const missing = ids.filter((id) => !(id in cache));
  for (let i = 0; i < missing.length; i += EN_BATCH) {
    const batch = missing.slice(i, i + EN_BATCH);
    const q = `${PREFIX}
SELECT ?i (SAMPLE(?ds0) AS ?desc) (GROUP_CONCAT(DISTINCT ?pair; separator="|") AS ?pairs) WHERE {
  VALUES ?i { ${batch.map((id) => `wd:${id}`).join(' ')} }
  OPTIONAL { ?i schema:description ?ds0 . FILTER(LANG(?ds0) = "en") }
  OPTIONAL { ?i ${PLACE_PATH} ?x .
    ?x rdfs:label ?xd . FILTER(LANG(?xd) = "de") ?x rdfs:label ?xe . FILTER(LANG(?xe) = "en")
    BIND(CONCAT(STR(?xd), "§", STR(?xe)) AS ?pair) }
} GROUP BY ?i`;
    for (const b of (await sparql('en', q, WDQS)).results.bindings) {
      const places = {};
      for (const p of (b.pairs?.value ?? '').split('|').filter(Boolean)) {
        const [de, en] = p.split('§');
        if (de && en && !(de in places)) places[de] = en;
      }
      cache[qid(b.i.value)] = { desc: b.desc?.value ?? '', places };
    }
    for (const id of batch) cache[id] ??= { desc: '', places: {} };
    mkdirSync(RAW, { recursive: true });
    writeFileSync(EN_FILE, JSON.stringify(cache));
    console.log(`en: ${Math.min(i + EN_BATCH, missing.length)} von ${missing.length} nachgefragt`);
  }
  return cache;
}

/**
 * Seit wann man eine Person aus einem Amt kennt (P39): das erste ihrer bekannten Ämter, unter denen, die mindestens
 * halb so viele Wikipedia-Sprachen haben wie ihr bekanntestes. So gehört Obama zu der Zeit ab 2009 und nicht ab
 * seinem 20. Geburtstag, Biden ab 2009 (Vizepräsident) statt ab 1973 (Senator), Willy Brandt ab 1957 (Regierender
 * Bürgermeister). Nur für ab OFFICE_FROM Geborene, wo das Zeitfenster der Karte wenige Jahre breit ist; Newton
 * als Münzmeister soll nicht erst ab 1696 zählen.
 */
const OFFICES_FILE = `${RAW}/offices.json`;
const OFFICE_FROM = 1850;
/** Ab so vielen Jahren vor dem ersten bekannten Amt kannte man jemanden: Obama ab 2004, Merkel ab 2000. */
const OFFICE_LEAD = 5;
/** Wer schon vor dem 20. Geburtstag bekannt war: Malala Yousafzai ab 2012, Greta Thunberg ab 2018. */
const KNOWN = { Q32732: 2012, Q56434717: 2018 };
/** Ämter mit weniger Sprachen sind Ehrenämter und Nebenposten. */
const OFFICE_MIN_SITELINKS = 20;
/**
 * Allgemeine Ämter und Titel, die nicht sagen, wann jemand bekannt wurde: Vorsitz, Professur, Geschäftsführung,
 * Abgeordnete im Europaparlament, Kirchenämter unterhalb des Papsts, Thronfolge, Adelstitel. Nach dem Lesen der 200
 * häufigsten Ämter.
 */
const NOT_OFFICES = new Set([
  'Q140686', // chairperson
  'Q27169', // Member of the European Parliament
  'Q45722', // cardinal
  'Q948657', // titular bishop
  'Q75178', // auxiliary bishop
  'Q1993358', // apostolic administrator
  'Q161944', // deacon
  'Q484876', // chief executive officer
  'Q121594', // professor
  'Q865664', // Lucasian Professor of Mathematics
  'Q212071', // rector
  'Q30461', // president
  'Q42178', // vice president
  'Q83307', // minister
  'Q373085', // chancellor
  'Q736559', // secretary of state
  'Q6501749', // general secretary
  'Q1553195', // party leader
  'Q620110', // leader of the opposition
  'Q2741536', // Leader of the Opposition
  'Q380782', // commander-in-chief
  'Q1162163', // director
  'Q1210069', // general manager
  'Q600751', // prosecutor
  'Q708492', // council member
  'Q47423', // United Nations General Assembly
  'Q11165895', // Geheimrat
  'Q2762318', // heir apparent
  'Q1370385', // heir presumptive
  'Q207293', // crown prince
  'Q2747456', // prince
  'Q180729', // Prince of Wales
  'Q337222', // Duke of York
  'Q1346992', // Duke of Lancaster
  'Q468325', // Eternal leaders of North Korea
]);

async function offices(ids) {
  const cache =
    existsSync(OFFICES_FILE) && !process.argv.includes('--refresh')
      ? JSON.parse(readFileSync(OFFICES_FILE, 'utf8'))
      : {};
  const missing = ids.filter((id) => !(id in cache));
  for (let i = 0; i < missing.length; i += EN_BATCH) {
    const batch = missing.slice(i, i + EN_BATCH);
    const q = `${PREFIX}
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
SELECT ?i ?pos ?sl ?start ?end WHERE {
  VALUES ?i { ${batch.map((id) => `wd:${id}`).join(' ')} }
  ?i p:P39 ?st . ?st ps:P39 ?pos . ?pos wikibase:sitelinks ?sl .
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?st pq:P582 ?end }
}`;
    for (const id of batch) cache[id] = [];
    for (const b of (await sparql('offices', q, WDQS)).results.bindings) {
      cache[qid(b.i.value)].push({
        pos: qid(b.pos.value),
        sl: Number(b.sl.value),
        ...(b.start ? { from: yearOf(b.start.value) } : {}),
        ...(b.end ? { to: yearOf(b.end.value) } : {}),
      });
    }
    mkdirSync(RAW, { recursive: true });
    writeFileSync(OFFICES_FILE, JSON.stringify(cache));
    console.log(`offices: ${Math.min(i + EN_BATCH, missing.length)} von ${missing.length} nachgefragt`);
  }
  return cache;
}

/** Das Jahr, in dem die Person ihr erstes bekanntes Amt antrat; noch zu Lebzeiten und bis zum Ende der Karte. */
function officeFrom(list, r) {
  const last = Math.min(MAX_YEAR, r.died ?? r.when[1]);
  const dated = list.filter(
    (o) =>
      o.from !== undefined &&
      o.from !== null &&
      o.from <= last &&
      o.sl >= OFFICE_MIN_SITELINKS &&
      !NOT_OFFICES.has(o.pos),
  );
  if (!dated.length) return undefined;
  const best = Math.max(...dated.map((o) => o.sl));
  return Math.min(...dated.filter((o) => o.sl >= best / 2).map((o) => o.from));
}

const curated = new Set(Object.values(JSON.parse(readFileSync('src/data/wikidata.json', 'utf8'))).map((e) => e.qid));
const out = [];
const seen = new Set();
for (const kind of ['event', 'nature', 'person', 'building', 'invention']) {
  const rows = await query(kind);
  let n = 0;
  for (const row of rows) {
    const r = toRef(kind, row, curated);
    if (!r || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
    n++;
  }
  console.log(`${kind}: ${n} von ${rows.length} übernommen`);
}
// Fehlt die englische Beschreibung, bleibt sie leer statt deutsch: Die Karte zeigt dann keinen Text.
// Ortsnamen ohne englische Fassung bleiben deutsch, meist ist es derselbe Name.
const en = await english(out.map((r) => r.id));
for (const r of out) {
  const e = en[r.id];
  r.text.en = describe(e?.desc);
  if (r.place.de && !r.place.en) r.place.en = e?.places[r.place.de] ?? r.place.de;
  if (FIXES[r.id]) {
    Object.assign(r, FIXES[r.id]);
    delete r.approx;
  }
  if (AKA[r.id]) r.aka = [...(r.aka ?? []), ...AKA[r.id]];
}
const people = out.filter((r) => r.kind === 'person' && r.when[0] >= OFFICE_FROM);
const held = await offices(people.map((r) => r.id));
for (const r of people) {
  const office = officeFrom(held[r.id] ?? [], r);
  // Ab ein paar Jahren vor dem Amt, frühestens als Erwachsene (wie ACTIVE_AGE in src/lib/sametime.ts)
  if (office !== undefined) r.known = Math.max(r.when[0] + 20, office - OFFICE_LEAD);
  if (KNOWN[r.id]) r.known = KNOWN[r.id];
}
out.sort((a, b) => b.sitelinks - a.sitelinks);
const long = out.filter(
  (r) => r.kind === 'person' && (r.name.de.length > LONG_NAME || (r.name.en ?? '').length > LONG_NAME),
);
if (long.length)
  console.log(`Lange Namen zum Durchsehen (${long.length}): ${long.map((r) => r.name.en ?? r.name.de).join('; ')}`);
writeFileSync(OUT, JSON.stringify(out));
console.log(`${out.length} Einträge → ${OUT} (${Math.round(JSON.stringify(out).length / 1024)} kB)`);
