import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { changesBetween } from './lib/changes';
import { activeRows, loadAtlas, type Atlas, type PolityRow } from './lib/data';
import { activityCurve, posToYear, yearToPos } from './lib/eras';
import { foundSelection, foundYear, type Found } from './lib/find';
import { civ as civById, ref as refById, t } from './lib/history';
import { civMoment, momentsAt, refMoment, type Moment } from './lib/sametime';
import { readUrl, writeUrl, type Selection } from './lib/url';
import { formatSpan, formatWhen, formatYear, MAX_YEAR, normalizeYear, splitYear, stepYear } from './lib/year';
import { AtlasMap, type CameraRequest, type Insets, type MapMoment } from './map/AtlasMap';
import type { Rect } from './map/draw';
import { InfoPanel } from './panel/InfoPanel';
import { SearchBox } from './search/SearchBox';
import { Streams } from './streams/Streams';
import { TimeSlider } from './timeline/TimeSlider';

/** Erster Besuch: Erascope beginnt in der Gegenwart, von dort reist man zurück. */
const START_YEAR = MAX_YEAR;

/** Freie Kartenfläche zwischen Jahresanzeige oben und Zeitregler unten. */
const INSETS: Insets = { top: 104, right: 20, bottom: 176, left: 20 };
/** Die Ströme machen den Regler höher: Kopfzeile, Abstände und Trennlinie kommen zur Bänderfläche dazu. */
const STREAMS_CHROME = 43;
/** Höhe der Bänderfläche, abhängig von der Fensterhöhe. */
const streamsHeight = (vh: number) => Math.max(200, Math.min(340, Math.round(vh * 0.32)));
/** Breite des Panels samt Abstand. */
const PANEL_INSET = 400;

const HINT_KEY = 'erascope:hint-seen';
const MOMENTS_KEY = 'erascope:moments';

/** Suchfeld und Schalter oben neben der Jahresanzeige. */
const SEARCH_BOX: Rect = [300, 0, 1010, 80];
/** So viele Kandidaten bekommen eine Karte; welche Platz finden, entscheidet die Karte. */
const MOMENT_CANDIDATES = 24;

function toMapMoment(m: Moment, selected: boolean): MapMoment {
  return m.type === 'ref'
    ? { key: m.key, at: m.at, kind: m.ref.kind, title: t(m.ref.name), sub: formatWhen(m.ref.when, m.ref.approx), selected }
    : { key: m.key, at: m.at, kind: 'civ', title: t(m.civ.short ?? m.civ.name), sub: m.phase ? t(m.phase.name) : 'Zivilisation', selected };
}

/** Abspielen: Reglerbreiten pro Sekunde, die ganze Geschichte dauert gut eine Minute. */
const PLAY_SPEED = 0.016;
/** Bei „Bewegung reduzieren“: Schrittweite (Reglerbreite) und Takt in Sekunden. */
const REDUCED_STEP = 0.02;
const REDUCED_STEP_S = 0.7;

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

export default function App() {
  const initial = useMemo(() => readUrl(START_YEAR), []);
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYearRaw] = useState(initial.year);
  const [selection, setSelection] = useState<Selection>(initial.selection);
  const [playing, setPlaying] = useState(false);
  const [camera, setCamera] = useState<CameraRequest>({ seq: 0, target: 'world' });
  const [hint, setHint] = useState(() => {
    try {
      return !localStorage.getItem(HINT_KEY) && !initial.selection;
    } catch {
      return false;
    }
  });
  const [showMoments, setShowMoments] = useState(() => {
    try {
      return localStorage.getItem(MOMENTS_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [streams, setStreams] = useState(false);
  const vp = useViewport();
  const streamsH = streamsHeight(vp.h);
  const insets = useMemo<Insets>(
    () => ({ ...INSETS, bottom: INSETS.bottom + (streams ? streamsH + STREAMS_CHROME : 0) }),
    [streams, streamsH],
  );

  const toggleMoments = useCallback(() => {
    setShowMoments((on) => {
      try {
        localStorage.setItem(MOMENTS_KEY, on ? 'off' : 'on');
      } catch {
        // Dann gilt die Wahl nur bis zum Neuladen
      }
      return !on;
    });
  }, []);

  const closeHint = useCallback(() => {
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      // Ohne Speicher erscheint der Hinweis beim nächsten Mal eben wieder
    }
  }, []);

  const setYear = useCallback((y: number) => setYearRaw(normalizeYear(y)), []);
  const fly = useCallback(
    (target: CameraRequest['target'], fit?: boolean) => setCamera((c) => ({ seq: c.seq + 1, target, fit })),
    [],
  );

  // Der Regler wird höher oder niedriger, die Karte passt sich der neuen Fläche an
  const toggleStreams = useCallback(() => {
    setStreams((on) => !on);
    fly(selection ? 'selection' : 'world');
  }, [fly, selection]);

  useEffect(() => {
    loadAtlas()
      .then(setAtlas)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => writeUrl({ year, selection }), 150);
    return () => clearTimeout(t);
  }, [year, selection]);

  // Wer das Jahr bewegt oder etwas auswählt, braucht den Hinweis nicht mehr
  useEffect(() => {
    if (hint && (year !== initial.year || selection)) closeHint();
  }, [year, selection, hint, initial.year, closeHint]);

  // Abspielen: gleichmäßig über den Regler, nicht gleichmäßig in Jahren, sonst rast es durch die Neuzeit.
  // Im Takt der Bilder statt mit einem Timer, den der Browser nach Eingaben gern zurückstellt.
  const yearRef = useRef(year);
  yearRef.current = year;
  useEffect(() => {
    if (!playing) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pos = yearToPos(yearRef.current);
    let last = yearRef.current;
    let prev = performance.now();
    let wait = 0;
    let raf = 0;
    const tick = (now: number) => {
      const y = yearRef.current;
      if (y >= MAX_YEAR) {
        setPlaying(false);
        return;
      }
      if (y !== last) pos = yearToPos(y); // jemand hat zwischendurch gezogen
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      if (!reduce) pos += PLAY_SPEED * dt;
      else if ((wait += dt) >= REDUCED_STEP_S) {
        // Bei „Bewegung reduzieren“ in ruhigen, großen Schritten
        wait = 0;
        pos += REDUCED_STEP;
      }
      const next = posToYear(pos);
      if (next > y) {
        last = next;
        setYearRaw(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // Pfeiltasten verschieben das Jahr (mit Umschalt in Zehnerschritten), auch ohne Fokus auf dem Regler
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, button, a, [role="slider"]')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const d = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1);
        setYearRaw((y) => stepYear(y, d));
      }
      if (e.key === 'Escape') setSelection(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const active = useMemo(() => (atlas ? activeRows(atlas.rows, year) : []), [atlas, year]);
  const activity = useMemo(() => (atlas ? activityCurve(atlas.changeYears) : []), [atlas]);

  // Zivilisationen mit gemeinsamer Kartenfarbe heißen auf der Karte wie die Zivilisation
  const civLabel = useMemo(
    () => new Map(atlas?.civs.filter((c) => c.map === 'civ').map((c) => [c.id, t(c.short ?? c.name)]) ?? []),
    [atlas],
  );
  const labelFor = useCallback(
    (r: PolityRow) =>
      (r.civ && civLabel.get(r.civ)) || (atlas?.polities.get(r.name)?.label ?? r.name),
    [civLabel, atlas],
  );
  const spanFor = useCallback(
    (name: string) => {
      const p = atlas?.polities.get(name);
      return p ? formatSpan(p.from, p.to) : '';
    },
    [atlas],
  );
  const changes = useCallback(
    (y0: number, y1: number) => (atlas ? changesBetween(atlas.changes, y0, y1) : []),
    [atlas],
  );

  const panelOpen = Boolean(
    atlas &&
      ((selection?.kind === 'civ' && atlas.civs.some((c) => c.id === selection.id)) ||
        (selection?.kind === 'polity' && atlas.polities.has(selection.name)) ||
        (selection?.kind === 'ref' && refById(selection.id))),
  );

  // Karten „zur selben Zeit“: die Auswahl immer, die übrigen nur, wenn eingeschaltet und nicht beim Abspielen
  const moments = useMemo<MapMoment[]>(() => {
    if (!atlas) return [];
    const r = selection?.kind === 'ref' ? refById(selection.id) : undefined;
    const c = selection?.kind === 'civ' ? civById(selection.id) : undefined;
    const pinned = r ? refMoment(r) : c && c.from <= year && year <= c.to ? civMoment(c, year) : undefined;
    const rest = showMoments && !playing ? momentsAt(year).slice(0, MOMENT_CANDIDATES) : [];
    return [
      ...(pinned ? [toMapMoment(pinned, true)] : []),
      ...rest.filter((m) => m.key !== pinned?.key).map((m) => toMapMoment(m, false)),
    ];
  }, [atlas, year, selection, showMoments, playing]);

  const pickMoment = useCallback((key: string) => {
    const [kind, id] = key.split(':');
    setSelection(kind === 'ref' ? { kind: 'ref', id } : { kind: 'civ', id });
  }, []);

  /** Suchtreffer: ins passende Jahr springen, auswählen und die Kamera mitnehmen. */
  const pickFound = useCallback(
    (f: Found) => {
      if (!atlas) return;
      const y = normalizeYear(foundYear(f, atlas.rows));
      const sel = foundSelection(f);
      setPlaying(false);
      setYear(y);
      setSelection(sel);
      // Mit Grenzen auf der Karte: dorthin einpassen. Sonst die Welt des Jahres samt der Karten zeigen.
      const hasArea =
        (sel?.kind === 'polity' && atlas.polities.get(sel.name)?.rows.some((r) => r.from <= y && y <= r.to)) ||
        (sel?.kind === 'civ' && atlas.rows.some((r) => r.civ === sel.id && !r.relation && r.from <= y && y <= r.to));
      fly(hasArea ? 'selection' : 'world', true);
    },
    [atlas, setYear, fly],
  );

  // Unter diesen Flächen liegen Bedienelemente, dort keine Beschriftung
  const obstacles = useMemo<Rect[]>(() => {
    const { w, h } = vp;
    const list: Rect[] = [
      [0, 0, 340, insets.top],
      SEARCH_BOX,
      [0, h - insets.bottom, w, h],
      [w - (panelOpen ? PANEL_INSET : 0) - 84, h - insets.bottom - 160, w, h],
    ];
    if (panelOpen) list.push([w - PANEL_INSET, 0, w, h]);
    if (hint) list.push([w - 480, h - insets.bottom - 110, w - 200, h - insets.bottom]);
    return list;
  }, [vp, panelOpen, hint, insets]);

  const areaCount = active.filter((r) => !r.relation).length;
  const { num, era } = splitYear(year);

  return (
    <div className="app" style={{ '--bottom': `${insets.bottom}px` } as CSSProperties}>
      {atlas ? (
        <AtlasMap
          land={atlas.land}
          lakes={atlas.lakes}
          rows={active}
          year={year}
          changesBetween={changes}
          selectedName={selection?.kind === 'polity' ? selection.name : undefined}
          selectedCiv={selection?.kind === 'civ' ? selection.id : undefined}
          labelFor={labelFor}
          spanFor={spanFor}
          onPick={(name) => {
            setSelection(name ? { kind: 'polity', name } : null);
            if (name) fly('selection', false);
          }}
          ariaLabel={`Weltkarte im Jahr ${formatYear(year)} mit ${areaCount} Staaten`}
          insets={insets}
          panelInset={PANEL_INSET}
          obstacles={obstacles}
          camera={camera}
          panelOpen={panelOpen}
          moments={moments}
          onPickMoment={pickMoment}
          onInteract={hint ? closeHint : undefined}
        />
      ) : (
        <p className="map-status">{error ? `Fehler: ${error}` : 'Lade Atlas …'}</p>
      )}

      <header className="year-card" aria-live="polite">
        <h1 className="brand">Erascope</h1>
        <p className="year-line">
          <span className="year-num">{num}</span>
          <span className="year-era">{era}</span>
        </p>
        {atlas && (
          <p className="year-count">
            {areaCount} {areaCount === 1 ? 'Staat' : 'Staaten'} auf der Karte
          </p>
        )}
      </header>

      {atlas && (
        <div className="top-bar">
          <SearchBox polities={atlas.polities} onPick={pickFound} />
          <button
            type="button"
            className="moments-toggle card"
            aria-pressed={showMoments}
            title="Karten mit dem, was zur selben Zeit geschah"
            onClick={toggleMoments}
          >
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
            Zur selben Zeit
          </button>
          <button
            type="button"
            className="moments-toggle card"
            aria-pressed={streams}
            title="Alle Zivilisationen nebeneinander durch die Zeit"
            onClick={toggleStreams}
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
            Ströme
          </button>
        </div>
      )}

      {atlas?.sample && (
        <p className="banner card">
          Beispieldaten: nur elf grob gezeichnete Reiche. Führe <code>npm run data</code> aus, um die echten Grenzen aus
          Cliopatria zu laden.
        </p>
      )}

      {atlas && panelOpen && (
        <InfoPanel
          atlas={atlas}
          year={year}
          selection={selection}
          onSelect={(s) => {
            setSelection(s);
            if (s) fly('selection', true);
          }}
          onYear={setYear}
        />
      )}

      {atlas && hint && !panelOpen && (
        <div className="hint" role="note">
          <p className="hint-title">Du startest in der Gegenwart</p>
          <p className="hint-text">
            Such nach etwas, das du kennst, etwa den Pyramiden. Oder zieh das Jahr zurück und klick einen Staat an.
          </p>
          <button type="button" className="hint-close" aria-label="Hinweis schließen" onClick={closeHint}>
            <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}

      {atlas && (
        <TimeSlider
          year={year}
          onYear={setYear}
          onJump={(y) => {
            setYear(y);
            fly('world');
          }}
          playing={playing}
          onTogglePlay={() => {
            if (!playing && year >= MAX_YEAR) setYear(-3400);
            setPlaying((p) => !p);
          }}
          activity={activity}
          above={
            streams && (
              <Streams
                civs={atlas.civs}
                rows={atlas.rows}
                height={streamsH}
                year={year}
                selectedCiv={selection?.kind === 'civ' ? selection.id : undefined}
                onYear={setYear}
                onPick={(id, y) => {
                  setPlaying(false);
                  setYear(y);
                  setSelection({ kind: 'civ', id });
                  const hasArea = atlas.rows.some((r) => r.civ === id && !r.relation && r.from <= y && y <= r.to);
                  fly(hasArea ? 'selection' : 'world', true);
                }}
                onClose={toggleStreams}
              />
            )
          }
        />
      )}
    </div>
  );
}
