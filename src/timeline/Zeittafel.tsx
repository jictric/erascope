import { scaleLinear } from 'd3-scale';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react';
import type { Civ } from '../lib/data';
import { formatSpan, formatYear, formatYearShort, MAX_YEAR, MIN_YEAR, normalizeYear, parseYear } from '../lib/year';

interface Props {
  civs: Civ[];
  year: number;
  onYear: (year: number) => void;
  selectedCiv?: string;
  onSelectCiv: (id: string) => void;
  playing: boolean;
  onTogglePlay: () => void;
}

const LABEL_W = 150;
const PAD_R = 18;
const AXIS_H = 26;
const ROW_H = 26;
const RULER_H = 40;
const TICKS = [-3000, -2500, -2000, -1500, -1000, -500, 1, 500, 1000, 1500, 2000];

export function Zeittafel({ civs, year, onYear, selectedCiv, onSelectCiv, playing, onTogglePlay }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  const [input, setInput] = useState(formatYear(year));
  const [inputError, setInputError] = useState(false);
  const scrubbing = useRef(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(360, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setInput(formatYear(year));
    setInputError(false);
  }, [year]);

  const sorted = [...civs].sort((a, b) => a.from - b.from);
  const x = scaleLinear().domain([MIN_YEAR, MAX_YEAR]).range([LABEL_W, width - PAD_R]).clamp(true);
  const rowsTop = AXIS_H;
  const rulerTop = rowsTop + sorted.length * ROW_H + 6;
  const height = rulerTop + RULER_H;
  const cx = x(year);
  // Bei wenig Platz nur jede zweite oder dritte Jahreszahl beschriften
  const labelEvery = width < 560 ? 3 : width < 820 ? 2 : 1;

  const scrubTo = (e: PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    onYear(normalizeYear(x.invert(e.clientX - rect.left)));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const y = parseYear(input);
    if (y === null) {
      setInputError(true);
      return;
    }
    onYear(y);
  };

  const rowKey = (id: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectCiv(id);
    }
  };

  return (
    <section className="zeittafel" aria-label="Zeittafel">
      <div className="zt-head">
        <button type="button" className="zt-play" onClick={onTogglePlay} aria-label={playing ? 'Anhalten' : 'Abspielen'}>
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="4" width="5" height="16" fill="currentColor" />
              <rect x="14" y="4" width="5" height="16" fill="currentColor" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 4v16l13-8z" fill="currentColor" />
            </svg>
          )}
        </button>
        <h2>Zeittafel</h2>
        <label className="zt-slider">
          <span className="sr-only">Jahr wählen</span>
          <input
            type="range"
            min={MIN_YEAR}
            max={MAX_YEAR}
            step={1}
            value={year}
            onChange={(e) => onYear(normalizeYear(Number(e.target.value)))}
          />
        </label>
        <form className="zt-jump" onSubmit={submit}>
          <label htmlFor="jahr-eingabe">Gehe zu</label>
          <input
            id="jahr-eingabe"
            value={input}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setInput(e.target.value);
              setInputError(false);
            }}
            aria-invalid={inputError}
            aria-describedby="jahr-hinweis"
          />
          <span id="jahr-hinweis" className={inputError ? 'zt-error' : 'sr-only'}>
            {inputError ? 'Bitte ein Jahr wie „44 v. Chr.“ oder „1066“' : 'Jahr wie „44 v. Chr.“ oder „1066“ eingeben'}
          </span>
        </form>
      </div>

      <div ref={wrapRef} className="zt-chart">
        <svg width={width} height={height} role="group" aria-label="Zeittafel der Zivilisationen">
          {/* Achse oben */}
          {TICKS.map((t, i) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={AXIS_H - 4} y2={rulerTop} className="zt-grid" />
              {i % labelEvery === 0 && (
                <text x={x(t)} y={AXIS_H - 10} className="zt-tick" textAnchor="middle">
                  {formatYearShort(t)}
                </text>
              )}
            </g>
          ))}
          <rect
            x={LABEL_W}
            y={0}
            width={width - LABEL_W - PAD_R}
            height={AXIS_H}
            className="zt-scrub"
            onPointerDown={(e) => {
              scrubbing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrubTo(e);
            }}
            onPointerMove={(e) => scrubbing.current && scrubTo(e)}
            onPointerUp={() => (scrubbing.current = false)}
          />

          {/* Zivilisationen */}
          {sorted.map((c, i) => {
            const y0 = rowsTop + i * ROW_H;
            const sel = c.id === selectedCiv;
            const active = c.from <= year && year <= c.to;
            return (
              <g
                key={c.id}
                role="button"
                tabIndex={0}
                aria-pressed={sel}
                aria-label={`${c.name}, ${formatSpan(c.from, c.to, c.fromApprox)}`}
                className={`zt-row${sel ? ' is-selected' : ''}`}
                onClick={() => onSelectCiv(c.id)}
                onKeyDown={rowKey(c.id)}
              >
                <rect x={0} y={y0} width={width} height={ROW_H} className="zt-rowbg" />
                <text x={8} y={y0 + ROW_H / 2 + 5} className={`zt-name${active ? '' : ' is-past'}`}>
                  {c.name}
                </text>
                <rect
                  x={x(c.from)}
                  y={y0 + 8}
                  width={Math.max(2, x(c.to) - x(c.from))}
                  height={11}
                  fill={c.color}
                  className="zt-bar"
                  strokeWidth={sel ? 2 : 0.8}
                  opacity={active || sel ? 1 : 0.55}
                />
              </g>
            );
          })}

          {/* Lineal mit Jahresmarke */}
          <line x1={LABEL_W} x2={width - PAD_R} y1={rulerTop} y2={rulerTop} className="zt-ruler" />
          {TICKS.map((t) => (
            <line key={t} x1={x(t)} x2={x(t)} y1={rulerTop} y2={rulerTop + 7} className="zt-ruler" />
          ))}
          <line x1={cx} x2={cx} y1={AXIS_H - 6} y2={rulerTop + 4} className="zt-cursor" />
          <text
            x={Math.min(Math.max(cx, LABEL_W + 80), width - PAD_R - 80)}
            y={rulerTop + 28}
            textAnchor="middle"
            className="zt-cursor-label"
          >
            ▲ Anno {formatYear(year)}
          </text>
          <rect
            x={LABEL_W}
            y={rulerTop - 6}
            width={width - LABEL_W - PAD_R}
            height={RULER_H}
            className="zt-scrub"
            onPointerDown={(e) => {
              scrubbing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrubTo(e);
            }}
            onPointerMove={(e) => scrubbing.current && scrubTo(e)}
            onPointerUp={() => (scrubbing.current = false)}
          />
        </svg>
      </div>
    </section>
  );
}
