import { useCallback, useEffect, useMemo, useState } from 'react';
import { activeRows, loadAtlas, type Atlas, type PolityRow } from './lib/data';
import { readUrl, writeUrl, type Selection } from './lib/url';
import { formatSpan, formatYear, MAX_YEAR, normalizeYear, stepYear } from './lib/year';
import { AtlasMap } from './map/AtlasMap';
import { InfoPanel } from './panel/InfoPanel';
import { Zeittafel } from './timeline/Zeittafel';

const START_YEAR = 117;

export default function App() {
  const initial = useMemo(() => readUrl(START_YEAR), []);
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYearRaw] = useState(initial.year);
  const [selection, setSelection] = useState<Selection>(initial.selection);
  const [playing, setPlaying] = useState(false);

  const setYear = useCallback((y: number) => setYearRaw(normalizeYear(y)), []);

  useEffect(() => {
    loadAtlas()
      .then(setAtlas)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => writeUrl({ year, selection }), 150);
    return () => clearTimeout(t);
  }, [year, selection]);

  // Abspielen: 4 Jahre pro Bild, bei „Bewegung reduzieren“ in großen Sprüngen
  useEffect(() => {
    if (!playing) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setInterval(
      () =>
        setYearRaw((y) => {
          if (y >= MAX_YEAR) {
            setPlaying(false);
            return y;
          }
          return stepYear(y, reduce ? 50 : 4);
        }),
      reduce ? 700 : 60,
    );
    return () => window.clearInterval(id);
  }, [playing]);

  // Pfeiltasten verschieben das Jahr (mit Umschalt in Zehnerschritten)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [role="button"], button')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const d = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1);
        setYearRaw((y) => stepYear(y, d));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const active = useMemo(() => (atlas ? activeRows(atlas.rows, year) : []), [atlas, year]);

  const civName = useMemo(() => new Map(atlas?.civs.map((c) => [c.id, c.name]) ?? []), [atlas]);
  const labelFor = useCallback((r: PolityRow) => (r.civ ? (civName.get(r.civ) ?? r.name) : r.name), [civName]);
  const spanFor = useCallback(
    (name: string) => {
      const p = atlas?.polities.get(name);
      return p ? formatSpan(p.from, p.to) : '';
    },
    [atlas],
  );

  const areaCount = active.filter((r) => !r.relation).length;

  return (
    <div className="app">
      <header className="app-head">
        <div className="brand">
          <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <line x1="12" y1="1" x2="12" y2="23" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="12" r="2" fill="currentColor" />
          </svg>
          <div>
            <h1>Erascope</h1>
            <p>Atlas der Reiche und Zeiten</p>
          </div>
        </div>
        <div className="year-display" aria-live="polite">
          <span className="year-anno">Anno</span>
          <span className="year-num">{formatYear(year)}</span>
          {atlas && (
            <span className="year-count">
              {areaCount} {areaCount === 1 ? 'Reich' : 'Reiche'} auf der Karte
            </span>
          )}
        </div>
      </header>

      <main className="app-main">
        <section className="map-frame" aria-label="Karte">
          {atlas ? (
            <>
              {atlas.sample && (
                <p className="banner">
                  Beispieldaten: nur elf grob gezeichnete Reiche. Führe <code>npm run data</code> aus, um die echten
                  Grenzen aus Cliopatria zu laden.
                </p>
              )}
              <AtlasMap
                land={atlas.land}
                rows={active}
                selectedName={selection?.kind === 'polity' ? selection.name : undefined}
                selectedCiv={selection?.kind === 'civ' ? selection.id : undefined}
                labelFor={labelFor}
                spanFor={spanFor}
                onPick={(name) => setSelection(name ? { kind: 'polity', name } : null)}
                ariaLabel={`Weltkarte im Jahr ${formatYear(year)} mit ${areaCount} Reichen`}
              />
            </>
          ) : (
            <p className="map-status">{error ? `Fehler: ${error}` : 'Lade Atlas …'}</p>
          )}
        </section>
        {atlas && (
          <InfoPanel
            atlas={atlas}
            year={year}
            active={active}
            selection={selection}
            onSelect={setSelection}
            onYear={setYear}
            labelFor={labelFor}
          />
        )}
      </main>

      {atlas && (
        <Zeittafel
          civs={atlas.civs}
          year={year}
          onYear={setYear}
          selectedCiv={selection?.kind === 'civ' ? selection.id : undefined}
          onSelectCiv={(id) => setSelection({ kind: 'civ', id })}
          playing={playing}
          onTogglePlay={() => {
            if (!playing && year >= MAX_YEAR) setYear(-3000);
            setPlaying((p) => !p);
          }}
        />
      )}

      <footer className="app-foot">
        Grenzen: <a href="https://github.com/Seshat-Global-History-Databank/cliopatria">Cliopatria</a>, Seshat Global
        History Databank (CC BY 4.0) · Küsten: Natural Earth über world-atlas · Texte: Wikipedia (CC BY-SA). Historische
        Grenzen sind Näherungen.
      </footer>
    </div>
  );
}
