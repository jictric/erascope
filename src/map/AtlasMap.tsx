import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Feature } from 'geojson';
import type { PolityRow } from '../lib/data';
import { createScene, createSeaPattern, drawAtlas, rowGeo, type Scene } from './draw';

interface Props {
  land: Feature[];
  rows: PolityRow[];
  selectedName?: string;
  selectedCiv?: string;
  labelFor: (row: PolityRow) => string;
  spanFor: (name: string) => string;
  onPick: (name: string | null) => void;
  ariaLabel: string;
}

interface Hover {
  row: PolityRow;
  x: number;
  y: number;
}

export function AtlasMap({
  land,
  rows,
  selectedName,
  selectedCiv,
  labelFor,
  spanFor,
  onPick,
  ariaLabel,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<Hover | null>(null);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const zoomRef = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const frameRef = useRef(0);
  const hitCtx = useMemo(() => document.createElement('canvas').getContext('2d'), []);

  // Größe des Rahmens beobachten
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

  const scene = useMemo<Scene | null>(
    () => (size.w > 0 && size.h > 0 ? createScene(size.w, size.h, land) : null),
    [size.w, size.h, land],
  );

  // Alles, was der Zeichner braucht, in einer Ref, damit Zoom-Frames nicht neu rendern
  const live = useRef({ rows, selectedName, selectedCiv, labelFor, hoverName: undefined as string | undefined });
  live.current = { rows, selectedName, selectedCiv, labelFor, hoverName: hover?.row.name };

  const draw = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || !scene) return;
      const dpr = window.devicePixelRatio || 1;
      const t = transformRef.current;
      drawAtlas({
        ctx,
        dpr,
        scene,
        k: t.k,
        x: t.x,
        y: t.y,
        seaPattern: createSeaPattern(ctx),
        ...live.current,
      });
    });
  }, [scene]);

  // Canvas-Auflösung an Größe und Pixeldichte anpassen
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(scene.width * dpr);
    canvas.height = Math.round(scene.height * dpr);
    draw();
  }, [scene, draw]);

  useEffect(() => {
    draw();
  }, [rows, selectedName, selectedCiv, hover, draw]);

  useEffect(() => {
    document.fonts?.ready.then(() => draw());
  }, [draw]);

  // Zoomen und Verschieben
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const z = zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([1, 14])
      .translateExtent([
        [0, 0],
        [scene.width, scene.height],
      ])
      .clickDistance(4)
      .on('zoom', (e) => {
        transformRef.current = e.transform;
        setHover(null);
        draw();
      });
    zoomRef.current = z;
    select(canvas).call(z);
    // Neue Größe: wieder die ganze Welt zeigen
    z.transform(select(canvas), zoomIdentity);
    return () => {
      select(canvas).on('.zoom', null);
    };
  }, [scene, draw]);

  const hit = useCallback(
    (clientX: number, clientY: number): PolityRow | null => {
      const canvas = canvasRef.current;
      if (!canvas || !scene || !hitCtx) return null;
      const rect = canvas.getBoundingClientRect();
      const t = transformRef.current;
      const ux = (clientX - rect.left - t.x) / t.k;
      const uy = (clientY - rect.top - t.y) / t.k;
      // Kleine Flächen liegen oben, also von hinten suchen
      for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i];
        if (r.relation) continue;
        if (hitCtx.isPointInPath(rowGeo(scene, r).path, ux, uy, 'evenodd')) return r;
      }
      return null;
    },
    [rows, scene, hitCtx],
  );

  const zoomBy = (factor: number) => {
    const canvas = canvasRef.current;
    if (canvas && zoomRef.current) zoomRef.current.scaleBy(select(canvas), factor);
  };
  const resetZoom = () => {
    const canvas = canvasRef.current;
    if (canvas && zoomRef.current) zoomRef.current.transform(select(canvas), zoomIdentity);
  };

  return (
    <div className="map-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="map-canvas"
        role="img"
        aria-label={ariaLabel}
        style={{ cursor: hover ? 'pointer' : 'grab' }}
        onMouseMove={(e) => {
          const r = hit(e.clientX, e.clientY);
          const rect = e.currentTarget.getBoundingClientRect();
          setHover(r ? { row: r, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
        }}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => onPick(hit(e.clientX, e.clientY)?.name ?? null)}
      />
      {hover && (
        <div className="map-tip" style={{ left: hover.x + 14, top: hover.y + 14 }} aria-hidden="true">
          <strong>{labelFor(hover.row)}</strong>
          <span>{spanFor(hover.row.name)}</span>
        </div>
      )}
      <div className="map-zoom">
        <button type="button" aria-label="Vergrößern" onClick={() => zoomBy(1.6)}>
          +
        </button>
        <button type="button" aria-label="Verkleinern" onClick={() => zoomBy(1 / 1.6)}>
          −
        </button>
        <button type="button" aria-label="Ganze Welt zeigen" onClick={resetZoom}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <ellipse cx="12" cy="12" rx="10" ry="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <line x1="12" y1="5" x2="12" y2="19" stroke="currentColor" strokeWidth="1.2" />
            <line x1="2" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>
      </div>
    </div>
  );
}
