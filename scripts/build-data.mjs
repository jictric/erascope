// Baut public/data/polities.json aus dem Cliopatria-Datensatz und public/data/lakes.json aus
// Natural Earth. mapshaper schreibt TopoJSON nach data/raw/polities.topo.json, scripts/pack-polities.mjs packt es
// für den Browser.
//
//   npm run data                      lädt die Quellen (falls nötig) und baut die Karte
//   SIMPLIFY=1500 npm run data        mehr Details (größere Datei): Punkte im Abstand von 1,5 km bleiben
//
// Quellen: Cliopatria, Seshat Global History Databank (CC BY 4.0)
// https://github.com/Seshat-Global-History-Databank/cliopatria
// Seen: Natural Earth 1:50m (gemeinfrei), https://www.naturalearthdata.com

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import mapshaper from 'mapshaper';
import { pack } from './pack-polities.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const SOURCE_URL =
  process.env.CLIOPATRIA_URL ??
  'https://github.com/Seshat-Global-History-Databank/cliopatria/raw/main/cliopatria.geojson.zip';
const RAW_DIR = 'data/raw';
const ZIP = `${RAW_DIR}/cliopatria.geojson.zip`;
const GEOJSON = `${RAW_DIR}/cliopatria.geojson`;
const TOPO = `${RAW_DIR}/polities.topo.json`;
const OUT = 'public/data/polities.json';
const LAKES_URL =
  process.env.LAKES_URL ??
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_lakes.geojson';
const LAKES_RAW = `${RAW_DIR}/ne_50m_lakes.geojson`;
const LAKES_OUT = 'public/data/lakes.json';
// Vereinfachung nach Abstand in Metern; mit Prozentzeichen (etwa „4%“) nach Anteil der Punkte.
// Nach Abstand bleiben kleine, ohnehin grobe Inseln erhalten, wo ein Anteil sie zusammenschrumpfen ließe.
const SIMPLIFY = process.env.SIMPLIFY ?? '3000';
const SIMPLIFY_ARG = SIMPLIFY.endsWith('%') ? SIMPLIFY : `interval=${SIMPLIFY}`;
const QUANTIZATION = process.env.QUANTIZATION ?? '100000';
const FIELDS = ['Name', 'FromYear', 'ToYear', 'Type', 'Wikipedia', 'Wikidata', 'Area'];

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

async function download() {
  console.log(`Lade Cliopatria von\n  ${SOURCE_URL}`);
  const res = await fetch(SOURCE_URL, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Download fehlgeschlagen: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 40).toString('utf8').startsWith('version https://git-lfs')) {
    throw new Error(
      'GitHub hat nur einen Git-LFS-Zeiger geliefert. Lade die Datei von Hand herunter ' +
        '(GitHub oder https://zenodo.org/records/13363121) und lege sie als ' +
        `${ZIP} oder ${GEOJSON} ab.`,
    );
  }
  writeFileSync(ZIP, buf);
  console.log(`  gespeichert: ${ZIP} (${mb(buf.length)})`);
}

function unzip() {
  console.log(`Entpacke ${ZIP}`);
  const files = unzipSync(new Uint8Array(readFileSync(ZIP)));
  const entry = Object.keys(files).find((n) => n.toLowerCase().endsWith('.geojson'));
  if (!entry) throw new Error('Im ZIP liegt keine .geojson-Datei.');
  writeFileSync(GEOJSON, files[entry]);
  console.log(`  ${entry} → ${GEOJSON} (${mb(files[entry].length)})`);
}

/**
 * Seen als Wasser unter den Staaten: world-atlas zeichnet sie als Land, Cliopatria spart die großen
 * aus (Victoria, Baikal, die Großen Seen). Stauseen bleiben weg, sonst stünde der Nassersee schon
 * im alten Ägypten.
 */
async function buildLakes() {
  if (!existsSync(LAKES_RAW)) {
    console.log(`\nLade Seen (Natural Earth) von\n  ${LAKES_URL}`);
    const res = await fetch(LAKES_URL, { redirect: 'follow' });
    if (!res.ok) throw new Error(`Download der Seen fehlgeschlagen: HTTP ${res.status}`);
    writeFileSync(LAKES_RAW, Buffer.from(await res.arrayBuffer()));
  }
  await mapshaper.runCommands(
    `-i "${LAKES_RAW}" -filter "featurecla != 'Reservoir'" -filter-fields name ` +
      `-simplify ${SIMPLIFY_ARG} keep-shapes -rename-layers lakes ` +
      `-o "${LAKES_OUT}" format=topojson quantization=${QUANTIZATION} force`,
  );
  console.log(`Seen: ${LAKES_OUT} (${mb(statSync(LAKES_OUT).size)})`);
}

function report(topo) {
  const objects = Object.values(topo.objects ?? {});
  const geoms = objects.flatMap((o) => o.geometries ?? []);
  const types = {};
  const spans = new Map();
  let min = Infinity;
  let max = -Infinity;
  for (const g of geoms) {
    const p = g.properties ?? {};
    types[p.Type ?? '–'] = (types[p.Type ?? '–'] ?? 0) + 1;
    const from = Number(p.FromYear);
    const to = Number(p.ToYear);
    if (Number.isFinite(from)) min = Math.min(min, from);
    if (Number.isFinite(to)) max = Math.max(max, to);
    const s = spans.get(p.Name) ?? [Infinity, -Infinity];
    spans.set(p.Name, [Math.min(s[0], from), Math.max(s[1], to)]);
  }
  console.log(`\n${geoms.length} Einträge, ${spans.size} verschiedene Namen, Jahre ${min} bis ${max}`);
  console.log('Typen:', types);

  const lines = [...spans.entries()]
    .sort((a, b) => a[1][0] - b[1][0])
    .map(([name, [a, b]]) => `${String(a).padStart(6)} … ${String(b).padStart(5)}  ${name}`);
  writeFileSync('data/names.txt', lines.join('\n') + '\n');
  console.log('Alle Namen mit Zeitspanne: data/names.txt');

  const civs = JSON.parse(readFileSync('src/data/civilizations.json', 'utf8'));
  console.log('\nZuordnung der kuratierten Zivilisationen (src/data/civilizations.json):');
  for (const c of civs) {
    // Genau benannte Staaten (states) und Muster (match), wie in src/lib/data.ts
    const exact = (c.states ?? []).map((s) => (typeof s === 'string' ? s : s.name));
    const missing = exact.filter((n) => !spans.has(n));
    const inc = (c.match ?? []).map((m) => new RegExp(m, 'i'));
    const exc = (c.exclude ?? []).map((m) => new RegExp(m, 'i'));
    const hits = [...spans.entries()].filter(
      ([name, [a, b]]) =>
        (exact.includes(name) || (inc.some((r) => r.test(name)) && !exc.some((r) => r.test(name)))) &&
        a <= c.to &&
        b >= c.from,
    );
    const names = hits.map(([n]) => n);
    const shown = names.slice(0, 6).join(', ') + (names.length > 6 ? ', …' : '');
    const label = (c.name.de ?? c.name).padEnd(26);
    console.log(`  ${label} ${String(names.length).padStart(3)} Namen  ${shown || '(nur als Punkt)'}`);
    if (missing.length) console.log(`    nicht in Cliopatria: ${missing.join(', ')}`);
  }
}

async function main() {
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync('public/data', { recursive: true });
  if (!existsSync(GEOJSON)) {
    if (!existsSync(ZIP)) await download();
    unzip();
  }

  console.log(`\nVereinfache (${SIMPLIFY_ARG}) und schreibe TopoJSON … (das dauert eine Weile)`);
  // keep-shapes schützt nur das größte Teilstück eines Eintrags. Damit Inseln wie Korsika, die
  // Kanaren oder die Andamanen nicht verschwinden, wird jedes Teilstück kurz ein eigener Eintrag
  // und danach wieder mit den übrigen Teilen seines Eintrags vereint.
  await mapshaper.runCommands(
    `-i "${GEOJSON}" -filter-fields ${FIELDS.join(',')} ` +
      `-each "_part=this.id" -explode ` +
      `-simplify ${SIMPLIFY_ARG} keep-shapes ` +
      `-dissolve _part copy-fields=${FIELDS.join(',')} -filter-fields ${FIELDS.join(',')} ` +
      `-rename-layers polities -o "${TOPO}" format=topojson quantization=${QUANTIZATION} force`,
  );
  await buildLakes();
  const topo = JSON.parse(readFileSync(TOPO, 'utf8'));
  writeFileSync(OUT, JSON.stringify(pack(topo)));
  const size = statSync(OUT).size;
  report(topo);
  console.log(`\nFertig: ${OUT} (${mb(size)})`);
  if (size > 20 * 1024 * 1024) {
    console.log('Hinweis: Cloudflare Pages erlaubt höchstens 25 MiB pro Datei. Mit SIMPLIFY=6000 wird sie kleiner.');
  }
  console.log('Starte die App mit: npm run dev');
}

main().catch((err) => {
  console.error(`\nFehler: ${err.message}`);
  process.exit(1);
});
