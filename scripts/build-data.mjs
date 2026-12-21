// Baut public/data/polities.json aus dem Cliopatria-Datensatz.
//
//   npm run data                      lädt Cliopatria (falls nötig) und baut die Karte
//   SIMPLIFY=8% npm run data          mehr Details (größere Datei)
//
// Quelle: Cliopatria, Seshat Global History Databank (CC BY 4.0)
// https://github.com/Seshat-Global-History-Databank/cliopatria

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import mapshaper from 'mapshaper';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const SOURCE_URL =
  process.env.CLIOPATRIA_URL ??
  'https://github.com/Seshat-Global-History-Databank/cliopatria/raw/main/cliopatria.geojson.zip';
const RAW_DIR = 'data/raw';
const ZIP = `${RAW_DIR}/cliopatria.geojson.zip`;
const GEOJSON = `${RAW_DIR}/cliopatria.geojson`;
const OUT = 'public/data/polities.json';
const SIMPLIFY = process.env.SIMPLIFY ?? '4%';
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

  console.log(`\nVereinfache (${SIMPLIFY}) und schreibe TopoJSON … (das dauert eine Weile)`);
  await mapshaper.runCommands(
    `-i "${GEOJSON}" -filter-fields ${FIELDS.join(',')} ` +
      `-simplify ${SIMPLIFY} keep-shapes -rename-layers polities ` +
      `-o "${OUT}" format=topojson quantization=${QUANTIZATION} force`,
  );
  const size = statSync(OUT).size;
  report(JSON.parse(readFileSync(OUT, 'utf8')));
  console.log(`\nFertig: ${OUT} (${mb(size)})`);
  if (size > 20 * 1024 * 1024) {
    console.log('Hinweis: Cloudflare Pages erlaubt höchstens 25 MiB pro Datei. Mit SIMPLIFY=2% wird sie kleiner.');
  }
  console.log('Starte die App mit: npm run dev');
}

main().catch((err) => {
  console.error(`\nFehler: ${err.message}`);
  process.exit(1);
});
