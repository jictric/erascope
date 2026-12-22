// Eine Epoche wie im Schulbuch: was sie ausmacht, ihre Zeitabschnitte, die bekanntesten Ereignisse und
// Menschen und was zur selben Zeit anderswo war. Ein Klick auf ein Ereignis zeigt es samt seinem Jahr.
import { useMemo } from 'react';
import type { Atlas } from '../lib/data';
import {
  BAND,
  epoch as epochById,
  epochCivs,
  epochHighlights,
  epochKind,
  epochSpan,
  partsOf,
  type Epoch,
} from '../lib/epochs';
import { midYear, t, type Ref } from '../lib/history';
import { tx } from '../lib/lang';
import type { Selection } from '../lib/url';
import { formatNumber, formatWhen, formatYear, MAX_YEAR, yearsBetween } from '../lib/year';
import { swatchFor } from '../theme';
import { KindIcon } from '../ui/KindIcon';

interface Props {
  epoch: Epoch;
  atlas: Atlas;
  year: number;
  onSelect: (s: Selection) => void;
  onYear: (y: number) => void;
}

/** Abstände in Jahren gerundet, wie man sie bei Epochen sagt: „rund 300 Jahre“. */
const roughly = (n: number) => formatNumber(n >= 200 ? Math.round(n / 50) * 50 : n >= 30 ? Math.round(n / 10) * 10 : n);

/** Die Epoche davor und danach: auf dem Regler, oder unter den Zeitabschnitten derselben Epoche. */
function neighbours(e: Epoch): [Epoch | undefined, Epoch | undefined] {
  const list = e.band ? BAND : e.parent ? partsOf(epochById(e.parent)!) : [];
  const i = list.indexOf(e);
  return i < 0 ? [undefined, undefined] : [list[i - 1], list[i + 1]];
}

export function EpochView({ epoch: e, atlas, year, onSelect, onYear }: Props) {
  const parent = e.parent ? epochById(e.parent) : undefined;
  const parts = partsOf(e);
  const { events, people } = useMemo(() => epochHighlights(e), [e, atlas]);
  const others = useMemo(() => epochCivs(e), [e]);
  const inside = e.from <= year && year <= e.to;
  const part = inside ? parts.find((p) => p.from <= year && year <= p.to) : undefined;
  const [prev, next] = neighbours(e);
  const length = yearsBetween(e.from, Math.min(e.to, MAX_YEAR));
  // Ein Ereignis zeigen: das Jahr dorthin, und sein Panel mit dem Weg zurück
  const show = (r: Ref) => {
    onYear(midYear(r.when));
    onSelect({ kind: 'ref', id: r.id });
  };
  const civTone = (id: string) => atlas.civs.find((c) => c.id === id)?.tone ?? 0;

  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">
          {epochKind(e)} · {t(e.where)}
        </span>
        <h2>
          <span className="kind-badge lg" data-kind="epoch">
            <KindIcon kind="epoch" size={16} />
          </span>
          {t(e.name)}
        </h2>
        <p className="panel-span">
          {epochSpan(e)}
          {!e.since && e.to < MAX_YEAR && ` · ${tx(`rund ${roughly(length)} Jahre`, `about ${roughly(length)} years`)}`}
        </p>
      </header>
      {parent && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'epoch', id: parent.id })}>
          <span className="kind-badge" data-kind="epoch">
            <KindIcon kind="epoch" size={12} />
          </span>
          {tx('Teil von', 'Part of')}: {t(parent.name)}
        </button>
      )}
      <p className="panel-text">{t(e.text)}</p>
      <div className="panel-now-box">
        <span className="panel-now-label">{tx(`Im Jahr ${formatYear(year)}`, `In ${formatYear(year)}`)}</span>
        {part ? (
          <>
            <strong>{t(part.name)}</strong>
            <p>{t(part.text)}</p>
          </>
        ) : (
          <p>
            {inside
              ? e.to >= MAX_YEAR
                ? tx(
                    `Seit rund ${roughly(yearsBetween(e.from, year))} Jahren im Gange.`,
                    `Under way for about ${roughly(yearsBetween(e.from, year))} years.`,
                  )
                : tx(
                    `Seit rund ${roughly(yearsBetween(e.from, year))} Jahren im Gange, noch rund ${roughly(yearsBetween(year, e.to))} Jahre bis zum Ende.`,
                    `Under way for about ${roughly(yearsBetween(e.from, year))} years, with about ${roughly(yearsBetween(year, e.to))} to go.`,
                  )
              : year < e.from
                ? tx(
                    `Noch nicht begonnen, das dauert noch rund ${roughly(yearsBetween(year, e.from))} Jahre.`,
                    `Not yet begun; that takes about another ${roughly(yearsBetween(year, e.from))} years.`,
                  )
                : tx(
                    `Schon vorbei, seit rund ${roughly(yearsBetween(e.to, year))} Jahren.`,
                    `Already over, for about ${roughly(yearsBetween(e.to, year))} years.`,
                  )}
          </p>
        )}
      </div>
      {!inside && (
        <button type="button" className="panel-action" onClick={() => onYear(e.show)}>
          {tx(`Zu ${formatYear(e.show)} springen`, `Jump to ${formatYear(e.show)}`)}
        </button>
      )}

      {parts.length > 0 && (
        <div className="panel-section">
          <h3 className="panel-h3">{tx('Zeitabschnitte', 'Periods')}</h3>
          <ol className="panel-list panel-phases">
            {parts.map((p) => {
              const current = p.from <= year && year <= p.to;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className={current ? 'is-current' : undefined}
                    onClick={() => onSelect({ kind: 'epoch', id: p.id })}
                  >
                    <span className="panel-phase-dot" aria-hidden="true" />
                    <span className="grow">
                      {t(p.name)}
                      <small>{epochSpan(p)}</small>
                    </span>
                    {current && <span className="panel-now">{tx('jetzt', 'now')}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {events.length > 0 && (
        <div className="panel-section">
          <h3 className="panel-h3">{tx('Wichtige Ereignisse', 'Key events')}</h3>
          <ul className="panel-list epoch-events">
            {events.map((r) => {
              const current = r.when[0] <= year && year <= r.when[1];
              return (
                <li key={r.id} className={current ? 'is-now' : undefined}>
                  <button type="button" aria-current={current || undefined} onClick={() => show(r)}>
                    <span className="kind-badge" data-kind={r.kind}>
                      <KindIcon kind={r.kind} size={12} />
                    </span>
                    <span className="grow">
                      {t(r.name)}
                      <small>{formatWhen(r.when, r.approx)}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {people.length > 0 && (
        <div className="panel-section">
          <h3 className="panel-h3">{tx('Menschen', 'People')}</h3>
          <div className="life-chips">
            {people.map((r) => (
              <button key={r.id} type="button" className="panel-chip" onClick={() => show(r)}>
                <span className="kind-badge" data-kind="person">
                  <KindIcon kind="person" size={12} />
                </span>
                {t(r.name)}
                <span className="panel-chip-phase">· {formatWhen(r.when, r.approx)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div className="panel-section">
          <h3 className="panel-h3">
            {e.at
              ? tx('Zur selben Zeit anderswo', 'Elsewhere at the same time')
              : tx('Zivilisationen in dieser Zeit', 'Civilizations of the time')}
          </h3>
          <div className="life-chips">
            {others.map((c) => (
              <button
                key={c.id}
                type="button"
                className="panel-chip"
                onClick={() => onSelect({ kind: 'civ', id: c.id })}
              >
                <span className="swatch" style={{ background: swatchFor(civTone(c.id)) }} />
                {t(c.short ?? c.name)}
              </button>
            ))}
          </div>
        </div>
      )}

      {(prev || next) && (
        <nav className="epoch-nav" aria-label={tx('Epochen davor und danach', 'Epochs before and after')}>
          {prev ? (
            <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'epoch', id: prev.id })}>
              <span aria-hidden="true">←</span> {t(prev.name)}
            </button>
          ) : (
            <span />
          )}
          {next && (
            <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'epoch', id: next.id })}>
              {t(next.name)} <span aria-hidden="true">→</span>
            </button>
          )}
        </nav>
      )}
      {e.band && (
        <p className="panel-note">
          {tx(
            'Die Einteilung in Antike, Mittelalter und Neuzeit kommt aus der Geschichte Europas. Anderswo teilt man die Zeit anders ein, in China etwa nach Dynastien.',
            'Dividing time into antiquity, the Middle Ages and the modern age comes from European history. Elsewhere time is divided differently, in China by dynasties, for example.',
          )}
        </p>
      )}
    </>
  );
}
