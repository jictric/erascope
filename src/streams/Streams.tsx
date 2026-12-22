import { useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Civ, PolityRow } from '../lib/data';
import { ERAS, posToYear, yearToPos } from '../lib/eras';
import { phaseAt, regionName, t } from '../lib/history';
import { tx } from '../lib/lang';
import { bandAt, layoutStreams, sampleIndex, type StreamBand, type StreamLayout } from '../lib/streams';
import { formatYear } from '../lib/year';
import { FONT, swatchFor, tint } from '../theme';
import { useMapStyle } from '../ui/useMapStyle';

interface Props {
  civs: Civ[];
  rows: PolityRow[];
  /** Höhe der Bänderfläche in Pixeln. */
  height: number;
  year: number;
  selectedCiv?: string;
  /** Klick auf freie Fläche oder Ziehen: nur das Jahr. */
  onYear: (year: number) => void;
  /** Klick auf ein Band: Zivilisation wählen, im angeklickten Jahr. */
  onPick: (civ: string, year: number) => void;
  onClose: () => void;
  /**
   * Handy: Die Zeit liegt auf einer festen, breiten Fläche, durch die man waagerecht wischt; die Namen der
   * Regionen bleiben links stehen. Beim Öffnen steht das gewählte Jahr in der Mitte.
   */
  scroll?: boolean;
}

/** Breite der Fläche im Wischmodus: genug, damit auch kurze Reiche ein tippbares Band haben. */
const SCROLL_W = 1500;
/** Wischmodus: Darunter stehen die Epochen, denn der Regler mit seinen Jahren liegt unter der Ebene. */
const AXIS_H = 22;

/** Ab so viel Bewegung ist es Ziehen statt Klicken. */
const DRAG_PX = 4;
const LABEL_FONT = `600 11px ${FONT}`;
/** Höhe eines Namens samt Lichthof. */
const LABEL_H = 13;
/** Dünnere Bänder bekommen keinen Namen, sonst stünde er ganz auf den Nachbarn. */
const LABEL_MIN_BAND = 5;

type Band = StreamBand<Civ>;

interface Label {
  key: string;
  text: string;
  x: number;
  y: number;
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string): number {
  if (measureCtx === undefined) measureCtx = document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * 6.4;
  measureCtx.font = LABEL_FONT;
  return measureCtx.measureText(text).width;
}

/** Umriss eines Bands zwischen zwei Stichjahren: oben hin, unten zurück. */
function bandPath(b: Band, x: (i: number) => number, from = b.i0, to = b.i1): string {
  let d = '';
  for (let i = from; i <= to; i++) d += `${i === from ? 'M' : 'L'}${x(i).toFixed(1)},${b.top[i].toFixed(1)}`;
  for (let i = to; i >= from; i--) d += `L${x(i).toFixed(1)},${b.bottom[i].toFixed(1)}`;
  return `${d}Z`;
}

/** Die breiteste Stelle im Band, an der ein Name der Breite `width` liegen kann. */
function labelSpot(
  b: Band,
  x: (i: number) => number,
  step: number,
  width: number,
): { x: number; y: number; room: number } | null {
  const w = Math.ceil((width + 8) / step);
  let best: { x: number; y: number; room: number } | null = null;
  for (let s = b.i0 + 1; s + w < b.i1; s++) {
    let top = -Infinity;
    let bottom = Infinity;
    for (let i = s; i <= s + w; i++) {
      top = Math.max(top, b.top[i]);
      bottom = Math.min(bottom, b.bottom[i]);
    }
    const room = bottom - top;
    if (room >= LABEL_MIN_BAND && (!best || room > best.room + 0.5))
      best = { x: x(s) + 4, y: (top + bottom) / 2, room };
  }
  return best;
}

/** Namen nach Platz im Band verteilen: die dicksten Bänder zuerst, ohne dass sich Namen überdecken. */
function placeLabels(bands: Band[], x: (i: number) => number, step: number): Label[] {
  const cands = bands.flatMap((b) => {
    const text = t(b.civ.short ?? b.civ.name);
    const w = textWidth(text);
    // Zu kurz für den Namen: dann rechts daneben, nachrangig
    const end = b.i1;
    const spot = labelSpot(b, x, step, w) ?? { x: x(end) + 4, y: (b.top[end] + b.bottom[end]) / 2, room: 0 };
    return [{ key: b.civ.id, text, w, ...spot }];
  });
  cands.sort((a, b) => b.room - a.room);
  const placed: (Label & { w: number })[] = [];
  const pad = 3;
  for (const c of cands) {
    const hit = placed.some((p) => c.x < p.x + p.w + pad && p.x < c.x + c.w + pad && Math.abs(c.y - p.y) < LABEL_H);
    if (!hit) placed.push(c);
  }
  return placed.map(({ key, text, x, y }) => ({ key, text, x, y }));
}

export function Streams({ civs, rows, height, year, selectedCiv, onYear, onPick, onClose, scroll }: Props) {
  const plotRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(scroll ? SCROLL_W : 0);
  const [hover, setHover] = useState<{ x: number; y: number; band: Band; year: number } | null>(null);
  const drag = useRef<{ x: number; scrub: boolean } | null>(null);

  useEffect(() => {
    const el = plotRef.current;
    if (!el || scroll) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [scroll]);

  // Wischmodus: beim Öffnen zum gewählten Jahr
  const scrollToYear = useEffectEvent((el: HTMLDivElement) => {
    el.scrollLeft = yearToPos(year) * SCROLL_W - el.clientWidth / 2;
  });
  useEffect(() => {
    const el = bodyRef.current;
    if (scroll && el) scrollToYear(el);
  }, [scroll]);

  const plotH = scroll ? height - AXIS_H : height;
  const layout: StreamLayout<Civ> = useMemo(() => layoutStreams(civs, rows, plotH), [civs, rows, plotH]);
  const n = layout.years.length;
  const step = width / (n - 1);
  const x = useMemo(() => (i: number) => i * (width / (n - 1)), [width, n]);

  // Die Bänder tragen die Farben der Karte, im gewählten Stil
  const style = useMapStyle();
  const drawn = useMemo(() => {
    if (!width) return null;
    return layout.bands.map((b) => {
      const tone = b.civ.tone;
      const c = b.civ;
      let peak: string | null = null;
      if (c.peak) {
        const p0 = Math.max(b.i0, sampleIndex(layout.years, c.peak[0]));
        const p1 = Math.min(b.i1, sampleIndex(layout.years, c.peak[1] + 1) - 1);
        if (p1 > p0) peak = bandPath(b, x, p0, p1);
      }
      // Phasengrenzen als feine Fugen, die erste Phase beginnt mit dem Band selbst
      const cuts = c.phases
        .map((p) => sampleIndex(layout.years, p.from))
        .filter((i, k, all) => i > b.i0 + 1 && i < b.i1 - 1 && all.indexOf(i) === k)
        .map((i) => `M${x(i).toFixed(1)},${b.top[i].toFixed(1)}V${b.bottom[i].toFixed(1)}`)
        .join('');
      const pale = swatchFor(tone, style);
      return { b, fill: tint(pale, 0.45), peakFill: pale, path: bandPath(b, x), peak, cuts };
    });
  }, [layout, width, x, style]);

  const labels = useMemo<Label[]>(() => {
    if (!width) return [];
    return placeLabels(layout.bands, x, step);
  }, [layout, width, x, step]);

  const eraLines = useMemo(() => {
    let at = 0;
    return ERAS.slice(0, -1).map((e) => (at += e.weight) / 100);
  }, []);
  const eraMids = useMemo(() => {
    let at = 0;
    return ERAS.map((e) => {
      const mid = (at + e.weight / 2) / 100;
      at += e.weight;
      return { label: e.label, mid };
    });
  }, []);

  const local = (e: PointerEvent) => {
    const r = plotRef.current!.getBoundingClientRect();
    return { px: Math.max(0, Math.min(width, e.clientX - r.left)), py: e.clientY - r.top };
  };
  const yearAt = (px: number) => posToYear(width ? px / width : 0);
  const sampleAt = (px: number) => Math.round((px / Math.max(1, width)) * (n - 1));

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    // Mit dem Finger wischt man durch die Fläche, Hinweise gibt es nur für die Maus
    if (e.pointerType === 'touch') return;
    const { px, py } = local(e);
    if (drag.current) {
      if (!drag.current.scrub && Math.abs(e.clientX - drag.current.x) > DRAG_PX) drag.current.scrub = true;
      if (drag.current.scrub) {
        setHover(null);
        onYear(yearAt(px));
        return;
      }
    }
    const band = bandAt(layout, sampleAt(px), py);
    setHover(band ? { x: px, y: py, band, year: yearAt(px) } : null);
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.scrub) return;
    const { px, py } = local(e);
    const band = bandAt(layout, sampleAt(px), py);
    const y = yearAt(px);
    if (band) onPick(band.civ.id, Math.max(band.civ.from, Math.min(band.civ.to, y)));
    else onYear(y);
  };

  const selected = drawn?.find((d) => d.b.civ.id === selectedCiv);
  const hovered = hover && drawn?.find((d) => d.b === hover.band);
  const yearX = yearToPos(year) * width;
  const tipPhase = hover ? phaseAt(hover.band.civ, hover.year) : undefined;
  const tipLeft = hover ? Math.min(Math.max(hover.x + 14, 0), Math.max(0, width - 230)) : 0;

  return (
    <div className={`streams${scroll ? ' is-scroll' : ''}`}>
      <div className="streams-head">
        <h2 className="streams-title">{tx('Zeitleiste', 'Timeline')}</h2>
        <p className="streams-note">
          {tx(
            'Jede Region eine Bahn, die Breite zeigt die Fläche. Kräftig: die Blütezeit.',
            'One lane per region, the width shows the area. Darker: the heyday.',
          )}
        </p>
        <button
          type="button"
          className="streams-close"
          aria-label={tx('Zeitleiste schließen', 'Close timeline')}
          onClick={onClose}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div ref={bodyRef} className="streams-body" style={{ height }}>
        {!scroll && <div className="streams-gutter" aria-hidden="true" />}
        <div
          ref={plotRef}
          className="streams-plot"
          role="img"
          aria-label={tx(
            `Zeitleiste der Zivilisationen, ${layout.lanes.length} Regionen von ${formatYear(layout.years[0])} bis ${layout.years[n - 1]}`,
            `Timeline of civilizations, ${layout.lanes.length} regions from ${formatYear(layout.years[0])} to ${layout.years[n - 1]}`,
          )}
          style={scroll ? { width: SCROLL_W } : undefined}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, scrub: false };
            // Mit dem Finger nicht festhalten, sonst kann der Browser nicht waagerecht wischen
            if (e.pointerType !== 'touch') e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => setHover(null)}
        >
          {drawn && (
            <svg width={width} height={height} aria-hidden="true">
              {scroll &&
                eraMids.map((e) => (
                  <text key={e.label} className="streams-axis" x={e.mid * width} y={plotH + 15} textAnchor="middle">
                    {e.label}
                  </text>
                ))}
              {layout.lanes.map((l) => (
                <rect
                  key={l.region}
                  className="streams-lane"
                  x={0}
                  y={l.y0}
                  width={width}
                  height={l.y1 - l.y0}
                  rx={4}
                />
              ))}
              {eraLines.map((p) => (
                <line key={p} className="streams-era" x1={p * width} x2={p * width} y1={0} y2={plotH} />
              ))}
              {drawn.map((d) => (
                <g key={d.b.civ.id}>
                  <path d={d.path} fill={d.fill} />
                  {d.peak && <path d={d.peak} fill={d.peakFill} />}
                  {d.cuts && <path d={d.cuts} className="streams-cut" />}
                  <path d={d.path} className="streams-edge" />
                </g>
              ))}
              {hovered && hovered !== selected && <path d={hovered.path} className="streams-hover" />}
              {selected && <path d={selected.path} className="streams-selected" />}
              {labels.map((l) => (
                <text key={l.key} className="streams-label" x={l.x} y={l.y} dominantBaseline="central">
                  {l.text}
                </text>
              ))}
              <line className="streams-year" x1={yearX} x2={yearX} y1={0} y2={plotH} />
            </svg>
          )}
          {hover && (
            <div
              className="streams-tip"
              style={{ left: tipLeft, top: hover.y > plotH - 70 ? hover.y - 62 : hover.y + 14 }}
            >
              <span className="tip-head">
                <span className="tip-dot" style={{ background: swatchFor(hover.band.civ.tone, style) }} />
                {t(hover.band.civ.name)}
              </span>
              <span>
                {formatYear(Math.round(hover.year))}
                {tipPhase ? ` · ${t(tipPhase.name)}` : ''}
              </span>
            </div>
          )}
        </div>
        <div className="streams-lanes" aria-hidden="true">
          {layout.lanes.map((l) => (
            <span key={l.region} style={{ top: (l.y0 + l.y1) / 2 }}>
              {regionName(l.region)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
