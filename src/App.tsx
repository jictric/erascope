import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react';
import { activeRows, loadAtlas, LoadError, type Atlas, type PolityRow } from './lib/data';
import { activityCurve } from './lib/eras';
import { worldStops } from './lib/documentary';
import { epoch as epochById, epochHighlights } from './lib/epochs';
import { foundSelection, foundYear, type Found } from './lib/find';
import { civ as civById, ref as refById, refWhen, t, type LonLat } from './lib/history';
import { LANG_SWITCHED_KEY, tx } from './lib/lang';
import { eventIn, lifeEvents } from './lib/lifetime';
import { placeRulers, rulerIn } from './lib/place';
import { loadPlaces } from './lib/placenames';
import { civMoment, momentsAt, refMoment, type Moment } from './lib/sametime';
import { isSharedLink, readUrl, roundPlace, writeUrl, type Selection } from './lib/url';
import { formatSpan, formatYear, MAX_YEAR, normalizeYear, splitYear, stepYear } from './lib/year';
import { Intro, type IntroChoice } from './intro/Intro';
import { introYear, startsWithIntro } from './intro/moments';
import { AtlasMap, type CameraRequest, type Insets, type MapMoment } from './map/AtlasMap';
import type { Rect } from './map/draw';
import { InfoPanel } from './panel/InfoPanel';
import { SearchBox } from './search/SearchBox';
import { Streams } from './streams/Streams';
import { TimeSlider } from './timeline/TimeSlider';
import { Caption } from './tour/Caption';
import { ErrorBoundary, PanelFailed } from './ui/ErrorBoundary';
import { LoadStatus } from './ui/LoadStatus';
import { Mark } from './ui/Mark';
import { LangSwitch } from './ui/LangSwitch';
import { PhoneTools } from './ui/PhoneTools';
import { StyleSwitch } from './ui/StyleSwitch';
import { useTour } from './tour/useTour';
import { useMapStyle } from './ui/useMapStyle';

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

/** Bis zu dieser Breite gilt die Handy-Ansicht: Panel als Sheet von unten, schmaler Regler, Suche hinter einem Knopf. */
const PHONE_MAX = 760;
/** Handy: Jahreskarte oben, schmaler Regler unten (Höhe samt Abstand), eingeklapptes Sheet. */
const PHONE_TOP = 76;
const PHONE_SLIDER = 84;
const SHEET_PEEK = 116;
/** Das offene Sheet beginnt bei diesem Anteil der Höhe, darüber bleibt die Auswahl auf der Karte sichtbar. */
const SHEET_TOP = 0.42;
/**
 * Handy quer: Bis zu dieser Höhe gilt im Querformat die Handy-Bedienung, das Panel steht aber als Spalte
 * rechts über die volle Höhe statt als Sheet von unten, das dort kaum Platz hätte.
 */
const LAND_MAX_H = 500;
/** Handy: Die Ströme füllen die Ansicht; Kopfzeile und Ränder nehmen so viel Höhe. */
const PHONE_STREAMS_CHROME = 96;
const landPanelWidth = (vw: number) => Math.min(360, Math.round(vw * 0.46));

const HINT_KEY = 'erascope:hint-seen';
const MOMENTS_KEY = 'erascope:moments';
/** Sitzung: Der Startbildschirm ist offen, und wohin sein Knopf führt. Ein Sprachwechsel lädt neu und kommt dort an. */
const INTRO_KEY = 'erascope:intro';
/** So lange blendet der Startbildschirm aus, nachdem jemand gewählt hat. */
const INTRO_FADE_MS = 280;

/** Wohin der Knopf auf dem Titel führt: zur Frage nach dem Jahr, oder bei einem frisch geöffneten geteilten Link zur Karte. */
type IntroTo = 'pick' | 'view';

/**
 * Wie Erascope beginnt, einmal je Laden ermittelt: StrictMode ruft Initialisierer doppelt auf, und das Merkzeichen
 * des Sprachwechsels gilt nur für dieses eine Laden.
 */
let atStart: { intro: boolean; to: IntroTo } | undefined;
function introAtStart() {
  if (atStart) return atStart;
  let pending: string | null = null;
  let switched = false;
  try {
    switched = sessionStorage.getItem(LANG_SWITCHED_KEY) === '1';
    sessionStorage.removeItem(LANG_SWITCHED_KEY);
    // Nur ein Sprachwechsel kehrt zum offenen Startbildschirm zurück; sonst ist das Merkzeichen von früher
    if (switched) pending = sessionStorage.getItem(INTRO_KEY);
  } catch {
    // Ohne Speicher beginnt jedes Laden mit dem Startbildschirm
  }
  const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
  const to: IntroTo =
    pending === 'pick' || pending === 'view' ? pending : isSharedLink() && nav?.type !== 'reload' ? 'view' : 'pick';
  atStart = { intro: startsWithIntro({ switched, pending: pending !== null }), to };
  return atStart;
}

/** Suchfeld und Schalter oben neben der Jahresanzeige. */
const SEARCH_BOX: Rect = [300, 0, 1010, 80];
/** So viele Kandidaten bekommen eine Karte; welche Platz finden, entscheidet die Karte. */
const MOMENT_CANDIDATES = 24;
/** Beim Abspielen zwischen zwei Halten nur die bekanntesten, damit die Karte lesbar bleibt. */
const TRAVEL_CANDIDATES = 5;

function toMapMoment(m: Moment, selected: boolean): MapMoment {
  return m.type === 'ref'
    ? {
        key: m.key,
        at: m.at,
        kind: m.ref.kind,
        title: t(m.ref.name),
        sub: refWhen(m.ref),
        selected,
      }
    : {
        key: m.key,
        at: m.at,
        kind: 'civ',
        title: t(m.civ.short ?? m.civ.name),
        sub: m.phase ? t(m.phase.name) : tx('Zivilisation', 'Civilization'),
        selected,
      };
}

/** Untertitel beim Abspielen, unten links über dem Regler. */
const CAPTION_W = 440;
const CAPTION_H = 210;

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
  const [error, setError] = useState<LoadError['reason'] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [year, setYearRaw] = useState(initial.year);
  const [selection, setSelection] = useState<Selection>(initial.selection);
  // Aus einer Lebenszeit oder Epoche heraus Gewähltes führt mit einem Knopf zu ihr zurück, bis das Panel schließt
  const [back, setBack] = useState<Selection>(null);
  const prevSelection = useRef(selection);
  useEffect(() => {
    const prev = prevSelection.current;
    prevSelection.current = selection;
    const home = (s: Selection) => s?.kind === 'life' || s?.kind === 'epoch';
    if (!selection || home(selection)) setBack(null);
    else if (home(prev)) setBack(prev);
  }, [selection]);
  const [camera, setCamera] = useState<CameraRequest>({ seq: 0, target: 'world' });
  // Startbildschirm: offen beim Laden, über das Logo zurückgeholt, nach einer Wahl am Ausblenden, oder weg
  const [intro, setIntro] = useState<'open' | 'reopened' | 'leaving' | null>(() =>
    introAtStart().intro ? 'open' : null,
  );
  const [introTo, setIntroTo] = useState<IntroTo>(() => introAtStart().to);
  const introOpen = intro === 'open' || intro === 'reopened';
  const introOpenRef = useRef(introOpen);
  introOpenRef.current = introOpen;
  // Was dort gewählt wurde; was die Karte braucht, wartet auf sie
  const [introChoice, setIntroChoice] = useState<IntroChoice | null>(null);
  const [searchSeq, setSearchSeq] = useState(0);
  const introStops = useMemo(() => worldStops(), []);
  const [hint, setHint] = useState(() => {
    try {
      // Ein geteilter Link zeigt schon, wohin es geht
      const shared = initial.selection || isSharedLink();
      return !localStorage.getItem(HINT_KEY) && !shared;
    } catch {
      return false;
    }
  });
  const hintYear = useRef(initial.year);
  const [showMoments, setShowMoments] = useState(() => {
    try {
      return localStorage.getItem(MOMENTS_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [streams, setStreams] = useState(false);
  const vp = useViewport();
  const land = vp.h <= LAND_MAX_H && vp.w > vp.h;
  const phone = vp.w <= PHONE_MAX || land;
  const landPanel = land ? landPanelWidth(vp.w) : 0;
  const style = useMapStyle();
  const streamsH = streamsHeight(vp.h);
  // Handy: Sheet eingeklappt oder offen, Suche und Menü hinter Knöpfen
  const [sheet, setSheet] = useState<'peek' | 'full'>('peek');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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
    (target: CameraRequest['target'], fit?: boolean, at?: LonLat) =>
      setCamera((c) => ({ seq: c.seq + 1, target, fit, at })),
    [],
  );
  /** Die Kamera zu einer Auswahl, je nach Art: ein Ort, die Welt für eine Lebenszeit, eine Epoche in ihrer Gegend. */
  const focusOn = useCallback(
    (s: Selection) => {
      if (!s) return;
      if (s.kind === 'place') fly('point', false, s.at);
      else if (s.kind === 'life') fly('world');
      else if (s.kind === 'epoch') {
        const at = epochById(s.id)?.at;
        if (at) fly('point', true, at);
        else fly('world');
      } else fly('selection', true);
    },
    [fly],
  );
  const tour = useTour({ atlas, year, setYear, selection, setSelection, fly });
  const { playing, stop: stopTour } = tour;
  const chapterStop = tour.chapter !== null ? tour.stops[tour.chapter] : undefined;

  // Startbildschirm: Die Sitzung merkt sich, dass er offen ist, damit ein Sprachwechsel dort wieder ankommt
  useEffect(() => {
    try {
      if (introOpen) sessionStorage.setItem(INTRO_KEY, introTo);
      else sessionStorage.removeItem(INTRO_KEY);
    } catch {
      // Ohne Speicher landet ein Sprachwechsel auf dem Startbildschirm auf der Karte
    }
  }, [introOpen, introTo]);

  useEffect(() => {
    if (intro !== 'leaving') return;
    const t = setTimeout(() => setIntro(null), INTRO_FADE_MS);
    return () => clearTimeout(t);
  }, [intro]);

  const chooseIntro = useCallback((c: IntroChoice) => {
    setIntro('leaving');
    setIntroChoice(c);
  }, []);

  const reopenIntro = useCallback(() => {
    stopTour();
    setIntroTo('pick');
    setIntro('reopened');
  }, [stopTour]);

  const applyChoice = useEffectEvent((c: IntroChoice) => {
    switch (c.type) {
      case 'year':
      case 'present': {
        const y = normalizeYear(c.type === 'year' ? c.year : MAX_YEAR);
        stopTour();
        setSelection(null);
        setYear(y);
        // Der Hinweis begrüßt im gewählten Jahr
        hintYear.current = y;
        fly('world');
        return;
      }
      case 'chapter':
        closeHint();
        tour.showWorldChapter(c.key);
        return;
      case 'tour':
        closeHint();
        tour.playWorld();
        return;
      case 'born':
        closeHint();
        stopTour();
        setYear(c.born);
        setSelection({ kind: 'life', born: c.born });
        fly('world');
        return;
      case 'search':
        setSearchSeq((n) => n + 1);
        return;
      case 'close':
        hintYear.current = year;
    }
  });
  // Ein Jahr gilt sofort; ein Kapitel, die Tour und die Suche brauchen die Karte und warten auf sie
  useEffect(() => {
    if (!introChoice) return;
    if (!atlas && (introChoice.type === 'chapter' || introChoice.type === 'tour' || introChoice.type === 'search'))
      return;
    setIntroChoice(null);
    applyChoice(introChoice);
  }, [introChoice, atlas]);

  const focusSearch = useEffectEvent(() => {
    if (phone) setSearchOpen(true);
    else document.querySelector<HTMLInputElement>('.top-bar [role="combobox"]')?.focus();
  });
  useEffect(() => {
    if (searchSeq && atlas) focusSearch();
  }, [searchSeq, atlas]);

  // Der Regler wird höher oder niedriger, die Karte passt sich der neuen Fläche an
  const toggleStreams = useCallback(() => {
    setStreams((on) => !on);
    fly(selection ? 'selection' : 'world');
  }, [fly, selection]);

  const retryLoad = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    loadAtlas()
      .then((a) => {
        if (!alive) return;
        setAtlas(a);
        // Namen für „Wer herrschte hier?“, damit sie da sind, bevor jemand fragt
        void loadPlaces();
      })
      .catch((e: unknown) => {
        console.error(e);
        if (alive) setError(e instanceof LoadError ? e.reason : 'missing');
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  // Die Adresse folgt Jahr und Auswahl; eine neue Auswahl ist ein Schritt im Verlauf, außer beim Abspielen
  const urlSelection = useRef(initial.selection ? JSON.stringify(initial.selection) : '');
  const syncUrl = useEffectEvent(() => {
    // Solange der Startbildschirm offen ist, bleibt die Adresse, wie sie kam: Ein Sprachwechsel dort lädt sie neu
    if (introOpen) return;
    const key = selection ? JSON.stringify(selection) : '';
    const push = key !== urlSelection.current && !playing;
    urlSelection.current = key;
    writeUrl({ year, selection }, push);
  });
  useEffect(() => {
    const t = setTimeout(syncUrl, 150);
    return () => clearTimeout(t);
  }, [year, selection, introOpen]);

  // Zurück und Vor im Browser: Jahr und Auswahl aus der Adresse, die Kamera dorthin
  const followHistory = useEffectEvent(() => {
    const next = readUrl(year);
    urlSelection.current = next.selection ? JSON.stringify(next.selection) : '';
    stopTour();
    setYear(next.year);
    setSelection(next.selection);
    focusOn(next.selection);
  });
  useEffect(() => {
    const onPop = () => followHistory();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Wer das Jahr bewegt oder etwas auswählt, braucht den Hinweis nicht mehr. Das Jahr zählt ab dort, wo jemand
  // vom Startbildschirm aus ankommt (hintYear).
  useEffect(() => {
    if (hint && (year !== hintYear.current || selection)) closeHint();
  }, [year, selection, hint, closeHint]);

  // Pfeiltasten verschieben das Jahr (mit Umschalt in Zehnerschritten), auch ohne Fokus auf dem Regler
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Der Startbildschirm regelt seine Tasten selbst
      if (introOpenRef.current) return;
      const el = e.target as HTMLElement;
      // Escape schließt das Panel auch nach einem Klick auf einen Knopf darin; Felder und Dialoge regeln es selbst
      if (e.key === 'Escape') {
        if (!e.defaultPrevented && !el.closest('input, textarea, select, [role="dialog"]')) setSelection(null);
        return;
      }
      if (el.closest('input, textarea, select, button, a, [role="slider"]')) return;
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
  const activity = useMemo(() => (atlas ? activityCurve(atlas.changeYears) : []), [atlas]);

  // Zivilisationen mit gemeinsamer Kartenfarbe heißen auf der Karte wie die Zivilisation
  const civLabel = useMemo(
    () => new Map(atlas?.civs.filter((c) => c.map === 'civ').map((c) => [c.id, t(c.short ?? c.name)]) ?? []),
    [atlas],
  );
  const labelFor = useCallback(
    (r: PolityRow) => (r.civ && civLabel.get(r.civ)) || (atlas?.polities.get(r.name)?.label ?? r.name),
    [civLabel, atlas],
  );
  const spanFor = useCallback(
    (name: string) => {
      const p = atlas?.polities.get(name);
      return p ? formatSpan(p.from, p.to) : '';
    },
    [atlas],
  );

  const panelOpen = Boolean(
    atlas &&
    ((selection?.kind === 'civ' && atlas.civs.some((c) => c.id === selection.id)) ||
      (selection?.kind === 'polity' && atlas.polities.has(selection.name)) ||
      (selection?.kind === 'ref' && refById(selection.id)) ||
      selection?.kind === 'place' ||
      selection?.kind === 'life' ||
      (selection?.kind === 'epoch' && epochById(selection.id))),
  );

  // Handy: Das Sheet nimmt unten Platz weg, der Regler sitzt darüber; offen deckt es den Regler zu
  const sheetH = phone && !land && panelOpen ? (sheet === 'full' ? Math.round(vp.h * (1 - SHEET_TOP)) : SHEET_PEEK) : 0;
  const insets = useMemo<Insets>(() => {
    if (land) return { top: PHONE_TOP, right: panelOpen ? landPanel + 16 : 8, bottom: PHONE_SLIDER + 4, left: 8 };
    if (phone) {
      const bottom = sheet === 'full' && sheetH ? sheetH + 8 : sheetH + PHONE_SLIDER + 4;
      return { top: PHONE_TOP, right: 8, bottom, left: 8 };
    }
    return { ...INSETS, bottom: INSETS.bottom + (streams ? streamsH + STREAMS_CHROME : 0) };
  }, [phone, land, landPanel, panelOpen, sheet, sheetH, streams, streamsH]);

  // Neue Auswahl auf dem Handy: erst eingeklappt, die Karte bleibt sichtbar
  const selKey = selection ? JSON.stringify(selection) : '';
  const lastSel = useRef(selKey);
  useEffect(() => {
    if (lastSel.current === selKey) return;
    // Aus dem offenen Sheet heraus gewählt (Zeitgenossen, Vergleiche): offen lassen
    if (!lastSel.current || !selKey) setSheet('peek');
    lastSel.current = selKey;
  }, [selKey]);

  // Sheet auf oder zu: Liegt die Auswahl dann darunter, rückt die Karte sie nach oben
  const firstSheet = useRef(true);
  const revealSelection = useEffectEvent(() => {
    if (!phone || land || !selection) return;
    const r = selection.kind === 'ref' ? refById(selection.id) : undefined;
    if (r) fly('point', false, r.at);
    else if (selection.kind === 'place') fly('point', false, selection.at);
    else if (selection.kind === 'epoch') {
      const at = epochById(selection.id)?.at;
      if (at) fly('point', false, at);
    } else if (selection.kind !== 'life') fly('selection', false);
  });
  useEffect(() => {
    if (firstSheet.current) {
      firstSheet.current = false;
      return;
    }
    revealSelection();
  }, [sheet]);

  // Eine Lebenszeit oder Epoche trägt auf der Karte das bekannteste Ereignis des Jahres aus ihrer Liste
  const born = selection?.kind === 'life' ? selection.born : undefined;
  const epochId = selection?.kind === 'epoch' ? selection.id : undefined;
  const lifeList = useMemo(() => {
    if (!atlas) return [];
    if (born !== undefined) return lifeEvents(born);
    const e = epochId ? epochById(epochId) : undefined;
    return e ? epochHighlights(e).events : [];
  }, [atlas, born, epochId]);

  // Karten „zur selben Zeit“: die Auswahl (oder das Thema des Halts) immer, die übrigen, wenn eingeschaltet;
  // auf der Fahrt zwischen zwei Halten nur die bekanntesten
  const moments = useMemo<MapMoment[]>(() => {
    if (!atlas) return [];
    const refId = chapterStop?.ref ?? (selection?.kind === 'ref' ? selection.id : undefined);
    const civId = chapterStop ? chapterStop.civ : selection?.kind === 'civ' ? selection.id : undefined;
    const r = refId ? refById(refId) : !chapterStop && lifeList.length ? eventIn(lifeList, year) : undefined;
    const c = civId ? civById(civId) : undefined;
    const pinned = r ? refMoment(r) : c && c.from <= year && year <= c.to ? civMoment(c, year) : undefined;
    const n = !playing || tour.holding ? MOMENT_CANDIDATES : TRAVEL_CANDIDATES;
    const rest = showMoments ? momentsAt(year).slice(0, n) : [];
    // Ein gewählter Ort trägt den Staat, der dort im Jahr herrschte
    let place: MapMoment | undefined;
    if (selection?.kind === 'place' && !chapterStop) {
      const now = rulerIn(placeRulers(atlas.rows, selection.at), year);
      const p = now?.name ? atlas.polities.get(now.name) : undefined;
      place = {
        key: 'place',
        at: selection.at,
        kind: 'place',
        title: p ? p.label : tx('Kein Staat verzeichnet', 'No state recorded'),
        sub: now ? `${tx('Hier', 'Here')} ${formatSpan(now.from, now.to)}` : formatYear(year),
        selected: true,
      };
    }
    return [
      ...(place ? [place] : []),
      ...(pinned ? [toMapMoment(pinned, true)] : []),
      ...rest.filter((m) => m.key !== pinned?.key).map((m) => toMapMoment(m, false)),
    ];
  }, [atlas, year, selection, showMoments, playing, tour.holding, chapterStop, lifeList]);

  const pickMoment = useCallback((key: string) => {
    // Der gewählte Ort ist schon ausgewählt
    if (key === 'place') return;
    const [kind, id] = key.split(':');
    setSelection(kind === 'ref' ? { kind: 'ref', id } : { kind: 'civ', id });
  }, []);

  /** Suchtreffer: ins passende Jahr springen, auswählen und die Kamera mitnehmen. */
  const pickFound = useCallback(
    (f: Found) => {
      if (!atlas) return;
      const y = normalizeYear(foundYear(f, atlas.rows));
      const sel = foundSelection(f);
      stopTour();
      setYear(y);
      setSelection(sel);
      // Eine Epoche, die für eine Gegend gilt, zeigt diese Gegend
      if (f.type === 'epoch') {
        if (f.epoch.at) fly('point', true, f.epoch.at);
        else fly('world', true);
        return;
      }
      // Mit Grenzen auf der Karte: dorthin einpassen. Sonst die Welt des Jahres samt der Karten zeigen.
      const hasArea =
        (sel?.kind === 'polity' && atlas.polities.get(sel.name)?.rows.some((r) => r.from <= y && y <= r.to)) ||
        (sel?.kind === 'civ' && atlas.rows.some((r) => r.civ === sel.id && !r.relation && r.from <= y && y <= r.to));
      fly(hasArea ? 'selection' : 'world', true);
    },
    [atlas, setYear, fly, stopTour],
  );

  // Unter diesen Flächen liegen Bedienelemente, dort keine Beschriftung
  const obstacles = useMemo<Rect[]>(() => {
    const { w, h } = vp;
    if (phone) {
      const list: Rect[] = [
        [0, 0, 200, insets.top],
        [w - 120, 0, w, insets.top],
        [0, h - insets.bottom, w, h],
      ];
      if (chapterStop) list.push([0, h - insets.bottom - CAPTION_H, w, h - insets.bottom]);
      if (land && panelOpen) list.push([w - landPanel - 16, 0, w, h]);
      return list;
    }
    const list: Rect[] = [
      [0, 0, 340, insets.top],
      SEARCH_BOX,
      [0, h - insets.bottom, w, h],
      [w - (panelOpen ? PANEL_INSET : 0) - 84, h - insets.bottom - 160, w, h],
    ];
    if (panelOpen) list.push([w - PANEL_INSET, 0, w, h]);
    if (hint) list.push([w - 480, h - insets.bottom - 110, w - 200, h - insets.bottom]);
    if (chapterStop) list.push([0, h - insets.bottom - CAPTION_H, CAPTION_W + 20, h - insets.bottom]);
    return list;
  }, [vp, phone, land, landPanel, panelOpen, hint, insets, chapterStop]);

  const areaCount = active.filter((r) => !r.relation).length;
  const { num, era } = splitYear(year);

  return (
    <>
      <div
        inert={introOpen}
        className={`app${phone ? ' is-phone' : ''}${land ? ' is-land' : ''}${land && panelOpen ? ' panel-open' : ''}${
          phone && sheetH && sheet === 'full' ? ' sheet-full' : ''
        }`}
        style={
          {
            '--bottom': `${insets.bottom}px`,
            '--sheet-h': `${sheetH}px`,
            '--panel-w': `${landPanel}px`,
          } as CSSProperties
        }
      >
        {atlas ? (
          <AtlasMap
            land={atlas.land}
            lakes={atlas.lakes}
            rows={active}
            year={year}
            selectedName={selection?.kind === 'polity' ? selection.name : undefined}
            selectedCiv={selection?.kind === 'civ' ? selection.id : chapterStop?.civ}
            focusCiv={tour.follow && (playing || chapterStop) ? tour.follow : undefined}
            labelFor={labelFor}
            spanFor={spanFor}
            onPick={(name) => {
              setSelection(name ? { kind: 'polity', name } : null);
              if (name) fly('selection', false);
              setMenuOpen(false);
            }}
            onPlace={(at) => {
              stopTour();
              setSelection({ kind: 'place', at: roundPlace(at) });
              fly('point', false, at);
              setMenuOpen(false);
            }}
            ariaLabel={tx(
              `Weltkarte im Jahr ${formatYear(year)} mit ${areaCount} Staaten`,
              `World map in ${formatYear(year)} with ${areaCount} states`,
            )}
            insets={insets}
            panelInset={phone ? 0 : PANEL_INSET}
            obstacles={obstacles}
            camera={camera}
            panelOpen={panelOpen}
            moments={moments}
            onPickMoment={pickMoment}
            onInteract={hint ? closeHint : undefined}
            playing={playing && !tour.holding}
            styleId={style.id}
          />
        ) : (
          <LoadStatus error={error} onRetry={retryLoad} />
        )}

        <header className="year-card" aria-live="polite">
          <div className="brand-row">
            <h1 className="brand">
              <button
                type="button"
                className="brand-home"
                onClick={reopenIntro}
                title={tx('Zum Startbildschirm', 'To the start screen')}
              >
                <Mark size={22} />
                <span className="wordmark">Erascope</span>
              </button>
            </h1>
            {!phone && <LangSwitch />}
            {!phone && <StyleSwitch />}
          </div>
          <p className="year-line">
            <span className="year-num">{num}</span>
            <span className="year-era">{era}</span>
          </p>
          {atlas && (
            <p className="year-count">
              {areaCount === 1
                ? tx('1 Staat auf der Karte', '1 state on the map')
                : phone
                  ? tx(`${areaCount} Staaten`, `${areaCount} states`)
                  : tx(`${areaCount} Staaten auf der Karte`, `${areaCount} states on the map`)}
            </p>
          )}
        </header>

        {atlas && phone && (
          <PhoneTools
            searchOpen={searchOpen}
            menuOpen={menuOpen}
            onSearch={(open) => {
              setSearchOpen(open);
              if (open && hint) closeHint();
            }}
            onMenu={setMenuOpen}
            search={
              <SearchBox
                polities={atlas.polities}
                onPick={(f) => {
                  setSearchOpen(false);
                  pickFound(f);
                }}
                autoFocus
                onClose={() => setSearchOpen(false)}
              />
            }
            showMoments={showMoments}
            onToggleMoments={toggleMoments}
            onStreams={() => setStreams(true)}
          />
        )}

        {atlas && phone && streams && (
          <div className="phone-streams card">
            <Streams
              civs={atlas.civs}
              rows={atlas.rows}
              height={Math.max(220, vp.h - PHONE_STREAMS_CHROME)}
              year={year}
              selectedCiv={selection?.kind === 'civ' ? selection.id : undefined}
              onYear={setYear}
              onPick={(id, y) => {
                tour.stop();
                setStreams(false);
                setYear(y);
                setSelection({ kind: 'civ', id });
                const hasArea = atlas.rows.some((r) => r.civ === id && !r.relation && r.from <= y && y <= r.to);
                fly(hasArea ? 'selection' : 'world', true);
              }}
              onClose={() => setStreams(false)}
              scroll
            />
          </div>
        )}

        {atlas && !phone && (
          <div className="top-bar" onFocus={hint ? closeHint : undefined}>
            <SearchBox polities={atlas.polities} onPick={pickFound} />
            <button
              type="button"
              className="moments-toggle card"
              aria-pressed={showMoments}
              aria-label={tx('Zur selben Zeit', 'At the same time')}
              title={tx(
                'Karten auf der Karte: wer lebte, was gebaut wurde und was geschah, zur selben Zeit. Ein- und ausschalten.',
                'Cards on the map: who lived, what was built and what happened at the same time. Switch on and off.',
              )}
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
              <span className="toggle-label">{tx('Zur selben Zeit', 'At the same time')}</span>
              <span className="toggle-pip" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="moments-toggle card"
              aria-pressed={streams}
              aria-label={tx('Zeitleiste', 'Timeline')}
              title={tx(
                'Zeitleiste: alle Zivilisationen nebeneinander durch die Zeit',
                'Timeline: all civilizations side by side through time',
              )}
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
              <span className="toggle-label">{tx('Zeitleiste', 'Timeline')}</span>
            </button>
          </div>
        )}

        {atlas?.sample && (
          <p className="banner card">
            {tx('Beispieldaten: nur elf grob gezeichnete Reiche. ', 'Sample data: only eleven roughly drawn empires. ')}
            <code>npm run data</code>
            {tx(' lädt die echten Grenzen aus Cliopatria.', ' loads the real borders from Cliopatria.')}
          </p>
        )}

        {atlas && panelOpen && (
          <ErrorBoundary
            resetKey={JSON.stringify(selection)}
            fallback={(reset) => <PanelFailed onRetry={reset} onClose={() => setSelection(null)} />}
          >
            <InfoPanel
              atlas={atlas}
              year={year}
              selection={selection}
              onSelect={(s) => {
                setSelection(s);
                // Eine andere Epoche oder ein Zeitabschnitt: in ihr Jahr
                if (s?.kind === 'epoch') {
                  const e = epochById(s.id);
                  if (e) setYear(e.show);
                }
                focusOn(s);
              }}
              back={back}
              onYear={setYear}
              sheet={phone && !land ? sheet : undefined}
              onSheet={setSheet}
            />
          </ErrorBoundary>
        )}

        {atlas && chapterStop && tour.chapter !== null && (
          <Caption
            stop={chapterStop}
            index={tour.chapter}
            count={tour.stops.length}
            followName={tour.follow ? t(civById(tour.follow)?.short ?? civById(tour.follow)?.name) : undefined}
            holding={playing && tour.holding}
            onPrev={() => tour.goChapter(tour.chapter! - 1)}
            onNext={() => tour.goChapter(tour.chapter! + 1)}
            onLinger={tour.linger}
            onMore={
              tour.follow
                ? undefined
                : () => {
                    const s = chapterStop;
                    tour.stop();
                    tour.closeCaption();
                    setSelection(s.ref ? { kind: 'ref', id: s.ref } : { kind: 'civ', id: s.civ! });
                  }
            }
            onClose={tour.closeCaption}
          />
        )}

        {atlas && hint && !intro && !panelOpen && !chapterStop && (
          <div className="hint" role="note">
            {year === MAX_YEAR ? (
              <>
                <p className="hint-title">{tx('Du startest in der Gegenwart', 'You start in the present')}</p>
                <p className="hint-text">
                  {tx(
                    'Such nach etwas, das du kennst, etwa den Pyramiden. Oder zieh das Jahr zurück und klick einen Staat an.',
                    'Search for something you know, like the pyramids. Or drag the year back and click a state.',
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="hint-title">
                  {tx(`Du bist im Jahr ${introYear(year)}`, `You are in ${introYear(year)}`)}
                </p>
                <p className="hint-text">
                  {tx(
                    'Klick einen Staat an, um seine Geschichte zu lesen. Oder zieh unten das Jahr und sieh zu, wie sich die Grenzen verschieben.',
                    'Click a state to read its history. Or drag the year below and watch the borders shift.',
                  )}
                </p>
              </>
            )}
            <button
              type="button"
              className="hint-close"
              aria-label={tx('Hinweis schließen', 'Close hint')}
              onClick={closeHint}
            >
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
            hold={
              playing && tour.holding && chapterStop
                ? { key: chapterStop.key, ms: tour.holdFor, paused: tour.lingering }
                : null
            }
            onTogglePlay={tour.togglePlay}
            activity={activity}
            compact={phone}
            onEpoch={(id) => {
              // Das Jahr bleibt, wo geklickt wurde; das Panel erklärt die Epoche dazu
              stopTour();
              setSelection({ kind: 'epoch', id });
            }}
            marks={tour.stops.map((s) => ({ key: s.key, year: s.year, title: t(s.title) }))}
            activeMark={tour.chapter}
            onMark={tour.goChapter}
            above={
              streams &&
              !phone && (
                <Streams
                  civs={atlas.civs}
                  rows={atlas.rows}
                  height={streamsH}
                  year={year}
                  selectedCiv={selection?.kind === 'civ' ? selection.id : undefined}
                  onYear={setYear}
                  onPick={(id, y) => {
                    tour.stop();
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
      {intro && (
        <Intro
          stops={introStops}
          ready={Boolean(atlas)}
          reopened={intro === 'reopened'}
          startTo={introTo}
          failed={error}
          onRetry={retryLoad}
          leaving={intro === 'leaving'}
          onChoose={chooseIntro}
        />
      )}
    </>
  );
}
