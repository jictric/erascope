// Abstände in der Zeit als beschriftete Balken, der eigene hervorgehoben (src/lib/distances.ts).
import { Fragment } from 'react';
import { ago, roundYears, type Comparison, type ComparisonType, type Mark } from '../lib/distances';
import { tx } from '../lib/lang';
import type { Selection } from '../lib/url';
import { formatNumber, formatYear } from '../lib/year';

const DISTANCE_TITLES: Record<ComparisonType, string> = {
  same: tx('Gleich weit zurück', 'As far back'),
  closer: tx('Was näher liegt', 'What lies closer'),
  length: tx('Wie lange', 'How long'),
  lives: tx('Leben wie deins', 'Lives like yours'),
};

/** Ein Name im Vergleich; was es auf der Karte gibt, lässt sich anklicken. */
function MarkName({ m, current, onSelect }: { m: Mark; current: Selection; onSelect: (s: Selection) => void }) {
  if (!m.select || JSON.stringify(m.select) === JSON.stringify(current)) return <span>{m.label}</span>;
  const select = m.select;
  return (
    <button type="button" className="dist-link" title={formatYear(m.year)} onClick={() => onSelect(select)}>
      {m.label}
    </button>
  );
}

export function Distances({
  list,
  since,
  current,
  onSelect,
}: {
  list: Comparison[];
  since?: number;
  current: Selection;
  onSelect: (s: Selection) => void;
}) {
  if (!list.length && since === undefined) return null;
  const back = since !== undefined ? ago(since) : undefined;
  return (
    <div className="panel-section">
      <h3 className="panel-h3">{tx('Abstände in der Zeit', 'Distances in time')}</h3>
      {back && back.years >= 50 && (
        <p className="dist-ago">
          {tx(
            `Vor rund ${formatNumber(roundYears(back.years))} Jahren, etwa ${formatNumber(back.generations)} Generationen.`,
            `About ${formatNumber(roundYears(back.years))} years ago, some ${formatNumber(back.generations)} generations.`,
          )}
        </p>
      )}
      {list.map((c) => {
        const max = Math.max(...c.bars.map((b) => b.years));
        // „Je rund“ nennt den eigenen Abstand; der andere weicht ein wenig ab
        const each = roundYears((c.bars.find((b) => b.own) ?? c.bars[0]).years);
        return (
          <div className="dist" key={c.type}>
            <p className="dist-title">
              {DISTANCE_TITLES[c.type]}
              {c.type === 'same' &&
                tx(` · je rund ${formatNumber(each)} Jahre`, ` · about ${formatNumber(each)} years each`)}
            </p>
            {c.bars.map((b, i) => (
              <div className="dist-bar" key={i}>
                <div className="dist-label">
                  <span className="dist-names">
                    {b.parts.map((m, j) => (
                      <Fragment key={j}>
                        {j > 0 && <span className="dist-arrow">→</span>}
                        <MarkName m={m} current={current} onSelect={onSelect} />
                      </Fragment>
                    ))}
                  </span>
                  {c.type !== 'same' && (
                    // Dauern sind Daten und stehen genau da; Abstände zwischen Lebensmitten nur gerundet
                    <span className="dist-years">
                      {formatNumber(
                        c.type === 'length' || (c.type === 'lives' && b.own) ? b.years : roundYears(b.years),
                      )}{' '}
                      {tx('Jahre', 'years')}
                      {b.note && ` · ${b.note}`}
                    </span>
                  )}
                </div>
                <div className="dist-track" aria-hidden="true">
                  <span
                    className={b.own ? 'is-own' : undefined}
                    style={{ width: `${(c.type === 'same' ? 1 : b.years / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
