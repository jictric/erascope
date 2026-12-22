// Holt für alle Zivilisationen und Bezugspunkte die Wikidata-ID, die Zahl der
// Wikipedia-Sprachausgaben (als Maß für Bekanntheit) und den deutschen Artikeltitel.
//
//   npm run wikidata        schreibt src/data/wikidata.json
//
// Quelle: Wikipedia und Wikidata. Wikidata-Daten stehen unter CC0.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const OUT = 'src/data/wikidata.json';
const HEADERS = { 'User-Agent': 'history-atlas-data/0.1 (Node.js)' };
// Projekte, die keine Wikipedia-Sprachausgabe sind, aber ebenfalls auf „wiki“ enden
const NOT_WIKIPEDIA = new Set([
  'commonswiki',
  'specieswiki',
  'metawiki',
  'mediawikiwiki',
  'wikidatawiki',
  'sourceswiki',
  'outreachwiki',
  'wikimaniawiki',
  'incubatorwiki',
  'wikifunctionswiki',
]);

const civs = JSON.parse(readFileSync('src/data/civilizations.json', 'utf8'));
const refs = JSON.parse(readFileSync('src/data/references.json', 'utf8'));
const items = [
  ...civs.map((c) => ({ key: `civ:${c.id}`, title: c.wiki.en })),
  ...refs.map((r) => ({ key: `ref:${r.id}`, title: r.wiki.en })),
];

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

async function api(base, params) {
  const url = `${base}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res.json();
    if (attempt >= 3) throw new Error(`HTTP ${res.status} für ${url}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

/** Englischer Titel → Wikidata-ID, über Weiterleitungen hinweg. */
async function resolveTitles(titles) {
  const out = new Map();
  for (const part of chunks([...new Set(titles)], 50)) {
    const j = await api('https://en.wikipedia.org/w/api.php', {
      action: 'query',
      prop: 'pageprops',
      ppprop: 'wikibase_item',
      redirects: '1',
      titles: part.join('|'),
    });
    const step = new Map();
    for (const n of j.query.normalized ?? []) step.set(n.from, n.to);
    for (const r of j.query.redirects ?? []) step.set(r.from, r.to);
    const qid = new Map((j.query.pages ?? []).map((p) => [p.title, p.pageprops?.wikibase_item]));
    for (const t of part) {
      let cur = t;
      for (let i = 0; i < 4 && step.has(cur); i++) cur = step.get(cur);
      if (qid.get(cur)) out.set(t, qid.get(cur));
    }
  }
  return out;
}

async function sitelinks(qids) {
  const out = new Map();
  for (const part of chunks([...new Set(qids)], 50)) {
    const j = await api('https://www.wikidata.org/w/api.php', {
      action: 'wbgetentities',
      props: 'sitelinks',
      ids: part.join('|'),
    });
    for (const [id, e] of Object.entries(j.entities ?? {})) {
      const keys = Object.keys(e.sitelinks ?? {}).filter((k) => /^[a-z_]+wiki$/.test(k) && !NOT_WIKIPEDIA.has(k));
      out.set(id, { sitelinks: keys.length, de: e.sitelinks?.dewiki?.title });
    }
  }
  return out;
}

const qids = await resolveTitles(items.map((i) => i.title));
const links = await sitelinks([...qids.values()]);

const result = {};
const missing = [];
for (const { key, title } of items) {
  const qid = qids.get(title);
  const l = qid && links.get(qid);
  if (!qid || !l) {
    missing.push(`${key} („${title}“)`);
    continue;
  }
  result[key] = { qid, sitelinks: l.sitelinks, ...(l.de ? { de: l.de } : {}) };
}

writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n');
console.log(`${Object.keys(result).length} von ${items.length} Einträgen → ${OUT}`);
if (missing.length) {
  console.log(`Nicht gefunden (${missing.length}):\n  ${missing.join('\n  ')}`);
  process.exitCode = 1;
}
