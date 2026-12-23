import { interpolateZoom, type ZoomView } from 'd3-interpolate';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { Feature } from 'geojson';
import type { PolityRow } from '../lib/data';
import { LANG, tx } from '../lib/lang';
import { CIRCA, formatArea, formatYear } from '../lib/year';
import { strongFor } from '../theme';
import { KindIcon, type IconKind } from '../ui/KindIcon';
import { placeCards, type CardInput } from './cards';
import { createScene, drawBase, drawOverlay, isDot, rowGeo, type Dot, type Rect, type Scene } from './draw';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Bitte an die Kamera. `seq` zählt hoch, damit dieselbe Bitte zweimal hintereinander wirkt. */
export interface CameraRequest {
  seq: number;
  /** world: die Staaten des Jahres einpassen. selection: zur Auswahl fliegen. point: auf einen Ort blicken. */
  target: 'world' | 'selection' | 'point';
  /** Bei selection: einpassen (aus Listen) statt nur sichtbar machen (Klick auf der Karte). */
  fit?: boolean;
  /** Bei point: der Ort. */
  at?: [number, number];
}

/** Zoomstufe für den Blick auf einen Ort: die Gegend, nicht nur der Punkt. */
const POINT_ZOOM: [number, number] = [2.2, 4];

/** Eine Karte „zur selben Zeit“ an ihrem Ort. */
export interface MapMoment {
  key: string;
  at: [number, number];
  kind: IconKind;
  title: string;
  sub: string;
  /** Ausgewählt: steht immer zuerst und hebt sich ab. */
  selected: boolean;
}

interface Props {
  land: Feature[];
  lakes: Feature[];
  rows: PolityRow[];
  year: number;
  selectedName?: string;
  selectedCiv?: string;
  /** Beim Folgen: Diese Zivilisation bleibt kräftig, alles andere tritt zurück. */
  focusCiv?: string;
  labelFor: (row: PolityRow) => string;
  spanFor: (name: string) => string;
  onPick: (name: string | null) => void;
  /** Rechtsklick oder langes Drücken: wer an diesem Ort herrschte. */
  onPlace?: (at: [number, number]) => void;
  ariaLabel: string;
  /** Freie Fläche zwischen den Bedienelementen, ohne Panel. */
  insets: Insets;
  /** Zusätzlicher Rand rechts, solange das Panel offen ist. */
  panelInset: number;
  /** Bereiche unter Bedienelementen, in denen keine Beschriftung stehen soll. */
  obstacles: Rect[];
  camera: CameraRequest;
  /** Ist rechts das Panel offen? Dann bleibt dort Platz frei. */
  panelOpen: boolean;
  /** Karten „zur selben Zeit“, die wichtigsten zuerst. */
  moments: MapMoment[];
  onPickMoment: (key: string) => void;
  /** Jemand zieht, zoomt oder klickt auf der Karte. */
  onInteract?: () => void;
  /** Beim Abspielen läuft das Jahr Bild für Bild: dann ohne Überblenden, sonst überlagern sie sich. */
  playing?: boolean;
  /** Kartenstil; ein Wechsel zeichnet neu. */
  styleId?: string;
}

interface Hover {
  row: PolityRow;
  dot: boolean;
  x: number;
  y: number;
}

const FADE_MS = 220;
/** So lange ruht ein Finger auf der Karte, bis ein Ort gewählt ist; wer weiter als SLOP zieht, verschiebt. */
const LONG_PRESS_MS = 550;
const LONG_PRESS_SLOP = 8;
const MAX_ZOOM = 32;
/** So viele Karten „zur selben Zeit“ stehen höchstens auf der Karte. */
const MAX_CARDS = 12;
/** Leistungsmarke beim ersten Bild der Karte. */
const FIRST_MAP = 'erascope:first-map';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Der Grundteil der Karte als Bild, und wofür er gezeichnet wurde. */
interface BaseImage {
  canvas: HTMLCanvasElement;
  view: ZoomTransform | null;
  rows: PolityRow[] | null;
  dimmed: unknown;
  styleId: string | undefined;
  scene: Scene | null;
  dpr: number;
}

/** Liegt der Ausschnitt `next` ganz im Ausschnitt `prev`? Dann deckt das alte Bild, vergrößert, alles ab. */
function covers(prev: ZoomTransform, next: ZoomTransform, w: number, h: number): boolean {
  const e = 0.5 / next.k;
  return (
    -next.x / next.k >= -prev.x / prev.k - e &&
    -next.y / next.k >= -prev.y / prev.k - e &&
    (w - next.x) / next.k <= (w - prev.x) / prev.k + e &&
    (h - next.y) / next.k <= (h - prev.y) / prev.k + e
  );
}

/** Zoom, der ein Rechteck (Kartenpixel) in einen Bildschirmbereich einpasst. */
function fitTransform(box: Rect, free: Rect, kMin: number, kMax: number): ZoomTransform {
  const bw = Math.max(1, box[2] - box[0]);
  const bh = Math.max(1, box[3] - box[1]);
  const k = Math.min(kMax, Math.max(kMin, Math.min((free[2] - free[0]) / bw, (free[3] - free[1]) / bh)));
  return centerTransform(box, free, k);
}

function centerTransform(box: Rect, free: Rect, k: number): ZoomTransform {
  const cx = (box[0] + box[2]) / 2;
  const cy = (box[1] + box[3]) / 2;
  return zoomIdentity.translate((free[0] + free[2]) / 2 - cx * k, (free[1] + free[3]) / 2 - cy * k).scale(k);
}

function pad(box: Rect, f: number): Rect {
  const dx = (box[2] - box[0]) * f;
  const dy = (box[3] - box[1]) * f;
  return [box[0] - dx, box[1] - dy, box[2] + dx, box[3] + dy];
}

function unionBox(boxes: Rect[]): Rect | null {
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.max(a[3], b[3]),
  ]);
}

export function AtlasMap({
  land,
  lakes,
  rows,
  year,
  selectedName,
  selectedCiv,
  focusCiv,
  labelFor,
  spanFor,
  onPick,
  onPlace,
  ariaLabel,
  insets,
  panelInset,
  obstacles,
  camera,
  panelOpen,
  moments,
  onPickMoment,
  onInteract,
  playing = false,
  styleId,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<Hover | null>(null);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const zoomRef = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const frameRef = useRef(0);
  const glideRef = useRef(0);
  const dotsRef = useRef<Dot[]>([]);
  const fadeRef = useRef<{ snap: HTMLCanvasElement; start: number; view: ZoomTransform } | null>(null);
  const baseRef = useRef<BaseImage | null>(null);
  /** Zoomt gerade jemand mit Rad oder Fingern? Dann wird das letzte Bild nur vergrößert, bis die Geste endet. */
  const zoomingRef = useRef(false);
  const hitCtx = useMemo(() => document.createElement('canvas').getContext('2d'), []);
  const interactRef = useRef(onInteract);
  interactRef.current = onInteract;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const momentEls = useRef(new Map<string, HTMLDivElement>());
  /** Gemessene Kartengrößen, je Inhalt. */
  const cardSizes = useRef(new Map<string, [number, number]>());

  // Größe des Fensters beobachten
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { top, right, bottom, left } = insets;
  const scene = useMemo<Scene | null>(
    () =>
      size.w > 0 && size.h > 0
        ? createScene(size.w, size.h, land, lakes, [left, top, size.w - right, size.h - bottom])
        : null,
    [size.w, size.h, land, lakes, top, right, bottom, left],
  );

  const isSelected = useCallback(
    (r: PolityRow) => r.name === selectedName || (selectedCiv !== undefined && r.civ === selectedCiv),
    [selectedName, selectedCiv],
  );

  const dimmed = useMemo(() => (focusCiv ? (r: PolityRow) => r.civ !== focusCiv : undefined), [focusCiv]);

  // Alles, was der Zeichner braucht, in einer Ref, damit Zoom-Frames nicht neu rendern
  const live = useRef({
    rows,
    isSelected,
    labelFor,
    obstacles,
    moments,
    dimmed,
    hoverId: undefined as number | undefined,
    styleId,
  });
  live.current = { rows, isSelected, labelFor, obstacles, moments, dimmed, hoverId: hover?.row.id, styleId };

  /** Legt die Karten für die aktuelle Ansicht und gibt die belegten Flächen zurück. */
  const layoutMoments = useCallback(
    (t: ZoomTransform): Rect[] => {
      if (!scene) return [];
      const list = live.current.moments;
      const inputs: CardInput[] = [];
      for (const m of list) {
        const el = momentEls.current.get(m.key);
        const p = scene.projection(m.at);
        if (!el || !p) continue;
        const sizeKey = `${m.key}|${m.title}|${m.sub}|${m.selected}`;
        let size = cardSizes.current.get(sizeKey);
        if (!size) {
          const card = el.querySelector<HTMLElement>('.moment-card');
          if (!card?.offsetWidth) continue;
          size = [card.offsetWidth, card.offsetHeight];
          cardSizes.current.set(sizeKey, size);
        }
        inputs.push({ key: m.key, x: p[0] * t.k + t.x, y: p[1] * t.k + t.y, w: size[0], h: size[1] });
      }
      const placed = placeCards(inputs, live.current.obstacles, [0, 0, scene.width, scene.height], MAX_CARDS);
      const byKey = new Map(placed.map((p) => [p.key, p]));
      for (const c of inputs) {
        const el = momentEls.current.get(c.key);
        const p = byKey.get(c.key);
        if (!el) continue;
        if (!p) {
          el.style.visibility = 'hidden';
          continue;
        }
        el.style.transform = `translate(${c.x}px, ${c.y}px)`;
        el.dataset.side = p.side;
        el.style.visibility = 'visible';
      }
      return placed.map((p) => p.rect);
    },
    [scene],
  );

  const draw = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(function frame(now) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || !scene) return;
      const dpr = window.devicePixelRatio || 1;
      const t = transformRef.current;
      // Erst die Karten legen: Wo sie stehen, weichen die Namen der Staaten aus
      const cards = layoutMoments(t);
      const view = { k: t.k, x: t.x, y: t.y };
      const { rows, dimmed, styleId } = live.current;

      // Der Grundteil (Flächen und Grenzen) ist teuer. Er wird nur neu gezeichnet, wenn sich Jahr, Stil, Folgen
      // oder Ausschnitt ändern; für Hover, Auswahl und Namen reicht das festgehaltene Bild
      let base = baseRef.current;
      if (!base || base.canvas.width !== canvas.width || base.canvas.height !== canvas.height) {
        const c = document.createElement('canvas');
        c.width = canvas.width;
        c.height = canvas.height;
        base = { canvas: c, view: null, rows: null, dimmed: undefined, styleId: undefined, scene: null, dpr: 0 };
        baseRef.current = base;
      }
      const bctx = base.canvas.getContext('2d');
      const prev = base.view;
      const fresh =
        prev && base.rows === rows && base.dimmed === dimmed && base.styleId === styleId && base.scene === scene;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (fresh && prev && zoomingRef.current && t.k > prev.k && covers(prev, t, scene.width, scene.height)) {
        // Beim Hineinzoomen das letzte Bild vergrößern: Jede Grenze in jedem neuen Maßstab neu zu zeichnen kostet
        // die Grafikkarte bis zu 50 ms je Bild. Scharf wird es, wenn die Geste endet
        const s = t.k / prev.k;
        ctx.setTransform(s, 0, 0, s, (t.x - prev.x * s) * dpr, (t.y - prev.y * s) * dpr);
        ctx.drawImage(base.canvas, 0, 0);
      } else if (bctx) {
        if (!fresh || !prev || prev.k !== t.k || prev.x !== t.x || prev.y !== t.y || base.dpr !== dpr) {
          drawBase({ ctx: bctx, dpr, scene, view, rows, dimmed });
          Object.assign(base, { view: t, rows, dimmed, styleId, scene, dpr });
        }
        ctx.drawImage(base.canvas, 0, 0);
      }
      dotsRef.current = drawOverlay({
        ctx,
        dpr,
        scene,
        view,
        ...live.current,
        obstacles: [...live.current.obstacles, ...cards],
      });
      // Für scripts/budget.mjs: Ab hier sieht man die Karte
      if (!performance.getEntriesByName(FIRST_MAP).length) performance.mark(FIRST_MAP);

      // Altes Bild ausblenden, solange sich die Ansicht nicht bewegt hat
      const fade = fadeRef.current;
      if (fade) {
        const p = (now - fade.start) / FADE_MS;
        if (p >= 1 || fade.view.k !== t.k || fade.view.x !== t.x || fade.view.y !== t.y) fadeRef.current = null;
        else {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = 1 - p;
          ctx.drawImage(fade.snap, 0, 0);
          ctx.globalAlpha = 1;
          frameRef.current = requestAnimationFrame(frame);
        }
      }
    });
  }, [scene, layoutMoments]);

  // Canvas-Auflösung an Größe und Pixeldichte anpassen
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(scene.width * dpr);
    canvas.height = Math.round(scene.height * dpr);
    draw();
  }, [scene, draw]);

  // Neues Jahr: altes Bild festhalten und überblenden. Beim Abspielen nicht: Das Jahr wechselt fast
  // jedes Bild, die Überblendungen lägen übereinander, Namen stünden doppelt und Farben würden blass.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (playingRef.current) fadeRef.current = null;
    if (!canvas || !canvas.width || playingRef.current || reduceMotion()) return;
    const snap = fadeRef.current?.snap ?? document.createElement('canvas');
    if (snap.width !== canvas.width || snap.height !== canvas.height) {
      snap.width = canvas.width;
      snap.height = canvas.height;
    }
    const sctx = snap.getContext('2d');
    if (!sctx) return;
    sctx.clearRect(0, 0, snap.width, snap.height);
    sctx.drawImage(canvas, 0, 0);
    fadeRef.current = { snap, start: performance.now(), view: transformRef.current };
  }, [rows]);

  useEffect(() => {
    draw();
  }, [rows, isSelected, dimmed, hover, obstacles, year, moments, draw, styleId]);

  useEffect(() => {
    document.fonts?.ready.then(() => {
      // Mit der richtigen Schrift sind die Karten anders breit
      cardSizes.current.clear();
      draw();
    });
  }, [draw]);

  const setView = useCallback((t: ZoomTransform) => {
    const canvas = canvasRef.current;
    if (canvas && zoomRef.current) zoomRef.current.transform(select(canvas), t);
  }, []);

  /** Kameraflug, bei „Bewegung reduzieren“ ein Sprung. */
  const glide = useCallback(
    (target: ZoomTransform) => {
      cancelAnimationFrame(glideRef.current);
      if (!scene) return;
      if (reduceMotion()) {
        setView(target);
        return;
      }
      const { width: w, height: h } = scene;
      const view = (t: ZoomTransform): ZoomView => [(w / 2 - t.x) / t.k, (h / 2 - t.y) / t.k, w / t.k];
      const path = interpolateZoom(view(transformRef.current), view(target));
      const duration = Math.min(900, Math.max(600, path.duration * 0.6));
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        const [cx, cy, vw] = path(easeInOut(p));
        const k = w / vw;
        setView(zoomIdentity.translate(w / 2 - cx * k, h / 2 - cy * k).scale(k));
        if (p < 1) glideRef.current = requestAnimationFrame(step);
      };
      glideRef.current = requestAnimationFrame(step);
    },
    [scene, setView],
  );

  /** Freier Bildschirmbereich zwischen den Bedienelementen. */
  const freeRect = useCallback(
    (withPanel: boolean): Rect =>
      scene ? [left, top, scene.width - right - (withPanel ? panelInset : 0), scene.height - bottom] : [0, 0, 1, 1],
    [scene, left, top, right, bottom, panelInset],
  );

  /** Ausschnitt, der die Staaten des Jahres zeigt, ohne die Ränder unter den Bedienelementen. */
  const worldTransform = useCallback(
    (withPanel: boolean): ZoomTransform | null => {
      if (!scene) return null;
      const worldW = scene.world[2] - scene.world[0];
      // Staaten über der Naht (etwa mit den Aleuten) würden das Rechteck über die ganze Welt ziehen
      const boxes = rows
        .filter((r) => !r.relation)
        .map((r) => rowGeo(scene, r).box)
        .filter((b) => b[2] - b[0] < worldW * 0.6);
      // Was zur selben Zeit geschah, gehört zur Welt des Jahres, auch ohne Staat ringsum
      for (const m of moments) {
        const p = scene.projection(m.at);
        if (p) boxes.push([p[0] - 1, p[1] - 1, p[0] + 1, p[1] + 1]);
      }
      const box = unionBox(boxes);
      const world = box ? pad(box, 0.06) : scene.world;
      const free = freeRect(withPanel);
      const kW = (free[2] - free[0]) / (world[2] - world[0]);
      const kH = (free[3] - free[1]) / (world[3] - world[1]);
      // Hochformat (Handy): In die Breite eingepasst wäre die Welt winzig. Dann bis zu 1,4-mal näher, zur Mitte
      // der Staatsflächen hin; was am Rand fehlt, holt man durch Ziehen
      if (kH > kW * 1.3) {
        const k = Math.min(6, kH, kW * 1.4);
        let sum = 0;
        let weight = 0;
        for (const b of boxes) {
          const a = (b[2] - b[0]) * (b[3] - b[1]);
          sum += ((b[0] + b[2]) / 2) * a;
          weight += a;
        }
        const half = (free[2] - free[0]) / 2 / k;
        const cx = Math.max(
          world[0] + half,
          Math.min(world[2] - half, weight ? sum / weight : (world[0] + world[2]) / 2),
        );
        const cy = (world[1] + world[3]) / 2;
        return centerTransform([cx, cy, cx, cy], free, Math.max(1, k));
      }
      return fitTransform(world, free, 1, 6);
    },
    [scene, rows, moments, freeRect],
  );

  /** Rechteck um die Auswahl in diesem Jahr, mit etwas Luft, oder null. */
  const selectionBox = useCallback((): Rect | null => {
    if (!scene) return null;
    const box = unionBox(rows.filter((r) => !r.relation && isSelected(r)).map((r) => rowGeo(scene, r).box));
    return box && pad(box, 0.08);
  }, [scene, rows, isSelected]);

  // Zoomen und Verschieben
  const setupZoom = useEffectEvent((canvas: HTMLCanvasElement, scene: Scene) => {
    const [x0, y0, x1, y1] = scene.world;
    const z = zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([1, MAX_ZOOM])
      .translateExtent([
        [Math.min(0, x0 - left), Math.min(0, y0 - top)],
        [Math.max(scene.width, x1 + right), Math.max(scene.height, y1 + bottom)],
      ])
      .clickDistance(4)
      .on('start', (e) => {
        // Wer selbst zieht oder scrollt, unterbricht den Kameraflug
        if (!e.sourceEvent) return;
        cancelAnimationFrame(glideRef.current);
        interactRef.current?.();
      })
      .on('zoom', (e) => {
        // Ändert eine Geste den Maßstab (Rad, zwei Finger), wird bis zu ihrem Ende nur vergrößert; Ziehen nicht
        if (e.sourceEvent && e.transform.k !== transformRef.current.k) zoomingRef.current = true;
        transformRef.current = e.transform;
        if (e.sourceEvent) setHover(null);
        draw();
      })
      .on('end', () => {
        if (!zoomingRef.current) return;
        zoomingRef.current = false;
        draw();
      });
    zoomRef.current = z;
    select(canvas).call(z).on('dblclick.zoom', null);
    // Neue Größe: die Auswahl zeigen (geteilter Link) oder die Staaten des Jahres einpassen
    const sel = selectionBox();
    const start = sel ? fitTransform(sel, freeRect(panelOpen), 1, 6) : worldTransform(panelOpen);
    if (start) z.transform(select(canvas), start);
    return () => {
      select(canvas).on('.zoom', null);
    };
  });
  // Nur bei neuer Größe: Beim Blättern und Auswählen soll die Kamera stehen bleiben
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    return setupZoom(canvas, scene);
  }, [scene, draw]);

  // Kamera-Bitten von außen
  const lastSeq = useRef(camera.seq);
  const answerCamera = useEffectEvent((scene: Scene) => {
    if (camera.target === 'world') {
      const t = worldTransform(panelOpen);
      if (t) glide(t);
      return;
    }
    const t = transformRef.current;
    const free = freeRect(panelOpen);
    if (camera.target === 'point') {
      const p = camera.at && scene.projection(camera.at);
      if (!p) return;
      // Ohne Einpassen bleibt die Kamera stehen, solange der Ort frei zu sehen ist (Rechtsklick auf die Karte)
      const sx = p[0] * t.k + t.x;
      const sy = p[1] * t.k + t.y;
      const m = 40;
      if (!camera.fit && sx >= free[0] + m && sx <= free[2] - m && sy >= free[1] + m && sy <= free[3] - m) return;
      glide(centerTransform([p[0], p[1], p[0], p[1]], free, Math.min(POINT_ZOOM[1], Math.max(POINT_ZOOM[0], t.k))));
      return;
    }
    const target = selectionBox();
    if (!target) return;
    if (camera.fit) {
      glide(fitTransform(target, free, 1, 8));
      return;
    }
    const box = target;
    // Klick auf der Karte: nur bewegen, wenn das Reich unter einem Bedienelement liegt
    const sb: Rect = [box[0] * t.k + t.x, box[1] * t.k + t.y, box[2] * t.k + t.x, box[3] * t.k + t.y];
    if (sb[0] >= free[0] && sb[1] >= free[1] && sb[2] <= free[2] && sb[3] <= free[3]) return;
    const fits = Math.min((free[2] - free[0]) / (target[2] - target[0]), (free[3] - free[1]) / (target[3] - target[1]));
    glide(centerTransform(target, free, Math.max(1, Math.min(t.k, fits))));
  });
  // Nur auf neue Bitten reagieren, nicht auf jede Änderung der Auswahl
  useEffect(() => {
    if (camera.seq === lastSeq.current || !scene) return;
    lastSeq.current = camera.seq;
    answerCamera(scene);
  }, [camera.seq, scene]);

  const hit = useCallback(
    (clientX: number, clientY: number): { row: PolityRow; dot: boolean } | null => {
      const canvas = canvasRef.current;
      if (!canvas || !scene || !hitCtx) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      // Punkte liegen obenauf und sind klein: großzügig treffen
      let best: PolityRow | null = null;
      let bestD = 9 * 9;
      for (const d of dotsRef.current) {
        const dd = (d.x - sx) ** 2 + (d.y - sy) ** 2;
        if (dd < bestD) {
          bestD = dd;
          best = d.row;
        }
      }
      if (best) return { row: best, dot: true };
      const t = transformRef.current;
      const ux = (sx - t.x) / t.k;
      const uy = (sy - t.y) / t.k;
      // Kleine Flächen liegen oben, also von hinten suchen
      for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i];
        if (r.relation || isDot(scene, r, t.k)) continue;
        if (hitCtx.isPointInPath(rowGeo(scene, r).path, ux, uy, 'evenodd')) return { row: r, dot: false };
      }
      return null;
    },
    [rows, scene, hitCtx],
  );

  /** Ort unter dem Zeiger, oder null außerhalb der Erde. */
  const placeAt = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const canvas = canvasRef.current;
      if (!canvas || !scene) return null;
      const rect = canvas.getBoundingClientRect();
      const t = transformRef.current;
      const p = scene.projection.invert?.([(clientX - rect.left - t.x) / t.k, (clientY - rect.top - t.y) / t.k]);
      return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null;
    },
    [scene],
  );

  // Langes Drücken mit einem Finger; ein zweiter Finger, Ziehen oder Loslassen bricht ab
  const press = useRef<{ id: number; x: number; y: number; timer: number } | null>(null);
  const pressedAt = useRef(0);
  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  const choosePlace = (clientX: number, clientY: number) => {
    // Android meldet langes Drücken zusätzlich als Kontextmenü: nur einmal wählen
    if (!onPlace || performance.now() - pressedAt.current < 800) return;
    const at = placeAt(clientX, clientY);
    if (!at) return;
    pressedAt.current = performance.now();
    setHover(null);
    onPlace(at);
  };

  const zoomBy = (factor: number) => {
    const canvas = canvasRef.current;
    if (canvas && zoomRef.current) zoomRef.current.scaleBy(select(canvas), factor);
  };
  const fitWorld = () => {
    const t = worldTransform(panelOpen);
    if (t) glide(t);
  };

  // Mausrad über einer Karte zoomt trotzdem die Karte
  const forwardWheel = (e: React.WheelEvent) => {
    canvasRef.current?.dispatchEvent(
      new WheelEvent('wheel', {
        clientX: e.clientX,
        clientY: e.clientY,
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        ctrlKey: e.ctrlKey,
        bubbles: true,
        cancelable: true,
      }),
    );
  };

  // Hinweiskarte neben dem Zeiger, an den Rändern auf die andere Seite
  let tip = null;
  if (hover && scene) {
    const tipW = 260;
    const flipX = hover.x + 18 + tipW > scene.width - right;
    const flipY = hover.y + 140 > scene.height - bottom;
    tip = (
      <div
        className="map-tip"
        style={{
          left: flipX ? hover.x - 18 - tipW : hover.x + 18,
          top: flipY ? undefined : hover.y + 14,
          bottom: flipY ? scene.height - hover.y + 14 : undefined,
          width: tipW,
        }}
        aria-hidden="true"
      >
        <div className="tip-head">
          <span className="tip-dot" style={{ background: strongFor(hover.row.tone) }} />
          <strong>{labelFor(hover.row)}</strong>
        </div>
        <div className="tip-line">{spanFor(hover.row.name)}</div>
        <div className="tip-line">
          {CIRCA[LANG]}
          {formatArea(hover.row.area)} {tx('im Jahr', 'in')} {formatYear(year)}
        </div>
        <div className="tip-note">
          {hover.dot
            ? tx('Bei diesem Zoom zu klein, darum als Punkt gezeigt. ', 'Too small at this zoom, so shown as a dot. ')
            : ''}
          {tx('Klick: Geschichte und Steckbrief.', 'Click: history and fact file.')}
          {onPlace && tx(' Rechtsklick: Wer herrschte hier?', ' Right-click: who ruled here?')}
        </div>
      </div>
    );
  }

  return (
    <div className="map-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="map-canvas"
        role="img"
        aria-label={ariaLabel}
        style={{ cursor: hover ? 'pointer' : 'grab' }}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => {
          // Der Klick, mit dem ein langes Drücken endet, wählt keinen Staat
          if (performance.now() - pressedAt.current < 800) return;
          onPick(hit(e.clientX, e.clientY)?.row.name ?? null);
        }}
        onContextMenu={(e) => {
          if (!onPlace) return;
          e.preventDefault();
          choosePlace(e.clientX, e.clientY);
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch' || !onPlace) return;
          if (press.current) {
            cancelPress();
            return;
          }
          const { pointerId: id, clientX: x, clientY: y } = e;
          press.current = {
            id,
            x,
            y,
            timer: window.setTimeout(() => {
              press.current = null;
              choosePlace(x, y);
            }, LONG_PRESS_MS),
          };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_PRESS_SLOP)
            cancelPress();
          // Der Hinweis nur für einen Mauszeiger: Nach dem Tippen schiebt der Browser eine Mausbewegung nach,
          // dann bliebe er stehen
          if (e.pointerType !== 'mouse') return;
          const h = hit(e.clientX, e.clientY);
          const rect = e.currentTarget.getBoundingClientRect();
          setHover((old) =>
            h ? { ...h, x: e.clientX - rect.left, y: e.clientY - rect.top } : old === null ? old : null,
          );
        }}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
      />
      <div className="moments" aria-label={tx('Zur selben Zeit', 'At the same time')}>
        {moments.map((m) => (
          <div
            key={m.key}
            className={m.selected ? 'moment is-selected' : 'moment'}
            data-kind={m.kind}
            ref={(el) => {
              if (el) momentEls.current.set(m.key, el);
              else momentEls.current.delete(m.key);
            }}
          >
            <span className="moment-pin" aria-hidden="true" />
            <button
              type="button"
              className="moment-card"
              aria-pressed={m.selected}
              onClick={() => onPickMoment(m.key)}
              onWheel={forwardWheel}
            >
              <span className="kind-badge" data-kind={m.kind}>
                <KindIcon kind={m.kind} size={12} />
              </span>
              <span className="moment-text">
                <strong>{m.title}</strong>
                <small>{m.sub}</small>
              </span>
            </button>
          </div>
        ))}
      </div>
      {tip}
      <div className="map-zoom card" style={{ right: 20 + (panelOpen ? panelInset : 0), bottom: bottom + 12 }}>
        <button type="button" aria-label={tx('Vergrößern', 'Zoom in')} onClick={() => zoomBy(1.6)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" aria-label={tx('Verkleinern', 'Zoom out')} onClick={() => zoomBy(1 / 1.6)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <button
          type="button"
          aria-label={tx('Auf die Staaten dieses Jahres einpassen', "Fit this year's states")}
          title={tx('Einpassen', 'Fit')}
          onClick={fitWorld}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
