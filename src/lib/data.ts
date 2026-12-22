import { geoArea } from 'd3-geo';
import type { Feature, Geometry, Position } from 'geojson';
import landUrl from 'world-atlas/land-50m.json?url';
import { TONES } from '../theme';
import { assignTones, type ToneNode } from './tones';
import { addRefs, civs as civData, type CivData, type Ref } from './history';
import { LANG } from './lang';
import { displayName } from './names';
import { parseRelation, relationTitle, type Relation } from './relations';
import { isPacked, lazyPackedFeatures } from './packed';
import { anyToFeatures, lazyTopoFeatures, type LazyFeature, type Topology } from './topo';
import { overlap } from './year';

export interface Civ extends CivData {
  /** Farbton, beim Laden vergeben (Index in die Palette des Kartenstils). */
  tone: number;
}

/** Ein Eintrag aus Cliopatria: ein Gebiet in einer Zeitspanne. */
export interface PolityRow {
  id: number;
  name: string;
  from: number;
  to: number;
  relation: boolean;
  wikipedia?: string;
  wikidata?: string;
  /** Fläche in km². */
  area: number;
  civ?: string;
  /** Farbton, für alle Einträge eines Staats gleich, damit beim Blättern nichts flackert. */
  tone: number;
  /** Die Fläche; aus den Ladedaten wird sie erst beim ersten Zugriff ausgepackt. */
  feature: Feature;
}

/** Alle Einträge mit demselben Namen zusammengefasst. */
export interface Polity {
  name: string;
  /** Kurzer Name für Karte und Panel. */
  label: string;
  from: number;
  to: number;
  rows: PolityRow[];
  civ?: string;
  tone: number;
  wikipedia?: string;
  wikidata?: string;
  /** Bei Einträgen vom Typ RELATION: wer mit wem, aus dem Namen gelesen. */
  relation?: Relation;
}

export interface Atlas {
  rows: PolityRow[];
  polities: Map<string, Polity>;
  civs: Civ[];
  land: Feature[];
  /** Große Seen, die als Wasser unter den Staaten liegen (Natural Earth, ohne Stauseen). */
  lakes: Feature[];
  /** Jahre aller Momentaufnahmen, für die Aktivitätskurve am Zeitregler. */
  changeYears: number[];
  /** Bündnisse, Abhängigkeiten und Personalunionen zwischen zwei Staaten. */
  relations: Polity[];
  sample: boolean;
}

const EARTH_KM2 = 6371 * 6371;

/** d3 erwartet Außenringe im Uhrzeigersinn. Liegt eine Fläche „falsch herum“, wird sie gedreht. */
function fixWinding(feature: Feature): Feature {
  const g = feature.geometry;
  if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return feature;
  if (geoArea(feature) <= 2 * Math.PI) return feature;
  const rev = (r: Position[]) => r.slice().reverse();
  const geometry: Geometry =
    g.type === 'Polygon'
      ? { type: 'Polygon', coordinates: g.coordinates.map(rev) }
      : { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => p.map(rev)) };
  return { ...feature, geometry };
}

/** Antarktis weglassen: Dort gab es nie Staaten, und die Pole sind ohnehin abgeschnitten. */
function withoutAntarctica(land: Feature[]): Feature[] {
  return land.flatMap((f) => {
    const g = f.geometry;
    if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return [f];
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return polys
      .filter((p) => p[0].reduce((s, c) => s + c[1], 0) / p[0].length > -60)
      .map((coordinates): Feature => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } }));
  });
}

/** Rechteck in Längen- und Breitengraden, ohne Rücksicht auf die Datumsgrenze. */
function lonLatBox(feature: Feature): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const g = feature.geometry;
  if (g && (g.type === 'Polygon' || g.type === 'MultiPolygon')) {
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const p of polys)
      for (const ring of p)
        for (const [x, y] of ring) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
  }
  return [x0, y0, x1, y1];
}

/**
 * Ordnet Cliopatria-Einträge Zivilisationen zu: per genauem Namen (wahlweise mit Zeitfenster)
 * oder per Muster. Ein Eintrag gehört nur dazu, wenn er sich zeitlich mit der Zivilisation überschneidet.
 */
export function civMatcher(civs: CivData[]) {
  const byName = new Map<string, { civ: CivData; from: number; to: number }[]>();
  for (const c of civs)
    for (const s of c.states ?? []) {
      const e = typeof s === 'string' ? { name: s } : s;
      const list = byName.get(e.name) ?? [];
      list.push({ civ: c, from: e.from ?? -Infinity, to: e.to ?? Infinity });
      byName.set(e.name, list);
    }
  const patterns = civs
    .filter((c) => c.match?.length)
    .map((c) => ({
      civ: c,
      inc: (c.match ?? []).map((m) => new RegExp(m, 'i')),
      exc: (c.exclude ?? []).map((m) => new RegExp(m, 'i')),
    }));
  return (name: string, from: number, to: number): CivData | undefined => {
    const exact = byName
      .get(name)
      ?.find((e) => overlap([from, to], [Math.max(e.from, e.civ.from), Math.min(e.to, e.civ.to)]) !== null);
    if (exact) return exact.civ;
    return patterns.find(
      ({ civ, inc, exc }) =>
        inc.some((r) => r.test(name)) &&
        !exc.some((r) => r.test(name)) &&
        overlap([from, to], [civ.from, civ.to]) !== null,
    )?.civ;
  };
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/**
 * Die Einträge der Kartendaten: gepackt (npm run data), als TopoJSON oder als GeoJSON (die Beispieldaten). Die
 * ersten beiden werden erst bei Bedarf ausgepackt.
 */
export function polityFeatures(data: unknown): LazyFeature[] {
  if (isPacked(data)) return lazyPackedFeatures(data);
  if ((data as { type?: string })?.type === 'Topology') return lazyTopoFeatures(data as Topology);
  return anyToFeatures(data).flatMap((f) => {
    if (!f.geometry) return [];
    const geometry = f.geometry;
    return [
      { properties: (f.properties ?? {}) as Record<string, unknown>, box: lonLatBox(f), geometry: () => geometry },
    ];
  });
}

/**
 * `names`: Anzeigenamen in der Sprache der Oberfläche, je Cliopatria-Name (`npm run names`). Ein Sammelgebilde
 * in Klammern heißt wie sein Kern, wenn der einen hat: „(British Empire)“ wie „British Empire“.
 */
export function buildAtlas(
  polityData: unknown,
  landData: unknown,
  sample: boolean,
  lakesData?: unknown,
  names?: Record<string, string> | null,
): Atlas {
  const matchCiv = civMatcher(civData);
  const civMode = new Map(civData.map((c) => [c.id, c.map ?? 'states']));
  const rows: PolityRow[] = [];
  const boxes: [number, number, number, number][] = [];
  polityFeatures(polityData).forEach((raw, i) => {
    const p = raw.properties;
    const name = str(p.Name);
    const from = Number(p.FromYear);
    const to = Number(p.ToYear);
    if (!name || !Number.isFinite(from) || !Number.isFinite(to)) return;
    let feature: Feature | undefined;
    const row: PolityRow = {
      id: i,
      name,
      from,
      to,
      relation: String(p.Type ?? '').toUpperCase() === 'RELATION',
      wikipedia: str(p.Wikipedia),
      wikidata: str(p.Wikidata),
      area: Number(p.Area),
      civ: matchCiv(name, from, to)?.id,
      tone: 0,
      get feature() {
        return (feature ??= fixWinding({ type: 'Feature', properties: p, geometry: raw.geometry() }));
      },
    };
    if (!(Number.isFinite(row.area) && row.area > 0)) row.area = geoArea(row.feature) * EARTH_KM2;
    rows.push(row);
    boxes.push(raw.box);
  });

  // Farbtöne: ein Knoten je Staat, bei Zivilisationen mit gemeinsamer Kartenfarbe einer für alle.
  // Nachbarn in Raum und Zeit bekommen verschiedene Töne, die Farbe bleibt über alle Jahre gleich.
  const nodeOf = (r: PolityRow) => (r.civ && civMode.get(r.civ) === 'civ' ? `civ:${r.civ}` : r.name);
  const nodes = new Map<string, ToneNode>();
  rows.forEach((r, i) => {
    if (r.relation) return;
    const key = nodeOf(r);
    let n = nodes.get(key);
    if (!n) {
      n = { key, size: 0, spans: [] };
      nodes.set(key, n);
    }
    n.size = Math.max(n.size, r.area);
    n.spans.push({ from: r.from, to: r.to, box: boxes[i] });
  });
  const tones = assignTones([...nodes.values()], TONES);
  for (const r of rows) r.tone = tones.get(nodeOf(r)) ?? 0;

  // Zivilisationen ohne gemeinsame Kartenfarbe nehmen den Ton ihres größten Staats
  const biggest = new Map<string, PolityRow>();
  for (const r of rows) {
    if (!r.civ || r.relation) continue;
    const b = biggest.get(r.civ);
    if (!b || r.area > b.area) biggest.set(r.civ, r);
  }
  const civs: Civ[] = civData.map((c, i) => ({
    ...c,
    tone: tones.get(`civ:${c.id}`) ?? biggest.get(c.id)?.tone ?? i % TONES,
  }));

  const polities = new Map<string, Polity>();
  for (const r of rows) {
    const p = polities.get(r.name);
    if (!p) {
      polities.set(r.name, {
        name: r.name,
        label: r.name,
        from: r.from,
        to: r.to,
        rows: [r],
        civ: r.civ,
        tone: r.tone,
        wikipedia: r.wikipedia,
        wikidata: r.wikidata,
      });
    } else {
      p.from = Math.min(p.from, r.from);
      p.to = Math.max(p.to, r.to);
      p.rows.push(r);
      p.civ ??= r.civ;
      p.wikipedia ??= r.wikipedia;
      p.wikidata ??= r.wikidata;
    }
  }
  for (const p of polities.values())
    p.label = names?.[p.name] ?? names?.[p.name.replace(/^\((.*)\)$/, '$1')] ?? displayName(p.name, p.to);
  // Beziehungen heißen nach den beiden Staaten, in der Sprache der Oberfläche
  const relations: Polity[] = [];
  for (const p of polities.values()) {
    if (!p.rows.every((r) => r.relation)) continue;
    const rel = parseRelation(p.name, (n) => polities.has(n));
    if (!rel) continue;
    p.relation = rel;
    p.label = relationTitle(rel, (n) => polities.get(n)?.label ?? displayName(n, p.to));
    relations.push(p);
  }

  const changeYears = rows.filter((r) => !r.relation).flatMap((r) => [r.from, r.to]);

  return {
    rows,
    polities,
    civs,
    land: withoutAntarctica(anyToFeatures(landData).map(fixWinding)),
    lakes: lakesData ? anyToFeatures(lakesData).map(fixWinding) : [],
    changeYears,
    relations,
    sample,
  };
}

/** Eine Datei, die nicht kommt, bricht nach dieser Zeit ab; das größte Paket braucht bei 20 Mbit etwa 2 s. */
const FETCH_TIMEOUT = 45_000;

/** Lädt JSON; ein Netzfehler bekommt einen zweiten Versuch, eine fehlende Datei gibt null. */
export async function fetchJson(url: string, tries = 2): Promise<unknown | null> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT) });
  } catch (e) {
    if (tries > 1) return fetchJson(url, tries - 1);
    throw new LoadError('network', e);
  }
  if (!res.ok) return null;
  const type = res.headers.get('content-type') ?? '';
  // Der Vite-Dev-Server liefert für fehlende Dateien index.html aus
  if (type.includes('text/html')) return null;
  return res.json();
}

/** Warum der Atlas nicht kam: keine Verbindung oder fehlende Dateien auf dem Server. */
export class LoadError extends Error {
  constructor(
    readonly reason: 'network' | 'missing',
    cause?: unknown,
  ) {
    super(reason === 'network' ? 'network' : 'missing', { cause });
  }
}

export async function loadAtlas(): Promise<Atlas> {
  const base = import.meta.env.BASE_URL;
  const [real, land, lakes, imported, names] = await Promise.all([
    fetchJson(`${base}data/polities.json`),
    fetchJson(landUrl),
    // Ohne Seen geht es auch: Dann liegen dort graue Flecken
    fetchJson(`${base}data/lakes.json`).catch(() => null),
    // Ohne Import gibt es nur die eigenen Bezugspunkte
    fetchJson(`${base}data/references-wikidata.json`).catch(() => null),
    // Deutsche Namen der Staaten; ohne sie bleiben die englischen aus Cliopatria
    LANG === 'de' ? fetchJson(`${base}data/polity-names-de.json`).catch(() => null) : null,
  ]);
  const labels = names && typeof names === 'object' ? (names as Record<string, string>) : null;
  if (Array.isArray(imported)) addRefs(imported as Ref[]);
  if (!land) throw new LoadError('missing');
  if (real) return buildAtlas(real, land, false, lakes, labels);
  // Beispieldaten nur beim Entwickeln, bevor `npm run data` gelaufen ist; die fertige Seite meldet den Fehler
  const sample = import.meta.env.DEV ? await fetchJson(`${base}data/sample-polities.json`) : null;
  if (!sample) throw new LoadError('missing');
  return buildAtlas(sample, land, true, lakes, labels);
}

/** Einträge, die im gegebenen Jahr gelten; große Flächen zuerst. */
export function activeRows(rows: PolityRow[], year: number): PolityRow[] {
  return rows.filter((r) => r.from <= year && year <= r.to).sort((a, b) => b.area - a.area);
}
