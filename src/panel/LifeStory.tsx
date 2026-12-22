// Lebenslauf im Panel: Fläche über die Zeit mit dem größten Stand, darunter die Zeitgenossen als Balken
// auf derselben Zeitachse. Ein Klick oder Ziehen in der Fläche setzt das Jahr.
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Civ } from '../lib/data';
import { t, type Phase } from '../lib/history';
import { tx } from '../lib/lang';
import {
  astro,
  fromAstro,
  yearTicks,
  type Contemporary,
  type LifeStory as Story,
  type Neighbor,
  type StoryPoint,
} from '../lib/lifestory';
import type { Selection } from '../lib/url';
import { formatArea, formatNumber, formatSpan, formatYear, formatYearShort } from '../lib/year';
import { strongFor, swatchFor } from '../theme';

/** Höhe der Fläche, Rand oben für die Beschriftung des größten Stands, Rand unten für die Jahre. */
const PLOT_H = 84;
const TOP = 20;
const AXIS_H = 20;
/** So viele Zeitgenossen stehen da, bevor „Alle zeigen“ den Rest aufklappt. */
const FIRST = 6;

/** Ein Balken unter der Fläche: eine Zivilisation oder ein benachbarter Staat. */
export interface Other {
  key: string;
  name: string;
  tone: number;
  from: number;
  to: number;
  shared: number;
  approx?: boolean;
  select: Selection;
}

export const civOthers = (list: Contemporary<Civ>[]): Other[] =>
  list.map((o) => ({
    key: `civ:${o.civ.id}`,
    name: t(o.civ.name),
    tone: o.civ.tone,
    from: o.from,
    to: o.to,
    shared: o.shared,
    approx: o.civ.approx,
    select: { kind: 'civ', id: o.civ.id },
  }));

export const neighborOthers = (list: Neighbor[]): Other[] =>
  list.map((n) => ({
    key: `polity:${n.polity.name}`,
    name: n.polity.label,
    tone: n.polity.tone,
    from: n.from,
    to: n.to,
    shared: n.shared,
    select: { kind: 'polity', name: n.polity.name },
  }));

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Letzter Punkt bis zu diesem Jahr: Die Fläche gilt, bis sich die Daten wieder ändern. */
function pointAt(points: StoryPoint[], year: number): StoryPoint {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].year <= year) lo = mid;
    else hi = mid - 1;
  }
  return points[lo];
}

const phaseIn = (phases: Phase[] | undefined, year: number) => phases?.find((p) => p.from <= year && year <= p.to);

interface Props {
  story: Story;
  tone: number;
  name: string;
  phases?: Phase[];
  /** Der kuratierte Höhepunkt einer Zivilisation: als helles Band hinter der Fläche. */
  heyday?: [number, number];
  year: number;
  onYear: (y: number) => void;
  others: Other[];
  /** Überschrift über den Balken, sonst „Zeitgenossen“. */
  othersTitle?: string;
  onSelect: (s: Selection) => void;
}

export function LifeStory({ story, tone, name, phases, heyday, year, onYear, others, othersTitle, onSelect }: Props) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const dragging = useRef(false);

  const a0 = astro(story.from);
  const a1 = astro(story.to);
  const x = (y: number) => (width * (astro(y) - a0)) / Math.max(1, a1 - a0);
  const yearAtX = (px: number) => {
    const y = fromAstro(a0 + (Math.min(width, Math.max(0, px)) / Math.max(1, width)) * (a1 - a0));
    return Math.min(story.to, Math.max(story.from, y));
  };

  const { peak } = story;
  const max = peak?.area ?? 1;
  const base = TOP + PLOT_H;
  const yv = (area: number) => base - (area / max) * PLOT_H;

  const pts = width && peak ? story.points.map((p) => `${x(p.year).toFixed(1)},${yv(p.area).toFixed(1)}`) : null;
  const paths = pts && {
    line: `M${pts.join('L')}`,
    area: `M${x(story.from).toFixed(1)},${base}L${pts.join('L')}L${x(story.to).toFixed(1)},${base}Z`,
  };

  // Die Endjahre sind bis zu 50 px breit: Dazwischen beschriftete Jahre halten so viel Abstand
  const ticks = useMemo(
    () => (width ? yearTicks(story.from, story.to, 3, Math.min(0.3, 68 / width)) : []),
    [story, width],
  );
  const color = strongFor(tone);
  const inSpan = story.from <= year && year <= story.to;
  // Die engsten Zeitgenossen, aber in zeitlicher Folge: So ergeben die Balken eine Treppe
  const shown = useMemo(
    () => (all ? others : others.slice(0, FIRST)).slice().sort((a, b) => a.from - b.from || a.to - b.to),
    [others, all],
  );

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const y = yearAtX(e.clientX - e.currentTarget.getBoundingClientRect().left);
    setHover(y);
    if (dragging.current) onYear(y);
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onMove(e);
  };
  const onUp = () => {
    dragging.current = false;
  };

  const hp = hover !== null && peak ? pointAt(story.points, hover) : null;
  const hoverPhase = hover !== null ? phaseIn(phases, hover) : undefined;
  const summary = peak
    ? tx(
        `Fläche von ${name} im Lauf der Zeit, am größten ${formatYear(peak.year)} mit ${formatArea(peak.area)}.`,
        `Area of ${name} over time, largest in ${formatYear(peak.year)} with ${formatArea(peak.area)}.`,
      )
    : tx(`${name}: keine bekannten Grenzen, darum keine Fläche.`, `${name}: no known borders, so no area.`);

  // Beschriftung des größten Stands: über dem Punkt, an den Rändern bündig statt mittig
  const px = peak ? x(peak.year) : 0;
  const anchor = px < 90 ? 'start' : px > width - 90 ? 'end' : 'middle';

  // Höhepunkt nach eigener Einschätzung, auf die Zeitachse beschnitten. Er muss nicht mit der größten Fläche
  // zusammenfallen: Roms Höhepunkt beginnt mit Augustus, die größte Fläche erreicht es erst 117.
  const band =
    heyday && heyday[1] >= story.from && heyday[0] <= story.to
      ? { x0: x(Math.max(heyday[0], story.from)), x1: x(Math.min(heyday[1], story.to)) }
      : null;

  return (
    <div className="panel-section story" ref={box}>
      <h3 className="panel-h3">{tx('Lebenslauf', 'Life story')}</h3>
      {peak && (
        <p className="story-hint">
          {tx(
            'Wie groß das Gebiet im Lauf der Zeit war. Ein Klick in die Fläche springt zu dem Jahr.',
            'How large the territory was over time. Click the chart to jump to that year.',
          )}
        </p>
      )}
      {width > 0 && (
        <div className="story-chart">
          {peak ? (
            <svg
              width={width}
              height={base + AXIS_H}
              role="img"
              aria-label={summary}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={() => !dragging.current && setHover(null)}
            >
              {band && (
                <g className="story-heyday">
                  <title>
                    {tx('Höhepunkt', 'Peak')}: {formatSpan(heyday![0], heyday![1])}
                  </title>
                  <rect x={band.x0} y={TOP} width={Math.max(2, band.x1 - band.x0)} height={PLOT_H} />
                  {band.x1 - band.x0 >= 56 && (
                    // Unten im Band: Oben kreuzt oft die Linie der Fläche
                    <text x={band.x0 + 5} y={base - 6}>
                      {tx('Höhepunkt', 'Peak')}
                    </text>
                  )}
                </g>
              )}
              <line className="story-base" x1={0} x2={width} y1={base + 0.5} y2={base + 0.5} />
              {paths && (
                <>
                  <path d={paths.area} fill={color} fillOpacity={0.14} />
                  <path
                    d={paths.line}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </>
              )}
              <text className="story-peak" x={px} y={TOP - 8} textAnchor={anchor}>
                {tx('Am größten', 'Largest in')} {formatYearShort(peak.year)}: {formatArea(peak.area)}
              </text>
              <circle cx={px} cy={yv(peak.area)} r={4} fill={color} className="story-dot" />
              {inSpan && hover === null && (
                <g className="story-now">
                  <line x1={x(year)} x2={x(year)} y1={TOP} y2={base} />
                  <circle cx={x(year)} cy={yv(pointAt(story.points, year).area)} r={4} />
                </g>
              )}
              {hp && hover !== null && (
                <g className="story-hover">
                  <line x1={x(hover)} x2={x(hover)} y1={TOP} y2={base} />
                  <circle cx={x(hover)} cy={yv(hp.area)} r={4} fill={color} />
                </g>
              )}
              <Axis story={story} ticks={ticks} x={x} y={base + 15} width={width} />
            </svg>
          ) : (
            <>
              <p className="story-none">
                {tx('Keine bekannten Grenzen, darum keine Fläche.', 'No known borders, so no area.')}
              </p>
              <svg width={width} height={AXIS_H} aria-hidden="true">
                <Axis story={story} ticks={ticks} x={x} y={14} width={width} />
              </svg>
            </>
          )}
          {hp && hover !== null && (
            <div className="story-tip" style={{ left: Math.min(width - 70, Math.max(70, x(hover))) }}>
              <strong>{hp.area > 0 ? formatArea(hp.area) : tx('keine Grenzen bekannt', 'no known borders')}</strong>
              <span>
                {formatYear(hover)}
                {hoverPhase && ` · ${t(hoverPhase.name)}`}
              </span>
            </div>
          )}
        </div>
      )}
      {peak && phases && phases.length > 0 && <PhaseTable story={story} phases={phases} />}

      {width > 0 && others.length > 0 && (
        <>
          <h4 className="story-h4">{othersTitle ?? tx('Zeitgenossen', 'Contemporaries')}</h4>
          <p className="story-hint">
            {tx(
              'Der Balken zeigt, wann es sie gab. Die Zahl sagt, wie viele Jahre beide zur gleichen Zeit bestanden.',
              'The bar shows when each existed. The number says for how many years both existed at the same time.',
            )}
          </p>
          <ul className="story-others">
            {shown.map((o) => {
              const from = Math.max(o.from, story.from);
              const to = Math.min(o.to, story.to);
              const left = x(from);
              const w = Math.max(3, x(to) - left);
              // Abgerundet nur dort, wo sie wirklich anfängt oder endet
              const radius = `${o.from >= story.from ? 3 : 0}px ${o.to <= story.to ? 3 : 0}px ${o.to <= story.to ? 3 : 0}px ${o.from >= story.from ? 3 : 0}px`;
              return (
                <li key={o.key}>
                  <button
                    type="button"
                    onClick={() => onSelect(o.select)}
                    title={`${o.name}: ${formatSpan(o.from, o.to, o.approx)}`}
                  >
                    <span className="story-row">
                      <span className="swatch" style={{ background: swatchFor(o.tone) }} />
                      <span className="grow">{o.name}</span>
                      <span className="num">
                        {formatNumber(o.shared)} {tx('Jahre', 'years')}
                      </span>
                    </span>
                    <span className="story-track" aria-hidden="true">
                      <span className="story-bar" style={{ left, width: w, borderRadius: radius }} />
                      {inSpan && <span className="story-tick" style={{ left: x(year) }} />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {others.length > FIRST && (
            <button type="button" className="story-more" onClick={() => setAll(!all)}>
              {all
                ? tx('Weniger zeigen', 'Show fewer')
                : tx(`Alle ${others.length} zeigen`, `Show all ${others.length}`)}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function Axis({
  story,
  ticks,
  x,
  y,
  width,
}: {
  story: Story;
  ticks: number[];
  x: (y: number) => number;
  y: number;
  width: number;
}) {
  return (
    <g className="story-axis">
      <text x={0} y={y} textAnchor="start">
        {formatYearShort(story.from)}
      </text>
      {ticks.map((tk) => (
        <text key={tk} x={x(tk)} y={y} textAnchor="middle">
          {formatYearShort(tk)}
        </text>
      ))}
      <text x={width} y={y} textAnchor="end">
        {formatYearShort(story.to)}
      </text>
    </g>
  );
}

/** Dieselben Werte zum Nachlesen: die größte Fläche in jeder Phase. */
function PhaseTable({ story, phases }: { story: Story; phases: Phase[] }) {
  const rows = phases.map((p) => {
    let best = 0;
    for (const pt of story.points) if (pt.year >= p.from && pt.year <= p.to) best = Math.max(best, pt.area);
    return { p, best };
  });
  return (
    <details className="story-table">
      <summary>{tx('Als Tabelle', 'As a table')}</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{tx('Phase', 'Phase')}</th>
            <th scope="col">{tx('Größte Fläche', 'Largest area')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, best }) => (
            <tr key={`${p.from}-${t(p.name)}`}>
              <th scope="row">
                {t(p.name)}
                <small>{formatSpan(p.from, p.to, p.approx)}</small>
              </th>
              <td>{best > 0 ? formatArea(best) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
