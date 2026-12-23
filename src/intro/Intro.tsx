// Der Startbildschirm in zwei Schritten: erst der Titel, ein Klick, dann die Frage nach dem Jahr. Er braucht keine
// Kartendaten; die laden dahinter, und wer früher wählt, sieht die Karte, sobald sie da ist.
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { Stop } from '../lib/documentary';
import { t } from '../lib/history';
import { tx } from '../lib/lang';
import { MAX_YEAR, MIN_BORN, MIN_YEAR, validBorn } from '../lib/year';
import { KindIcon } from '../ui/KindIcon';
import { LangSwitch } from '../ui/LangSwitch';
import { LoadFailed } from '../ui/LoadStatus';
import { BACKDROP_DELAY_MS, BACKDROP_MS, BACKDROPS, introImage, introYear, MOMENTS, readYear } from './moments';

export type IntroChoice =
  | { type: 'year'; year: number }
  | { type: 'chapter'; key: string }
  | { type: 'present' }
  | { type: 'tour' }
  | { type: 'born'; born: number }
  | { type: 'search' }
  | { type: 'close' };

interface Props {
  /** Die Kapitel der Weltgeschichte, für Titel und Ziel der Momente. */
  stops: Stop[];
  /** Die Kartendaten sind da: Der Balken ist voll, und die übrigen Hintergründe dürfen laden. */
  ready: boolean;
  /** Über das Logo zurückgeholt: Dahinter steht schon eine Karte, zu der ein Knopf zurückführt. */
  reopened: boolean;
  /** Wohin „Starten“ führt: zur Frage nach dem Jahr, oder zur Ansicht eines geteilten Links. */
  startTo: 'pick' | 'view';
  /** Die Kartendaten kamen nicht: Der Bildschirm sagt es selbst, statt den Fehler hinter sich zu verbergen. */
  failed: 'network' | 'missing' | null;
  onRetry: () => void;
  /** Ausgewählt: Der Bildschirm blendet aus und nimmt keine Klicks mehr an. */
  leaving: boolean;
  onChoose: (choice: IntroChoice) => void;
}

/** Das Zeichen von Erascope: ein Kreis, durch den die Zeit als Linie läuft. */
function Mark({ size }: { size: number }) {
  return (
    <svg className="intro-mark" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <line x1="12" y1="1" x2="12" y2="23" />
    </svg>
  );
}

const Arrow = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M5 12h14M13 6l6 6-6 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Die Karten hinter dem Titel: Rom 117 sofort, die übrigen erst, wenn die erste Karte steht, damit sie ihr keine
 * Leitung und keine Zeit wegnehmen. Alle sechs Sekunden blendet die nächste über die vorige; bei „Bewegung reduzieren“ bleibt
 * Rom stehen.
 */
function useBackdrops(ready: boolean) {
  const [loaded, setLoaded] = useState<number[]>([BACKDROPS[0]]);
  const [shown, setShown] = useState({ now: BACKDROPS[0], before: BACKDROPS[0] });
  const order = BACKDROPS.filter((y) => loaded.includes(y));
  const orderRef = useRef(order);
  orderRef.current = order;

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    let idle = 0;
    const load = () => {
      for (const y of BACKDROPS.slice(1)) {
        const img = new Image();
        img.src = introImage(y);
        img.decode().then(
          () => {
            if (alive) setLoaded((l) => (l.includes(y) ? l : [...l, y]));
          },
          // Ohne dieses Bild wechselt der Hintergrund eben zwischen den übrigen
          () => {},
        );
      }
    };
    // Erst wenn die erste Karte gezeichnet ist und der Browser Luft hat; der erste Wechsel kommt ohnehin später
    const wait = window.setTimeout(() => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(load, { timeout: 2000 });
      else load();
    }, BACKDROP_DELAY_MS);
    return () => {
      alive = false;
      window.clearTimeout(wait);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [ready]);

  const cycles = order.length > 1;
  useEffect(() => {
    if (!cycles) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const id = window.setInterval(() => {
      if (reduce.matches) return;
      setShown(({ now }) => {
        const list = orderRef.current;
        return { now: list[(list.indexOf(now) + 1) % list.length], before: now };
      });
    }, BACKDROP_MS);
    return () => window.clearInterval(id);
  }, [cycles]);

  return { order, ...shown };
}

export function Intro({ stops, ready, reopened, startTo, failed, onRetry, leaving, onChoose }: Props) {
  const [step, setStep] = useState<'title' | 'pick'>('title');
  const rootRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLInputElement>(null);
  const [bornOpen, setBornOpen] = useState(false);
  const backdrop = useBackdrops(ready);
  const next = useCallback(() => {
    if (startTo === 'view') onChoose({ type: 'close' });
    else setStep('pick');
  }, [startTo, onChoose]);

  // Beim Titel hält der Bildschirm selbst den Fokus, ohne Ring über „Starten“; dann steht er im Jahresfeld. Auf dem
  // Handy nicht im Feld, sonst schiebt sich die Tastatur über die Momente.
  useEffect(() => {
    if (step === 'title') rootRef.current?.focus();
    else if (window.matchMedia('(pointer: fine)').matches) yearRef.current?.focus();
  }, [step]);

  // Enter auf dem Titel führt weiter. Escape führt ohne Wahl zur Karte; ein offenes Geburtsjahr schließt es zuerst.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (leaving) return;
      if (e.key === 'Enter' && step === 'title' && !(e.target as HTMLElement).closest('button, a, input')) {
        e.preventDefault();
        next();
        return;
      }
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (bornOpen) setBornOpen(false);
      else onChoose({ type: 'close' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, bornOpen, leaving, onChoose, next]);

  const close = reopened && (
    <button type="button" className="intro-close" onClick={() => onChoose({ type: 'close' })}>
      {tx('Zurück zur Karte', 'Back to the map')}
      <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    </button>
  );

  // Ohne Karte führt keine Wahl weit: Der Fehler steht an der Stelle von „Starten“ und über der Frage nach dem Jahr
  const failure = failed && (
    <div className="intro-failed" role="alert" onClick={(e) => e.stopPropagation()}>
      <LoadFailed error={failed} onRetry={onRetry} heading="h2" />
    </div>
  );

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`intro${leaving ? ' is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={tx('Erascope, Startbildschirm', 'Erascope, start screen')}
    >
      {step === 'title' ? (
        // Ein Klick irgendwo führt weiter; der Knopf ist der Weg für Tastatur und Vorleser
        <div className="intro-step intro-title" onClick={next}>
          <div className="intro-bg" aria-hidden="true">
            {backdrop.order.map((y) => (
              <img
                key={y}
                src={introImage(y)}
                alt=""
                decoding="async"
                fetchPriority={y === BACKDROPS[0] ? 'high' : 'low'}
                className={y === backdrop.now ? 'is-now' : y === backdrop.before ? 'is-before' : undefined}
              />
            ))}
          </div>
          <div className="intro-veil" aria-hidden="true" />
          <div className="intro-corner" onClick={(e) => e.stopPropagation()}>
            <LangSwitch className="intro-lang" />
            {close}
          </div>
          <div className="intro-hero">
            <Mark size={52} />
            <h1 className="intro-name">Erascope</h1>
            <p className="intro-tagline">
              {tx('Weltgeschichte auf einer Karte, Jahr für Jahr', 'World history on one map, year by year')}
            </p>
            {failure || (
              <button
                type="button"
                className="intro-start"
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
              >
                {tx('Starten', 'Start')}
                <Arrow />
              </button>
            )}
          </div>
          <p className="intro-shown" aria-hidden="true">
            <KindIcon kind="year" size={14} />
            <span key={backdrop.now}>{introYear(backdrop.now)}</span>
          </p>
        </div>
      ) : (
        <Pick
          stops={stops}
          onChoose={onChoose}
          onHome={() => setStep('title')}
          bornOpen={bornOpen}
          setBornOpen={setBornOpen}
          yearRef={yearRef}
          close={close}
          failure={failure}
        />
      )}
      <div className={`intro-progress${ready || failed ? ' is-done' : ''}`} aria-hidden="true">
        <span />
      </div>
    </div>
  );
}

interface PickProps {
  stops: Stop[];
  onChoose: (choice: IntroChoice) => void;
  onHome: () => void;
  bornOpen: boolean;
  setBornOpen: (open: boolean) => void;
  yearRef: RefObject<HTMLInputElement | null>;
  close: ReactNode;
  failure: ReactNode;
}

/** Zweiter Schritt: ein Jahr eingeben oder einen Moment wählen; darunter die anderen Wege hinein. */
function Pick({ stops, onChoose, onHome, bornOpen, setBornOpen, yearRef, close, failure }: PickProps) {
  const id = useId();
  const [value, setValue] = useState('');
  const [bc, setBc] = useState(false);
  const [error, setError] = useState(false);
  const [born, setBorn] = useState('');
  const [bornError, setBornError] = useState(false);
  const bornRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (bornOpen) bornRef.current?.focus();
  }, [bornOpen]);

  const go = (e: FormEvent) => {
    e.preventDefault();
    const y = readYear(value, bc);
    if (y === null) {
      setError(true);
      yearRef.current?.focus();
      return;
    }
    onChoose({ type: 'year', year: y });
  };

  const showBorn = (e: FormEvent) => {
    e.preventDefault();
    const y = Number(born.trim());
    if (!/^\d{4}$/.test(born.trim()) || !validBorn(y)) {
      setBornError(true);
      bornRef.current?.focus();
      return;
    }
    onChoose({ type: 'born', born: y });
  };

  return (
    <div className="intro-step intro-pick">
      <header className="intro-bar">
        <button
          type="button"
          className="intro-home"
          onClick={onHome}
          title={tx('Zum Titel', 'Back to the title')}
          aria-label={tx('Erascope, zum Titel', 'Erascope, back to the title')}
        >
          <Mark size={24} />
          <span>Erascope</span>
        </button>
        <div className="intro-corner">
          <LangSwitch className="intro-lang" />
          {close}
        </div>
      </header>

      <main className="intro-main">
        {failure}
        <h1 className="intro-ask">{tx('In welches Jahr willst du?', 'Which year do you want to see?')}</h1>
        <form className="intro-form" onSubmit={go} noValidate>
          <label className="sr-only" htmlFor={`${id}-year`}>
            {tx('Jahr', 'Year')}
          </label>
          <input
            ref={yearRef}
            id={`${id}-year`}
            className="intro-year"
            inputMode="numeric"
            autoComplete="off"
            placeholder="1492"
            value={value}
            aria-invalid={error || undefined}
            aria-describedby={`${id}-range`}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
            }}
          />
          <div className="intro-era" role="group" aria-label={tx('Zeitrechnung', 'Era')}>
            <button type="button" aria-pressed={bc} onClick={() => setBc(true)}>
              {tx('v. Chr.', 'BC')}
            </button>
            <button type="button" aria-pressed={!bc} onClick={() => setBc(false)}>
              {tx('n. Chr.', 'AD')}
            </button>
          </div>
          <button type="submit" className="intro-go">
            {tx('Los', 'Go')}
            <Arrow />
          </button>
        </form>
        <p id={`${id}-range`} className={`intro-range${error ? ' is-error' : ''}`} aria-live="polite">
          {error
            ? tx('Gib ein Jahr ein, etwa 1492 oder 44 v. Chr.', 'Enter a year, like 1492 or 44 BC.')
            : tx(
                `${introYear(MIN_YEAR)} bis ${introYear(MAX_YEAR)}`,
                `${introYear(MIN_YEAR)} to ${introYear(MAX_YEAR)}`,
              )}
        </p>

        <h2 className="intro-or">{tx('Oder wähle einen Moment', 'Or pick a moment')}</h2>
        <ul className="intro-moments">
          {MOMENTS.map((m) => {
            const stop = m.chapter ? stops.find((s) => s.key === m.chapter) : undefined;
            if (m.chapter && !stop) return null;
            return (
              <li key={m.year}>
                <button
                  type="button"
                  className="intro-moment"
                  onClick={() => onChoose(stop ? { type: 'chapter', key: stop.key } : { type: 'present' })}
                >
                  <span className="intro-moment-img">
                    <img src={introImage(m.year)} alt="" decoding="async" />
                  </span>
                  <span className="intro-moment-text">
                    <span className="intro-moment-year">{introYear(m.year)}</span>
                    <span className="intro-moment-title">
                      {stop ? t(stop.title) : tx('Die Staaten der Gegenwart', 'The states of today')}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </main>

      <footer className="intro-more">
        <button type="button" className="intro-pill" onClick={() => onChoose({ type: 'tour' })}>
          <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4.5v15l12.5-7.5Z" fill="currentColor" />
          </svg>
          {tx('Geführte Tour', 'Guided tour')}
        </button>
        {bornOpen ? (
          <form className="intro-pill intro-born" onSubmit={showBorn} noValidate>
            <span className="intro-life" aria-hidden="true">
              <KindIcon kind="life" size={16} />
            </span>
            <label htmlFor={`${id}-born`}>{tx('Dein Geburtsjahr', 'Your birth year')}</label>
            <input
              ref={bornRef}
              id={`${id}-born`}
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              placeholder="2012"
              value={born}
              aria-invalid={bornError || undefined}
              aria-describedby={bornError ? `${id}-born-error` : undefined}
              onChange={(e) => {
                setBorn(e.target.value);
                setBornError(false);
              }}
            />
            <button type="submit">{tx('Zeigen', 'Show')}</button>
            {bornError && (
              <span id={`${id}-born-error`} className="intro-born-error" role="alert">
                {tx(`Ein Jahr von ${MIN_BORN} bis ${MAX_YEAR}`, `A year from ${MIN_BORN} to ${MAX_YEAR}`)}
              </span>
            )}
          </form>
        ) : (
          <button type="button" className="intro-pill" onClick={() => setBornOpen(true)}>
            <span className="intro-life" aria-hidden="true">
              <KindIcon kind="life" size={16} />
            </span>
            {tx('Was war, als du geboren wurdest?', 'What happened since you were born?')}
          </button>
        )}
        <button type="button" className="intro-pill" onClick={() => onChoose({ type: 'search' })}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          {tx('Suchen', 'Search')}
        </button>
      </footer>
    </div>
  );
}
