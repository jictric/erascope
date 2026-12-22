// Holt deutsche Namen für die Staaten aus Cliopatria, damit in der deutschen Oberfläche nicht „Ägypten“ neben
// „Sumerian City-States“ steht.
//
//   npm run names        schreibt public/data/polity-names-de.json
//
// Jeder Cliopatria-Eintrag nennt eine Wikidata-ID. Sie zeigt aber nicht immer auf den Staat selbst, sondern
// manchmal auf eine Epoche oder ein Ereignis („British Africa“ auf den Wettlauf um Afrika, „Lower Egypt“ auf
// das Alte Reich). Darum gilt der deutsche Name nur, wenn der englische Name der ID zum Cliopatria-Namen oder
// zu seinem kurzen Anzeigenamen passt. Für große Staaten, bei denen das nicht klappt, steht der Name unten von
// Hand. Sammelgebilde in Klammern behalten ihren Namen.
//
// Quelle: Wikidata (CC0). Die Antworten liegen je ID in data/raw/polity-labels.json; mit --refresh neu.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { displayName, isCollective } from '../src/lib/names.ts';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const OUT = 'public/data/polity-names-de.json';
const RAW = 'data/raw/polity-labels.json';
const HEADERS = { 'User-Agent': 'history-atlas-data/0.1 (Node.js)' };

/** Heutige Staaten wie im Englischen ohne formelle Vorsilbe („Volksrepublik China“ → „China“). */
const MODERN_FROM = 1945;
const FORMAL_PREFIX =
  /^(?:Volksrepublik|Sozialistische Republik|Demokratische Volksrepublik|Bundesrepublik|Republik|Königreich|Fürstentum|Sultanat|Staat)\s+/;
/** Diese behalten den vollen Namen, wie im Englischen. */
const KEEP_FULL = new Set(['Republic of China']);

/** Von Hand: Die ID passt nicht zum Namen, oder der kurze Name braucht eine eigene Form. */
const BY_HAND = {
  'Union of Soviet Socialist Republics': 'Sowjetunion',
  'British Colonial Empire': 'Britisches Weltreich',
  'Brazilian Republic': 'Brasilien',
  'Unitary State of Brazil': 'Brasilien',
  'Federated Republic of Brazil': 'Brasilien',
  'Eastern Roman Empire': 'Oströmisches Reich',
  'Northern Song': 'Nördliche Song-Dynastie',
  'Southern Song': 'Südliche Song-Dynastie',
  'Western Jin': 'Westliche Jin-Dynastie',
  'Yuan Dynasty': 'Yuan-Dynastie',
  'Northern Yuan': 'Nördliche Yuan-Dynastie',
  'Republics of the Soviet Union': 'Unionsrepubliken',
  'Nazi Germany': 'Deutsches Reich',
  'Great Seljuk Empire': 'Reich der Großseldschuken',
  'Ayyubid Sultanate': 'Ayyubiden',
  'Hunnic Empire': 'Hunnenreich',
  Scythia: 'Skythen',
  'French Fifth Republic': 'Frankreich',
  'Democratic Republic of the Congo': 'DR Kongo',
  'Republic of the Congo': 'Kongo',
  'Turkish Republic of Northern Cyprus': 'Nordzypern',
  'Socialist Federal Republic of Yugoslavia': 'Jugoslawien',
  'Sultanate of Brunei': 'Brunei',
  // Die größten ohne passende ID
  'Russian State': 'Russischer Staat',
  'British Africa': 'Britisch-Afrika',
  'French Africa': 'Französisch-Afrika',
  'German Africa': 'Deutsch-Afrika',
  'Italian Africa': 'Italienisch-Afrika',
  'Rashidun Caliphate': 'Raschidun-Kalifat',
  'Göktürk Khaganate': 'Göktürken-Khaganat',
  'Western Göktürks': 'Westliche Göktürken',
  'Eastern Göktürks': 'Östliche Göktürken',
  'Macedonian Empire': 'Makedonien',
  'British East India Company': 'Britische Ostindien-Kompanie',
  'Khwarezmid Empire': 'Reich der Choresm-Schahs',
  'Afsharid Iran': 'Afschariden',
  'Samanid Empire': 'Samaniden',
  'Kimek-Kipchak confederation': 'Kimek-Kiptschak-Konföderation',
  'Federated Republic of Mexico': 'Mexiko',
  'Centralist Republic of Mexico': 'Mexiko',
  'Second Federal Republic of Mexico': 'Mexiko',
  'Communist Party of China': 'Kommunistische Partei Chinas',
  'Muhammad Ali Dynasty': 'Muhammad-Ali-Dynastie',
  'Kara-Khitans': 'Kara Kitai',
  'Later Jin Dynasty': 'Spätere Jin-Dynastie',
  'Free French': 'Freies Frankreich',
  'Mahdist State': 'Mahdi-Staat',
  'Emirate of Diriyah': 'Emirat Diriyya',
  'Portuguese Republic': 'Portugiesische Republik',
  'Great Jin': 'Jin-Dynastie',
  'Hotaki Dynasty': 'Hotaki-Dynastie',
  'Kingdom of Hejaz and Nejd': 'Königreich Hedschas und Nadschd',
  'Libyan Arab Republic': 'Libysche Arabische Republik',
  'Zand Dynasty': 'Zand-Dynastie',
  'Argentine Confederation': 'Argentinische Konföderation',
  'Assyrian Egypt': 'Assyrisches Ägypten',
  'New Granada': 'Neugranada',
  'Kingdom of the Franks': 'Frankenreich',
  'West Franks': 'Westfrankenreich',
  'East Franks': 'Ostfrankenreich',
  'Kara-Khanids': 'Karachaniden',
  'Eastern Kushans': 'Östliche Kuschana',
  'British Gold Coast': 'Britische Goldküste',
  "Harsha's Empire": 'Harsha-Reich',
  'House of Jagiellon': 'Jagiellonen',
};

const norm = (s) =>
  (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/^the /, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Je Name die häufigste ID und das letzte Jahr
const topo = JSON.parse(readFileSync('public/data/polities.json', 'utf8'));
const byName = new Map();
for (const g of Object.values(topo.objects)[0].geometries) {
  const p = g.properties ?? {};
  if (!p.Name) continue;
  const e = byName.get(p.Name) ?? { qids: new Map(), to: -Infinity };
  if (p.Wikidata) e.qids.set(p.Wikidata, (e.qids.get(p.Wikidata) ?? 0) + 1);
  e.to = Math.max(e.to, Number(p.ToYear));
  byName.set(p.Name, e);
}
const qidOf = (e) => [...e.qids].sort((a, b) => b[1] - a[1])[0]?.[0];

const cache = existsSync(RAW) && !process.argv.includes('--refresh') ? JSON.parse(readFileSync(RAW, 'utf8')) : {};
const missing = [...new Set([...byName.values()].map(qidOf).filter((q) => q && !(q in cache)))];
for (let i = 0; i < missing.length; i += 50) {
  const ids = missing.slice(i, i + 50);
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
    action: 'wbgetentities',
    ids: ids.join('|'),
    props: 'labels|sitelinks',
    languages: 'de|en',
    sitefilter: 'enwiki',
    format: 'json',
    formatversion: '2',
  })}`;
  // Wikidata drosselt schnelle Folgen von Anfragen und antwortet dann mit Text statt JSON
  let j;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    const text = await res.text();
    if (res.ok && text.startsWith('{')) {
      j = JSON.parse(text);
      break;
    }
    if (attempt >= 6) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    await new Promise((r) => setTimeout(r, attempt * 10_000));
  }
  for (const id of ids) {
    const e = j.entities?.[id];
    cache[id] = { de: e?.labels?.de?.value, en: e?.labels?.en?.value, enwiki: e?.sitelinks?.enwiki?.title };
  }
  mkdirSync('data/raw', { recursive: true });
  writeFileSync(RAW, JSON.stringify(cache));
  console.log(`${Math.min(i + 50, missing.length)} von ${missing.length} IDs gefragt`);
  await new Promise((r) => setTimeout(r, 1500));
}

const out = {};
let fits = 0;
let skipped = 0;
for (const [name, e] of byName) {
  if (isCollective(name)) continue;
  const short = displayName(name, e.to);
  let de = BY_HAND[name];
  if (!de) {
    const item = cache[qidOf(e)];
    if (!item?.de) continue;
    const match = [name, short].some((n) => norm(n) && (norm(n) === norm(item.en) || norm(n) === norm(item.enwiki)));
    if (!match) {
      skipped++;
      continue;
    }
    fits++;
    // „Republik Litauen (1918–1940)“: Die Klammer unterscheidet nur Wikidata-Einträge
    de = item.de.replace(/\s*\([^)]*\)$/, '');
    de = de[0].toUpperCase() + de.slice(1);
    if (e.to >= MODERN_FROM && !KEEP_FULL.has(name)) de = de.replace(FORMAL_PREFIX, '');
  }
  if (de !== short) out[name] = de;
}
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(OUT, `${JSON.stringify(sorted, null, 1)}\n`);
console.log(
  `${byName.size} Namen: ${fits} passen, ${Object.keys(BY_HAND).length} von Hand, ${skipped} passen nicht ` +
    `→ ${Object.keys(out).length} deutsche Namen in ${OUT}`,
);
