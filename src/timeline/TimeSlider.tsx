import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { BAND, bandAt, epochSpan, type Epoch } from '../lib/epochs';
import { yearToPos, posToYear } from '../lib/eras';
import { t } from '../lib/history';
import { tx } from '../lib/lang';
import { formatYear, formatYearShort, MAX_YEAR, MIN_YEAR, parseYear, stepYear } from '../lib/year';
import { useWidth } from '../panel/LifeStory';

interface Props {
  year: number;
  /** Beim Ziehen und mit den Pfeiltasten: die Kamera bleibt stehen. */
  onYear: (year: number) => void;
  /** Eingetipptes Jahr: ein Sprung, die Kamera passt die Staaten neu ein. */
  onJump: (year: number) => void;
  playing: boolean;
  /** Steht beim Abspielen an einem Kapitel: Der Knopf heißt „Weiter“, ein Ring zeigt, wann es von selbst weitergeht. */
  hold?: { key: string; ms: number; paused: boolean } | null;
  onTogglePlay: () => void;
  /** Aktivitätskurve, Werte 0 bis 1 über die Reglerbreite. */
  activity: number[];
  /** Fläche über dem Regler, mit derselben Zeitachse (die Ströme). */
  above?: ReactNode;
  /** Kapitel als Marken auf der Zeitachse. */
  marks?: { key: string; year: number; title: string }[];
  activeMark?: number | null;
  onMark?: (i: number) => void;
  /** Handy: Epochen als schmale Leiste, darunter Anfang, aktuelle Epoche und Ende; ohne Kurve und Eingabefeld. */
  compact?: boolean;
  /** Klick auf eine Epoche unter der Kurve (oder auf dem Handy auf ihren Namen): ihr Panel öffnen. */
  onEpoch?: (id: string) => void;
}

/** Die Hauptepochen als Stücke der Reglerbreite, 0 bis 1. */
const SEGMENTS = BAND.map((e) => ({
  e,
  a: yearToPos(Math.max(MIN_YEAR, e.from)),
  b: yearToPos(Math.min(MAX_YEAR, e.to)),
}));

/** Grob geschätzte Breite eines Namens in Pixeln, samt Rand; genau genug, um zwischen Lang- und Kurzform zu wählen. */
const textWidth = (s: string) => s.length * 6.8 + 12;

/** Der volle Name, wo er hinpasst, sonst die Kurzform („Hochkulturen“, „Fr. Neuzeit“). */
function bandLabel(e: Epoch, px: number): string {
  const full = t(e.name);
  return textWidth(full) <= px || !e.short ? full : t(e.short);
}

/** Ein Klick, kein Ziehen: so weit darf sich der Zeiger dabei bewegen. */
const CLICK_PX = 4;

/** Kurzform für die Marke am Regler: „1250“ oder „500 v. Chr.“. */
const bubbleText = (y: number) => (y < 0 ? formatYear(y) : String(y));

export function TimeSlider({
  year,
  onYear,
  onJump,
  playing,
  hold,
  onTogglePlay,
  activity,
  above,
  marks,
  activeMark,
  onMark,
  compact,
  onEpoch,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [bandRef, bandW] = useWidth<HTMLDivElement>();
  // Beginnt ein Druck auf einer Epoche und endet fast an derselben Stelle, war es ein Klick auf sie
  const press = useRef<{ id: string; x: number } | null>(null);
  // Solange jemand tippt, gilt der Entwurf, sonst steht das aktuelle Jahr im Feld
  const [draft, setDraft] = useState<string | null>(null);
  const [inputError, setInputError] = useState(false);
  const scrubbing = useRef(false);
  const input = draft ?? formatYear(year);

  const curve = useMemo(() => {
    if (!activity.length) return '';
    const n = activity.length;
    const pts = activity.map((v, i) => `L${((i / (n - 1)) * 1000).toFixed(1)},${(40 - v * 34).toFixed(1)}`);
    return `M0,40${pts.join('')}L1000,40Z`;
  }, [activity]);

  const pos = yearToPos(year);
  const epoch = bandAt(year);

  const scrubTo = (e: PointerEvent<HTMLDivElement>) => {
    const rect = trackRef.current!.getBoundingClientRect();
    onYear(posToYear((e.clientX - rect.left) / rect.width));
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: 100,
      PageDown: -100,
    };
    if (e.key === 'Home') onYear(MIN_YEAR);
    else if (e.key === 'End') onYear(MAX_YEAR);
    else if (steps[e.key] !== undefined) onYear(stepYear(year, steps[e.key] * (e.shiftKey ? 10 : 1)));
    else return;
    e.preventDefault();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const y = parseYear(input);
    if (y === null) {
      setInputError(true);
      return;
    }
    setDraft(null);
    onJump(y);
  };

  // Die Marke soll an den Rändern nicht aus der Karte ragen
  const bubbleShift = pos > 0.96 ? '-100%' : pos < 0.04 ? '0%' : '-50%';

  return (
    <section className={`slider card${compact ? ' is-compact' : ''}`} aria-label={tx('Zeitregler', 'Time slider')}>
      {above}
      <div className="slider-row">
        <button
          type="button"
          className="slider-play"
          onClick={onTogglePlay}
          aria-label={hold ? tx('Weiter', 'Continue') : playing ? tx('Anhalten', 'Pause') : tx('Abspielen', 'Play')}
          title={hold ? tx('Weiter, ohne zu warten', 'Continue without waiting') : undefined}
        >
          {playing && !hold ? (
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 4v16l13-8z" fill="currentColor" />
            </svg>
          )}
          {hold && (
            <svg className="slider-ring" viewBox="0 0 48 48" aria-hidden="true">
              <circle className="slider-ring-track" cx="24" cy="24" r="22" />
              <circle
                key={`${hold.key}:${hold.ms}`}
                className="slider-ring-fill"
                cx="24"
                cy="24"
                r="22"
                pathLength={100}
                style={{ animationDuration: `${hold.ms}ms`, animationPlayState: hold.paused ? 'paused' : 'running' }}
              />
            </svg>
          )}
        </button>

        <div className="slider-axis">
          <div
            ref={trackRef}
            className="slider-track"
            role="slider"
            tabIndex={0}
            aria-label={tx('Jahr', 'Year')}
            aria-valuemin={MIN_YEAR}
            aria-valuemax={MAX_YEAR}
            aria-valuenow={year}
            aria-valuetext={`${formatYear(year)}, ${t(epoch.name)}`}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              scrubbing.current = true;
              const id = (e.target as HTMLElement).closest<HTMLElement>('[data-epoch]')?.dataset.epoch;
              press.current = id && onEpoch && !compact ? { id, x: e.clientX } : null;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrubTo(e);
            }}
            onPointerMove={(e) => scrubbing.current && scrubTo(e)}
            onPointerUp={(e) => {
              scrubbing.current = false;
              if (press.current && Math.abs(e.clientX - press.current.x) <= CLICK_PX) onEpoch?.(press.current.id);
              press.current = null;
            }}
            onPointerCancel={() => {
              scrubbing.current = false;
              press.current = null;
            }}
          >
            {!compact && (
              <svg className="slider-curve" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
                <path d={curve} />
              </svg>
            )}
            <div className="slider-eras" ref={bandRef} aria-hidden="true">
              {SEGMENTS.map(({ e, a, b }) => (
                <div
                  key={e.id}
                  data-epoch={e.id}
                  className={`slider-era${e === epoch ? ' is-current' : ''}`}
                  style={{ left: `${a * 100}%`, width: `${(b - a) * 100}%` }}
                  title={
                    compact
                      ? undefined
                      : `${t(e.name)}, ${epochSpan(e)}. ${tx('Klicken für mehr über die Epoche', 'Click for more about the epoch')}`
                  }
                >
                  <span className="slider-era-name">{bandLabel(e, (b - a) * bandW)}</span>
                </div>
              ))}
            </div>
            {!compact && (
              <div className="slider-bounds" aria-hidden="true">
                {SEGMENTS.slice(1).map(({ e, a }) => (
                  <span key={e.id} style={{ left: `${a * 100}%` }}>
                    {formatYearShort(e.from)}
                  </span>
                ))}
              </div>
            )}
            <div className="slider-thumb" style={{ left: `${pos * 100}%` }} aria-hidden="true">
              <div className="slider-bubble" style={{ transform: `translateX(${bubbleShift})` }}>
                {bubbleText(year)}
              </div>
            </div>
          </div>
          {compact && (
            <div className="slider-ends" aria-hidden="true">
              <span>{formatYear(MIN_YEAR)}</span>
              {onEpoch ? (
                <button type="button" className="slider-ends-era" onClick={() => onEpoch(epoch.id)}>
                  {t(epoch.name)}
                </button>
              ) : (
                <span className="slider-ends-era">{t(epoch.name)}</span>
              )}
              <span>{formatYearShort(MAX_YEAR)}</span>
            </div>
          )}
          {marks && !compact && (
            <div className="slider-marks" aria-hidden="true">
              {marks.map((m, i) => (
                <button
                  key={m.key}
                  type="button"
                  tabIndex={-1}
                  className={`slider-mark${i === activeMark ? ' is-active' : ''}`}
                  style={{ left: `${yearToPos(m.year) * 100}%` }}
                  title={`${formatYear(m.year)}: ${m.title}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onMark?.(i)}
                />
              ))}
            </div>
          )}
        </div>

        {!compact && (
          <div className="slider-side">
            <form className="slider-jump" onSubmit={submit}>
              <label htmlFor="jahr-eingabe">{tx('Gehe zu Jahr', 'Go to year')}</label>
              <input
                id="jahr-eingabe"
                value={input}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setInputError(false);
                }}
                onBlur={() => {
                  setDraft(null);
                  setInputError(false);
                }}
                aria-invalid={inputError}
                aria-describedby="jahr-hinweis"
              />
              <span id="jahr-hinweis" className={inputError ? 'slider-error' : 'sr-only'}>
                {inputError
                  ? tx('Bitte ein Jahr wie „44 v. Chr.“ oder „1066“', 'Please enter a year like “44 BC” or “1066”')
                  : tx('Jahr wie „44 v. Chr.“ oder „1066“ eingeben', 'Enter a year like “44 BC” or “1066”')}
              </span>
            </form>
            <p className="slider-credit">
              {tx('Grenzen', 'Borders')}:{' '}
              <a href="https://github.com/Seshat-Global-History-Databank/cliopatria">Cliopatria</a>, CC BY 4.0 ·{' '}
              {tx('Küsten', 'Coastlines')}: Natural Earth
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
