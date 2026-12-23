import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Atlas } from '../lib/data';
import { civStops, holdMs, nextPlayYear, nextStopIndex, playRate, worldStops, type Stop } from '../lib/documentary';
import { civ as civById, type LonLat } from '../lib/history';
import type { Selection } from '../lib/url';
import { MAX_YEAR, MIN_YEAR, stepYear } from '../lib/year';
import type { CameraRequest } from '../map/AtlasMap';

/** Bei „Bewegung reduzieren“: Takt in Sekunden, in dem das Jahr auf das nächste runde Jahr springt. */
export const STEP_S = 1.4;
/** So schnell folgt das Tempo seinem Ziel, in Sekunden: Nach einem Halt fährt es sanft an. */
const EASE_S = 0.6;
/** Vor einem Halt bremst es ab: höchstens so viele Jahre je Sekunde, wie Jahre bis dorthin fehlen, mal diesem Wert. */
const BRAKE = 2;
/** Langsamer als dieser Anteil des Tempos wird es beim Bremsen nicht, sonst käme es nie an. */
const CRAWL = 0.15;
/** So viele zuletzt gesetzte Jahre merkt sich die Schleife, bis React sie gezeichnet hat. */
const SENT = 16;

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
  /** Jemand verweilt auf dem Untertitel: Solange steht der Halt still. */
  lingering: boolean;
  /** Abspielen oder anhalten. Am Halt heißt der Knopf „Weiter“: Dann geht es sofort weiter. */
  togglePlay: () => void;
  /** Die Weltgeschichte von ihrem ersten Kapitel an abspielen, egal was gerade gewählt ist. */
  playWorld: () => void;
  /** Ein Kapitel der Weltgeschichte zeigen, angehalten, auch wenn gerade einer Zivilisation gefolgt wird. */
  showWorldChapter: (key: string) => void;
  linger: (on: boolean) => void;
  stop: () => void;
  goChapter: (i: number) => void;
  closeCaption: () => void;
}

/**
 * Abspielen als Doku. Das Jahr läuft Jahr für Jahr, in dichten Epochen langsamer, sonst rast es durch die
 * Neuzeit. Vor jedem Halt bremst es ab, dort bleibt das Jahr stehen, ein Untertitel erscheint und die Kamera
 * fliegt hin. Ist eine Zivilisation gewählt, läuft nur ihre Zeit, mit einem Halt je Phase.
 */
export function useTour({ atlas, year, setYear, selection, setSelection, fly }: Options): Tour {
  const [playing, setPlaying] = useState(false);
  const [follow, setFollow] = useState<string | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);
  const [holding, setHolding] = useState(false);
  const [holdFor, setHoldFor] = useState(0);
  const [lingering, setLingering] = useState(false);

  const followCiv = follow ? civById(follow) : undefined;
  const stops = useMemo(() => (followCiv ? civStops(followCiv) : worldStops()), [followCiv]);

  // Zustand der Schleife, damit Pause und Weiter genau dort fortsetzen, wo es stand
  // y: das Jahr der Schleife; sent: zuletzt gesetzte Jahre, die React vielleicht noch nicht gezeichnet hat
  // rate: Tempo in Jahren je Sekunde; acc: angefangene Jahre; wait: bei „Bewegung reduzieren“ Sekunden seit dem Schritt
  const loop = useRef({
    y: year,
    sent: [year],
    rate: 0,
    acc: 0,
    wait: 0,
    next: 0,
    end: MAX_YEAR,
    hold: null as null | { left: number },
    linger: false,
  });
  const yearRef = useRef(year);
  yearRef.current = year;
  const stopsRef = useRef(stops);
  stopsRef.current = stops;
  const followRef = useRef(follow);
  followRef.current = follow;

  const hasArea = useCallback(
    (civId: string, y: number) =>
      Boolean(atlas?.rows.some((r) => r.civ === civId && !r.relation && r.from <= y && y <= r.to)),
    [atlas],
  );

  /** Jahr setzen und merken, dass die Schleife es gesetzt hat. */
  const send = useCallback(
    (y: number) => {
      const L = loop.current;
      L.y = y;
      L.sent.push(y);
      if (L.sent.length > SENT) L.sent.shift();
      setYear(y);
    },
    [setYear],
  );

  /** Am Halt ankommen: Jahr setzen, Untertitel zeigen, Kamera hin. */
  const arrive = useCallback(
    (i: number, hold: boolean, list = stopsRef.current) => {
      const s = list[i];
      if (!s) return;
      const L = loop.current;
      L.next = i + 1;
      L.hold = hold ? { left: holdMs(s) } : null;
      send(s.year);
      setChapter(i);
      setHolding(hold);
      setHoldFor(holdMs(s));
      if (s.civ && hasArea(s.civ, s.year)) fly('selection', true);
      else fly('point', false, s.at);
    },
    [send, fly, hasArea],
  );

  /** Weiter nach dem Halt: Untertitel weg, bei der Weltgeschichte zurück zur ganzen Welt. */
  const depart = useCallback(() => {
    const L = loop.current;
    L.hold = null;
    L.rate = 0;
    L.acc = 0;
    L.wait = 0;
    setHolding(false);
    setChapter(null);
    if (!followRef.current) fly('world');
  }, [fly]);
  const departRef = useRef(depart);
  departRef.current = depart;
  const arriveRef = useRef(arrive);
  arriveRef.current = arrive;
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    if (!playing) return;
    const L = loop.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prev = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      raf = requestAnimationFrame(tick);
      const seen = yearRef.current;
      if (!L.sent.includes(seen)) {
        // Jemand hat zwischendurch gezogen: von dort sanft weiter, der Halt ist vorbei
        L.y = seen;
        L.sent = [seen];
        L.rate = 0;
        L.acc = 0;
        L.wait = 0;
        L.next = nextStopIndex(stopsRef.current, seen);
        if (L.hold) {
          L.hold = null;
          setHolding(false);
          setChapter(null);
        }
      }
      if (L.hold) {
        if (!L.linger) L.hold.left -= dt * 1000;
        if (L.hold.left <= 0) departRef.current();
        return;
      }
      const y = L.y;
      if (y >= L.end) {
        cancelAnimationFrame(raf);
        setPlaying(false);
        return;
      }
      const s = L.next >= 0 ? stopsRef.current[L.next] : undefined;
      let target: number;
      if (reduce.matches) {
        // Ohne Bewegung: im Takt auf runde Jahre
        if ((L.wait += dt) < STEP_S) return;
        L.wait = 0;
        target = nextPlayYear(y);
      } else {
        // Das Tempo gleitet zum Ziel; vor dem nächsten Halt oder dem Ende bremst es ab
        const full = playRate(y);
        const left = Math.min(L.end, s ? s.year : L.end) - y;
        const goal = Math.min(full, Math.max(full * CRAWL, left * BRAKE));
        L.rate += (goal - L.rate) * Math.min(1, dt / EASE_S);
        L.acc += L.rate * dt;
        const n = Math.floor(L.acc);
        if (n < 1) return;
        L.acc -= n;
        target = stepYear(y, n);
      }
      target = Math.min(L.end, target);
      if (s && s.year <= target) arriveRef.current(L.next, true);
      else sendRef.current(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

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
    const L = loop.current;
    if (playing) {
      // Am Halt nicht anhalten, sondern sofort weiter
      if (L.hold) depart();
      else setPlaying(false);
      return;
    }
    // Ein Halt, an dem angehalten wurde, ist vorbei: ▶ heißt am Kapitel immer weiter
    L.hold = null;
    setHolding(false);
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
    }
    // Die Weltgeschichte zeigt Untertitel statt Panel
    if (!c && selection) setSelection(null);
    L.end = c ? c.to : MAX_YEAR;
    let y = year;
    if (y >= L.end || (c && y < c.from)) y = c ? c.from : MIN_YEAR;
    // Sanft anfahren; bei „Bewegung reduzieren“ kommt der erste Schritt bald, nicht erst nach einem ganzen Takt
    L.rate = 0;
    L.acc = 0;
    L.wait = STEP_S * 0.7;
    L.y = y;
    L.sent = [year, y];
    L.next = nextStopIndex(list, y);
    const at = list.findIndex((s) => s.year === y);
    // Steht man genau an einem Halt, der noch nicht gezeigt wurde: dort beginnen; ist er zu sehen: weiter
    if (at >= 0 && shown !== at) arrive(at, true, list);
    else if (at >= 0) depart();
    else if (y !== year) send(y);
    setPlaying(true);
  }, [playing, selection, follow, chapter, year, setSelection, send, arrive, depart]);

  const playWorld = useCallback(() => {
    const list = worldStops();
    stopsRef.current = list;
    setFollow(null);
    if (selection) setSelection(null);
    const L = loop.current;
    L.end = MAX_YEAR;
    L.rate = 0;
    L.acc = 0;
    L.wait = 0;
    arrive(0, true, list);
    setPlaying(true);
  }, [selection, setSelection, arrive]);

  const showWorldChapter = useCallback(
    (key: string) => {
      const list = worldStops();
      const i = list.findIndex((s) => s.key === key);
      if (i < 0) return;
      stopsRef.current = list;
      setFollow(null);
      setPlaying(false);
      if (selection) setSelection(null);
      arrive(i, false, list);
    },
    [selection, setSelection, arrive],
  );

  const linger = useCallback((on: boolean) => {
    loop.current.linger = on;
    setLingering(on);
  }, []);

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

  return {
    playing,
    follow,
    stops,
    chapter,
    holding,
    holdFor,
    lingering,
    togglePlay,
    playWorld,
    showWorldChapter,
    linger,
    stop,
    goChapter,
    closeCaption,
  };
}
