// Eine Lebenszeit: was seit einem Geburtsjahr geschah. Die Leiste zeigt das Leben bis heute; ein Klick oder
// Ziehen setzt das Jahr, die Karte zeigt dann die Welt in diesem Alter und das bekannteste Ereignis darauf.
// Darunter die Ereignisse, Vergleiche, die neuen Grenzen seit der Geburt und Menschen von damals.
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { activeRows, type Atlas } from '../lib/data';
import { lifeDistances } from '../lib/distances';
import { fame, t, type Ref } from '../lib/history';
import { tx } from '../lib/lang';
import { borderChanges, eventIn, lifeEvents, lifePeople, type BorderChange } from '../lib/lifetime';
import { yearTicks } from '../lib/lifestory';
import type { Selection } from '../lib/url';
import { formatNumber, formatYear, MAX_YEAR, PRESENT } from '../lib/year';
import { KindIcon } from '../ui/KindIcon';
import { Distances } from './Distances';
import { Axis, useWidth } from './LifeStory';

const STRIP_H = 24;
const AXIS_H = 20;
/** So viele Umbrüche stehen zuerst da, die größten; der Rest und die neuen Namen auf Knopfdruck. */
const CHANGES_SHOWN = 12;
/** So viele Nachfolger nennt eine Zeile, der Rest als Zahl. */
const INTO_SHOWN = 4;

/** Jahre eines Lebens sind alle nach Christus, „n. Chr.“ wäre nur Rauschen. */
const lifeSpan = ([a, b]: readonly [number, number]) => (a === b ? String(a) : `${a} – ${b}`);

/** „mit 11“, im ersten Jahr „im Geburtsjahr“. */
export const ageAt = (age: number) =>
  age <= 0 ? tx('im Geburtsjahr', 'year of birth') : tx(`mit ${formatNumber(age)}`, `age ${formatNumber(age)}`);

interface Props {
  born: number;
  atlas: Atlas;
  year: number;
  onSelect: (s: Selection) => void;
  onYear: (y: number) => void;
}

export function LifeView({ born, atlas, year, onSelect, onYear }: Props) {
  const now = PRESENT;
  const age = now - born;
  const events = useMemo(() => lifeEvents(born), [born]);
  const changes = useMemo(() => borderChanges(atlas.rows, atlas.polities, born), [atlas, born]);
  const people = useMemo(() => lifePeople(born), [born]);
  const distances = useMemo(() => lifeDistances(born, now), [born, now]);
  const happening = events
    .filter((r) => r.when[0] <= year && year <= r.when[1])
    .sort((a, b) => fame('ref', b.id) - fame('ref', a.id))
    .slice(0, 3);
  const self: Selection = { kind: 'life', born };

  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">{tx('Lebenszeit', 'A lifetime')}</span>
        <h2>
          <span className="kind-badge lg" data-kind="life">
            <KindIcon kind="life" size={16} />
          </span>
          {tx(`Geboren ${born}`, `Born in ${born}`)}
        </h2>
        <p className="panel-span">
          {tx(`${formatNumber(age)} Jahre bis heute`, `${formatNumber(age)} years until today`)}
        </p>
      </header>
      <p className="panel-text">
        {tx(
          'Zieh das Jahr durch das Leben: Die Karte zeigt die Welt in jedem Alter, mit dem, was gerade geschah.',
          'Move the year through the life: the map shows the world at every age, with what was happening.',
        )}
      </p>
      <div className="panel-now-box">
        <span className="panel-now-label">
          {year < born
            ? tx(`Im Jahr ${formatYear(year)}`, `In ${formatYear(year)}`)
            : tx(`Im Jahr ${year}`, `In ${year}`)}
        </span>
        <p>
          {year < born
            ? tx(
                `Noch nicht geboren, das dauert noch ${formatNumber(born - year)} Jahre.`,
                `Not yet born; that takes another ${formatNumber(born - year)} years.`,
              )
            : year === born
              ? tx('Das Jahr der Geburt.', 'The year of birth.')
              : year - born === 1
                ? tx('Ein Jahr alt.', 'One year old.')
                : tx(`${formatNumber(year - born)} Jahre alt.`, `${formatNumber(year - born)} years old.`)}
        </p>
        {happening.length > 0 && (
          <p className="life-happening">
            {happening.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ', '}
                <button type="button" className="dist-link" onClick={() => onSelect({ kind: 'ref', id: r.id })}>
                  {t(r.name)}
                </button>
              </span>
            ))}
          </p>
        )}
      </div>
      {year < born && (
        <button type="button" className="panel-action" onClick={() => onYear(born)}>
          {tx(`Zu ${born} springen`, `Jump to ${born}`)}
        </button>
      )}
      <Life born={born} events={events} year={year} onYear={onYear} />
      <Distances list={distances} current={self} onSelect={onSelect} />
      <Borders born={born} changes={changes} atlas={atlas} year={year} onYear={onYear} />
      <People born={born} people={people} onSelect={onSelect} />
    </>
  );
}

/** Das Leben als Leiste mit den Ereignissen darauf, darunter dieselben Ereignisse als Liste. */
function Life({
  born,
  events,
  year,
  onYear,
}: {
  born: number;
  events: Ref[];
  year: number;
  onYear: (y: number) => void;
}) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);
  const span = MAX_YEAR + 1 - born;
  const x = (y: number) => (width * (y - born)) / span;
  const mid = (y: number) => x(y) + width / span / 2;
  const yearAtX = (px: number) =>
    Math.min(MAX_YEAR, Math.max(born, Math.floor(born + (px / Math.max(1, width)) * span)));
  const ticks = useMemo(() => (width ? yearTicks(born, MAX_YEAR, 3, Math.min(0.3, 84 / width)) : []), [born, width]);
  const story = { from: born, to: MAX_YEAR, points: [] };
  const inSpan = born <= year && year <= MAX_YEAR;
  // Jedes zweite Jahrzehnt des Lebens etwas dunkler: Kindheit, Jugend, die Zwanziger …
  const decades = Array.from({ length: Math.ceil(span / 10) }, (_, i) => born + i * 10).filter((_, i) => i % 2 === 1);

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
  const hoveredEvent = hover !== null ? eventIn(events, hover) : undefined;

  return (
    <div className="panel-section story" ref={box}>
      <h3 className="panel-h3">{tx('Was in diesem Leben geschah', 'What happened in this life')}</h3>
      {width > 0 && (
        <div className="story-chart">
          <svg
            width={width}
            height={STRIP_H + AXIS_H}
            role="img"
            aria-label={tx(
              `Ein Leben von ${born} bis ${MAX_YEAR} mit ${events.length} Ereignissen`,
              `A life from ${born} to ${MAX_YEAR} with ${events.length} events`,
            )}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerLeave={() => !dragging.current && setHover(null)}
          >
            <rect className="place-strip-bg" x={0} y={0} width={width} height={STRIP_H} rx={4} />
            {decades.map((d) => (
              <rect
                key={d}
                className="life-decade"
                x={x(d)}
                y={0}
                width={Math.min(x(d + 10), width) - x(d)}
                height={STRIP_H}
              />
            ))}
            {events.map((r) =>
              r.when[1] > r.when[0] ? (
                <rect
                  key={`${r.id}-span`}
                  className="life-span"
                  data-kind={r.kind}
                  x={x(r.when[0])}
                  y={STRIP_H / 2 - 1.5}
                  width={Math.max(2, x(Math.min(MAX_YEAR, r.when[1]) + 1) - x(r.when[0]))}
                  height={3}
                />
              ) : null,
            )}
            {events.map((r) => (
              <circle key={r.id} className="life-dot" data-kind={r.kind} cx={mid(r.when[0])} cy={STRIP_H / 2} r={4} />
            ))}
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
              <strong>{hoveredEvent ? t(hoveredEvent.name) : ageAt(hover - born)}</strong>
              <span>
                {hover}
                {hoveredEvent && ` · ${ageAt(hover - born)}`}
              </span>
            </div>
          )}
        </div>
      )}
      <ul className="panel-list life-events">
        {events.map((r) => {
          const current = r.when[0] <= year && year <= r.when[1];
          return (
            <li key={r.id} className={current ? 'is-now' : undefined}>
              <button
                type="button"
                aria-current={current || undefined}
                title={tx(`Zu ${formatYear(r.when[0])} springen`, `Jump to ${formatYear(r.when[0])}`)}
                onClick={() => onYear(r.when[0])}
              >
                <span className="kind-badge" data-kind={r.kind}>
                  <KindIcon kind={r.kind} size={12} />
                </span>
                <span className="grow">
                  {t(r.name)}
                  <small>
                    {lifeSpan(r.when)} · {ageAt(r.when[0] - born)}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Staaten, die es bei der Geburt gab und die heute anders dastehen. */
function Borders({
  born,
  changes,
  atlas,
  year,
  onYear,
}: {
  born: number;
  changes: BorderChange[];
  atlas: Atlas;
  year: number;
  onYear: (y: number) => void;
}) {
  const [all, setAll] = useState(false);
  const label = (n: string) => atlas.polities.get(n)?.label ?? n;
  const count = (y: number) => activeRows(atlas.rows, y).filter((r) => !r.relation).length;
  // Zuerst die Umbrüche, die größten davon, in der Folge der Jahre; neue Namen und Ordnungen auf Knopfdruck
  const shown = all
    ? changes
    : changes
        .filter((c) => c.kind !== 'rename')
        .sort((a, b) => b.size - a.size)
        .slice(0, CHANGES_SHOWN)
        .sort((a, b) => a.year - b.year || a.from.localeCompare(b.from));
  return (
    <div className="panel-section">
      <h3 className="panel-h3">{tx('Neue Grenzen seitdem', 'New borders since')}</h3>
      <p className="panel-muted">
        {tx(
          `${born}: ${formatNumber(count(born))} Staaten auf der Karte, ${MAX_YEAR}: ${formatNumber(count(MAX_YEAR))}.`,
          `${born}: ${formatNumber(count(born))} states on the map, ${MAX_YEAR}: ${formatNumber(count(MAX_YEAR))}.`,
        )}
      </p>
      {changes.length ? (
        <ul className="panel-list life-borders">
          {shown.map((c) => {
            const rest = c.into.length - INTO_SHOWN;
            return (
              <li key={c.from} className={year === c.seen ? 'is-now' : undefined}>
                <button
                  type="button"
                  aria-current={year === c.seen || undefined}
                  title={tx(`Die Karte von ${formatYear(c.seen)} zeigen`, `Show the map of ${formatYear(c.seen)}`)}
                  onClick={() => onYear(c.seen)}
                >
                  <span className="num">{c.year}</span>
                  <span className="grow">
                    {label(c.from)}
                    <span className="dist-arrow">→</span>
                    {c.into.slice(0, INTO_SHOWN).map(label).join(', ')}
                    {rest > 0 && tx(` und ${formatNumber(rest)} weitere`, ` and ${formatNumber(rest)} more`)}
                    <small>{ageAt(c.year - born)}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="panel-muted">
          {tx('Seitdem keine neuen Grenzen auf der Karte.', 'No new borders on the map since then.')}
        </p>
      )}
      {(all || shown.length < changes.length) && (
        <button type="button" className="panel-action" onClick={() => setAll((on) => !on)}>
          {all
            ? tx('Nur die größten zeigen', 'Show only the largest')
            : tx(`Alle ${changes.length} zeigen`, `Show all ${changes.length}`)}
        </button>
      )}
      <p className="panel-note">
        {tx(
          `Die Karte des Geburtsjahrs über die von ${MAX_YEAR} gelegt, nach Cliopatria: Staaten, die zerfielen, in einem anderen aufgingen, eine neue Ordnung oder einen neuen Namen bekamen oder einen Teil als eigenen Staat abgaben.`,
          `The map of the birth year laid over the ${MAX_YEAR} map, from Cliopatria: states that broke up, merged into another, got a new order or name, or lost a part that became a state of its own.`,
        )}
      </p>
    </div>
  );
}

/** Menschen, die bei der Geburt schon alt waren, und die im selben Jahr Geborenen. */
function People({
  born,
  people,
  onSelect,
}: {
  born: number;
  people: { elders: Ref[]; peers: Ref[] };
  onSelect: (s: Selection) => void;
}) {
  if (!people.elders.length && !people.peers.length) return null;
  const chip = (r: Ref, note: string) => (
    <button key={r.id} type="button" className="panel-chip" onClick={() => onSelect({ kind: 'ref', id: r.id })}>
      <span className="kind-badge" data-kind="person">
        <KindIcon kind="person" size={12} />
      </span>
      {t(r.name)}
      <span className="panel-chip-phase">· {note}</span>
    </button>
  );
  return (
    <div className="panel-section">
      <h3 className="panel-h3">{tx('Menschen', 'People')}</h3>
      {people.elders.length > 0 && (
        <>
          <p className="life-people-title">{tx('Bei der Geburt schon über 60', 'Over 60 at the time of birth')}</p>
          <div className="life-chips">{people.elders.map((r) => chip(r, String(born - r.when[0])))}</div>
        </>
      )}
      {people.peers.length > 0 && (
        <>
          <p className="life-people-title">{tx('Im selben Jahr geboren', 'Born the same year')}</p>
          <div className="life-chips">
            {people.peers.map((r) => chip(r, r.alive ? tx('lebt', 'alive') : `† ${r.died ?? r.when[1]}`))}
          </div>
        </>
      )}
    </div>
  );
}
