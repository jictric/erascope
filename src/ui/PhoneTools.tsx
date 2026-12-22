// Handy: Suche und Menü als zwei Knöpfe oben rechts. Die Suche legt sich beim Öffnen über die ganze Breite,
// das Menü sammelt, was auf dem Desktop als Schalter in der Kopfzeile steht, dazu Sprache und Quellen.
import { useEffect, type ReactNode } from 'react';
import { tx } from '../lib/lang';
import { LangSwitch } from './LangSwitch';
import { StyleOptions } from './StyleSwitch';

interface Props {
  searchOpen: boolean;
  menuOpen: boolean;
  onSearch: (open: boolean) => void;
  onMenu: (open: boolean) => void;
  /** Das Suchfeld, so wie es auf dem Desktop oben steht. */
  search: ReactNode;
  showMoments: boolean;
  onToggleMoments: () => void;
  /** Öffnet die Zeitleiste (die Ströme) als Ebene über der ganzen Ansicht. */
  onStreams: () => void;
}

export function PhoneTools({
  searchOpen,
  menuOpen,
  onSearch,
  onMenu,
  search,
  showMoments,
  onToggleMoments,
  onStreams,
}: Props) {
  // Escape schließt zuerst das Menü; vor dem Panel, darum in der Einfangphase
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onMenu(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [menuOpen, onMenu]);

  if (searchOpen) {
    return (
      <div className="phone-search">
        {search}
        <button type="button" className="phone-cancel" onClick={() => onSearch(false)}>
          {tx('Abbrechen', 'Cancel')}
        </button>
      </div>
    );
  }
  return (
    <>
      <div className="phone-tools">
        <button
          type="button"
          className="phone-btn card"
          aria-label={tx('Suche nach Reichen, Personen, Orten, Jahren', 'Search empires, people, places, years')}
          onClick={() => {
            onMenu(false);
            onSearch(true);
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM16 16l5 5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <button
          type="button"
          className="phone-btn card"
          aria-label={tx('Menü', 'Menu')}
          aria-expanded={menuOpen}
          onClick={() => onMenu(!menuOpen)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3l9 5-9 5-9-5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M3 13l9 5 9-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {menuOpen && (
        <>
          <div className="phone-backdrop" aria-hidden="true" onClick={() => onMenu(false)} />
          <div className="phone-menu card" role="dialog" aria-label={tx('Menü', 'Menu')}>
            <button type="button" className="phone-menu-item" aria-pressed={showMoments} onClick={onToggleMoments}>
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M5 9h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 9V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="grow">{tx('Zur selben Zeit', 'At the same time')}</span>
              <span className="phone-switch" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="phone-menu-item"
              onClick={() => {
                onMenu(false);
                onStreams();
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M3 7c3 0 4-2 7-2s4 3 7 3 3-1 4-1M3 12c3 0 4 1 7 1s4-2 7-2 3 1 4 1M3 17c3 0 4-1 7-1s4 2 7 2 3-1 4-1"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="grow">{tx('Zeitleiste', 'Timeline')}</span>
            </button>
            <LangSwitch className="phone-menu-item" />
            <div className="phone-menu-styles">
              <p className="phone-menu-label">{tx('Kartenstil', 'Map style')}</p>
              <StyleOptions />
            </div>
            <p className="phone-credit">
              {tx('Grenzen', 'Borders')}:{' '}
              <a href="https://github.com/Seshat-Global-History-Databank/cliopatria">Cliopatria</a>, CC BY 4.0 ·{' '}
              {tx('Küsten', 'Coastlines')}: Natural Earth · {tx('Bezugspunkte', 'Reference points')}: Wikidata
            </p>
          </div>
        </>
      )}
    </>
  );
}
