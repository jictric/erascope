// Farbtöne vergeben: Staaten, die zur selben Zeit nebeneinander liegen, sollen verschiedene Töne
// haben. Jeder Staat behält seinen Ton über alle Jahre, damit beim Blättern nichts flackert.

/** Rechteck in Grad: [West, Süd, Ost, Nord]. */
export type Box = [number, number, number, number];

export interface ToneNode {
  key: string;
  /** Größte Fläche; große Staaten wählen zuerst. */
  size: number;
  spans: { from: number; to: number; box: Box }[];
}

/** Zeitraster für die Nachbarschaftssuche, in Jahren. */
const BUCKET = 100;
/** Rechtecke, die sich bis auf diesen Abstand (Grad) nähern, gelten als benachbart. */
const MARGIN = 0.5;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function union(a: Box, b: Box): Box {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

function touches(a: Box, b: Box): boolean {
  return a[0] <= b[2] + MARGIN && b[0] <= a[2] + MARGIN && a[1] <= b[3] + MARGIN && b[1] <= a[3] + MARGIN;
}

/** Gibt je Knoten einen Ton zwischen 0 und `count - 1` zurück. */
export function assignTones(nodes: ToneNode[], count: number): Map<string, number> {
  // Je Jahrhundert ein umschließendes Rechteck pro Knoten
  const buckets = new Map<number, Map<number, Box>>();
  nodes.forEach((node, i) => {
    for (const s of node.spans) {
      if (!Number.isFinite(s.box[0])) continue;
      for (let b = Math.floor(s.from / BUCKET); b <= Math.floor(s.to / BUCKET); b++) {
        let m = buckets.get(b);
        if (!m) buckets.set(b, (m = new Map()));
        const cur = m.get(i);
        m.set(i, cur ? union(cur, s.box) : s.box);
      }
    }
  });

  const neighbors = nodes.map(() => new Set<number>());
  for (const m of buckets.values()) {
    const list = [...m.entries()];
    for (let a = 0; a < list.length; a++)
      for (let b = a + 1; b < list.length; b++) {
        if (!touches(list[a][1], list[b][1])) continue;
        neighbors[list[a][0]].add(list[b][0]);
        neighbors[list[b][0]].add(list[a][0]);
      }
  }

  const tone = new Array<number>(nodes.length).fill(-1);
  const order = nodes.map((_, i) => i).sort((a, b) => nodes[b].size - nodes[a].size);
  for (const i of order) {
    const used = new Array<number>(count).fill(0);
    for (const j of neighbors[i]) if (tone[j] >= 0) used[tone[j]]++;
    // Vom Namen abhängiger Startton, damit sich die Töne gleichmäßig verteilen
    const start = hash(nodes[i].key) % count;
    let pick = -1;
    for (let k = 0; k < count && pick < 0; k++) if (used[(start + k) % count] === 0) pick = (start + k) % count;
    if (pick < 0) {
      // Alle Töne vergeben: den nehmen, den die wenigsten Nachbarn tragen
      pick = start;
      for (let c = 0; c < count; c++) if (used[c] < used[pick]) pick = c;
    }
    tone[i] = pick;
  }
  return new Map(nodes.map((n, i) => [n.key, tone[i]]));
}
