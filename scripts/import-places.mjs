// Holt bekannte Orte aus Wikidata, damit „Wer herrschte hier?“ einen Namen nennt („Jerusalem“) statt nur das
// Land von heute („Ort in Israel“). Bekannt heißt: viele Wikipedia-Sprachausgaben (Sitelinks).
//
//   npm run places              schreibt public/data/places.json; fragt nur ab, was in data/raw/ fehlt
//   npm run places -- --refresh  fragt neu ab
//
// Quelle: Wikidata, CC0, abgefragt über QLever (Universität Freiburg); die Einwohnerzahlen der gefundenen Orte
// kommen in kleinen Abfragen vom Wikidata Query Service. Ausgabe: { towns, ruins, sites }: bewohnte Orte,
// Orte ohne Einwohner oder aufgelöste (Troja, Babylon, die Akropolis, Ost-Berlin) und Ausgrabungsstätten, die
// keine Siedlung sind (Kolosseum, Stonehenge), je Ort
// [Länge, Breite, Radius in km, Sitelinks, deutscher Name, englischer Name, falls er anders lautet].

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
const RAW = 'data/raw/wikidata-places';
const OUT = 'public/data/places.json';

/** Siedlungen ab so vielen Sprachen: Städte und bekannte Orte, kaum Dörfer. */
const MIN_SETTLEMENT = 60;
/** Ausgrabungsstätten und antike Städte schon ab weniger: Troja, Ur, Mohenjo-Daro. */
const MIN_ANCIENT = 40;

const PREFIX = `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
`;

const select = (root, min) => `
SELECT ?i (MAX(?sl0) AS ?sl) (SAMPLE(?c0) AS ?c) (SAMPLE(?de0) AS ?de) (SAMPLE(?en0) AS ?en) WHERE {
  ?i wdt:P31/wdt:P279* wd:${root} .
  ?i wikibase:sitelinks ?sl0 . FILTER(?sl0 >= ${min})
  ?i wdt:P625 ?c0 .
  OPTIONAL { ?i rdfs:label ?de0 . FILTER(LANG(?de0) = "de") }
  OPTIONAL { ?i rdfs:label ?en0 . FILTER(LANG(?en0) = "en") }
} GROUP BY ?i`;

const QUERIES = {
  // Menschliche Siedlung
  settlement: select('Q486972', MIN_SETTLEMENT),
  // Ausgrabungsstätte
  ancient: select('Q839954', MIN_ANCIENT),
};

/** Wie in import-refs.mjs: Ist QLevers Zeitbudget aufgebraucht, nennt die Antwort, wann es wieder geht. */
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
 * Je Kennung: Einwohner, ob der Ort aufgelöst wurde (Ost-Berlin, Konstantinopel, Troja) und ob er eigentlich ein
 * historischer Staat ist (Karthagisches Reich), in Paketen vom Wikidata Query Service; gemerkt in data/raw/.
 */
async function townFacts(ids) {
  const file = `${RAW}/towns.json`;
  const known = existsSync(file) && !process.argv.includes('--refresh') ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const missing = ids.filter((id) => !(id in known));
  for (let i = 0; i < missing.length; i += POP_BATCH) {
    const batch = missing.slice(i, i + POP_BATCH);
    const q = `${PREFIX}SELECT ?i (MAX(?p) AS ?pop) (SAMPLE(?e) AS ?ended) (SAMPLE(?s) AS ?state) WHERE {
  VALUES ?i { ${batch.map((id) => `wd:${id}`).join(' ')} }
  OPTIONAL { ?i wdt:P1082 ?p }
  OPTIONAL { ?i wdt:P576 ?e }
  OPTIONAL { ?i wdt:P31 ?s . VALUES ?s { ${Object.keys(STATES)
    .map((q) => `wd:${q}`)
    .join(' ')} } }
} GROUP BY ?i`;
    for (const b of (await sparql('towns', q, WDQS)).results.bindings)
      known[b.i.value.split('/').pop()] = {
        pop: b.pop ? Math.round(Number(b.pop.value)) : 0,
        ended: !!b.ended,
        state: !!b.state,
      };
    console.log(`towns: ${Math.min(i + POP_BATCH, missing.length)} von ${missing.length}`);
  }
  mkdirSync(RAW, { recursive: true });
  writeFileSync(file, JSON.stringify(known));
  return known;
}
/** Staaten, die Wikidata auch als Stadtstaat und damit als Siedlung führt. */
const STATES = { Q3024240: 'historischer Staat', Q48349: 'Reich' };
const POP_BATCH = 300;

/** Wie weit ein bewohnter Ort reicht, aus seiner Einwohnerzahl: Rom (2,8 Mio.) 12 km, Potsdam 4 km. */
const radius = (pop) => Math.round((1 + Math.sqrt(pop) / 150) * 10) / 10;
/** So weit reicht ein Ort ohne Einwohner: die Ruinen von Babylon, ein Burgberg. */
const RUIN_KM = 2.5;

const POINT = /^Point\(([-\d.eE]+) ([-\d.eE]+)\)$/i;
const round = (v) => Math.round(v * 1000) / 1000;

const found = { settlement: new Map(), ancient: new Map() };
for (const kind of Object.keys(QUERIES)) {
  const byId = found[kind];
  for (const row of await query(kind)) {
    const m = POINT.exec(row.c ?? '');
    const de = row.de ?? row.en;
    // Ohne Namen, mit Koordinaten außerhalb der Erde (Mond, Mars) oder als Kennung („Q123“) ist ein Ort nichts wert
    if (!m || !de || /^Q\d+$/.test(de)) continue;
    const [lon, lat] = [Number(m[1]), Number(m[2])];
    if (Math.abs(lon) > 180 || Math.abs(lat) > 90) continue;
    const id = row.i.split('/').pop();
    const sl = Number(row.sl);
    const old = byId.get(id);
    if (old && old[3] >= sl) continue;
    byId.set(id, [round(lon), round(lat), 0, sl, de, ...(row.en && row.en !== de ? [row.en] : [])]);
  }
}

// Eine antike Stadt ist beides: Sie zählt als Siedlung
for (const id of found.settlement.keys()) found.ancient.delete(id);
const facts = await townFacts([...found.settlement.keys()]);
const towns = [];
const ruins = [];
for (const [id, row] of found.settlement) {
  const f = facts[id] ?? { pop: 0, ended: false, state: false };
  if (f.state) continue;
  // Ein aufgelöster Ort zählt nur dort, wo er stand, und hinter den bewohnten: In Ost-Berlin heißt es Berlin
  if (f.pop && !f.ended) towns.push([...row.slice(0, 2), radius(f.pop), ...row.slice(3)]);
  else ruins.push([...row.slice(0, 2), RUIN_KM, ...row.slice(3)]);
}
const sorted = (list) => list.sort((a, b) => b[3] - a[3]);
const lines = (list) => list.map((p) => JSON.stringify(p)).join(',\n');
const sites = sorted([...found.ancient.values()]);
writeFileSync(
  OUT,
  `{\n"towns": [\n${lines(sorted(towns))}\n],\n"ruins": [\n${lines(sorted(ruins))}\n],\n"sites": [\n${lines(sites)}\n]\n}\n`,
);
console.log(`${OUT}: ${towns.length} bewohnte Orte, ${ruins.length} ohne Einwohner, ${sites.length} Stätten`);
