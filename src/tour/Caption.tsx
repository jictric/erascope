import { useEffect, useState } from 'react';
import type { Stop } from '../lib/documentary';
import { t } from '../lib/history';
import { tx } from '../lib/lang';
import { formatYear } from '../lib/year';

interface Props {
  stop: Stop;
  index: number;
  count: number;
  /** Beim Folgen: der Name der Zivilisation, sonst geht es um die Weltgeschichte. */
  followName?: string;
  /** Steht beim Abspielen am Halt: Es geht von selbst oder mit dem Play-Knopf weiter, ohne Schließen. */
  holding: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** Maus oder Tastatur verweilen auf dem Untertitel: Der Halt wartet so lange. */
  onLinger: (on: boolean) => void;
  /** Mehr dazu im Panel. */
  onMore?: () => void;
  onClose: () => void;
}

export function Caption({ stop, index, count, followName, holding, onPrev, onNext, onLinger, onMore, onClose }: Props) {
  const where = followName
    ? `${followName} · ${tx(`Phase ${index + 1} von ${count}`, `Phase ${index + 1} of ${count}`)}`
    : tx(`Kapitel ${index + 1} von ${count}`, `Chapter ${index + 1} of ${count}`);
  const [hover, setHover] = useState(false);
  const [keys, setKeys] = useState(false);
  const lingering = hover || keys;
  useEffect(() => onLinger(lingering), [lingering, onLinger]);
  // Verschwindet der Untertitel unter der Maus, wartet der nächste Halt nicht mit
  useEffect(() => () => onLinger(false), [onLinger]);

  return (
    <section
      className="caption card"
      aria-live="polite"
      aria-label={tx('Untertitel', 'Caption')}
      onPointerEnter={(e) => setHover(e.pointerType === 'mouse')}
      onPointerLeave={() => setHover(false)}
      onFocus={(e) => setKeys(e.target.matches(':focus-visible'))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKeys(false);
      }}
    >
      <p className="caption-eyebrow">
        <span className="caption-year">{formatYear(stop.year)}</span> · {where}
      </p>
      <h2 className="caption-title">{t(stop.title)}</h2>
      {/* Beim Folgen steht der Text der Phase schon im Panel */}
      {!followName && <p className="caption-text">{t(stop.text)}</p>}
      <div className="caption-foot">
        <button
          type="button"
          className="caption-nav"
          onClick={onPrev}
          disabled={index === 0}
          aria-label={tx('Voriges Kapitel', 'Previous chapter')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M15 5l-7 7 7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          className="caption-nav"
          onClick={onNext}
          disabled={index >= count - 1}
          aria-label={tx('Nächstes Kapitel', 'Next chapter')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M9 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {onMore && (
          <button type="button" className="caption-more" onClick={onMore}>
            {tx('Mehr dazu', 'More')}
          </button>
        )}
      </div>
      {!holding && (
        <button
          type="button"
          className="caption-close"
          aria-label={tx('Untertitel schließen', 'Close caption')}
          onClick={onClose}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </section>
  );
}
