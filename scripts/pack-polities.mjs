// Packt die TopoJSON-Karte aus mapshaper in ein Format, das der Browser schnell lädt (src/lib/packed.ts liest es).
//
//   node scripts/pack-polities.mjs data/raw/polities.topo.json public/data/polities.json
//
// Was es spart, bei gleicher Geometrie: Cliopatria hat 13.246 Momentaufnahmen, deren Ringe sich von Aufnahme zu
// Aufnahme meist wiederholen. Jeder Ring steht hier nur einmal, die Aufnahmen verweisen darauf. Bögen und
// Bogenverweise stehen als Differenzen in flachen Listen, Namen samt Wikipedia und Wikidata in einer Tabelle.
// Aus 16 MB (3,6 MB gzip) werden etwa 8 MB (1,4 MB gzip), und JSON.parse baut statt zwei Millionen kleiner
// Listen eine Handvoll großer.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const FORMAT = 'erascope-polities';
export const VERSION = 1;

const area = (a) => {
  const n = Number(a);
  return n >= 100 ? Math.round(n) : Math.round(n * 100) / 100;
};

/** Der häufigste Wert einer Liste, bei Gleichstand der erste. */
function mostCommon(values) {
  const count = new Map();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  let best = values[0];
  for (const [v, n] of count) if (n > count.get(best)) best = v;
  return best;
}

export function pack(topo) {
  const geoms = Object.values(topo.objects)[0].geometries.filter(
    (g) => g.type === 'Polygon' || g.type === 'MultiPolygon',
  );

  const arcs = { n: [], x: [], y: [] };
  for (const a of topo.arcs) {
    arcs.n.push(a.length);
    for (const [x, y] of a) {
      arcs.x.push(x);
      arcs.y.push(y);
    }
  }

  // Jeder Ring einmal; innerhalb eines Rings die Verweise als Differenz zum vorigen
  const rings = { n: [], refs: [] };
  const ringId = new Map();
  const idOf = (ring) => {
    const key = ring.join(',');
    let id = ringId.get(key);
    if (id === undefined) {
      id = rings.n.length;
      ringId.set(key, id);
      rings.n.push(ring.length);
      ring.forEach((ref, i) => rings.refs.push(i ? ref - ring[i - 1] : ref));
    }
    return id;
  };

  // Namen mit dem häufigsten Wikipedia-Artikel und Wikidata-Eintrag; Abweichungen stehen an der Zeile
  const byName = new Map();
  for (const g of geoms) {
    const p = g.properties ?? {};
    const list = byName.get(p.Name) ?? [];
    list.push(p);
    byName.set(p.Name, list);
  }
  const names = [];
  const nameIdx = new Map();
  for (const [name, list] of byName) {
    nameIdx.set(name, names.length);
    names.push([name, mostCommon(list.map((p) => p.Wikipedia ?? '')), mostCommon(list.map((p) => p.Wikidata ?? ''))]);
  }

  // Je Zeile: Anzahl Polygone, je Polygon Anzahl Ringe und die Ring-Nummern als Differenz zur vorigen
  const rows = [];
  const shapes = [];
  let prev = 0;
  for (const g of geoms) {
    const p = g.properties ?? {};
    const i = nameIdx.get(p.Name);
    const row = [i, Number(p.FromYear), Number(p.ToYear), p.Type === 'RELATION' ? 1 : 0, area(p.Area)];
    const wp = p.Wikipedia ?? '';
    const wd = p.Wikidata ?? '';
    if (wp !== names[i][1] || wd !== names[i][2]) row.push(wp, wd);
    rows.push(row);
    const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
    shapes.push(polys.length);
    for (const poly of polys) {
      shapes.push(poly.length);
      for (const ring of poly) {
        const id = idOf(ring);
        shapes.push(id - prev);
        prev = id;
      }
    }
  }

  return { format: FORMAT, version: VERSION, transform: topo.transform, arcs, rings, names, rows, shapes };
}

/** Die Eigenschaften jeder Zeile, wie sie in der TopoJSON-Datei standen (für Skripte, die nur Namen brauchen). */
export function packedProperties(packed) {
  return packed.rows.map(([i, from, to, flags, a, wp, wd]) => {
    const [name, nameWp, nameWd] = packed.names[i];
    return {
      Name: name,
      FromYear: from,
      ToYear: to,
      Type: flags & 1 ? 'RELATION' : 'POLITY',
      Wikipedia: (wp ?? nameWp) || undefined,
      Wikidata: (wd ?? nameWd) || undefined,
      Area: a,
    };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error('node scripts/pack-polities.mjs <topojson> <ausgabe>');
    process.exit(1);
  }
  const topo = JSON.parse(readFileSync(input, 'utf8'));
  if (topo.type !== 'Topology') {
    console.error(`${input} ist kein TopoJSON`);
    process.exit(1);
  }
  const json = JSON.stringify(pack(topo));
  writeFileSync(output, json);
  console.log(`${output}: ${(json.length / 1024 / 1024).toFixed(1)} MB`);
}
