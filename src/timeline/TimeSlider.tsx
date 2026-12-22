import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ERAS, eraIndex, yearToPos, posToYear } from '../lib/eras';
import { tx } from '../lib/lang';
import { formatYear, MAX_YEAR, MIN_YEAR, parseYear, stepYear } from '../lib/year';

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
  /** Handy: Abschnitte als schmale Leiste, darunter Anfang, aktueller Abschnitt und Ende; ohne Kurve und Eingabefeld. */
  compact?: boolean;
}

/** Kurzform für die Marke am Regler: „1250“ oder „500 v. Chr.“. */
const bubbleText = (y: number) => (y < 0 ? formatYear(y) : String(y));

export function TimeSlider({ year, onYear, onJump, playing, hold, onTogglePlay, activity, above, marks, activeMark, onMark, compact }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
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
  const era = eraIndex(year);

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
            aria-valuetext={`${formatYear(year)}, ${tx('Abschnitt', 'section')} ${ERAS[era].label}`}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              scrubbing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrubTo(e);
            }}
            onPointerMove={(e) => scrubbing.current && scrubTo(e)}
            onPointerUp={() => (scrubbing.current = false)}
            onPointerCancel={() => (scrubbing.current = false)}
          >
            {!compact && (
              <svg className="slider-curve" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
                <path d={curve} />
              </svg>
            )}
            <div className="slider-eras" aria-hidden="true">
              {ERAS.map((e, i) => (
                <div key={e.label} className={`slider-era${i === era ? ' is-current' : ''}`} style={{ width: `${e.weight}%` }}>
                  {e.label}
                </div>
              ))}
            </div>
            <div className="slider-thumb" style={{ left: `${pos * 100}%` }} aria-hidden="true">
              <div className="slider-bubble" style={{ transform: `translateX(${bubbleShift})` }}>
                {bubbleText(year)}
              </div>
            </div>
          </div>
          {compact && (
            <div className="slider-ends" aria-hidden="true">
              <span>{formatYear(MIN_YEAR)}</span>
              <span className="slider-ends-era">{ERAS[era].label}</span>
              <span>{tx('heute', 'today')}</span>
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
              {tx('Grenzen', 'Borders')}: <a href="https://github.com/Seshat-Global-History-Databank/cliopatria">Cliopatria</a>, CC BY
              4.0 · {tx('Küsten', 'Coastlines')}: Natural Earth
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
