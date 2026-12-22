// Kartenstil wählen: je Stil eine kleine Vorschau aus Meer, Land und einem Staat. Am Desktop klappt die Wahl
// unter einem Knopf neben der Sprache auf, auf dem Handy steht sie im Menü.
import { useEffect, useRef, useState } from 'react';
import { t } from '../lib/history';
import { tx } from '../lib/lang';
import { setMapStyle, STYLES } from '../theme';
import { useMapStyle } from './useMapStyle';

export function StyleOptions({ onPick }: { onPick?: () => void }) {
  const current = useMapStyle();
  return (
    <div className="style-options" role="radiogroup" aria-label={tx('Kartenstil', 'Map style')}>
      {STYLES.map((s) => {
        const state = s.fill(1, 'mid');
        const big = s.fill(4, 'big');
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={s.id === current.id}
            className="style-option"
            onClick={() => {
              setMapStyle(s.id);
              onPick?.();
            }}
          >
            <span className="style-preview" aria-hidden="true" style={{ background: s.sea }}>
              <span className="style-land" style={{ background: s.land }} />
              <span className="style-big" style={{ background: big.fill, borderColor: big.stroke }} />
              <span className="style-state" style={{ background: state.fill, borderColor: state.stroke }} />
              <span className="style-label" style={{ color: s.ink, fontFamily: s.labelFont }}>
                Aa
              </span>
            </span>
            {t(s.name)}
          </button>
        );
      })}
    </div>
  );
}

/** Desktop: kleiner Knopf neben der Sprache, darunter die Auswahl. */
export function StyleSwitch() {
  const current = useMapStyle();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="style-switch" ref={ref}>
      <button
        type="button"
        className="lang-switch"
        aria-expanded={open}
        title={tx(`Kartenstil wählen, jetzt: ${t(current.name)}`, `Choose map style, now: ${t(current.name)}`)}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l9 5-9 5-9-5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M3 13l9 5 9-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        {tx('Kartenstil', 'Map style')}
      </button>
      {open && (
        <div className="style-pop card">
          <p className="style-pop-title">{tx('Kartenstil', 'Map style')}</p>
          <StyleOptions onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
