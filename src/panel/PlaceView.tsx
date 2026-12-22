// Ein Ort und wer dort herrschte: alle Staaten nacheinander auf einer Zeitachse bis heute. Ein Klick in die
// Leiste oder auf einen Herrscher setzt das Jahr, so zeigt die Karte den Ort unter ihm; der Staat des Jahres
// lässt sich von hier aus öffnen.
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Atlas } from '../lib/data';
import { KIND_NAMES, ref as refById, t, type LonLat } from '../lib/history';
import { LANG, tx } from '../lib/lang';
import { astro, fromAstro, yearTicks } from '../lib/lifestory';
import { placeRulers, rulerIn, type Ruler } from '../lib/place';
import { loadPlaces, nameAt, placesLoaded } from '../lib/placenames';
import type { Selection } from '../lib/url';
import { formatNumber, formatSpan, formatYear, MAX_YEAR, yearsBetween } from '../lib/year';
import { swatchFor } from '../theme';
import { KindIcon } from '../ui/KindIcon';
import { Axis, useWidth } from './LifeStory';

const STRIP_H = 24;
const AXIS_H = 20;

const coord = (v: number, pos: string, neg: string) =>
  `${Math.abs(v)
    .toFixed(2)
    .replace('.', LANG === 'de' ? ',' : '.')}° ${v >= 0 ? pos : neg}`;

/** „31,78° N, 35,23° O“ */
export const formatPlace = ([lon, lat]: LonLat) => `${coord(lat, 'N', 'S')}, ${coord(lon, tx('O', 'E'), 'W')}`;

/** Mitte einer Herrschaft, als Jahr ohne Jahr 0. */
const middle = (r: Ruler) => fromAstro((astro(r.from) + astro(r.to)) / 2);

interface Props {
  at: LonLat;
  refId?: string;
  atlas: Atlas;
  year: number;
  onSelect: (s: Selection) => void;
  onYear: (y: number) => void;
}

export function PlaceView({ at, refId, atlas, year, onSelect, onYear }: Props) {
  const [lon, lat] = at;
  const rulers = useMemo(() => placeRulers(atlas.rows, [lon, lat]), [atlas.rows, lon, lat]);
  const r = refId ? refById(refId) : undefined;
  const states = rulers.filter((x) => x.name);
  const last = states[states.length - 1];
  const today = last && last.to >= MAX_YEAR ? atlas.polities.get(last.name!) : undefined;
  const places = usePlaces();
  const known = useMemo(() => (places ? nameAt([lon, lat], places) : undefined), [places, lon, lat]);
  const inToday = today && tx(`Ort in ${today.label}`, `A place in ${today.label}`);
  const title = r
    ? t(r.name)
    : known
      ? known.near
        ? tx(`Bei ${t(known.name)}`, `Near ${t(known.name)}`)
        : t(known.name)
      : (inToday ?? tx('Ein Ort', 'A place'));
  // Steht im Titel ein Name, sagt die Zeile darüber das Land von heute
  const eyebrow = (r || known) && inToday ? inToday : tx('Ort', 'Place');
  const now = rulerIn(rulers, year);
  const nowPolity = now?.name ? atlas.polities.get(now.name) : undefined;
  const count = new Set(states.map((s) => s.name)).size;
  const first = rulers[0];

  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">
          {eyebrow} · {formatPlace(at)}
        </span>
        <h2>
          <span className="kind-badge lg" data-kind="place">
            <KindIcon kind="place" size={16} />
          </span>
          {title}
        </h2>
        <p className="panel-span">
          {first
            ? tx(
                `${formatNumber(count)} ${count === 1 ? 'Staat' : 'Staaten'} seit ${formatYear(first.from)}`,
                `${formatNumber(count)} ${count === 1 ? 'state' : 'states'} since ${formatYear(first.from)}`,
              )
            : tx('Kein Staat verzeichnet', 'No state recorded')}
        </p>
      </header>
      <div className="panel-now-box">
        <span className="panel-now-label">{tx(`Im Jahr ${formatYear(year)}`, `In ${formatYear(year)}`)}</span>
        {nowPolity ? (
          <p>
            {/* Der Name ist der Weg zum Staat; „hier“ sagt, wie lange er diesen Ort hielt */}
            <button
              type="button"
              className="dist-link"
              onClick={() => onSelect({ kind: 'polity', name: nowPolity.name })}
            >
              {nowPolity.label}
            </button>
            , {tx('hier', 'here')} {formatSpan(now!.from, now!.to)}
          </p>
        ) : (
          <p>
            {first && year < first.from
              ? tx('Noch kein Staat verzeichnet.', 'No state recorded yet.')
              : tx('Kein Staat verzeichnet.', 'No state recorded.')}
          </p>
        )}
      </div>
      {r && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'ref', id: r.id })}>
          <span className="kind-badge" data-kind={r.kind}>
            <KindIcon kind={r.kind} size={12} />
          </span>
          {t(KIND_NAMES[r.kind])}: {t(r.name)}
        </button>
      )}
      {first ? (
        <Rulers rulers={rulers} atlas={atlas} year={year} onYear={onYear} />
      ) : (
        <p className="panel-muted">
          {tx(
            'Cliopatria verzeichnet hier zu keiner Zeit einen Staat, etwa auf dem Meer.',
            'Cliopatria records no state here at any time, for example at sea.',
          )}
        </p>
      )}
    </>
  );
}

/** Die bekannten Orte; der Atlas lädt sie gleich nach dem Start, darum sind sie meist schon da. */
function usePlaces() {
  const [places, setPlaces] = useState(placesLoaded);
  useEffect(() => {
    if (!places) void loadPlaces().then(setPlaces);
  }, [places]);
  return places;
}

/** Die Herrscher als Leiste und als Liste auf derselben Zeitachse bis heute. */
function Rulers({
  rulers,
  atlas,
  year,
  onYear,
}: {
  rulers: Ruler[];
  atlas: Atlas;
  year: number;
  onYear: (y: number) => void;
}) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);

  const from = rulers[0].from;
  const a0 = astro(from);
  const span = astro(MAX_YEAR) + 1 - a0;
  // Von der linken Kante des ersten Jahrs bis zur rechten des letzten
  const pos = (a: number) => (width * (a - a0)) / span;
  const x = (y: number) => pos(astro(y));
  /** Mitte eines Jahrs: Dort steht die Linie des gewählten Jahrs. */
  const mid = (y: number) => x(y) + width / span / 2;
  const yearAtX = (px: number) =>
    fromAstro(Math.min(a0 + span - 1, Math.max(a0, Math.floor(a0 + (px / Math.max(1, width)) * span))));
  const ticks = useMemo(() => (width ? yearTicks(from, MAX_YEAR, 3, Math.min(0.3, 84 / width)) : []), [from, width]);
  const story = { from, to: MAX_YEAR, points: [] };
  const inSpan = from <= year && year <= MAX_YEAR;
  const named = (r: Ruler) =>
    r.name ? (atlas.polities.get(r.name)?.label ?? r.name) : tx('Kein Staat verzeichnet', 'No state recorded');
  const tone = (r: Ruler) => (r.name ? atlas.polities.get(r.name)?.tone : undefined);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const y = yearAtX(e.clientX - e.currentTarget.getBoundingClientRect().left);
    setHover(y);
    if (dragging.current) onYear(y);
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onMove(e);
  };
  const onUp = () => {
    dragging.current = false;
  };
  const hovered = hover !== null ? rulerIn(rulers, hover) : undefined;

  return (
    <div className="panel-section story" ref={box}>
      <h3 className="panel-h3">{tx('Wer herrschte hier?', 'Who ruled here?')}</h3>
      {width > 0 && (
        <>
          <div className="story-chart">
            <svg
              width={width}
              height={STRIP_H + AXIS_H}
              role="img"
              aria-label={tx(
                `Herrscher über diesen Ort von ${formatYear(from)} bis heute`,
                `Rulers of this place from ${formatYear(from)} until today`,
              )}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={() => !dragging.current && setHover(null)}
            >
              <rect className="place-strip-bg" x={0} y={0} width={width} height={STRIP_H} rx={4} />
              {rulers.map((r) => {
                const c = tone(r);
                if (c === undefined) return null;
                const x0 = pos(astro(r.from));
                const w = Math.max(1, pos(astro(r.to) + 1) - x0 - 1);
                return <rect key={`${r.name}|${r.from}`} x={x0} y={0} width={w} height={STRIP_H} fill={swatchFor(c)} />;
              })}
              {inSpan && hover === null && (
                <line className="place-now" x1={mid(year)} x2={mid(year)} y1={-3} y2={STRIP_H + 3} />
              )}
              {hover !== null && (
                <line className="place-hover" x1={mid(hover)} x2={mid(hover)} y1={-3} y2={STRIP_H + 3} />
              )}
              <Axis story={story} ticks={ticks} x={x} y={STRIP_H + 15} width={width} />
            </svg>
            {hover !== null && (
              <div className="story-tip" style={{ left: Math.min(width - 80, Math.max(80, mid(hover))) }}>
                <strong>{hovered ? named(hovered) : tx('Kein Staat verzeichnet', 'No state recorded')}</strong>
                <span>{formatYear(hover)}</span>
              </div>
            )}
          </div>
          <ul className="story-others place-rulers">
            {rulers.map((r) => {
              const c = tone(r);
              const left = pos(astro(r.from));
              const w = Math.max(3, pos(astro(r.to) + 1) - left);
              const current = r.from <= year && year <= r.to;
              return (
                <li key={`${r.name}|${r.from}`} className={current ? 'is-now' : undefined}>
                  <button
                    type="button"
                    aria-current={current || undefined}
                    title={tx(`Zu ${formatYear(middle(r))} springen`, `Jump to ${formatYear(middle(r))}`)}
                    onClick={() => onYear(current ? year : middle(r))}
                  >
                    <span className="story-row">
                      {c !== undefined ? (
                        <span className="swatch" style={{ background: swatchFor(c) }} />
                      ) : (
                        <span className="swatch is-gap" />
                      )}
                      <span className={r.name ? 'grow' : 'grow is-gap'}>{named(r)}</span>
                      <span className="num">{formatSpan(r.from, r.to)}</span>
                    </span>
                    <span className="story-track" aria-hidden="true">
                      <span
                        className={r.name ? 'story-bar' : 'story-bar is-gap'}
                        style={{ left, width: w, borderRadius: 3 }}
                      />
                      {inSpan && <span className="story-tick" style={{ left: mid(year) }} />}
                    </span>
                    <span className="visually-hidden">
                      {formatNumber(yearsBetween(r.from, r.to))} {tx('Jahre', 'years')}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="panel-note">
        {tx(
          'Nach den Grenzen aus Cliopatria. Wo sich Staaten überlagern, steht der kleinere; Lücken unter zehn Jahren fehlen.',
          'From the borders in Cliopatria. Where states overlap, the smaller one is shown; gaps under ten years are left out.',
        )}
      </p>
    </div>
  );
}
