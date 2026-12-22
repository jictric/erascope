import type { Stop } from '../lib/documentary';
import { t } from '../lib/history';
import { formatYear } from '../lib/year';

interface Props {
  stop: Stop;
  index: number;
  count: number;
  /** Beim Folgen: der Name der Zivilisation, sonst geht es um die Weltgeschichte. */
  followName?: string;
  /** Steht beim Abspielen am Halt: der Balken zeigt, wann es weitergeht. */
  holding: boolean;
  playing: boolean;
  holdFor: number;
  onPrev: () => void;
  onNext: () => void;
  /** Nicht warten: ab hier weiter abspielen. */
  onContinue: () => void;
  /** Mehr dazu im Panel. */
  onMore?: () => void;
  onClose: () => void;
}

export function Caption({ stop, index, count, followName, holding, playing, holdFor, onPrev, onNext, onContinue, onMore, onClose }: Props) {
  const where = followName ? `${followName} · Phase ${index + 1} von ${count}` : `Kapitel ${index + 1} von ${count}`;
  return (
    <section className="caption card" aria-live="polite" aria-label="Untertitel">
      <p className="caption-eyebrow">
        <span className="caption-year">{formatYear(stop.year)}</span> · {where}
      </p>
      <h2 className="caption-title">{t(stop.title)}</h2>
      <p className="caption-text">{t(stop.text)}</p>
      <div className="caption-foot">
        <button type="button" className="caption-nav" onClick={onPrev} disabled={index === 0} aria-label="Voriges Kapitel">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" className="caption-nav" onClick={onNext} disabled={index >= count - 1} aria-label="Nächstes Kapitel">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className={`caption-bar${holding ? '' : ' is-idle'}`} aria-hidden="true">
          {holding && (
            <span
              key={`${stop.key}:${holdFor}`}
              style={{ animationDuration: `${holdFor}ms`, animationPlayState: playing ? 'running' : 'paused' }}
            />
          )}
        </div>
        <button type="button" className="caption-go" onClick={onContinue} title="Nicht warten, ab hier weiter abspielen">
          <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4.5v15l13-7.5z" fill="currentColor" />
          </svg>
          Weiter
        </button>
        {onMore && (
          <button type="button" className="caption-more" onClick={onMore}>
            Mehr dazu
          </button>
        )}
      </div>
      <button type="button" className="caption-close" aria-label="Untertitel schließen" onClick={onClose}>
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </button>
    </section>
  );
}
