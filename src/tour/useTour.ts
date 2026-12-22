import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Atlas } from '../lib/data';
import { civStops, holdMs, nextPlayYear, nextStopIndex, worldStops, type Stop } from '../lib/documentary';
import { civ as civById, type LonLat } from '../lib/history';
import type { Selection } from '../lib/url';
import { MAX_YEAR, MIN_YEAR } from '../lib/year';
import type { CameraRequest } from '../map/AtlasMap';

/**
 * Takt beim Abspielen in Sekunden: so oft springt das Jahr auf das nächste runde Jahr. Die Karte blendet
 * über und steht danach still, damit man sieht, was sich verändert hat. Etwa 80 Schritte bis heute.
 */
export const STEP_S = 1.4;

type Fly = (target: CameraRequest['target'], fit?: boolean, at?: LonLat) => void;

interface Options {
  atlas: Atlas | null;
  year: number;
  setYear: (y: number) => void;
  selection: Selection;
  setSelection: (s: Selection) => void;
  fly: Fly;
}

export interface Tour {
  playing: boolean;
  /** Die Zivilisation, der das Abspielen folgt, sonst die Weltgeschichte. */
  follow: string | null;
  stops: Stop[];
  /** Der gezeigte Halt (Untertitel), oder null. */
  chapter: number | null;
  /** Beim Abspielen: steht gerade an einem Halt. */
  holding: boolean;
  /** Wie lange der aktuelle Halt steht, in Millisekunden. */
  holdFor: number;
  togglePlay: () => void;
  stop: () => void;
  goChapter: (i: number) => void;
  closeCaption: () => void;
}

/**
 * Abspielen als Doku. Im Takt von Schritt zu Schritt, je Abschnitt des Reglers etwa gleich viele, sonst rast
 * es durch die Neuzeit. An jedem Halt bleibt das Jahr stehen, ein Untertitel erscheint und die Kamera fliegt hin.
 * Ist eine Zivilisation gewählt, läuft nur ihre Zeit, mit einem Halt je Phase.
 */
export function useTour({ atlas, year, setYear, selection, setSelection, fly }: Options): Tour {
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState<string | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);
  const [holding, setHolding] = useState(false);
  const [holdFor, setHoldFor] = useState(0);

  const followCiv = follow ? civById(follow) : undefined;
  const stops = useMemo(() => (followCiv ? civStops(followCiv) : worldStops()), [followCiv]);

  // Zustand der Schleife, damit Pause und Weiter genau dort fortsetzen, wo es stand
  // last: das zuletzt gesetzte Jahr; before: das Jahr davor, solange React es noch nicht gezeichnet hat
  // wait: Sekunden seit dem letzten Schritt
  const loop = useRef({ wait: 0, last: year, before: year, next: 0, end: MAX_YEAR, hold: null as null | { left: number } });
  const yearRef = useRef(year);
  yearRef.current = year;
  const stopsRef = useRef(stops);
  stopsRef.current = stops;
  const followRef = useRef(follow);
  followRef.current = follow;

  const hasArea = useCallback(
    (civId: string, y: number) => Boolean(atlas?.rows.some((r) => r.civ === civId && !r.relation && r.from <= y && y <= r.to)),
    [atlas],
  );

  /** Am Halt ankommen: Jahr setzen, Untertitel zeigen, Kamera hin. */
  const arrive = useCallback(
    (i: number, hold: boolean, list = stopsRef.current) => {
      const s = list[i];
      if (!s) return;
      const L = loop.current;
      L.before = yearRef.current;
      L.last = s.year;
      L.next = i + 1;
      L.hold = hold ? { left: holdMs(s) } : null;
      setYear(s.year);
      setChapter(i);
      setHolding(hold);
      setHoldFor(holdMs(s));
      if (s.civ && hasArea(s.civ, s.year)) fly('selection', true);
      else fly('point', false, s.at);
    },
    [setYear, fly, hasArea],
  );

  /** Weiter nach dem Halt: Untertitel weg, bei der Weltgeschichte zurück zur ganzen Welt. */
  const depart = useCallback(() => {
    loop.current.hold = null;
    loop.current.wait = 0;
    setHolding(false);
    setChapter(null);
    if (!followRef.current) fly('world');
  }, [fly]);
  const departRef = useRef(depart);
  departRef.current = depart;
  const arriveRef = useRef(arrive);
  arriveRef.current = arrive;

  useEffect(() => {
    if (!playing) return;
    const L = loop.current;
    let prev = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const y = yearRef.current;
      if (y !== L.last && y !== L.before) {
        // Jemand hat zwischendurch gezogen: von dort weiter, der Halt ist vorbei
        L.last = y;
        L.wait = 0;
        L.next = nextStopIndex(stopsRef.current, y);
        if (L.hold) {
          L.hold = null;
          setHolding(false);
          setChapter(null);
        }
      }
      if (L.hold) {
        L.hold.left -= dt * 1000;
        if (L.hold.left <= 0) departRef.current();
        raf = requestAnimationFrame(tick);
        return;
      }
      if ((L.wait += dt) < STEP_S) {
        raf = requestAnimationFrame(tick);
        return;
      }
      L.wait = 0;
      if (y >= L.end) {
        setPlaying(false);
        return;
      }
      // Nächster Schritt, außer ein Halt liegt auf dem Weg
      const target = Math.min(L.end, nextPlayYear(y));
      const s = L.next >= 0 ? stopsRef.current[L.next] : undefined;
      if (s && s.year <= target) arriveRef.current(L.next, true);
      else {
        L.before = y;
        L.last = target;
        setYear(target);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, setYear]);

  // Wer bei angehaltenem Abspielen das Jahr verschiebt, schließt den Untertitel
  useEffect(() => {
    if (playing || chapter === null) return;
    if (stops[chapter]?.year !== year) {
      loop.current.hold = null;
      setHolding(false);
      setChapter(null);
    }
  }, [year, playing, chapter, stops]);

  const togglePlay = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    const L = loop.current;
    const c = selection?.kind === 'civ' ? civById(selection.id) : undefined;
    const id = c?.id ?? null;
    let list = stopsRef.current;
    let shown = chapter;
    if (id !== follow) {
      list = c ? civStops(c) : worldStops();
      stopsRef.current = list;
      setFollow(id);
      setChapter(null);
      shown = null;
      L.hold = null;
    }
    // Die Weltgeschichte zeigt Untertitel statt Panel
    if (!c && selection) setSelection(null);
    L.end = c ? c.to : MAX_YEAR;
    let y = year;
    if (y >= L.end || (c && y < c.from)) y = c ? c.from : MIN_YEAR;
    // Der erste Schritt kommt bald, nicht erst nach einem ganzen Takt
    L.wait = STEP_S * 0.7;
    L.before = year;
    L.last = y;
    L.next = nextStopIndex(list, y);
    if (!L.hold) {
      const at = list.findIndex((s) => s.year === y);
      // Steht man genau an einem Halt, der noch nicht gezeigt wurde: dort beginnen
      if (at >= 0 && shown !== at) arrive(at, true, list);
      else if (at >= 0) depart();
      else if (y !== year) setYear(y);
    } else setHolding(true);
    setPlaying(true);
  }, [playing, selection, follow, chapter, year, setSelection, setYear, arrive, depart]);

  const stop = useCallback(() => setPlaying(false), []);

  const goChapter = useCallback(
    (i: number) => {
      if (i < 0 || i >= stopsRef.current.length) return;
      // Die Weltgeschichte zeigt Untertitel statt Panel
      if (!followRef.current && selection) setSelection(null);
      arrive(i, playing);
    },
    [arrive, playing, selection, setSelection],
  );

  const closeCaption = useCallback(() => {
    loop.current.hold = null;
    setHolding(false);
    setChapter(null);
  }, []);

  return { playing, follow, stops, chapter, holding, holdFor, togglePlay, stop, goChapter, closeCaption };
}
