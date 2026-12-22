import { Fragment, useEffect, useMemo, useState } from 'react';
import type { Atlas, Civ, Polity } from '../lib/data';
import { ago, civDistances, refDistances, roundYears, type Comparison, type ComparisonType, type Mark } from '../lib/distances';
import { peakYear } from '../lib/find';
import { deTitle, duration, KIND_NAMES, midYear, phaseAt, ref as refById, regionName, t, type Phase, type Ref } from '../lib/history';
import { momentsAt, type Moment } from '../lib/sametime';
import type { Selection } from '../lib/url';
import { wikiSummary, type Summary, type WikiRef } from '../lib/wiki';
import { formatArea, formatNumber, formatSpan, formatWhen, formatYear, overlap, yearsBetween } from '../lib/year';
import { swatchFor } from '../theme';
import { KindIcon } from '../ui/KindIcon';

interface Props {
  atlas: Atlas;
  year: number;
  selection: Selection;
  /** Auswahl aus dem Panel heraus: die Karte fliegt hin. */
  onSelect: (s: Selection) => void;
  onYear: (y: number) => void;
}

function useSummary(ref: WikiRef | null): { summary: Summary | null; loading: boolean } {
  const [state, setState] = useState<{ summary: Summary | null; loading: boolean }>({ summary: null, loading: false });
  const key = ref ? `${ref.deTitle}|${ref.wikidata}|${ref.enTitle}` : '';
  useEffect(() => {
    if (!ref) {
      setState({ summary: null, loading: false });
      return;
    }
    let alive = true;
    setState({ summary: null, loading: true });
    wikiSummary(ref).then((summary) => alive && setState({ summary, loading: false }));
    return () => {
      alive = false;
    };
  }, [key]);
  return state;
}

function WikiBlock({ refInfo }: { refInfo: WikiRef | null }) {
  const { summary, loading } = useSummary(refInfo);
  if (loading) return <p className="panel-muted">Lade Kurztext aus Wikipedia …</p>;
  if (!summary) return null;
  return (
    <div className="panel-wiki">
      <p>{summary.extract}</p>
      <a href={summary.url} target="_blank" rel="noreferrer">
        Wikipedia{summary.lang === 'en' ? ' (englisch)' : ''}: {summary.title} ↗
      </a>
    </div>
  );
}

function Concurrent({
  span,
  exclude,
  civs,
  onSelect,
}: {
  span: [number, number];
  exclude?: string;
  civs: Civ[];
  onSelect: (s: Selection) => void;
}) {
  const list = civs
    .filter((c) => c.id !== exclude)
    .map((c) => ({ c, o: overlap(span, [c.from, c.to]) }))
    .filter((e): e is { c: Civ; o: [number, number] } => e.o !== null)
    .map((e) => ({ ...e, n: yearsBetween(e.o[0], e.o[1]) }))
    .sort((a, b) => b.n - a.n);
  if (!list.length) return null;
  return (
    <div className="panel-section">
      <h3 className="panel-h3">Gleichzeitig mit</h3>
      <ul className="panel-list">
        {list.map(({ c, o, n }) => (
          <li key={c.id}>
            <button type="button" onClick={() => onSelect({ kind: 'civ', id: c.id })}>
              <span className="swatch" style={{ background: swatchFor(c.tone) }} />
              <span className="grow">
                {t(c.name)}
                <small>{formatSpan(o[0], o[1])}</small>
              </span>
              <span className="num">{formatNumber(n)} J.</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const DISTANCE_TITLES: Record<ComparisonType, string> = {
  same: 'Gleich weit zurück',
  closer: 'Was näher liegt',
  length: 'Wie lange',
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

/** Abstände in der Zeit: Vergleiche als Balken, der eigene hervorgehoben. */
function Distances({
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
      <h3 className="panel-h3">Abstände in der Zeit</h3>
      {back && back.years >= 50 && (
        <p className="dist-ago">
          Vor rund {formatNumber(roundYears(back.years))} Jahren, etwa {formatNumber(back.generations)} Generationen.
        </p>
      )}
      {list.map((c) => {
        const max = Math.max(...c.bars.map((b) => b.years));
        return (
          <div className="dist" key={c.type}>
            <p className="dist-title">
              {DISTANCE_TITLES[c.type]}
              {c.type === 'same' && ` · je rund ${formatNumber(roundYears(c.bars[0].years))} Jahre`}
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
                    <span className="dist-years">{formatNumber(c.type === 'length' ? b.years : roundYears(b.years))} Jahre</span>
                  )}
                </div>
                <div className="dist-track" aria-hidden="true">
                  <span className={b.own ? 'is-own' : undefined} style={{ width: `${(c.type === 'same' ? 1 : b.years / max) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="panel-facts">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const phaseSpan = (p: Phase) => formatSpan(p.from, p.to, p.approx);

function Phases({ civ, year, onYear }: { civ: Civ; year: number; onYear: (y: number) => void }) {
  const now = phaseAt(civ, year);
  return (
    <div className="panel-section">
      <h3 className="panel-h3">Phasen</h3>
      <ol className="panel-list panel-phases">
        {civ.phases.map((p) => {
          const current = p === now;
          return (
            <li key={`${p.from}-${t(p.name)}`}>
              <button
                type="button"
                className={current ? 'is-current' : undefined}
                aria-current={current ? 'step' : undefined}
                onClick={() => onYear(midYear([p.from, p.to]))}
              >
                <span className="panel-phase-dot" aria-hidden="true" />
                <span className="grow">
                  {t(p.name)}
                  <small>{phaseSpan(p)}</small>
                </span>
                {current && <span className="panel-now">jetzt</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function CivView({ civ, atlas, year, onSelect, onYear }: { civ: Civ } & Omit<Props, 'selection'>) {
  const active = civ.from <= year && year <= civ.to;
  const phase = active ? phaseAt(civ, year) : undefined;
  const jump = peakYear(civ, atlas.rows);
  const distances = useMemo(() => civDistances(civ), [civ]);
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">Zivilisation · {regionName(civ.region)}</span>
        <h2>
          <span className="swatch lg" style={{ background: swatchFor(civ.tone) }} />
          {t(civ.name)}
        </h2>
        <p className="panel-span">
          {formatSpan(civ.from, civ.to, civ.approx)} · {civ.approx ? 'ca. ' : ''}
          {formatNumber(duration(civ))} Jahre
        </p>
      </header>
      <p className="panel-text">{t(civ.summary)}</p>
      <div className="panel-now-box">
        <span className="panel-now-label">Im Jahr {formatYear(year)}</span>
        {phase ? (
          <>
            <strong>{t(phase.name)}</strong>
            <p>{t(phase.text)}</p>
          </>
        ) : (
          <p>
            {active
              ? `Besteht seit ${formatNumber(yearsBetween(civ.from, year))} Jahren.`
              : year < civ.from
                ? `Noch nicht entstanden, das dauert noch ${formatNumber(yearsBetween(year, civ.from))} Jahre.`
                : `Schon vergangen, seit ${formatNumber(yearsBetween(civ.to, year))} Jahren.`}
          </p>
        )}
      </div>
      <Facts
        items={[
          ...(civ.capital ? ([['Hauptorte', t(civ.capital)]] as [string, string][]) : []),
          ...(civ.peak ? ([['Höhepunkt', formatSpan(civ.peak[0], civ.peak[1])]] as [string, string][]) : []),
        ]}
      />
      {jump !== undefined && !(civ.peak && civ.peak[0] <= year && year <= civ.peak[1]) && (
        <button type="button" className="panel-action" onClick={() => onYear(jump)}>
          Zum Höhepunkt springen
        </button>
      )}
      <Phases civ={civ} year={year} onYear={onYear} />
      <Distances list={distances} current={{ kind: 'civ', id: civ.id }} onSelect={onSelect} />
      <WikiBlock refInfo={{ deTitle: deTitle('civ', civ), enTitle: civ.wiki.en }} />
      <Concurrent span={[civ.from, civ.to]} exclude={civ.id} civs={atlas.civs} onSelect={onSelect} />
    </>
  );
}

/** Wie der Bezugspunkt im gewählten Jahr dasteht: gebaut, geboren, vorbei. */
function refNow(r: Ref, year: number): string {
  const [a, b] = r.when;
  const ca = r.approx ? 'etwa ' : '';
  const n = (from: number, to: number) => `${ca}${formatNumber(yearsBetween(from, to))}`;
  if (year < a) {
    if (r.kind === 'person') return `Wird in ${n(year, a)} Jahren geboren.`;
    if (r.kind === 'building') return `Baubeginn in ${n(year, a)} Jahren.`;
    return `In ${n(year, a)} Jahren.`;
  }
  if (year > b) {
    if (r.kind === 'person') return `Gestorben vor ${n(b, year)} Jahren.`;
    if (r.kind === 'building') return `Fertig seit ${n(b, year)} Jahren.`;
    return `Vor ${n(b, year)} Jahren.`;
  }
  if (r.kind === 'person') return `Lebt, ist ${n(a, year)} Jahre alt.`;
  if (r.kind === 'building') return a === b ? 'Wird in diesem Jahr gebaut.' : 'Wird gerade gebaut.';
  return a === b ? 'Geschieht in diesem Jahr.' : 'Ist im Gange.';
}

const momentTitle = (m: Moment) => (m.type === 'ref' ? t(m.ref.name) : t(m.civ.short ?? m.civ.name));
const momentSub = (m: Moment) =>
  m.type === 'ref' ? formatWhen(m.ref.when, m.ref.approx) : m.phase ? t(m.phase.name) : 'Zivilisation';

/** Was sonst zur selben Zeit bekannt ist, die bekanntesten zuerst. */
function SameTime({ year, exclude, onSelect }: { year: number; exclude: string; onSelect: (s: Selection) => void }) {
  const list = momentsAt(year)
    .filter((m) => m.key !== exclude)
    .slice(0, 10);
  if (!list.length) return null;
  return (
    <div className="panel-section">
      <h3 className="panel-h3">Zur selben Zeit</h3>
      <ul className="panel-list">
        {list.map((m) => (
          <li key={m.key}>
            <button
              type="button"
              onClick={() => onSelect(m.type === 'ref' ? { kind: 'ref', id: m.ref.id } : { kind: 'civ', id: m.civ.id })}
            >
              <span className="kind-badge" data-kind={m.type === 'ref' ? m.ref.kind : 'civ'}>
                <KindIcon kind={m.type === 'ref' ? m.ref.kind : 'civ'} size={12} />
              </span>
              <span className="grow">
                {momentTitle(m)}
                <small>{momentSub(m)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RefView({ r, atlas, year, onSelect, onYear }: { r: Ref } & Omit<Props, 'selection'>) {
  const civ = r.civ ? atlas.civs.find((c) => c.id === r.civ) : undefined;
  const mid = midYear(r.when);
  const phase = civ ? phaseAt(civ, mid) : undefined;
  const length = yearsBetween(r.when[0], r.when[1]);
  const inside = r.when[0] <= year && year <= r.when[1];
  const distances = useMemo(() => refDistances(r), [r]);
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">
          {t(KIND_NAMES[r.kind])} · {t(r.place)}
        </span>
        <h2>
          <span className="kind-badge lg" data-kind={r.kind}>
            <KindIcon kind={r.kind} size={16} />
          </span>
          {t(r.name)}
        </h2>
        <p className="panel-span">
          {formatWhen(r.when, r.approx)}
          {length > 0 && ` · ${r.approx ? 'ca. ' : ''}${formatNumber(length)} Jahre`}
        </p>
      </header>
      <p className="panel-text">{t(r.text)}</p>
      <div className="panel-now-box">
        <span className="panel-now-label">Im Jahr {formatYear(year)}</span>
        <p>{refNow(r, year)}</p>
      </div>
      {!inside && (
        <button type="button" className="panel-action" onClick={() => onYear(mid)}>
          Zu {formatYear(mid)} springen
        </button>
      )}
      {civ && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'civ', id: civ.id })}>
          <span className="swatch" style={{ background: swatchFor(civ.tone) }} />
          Gehört zu: {t(civ.name)}
          {phase && <span className="panel-chip-phase">· {t(phase.name)}</span>}
        </button>
      )}
      <Distances list={distances} since={mid} current={{ kind: 'ref', id: r.id }} onSelect={onSelect} />
      <SameTime year={mid} exclude={`ref:${r.id}`} onSelect={onSelect} />
      <WikiBlock refInfo={{ deTitle: deTitle('ref', r), enTitle: r.wiki.en }} />
    </>
  );
}

function PolityView({ polity, atlas, year, onSelect }: { polity: Polity } & Omit<Props, 'selection' | 'onYear'>) {
  const civ = atlas.civs.find((c) => c.id === polity.civ);
  const now = polity.rows.find((r) => r.from <= year && year <= r.to && !r.relation);
  const exists = polity.from <= year && year <= polity.to;
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">Staat</span>
        <h2>
          <span className="swatch lg" style={{ background: swatchFor(polity.tone) }} />
          {polity.label}
        </h2>
        <p className="panel-span">
          {formatSpan(polity.from, polity.to)} · {formatNumber(yearsBetween(polity.from, polity.to))} Jahre
        </p>
        {polity.label !== polity.name.replace(/^\((.*)\)$/, '$1') && <p className="panel-formal">{polity.name}</p>}
      </header>
      {civ && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'civ', id: civ.id })}>
          <span className="swatch" style={{ background: swatchFor(civ.tone) }} />
          Gehört zu: {t(civ.name)}
          {phaseAt(civ, year) && <span className="panel-chip-phase">· {t(phaseAt(civ, year)!.name)}</span>}
        </button>
      )}
      <Facts
        items={[
          [
            `Fläche ${formatYear(year)}`,
            now ? `ca. ${formatArea(now.area)}` : exists ? 'besteht' : 'nicht auf der Karte',
          ],
        ]}
      />
      <WikiBlock refInfo={{ wikidata: polity.wikidata, enTitle: polity.wikipedia }} />
      <Concurrent span={[polity.from, polity.to]} exclude={polity.civ} civs={atlas.civs} onSelect={onSelect} />
    </>
  );
}

export function InfoPanel(props: Props) {
  const { atlas, selection, onSelect } = props;
  const civ = selection?.kind === 'civ' ? atlas.civs.find((c) => c.id === selection.id) : undefined;
  const polity = selection?.kind === 'polity' ? atlas.polities.get(selection.name) : undefined;
  const r = selection?.kind === 'ref' ? refById(selection.id) : undefined;
  if (!civ && !polity && !r) return null;
  const title = civ ? t(civ.name) : r ? t(r.name) : (polity?.label ?? '');

  return (
    <aside className="panel card" aria-label={`Details: ${title}`}>
      <button type="button" className="panel-close" aria-label="Auswahl schließen" onClick={() => onSelect(null)}>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      <div className="panel-inner">
        {civ ? (
          <CivView civ={civ} {...props} />
        ) : r ? (
          <RefView r={r} {...props} />
        ) : polity ? (
          <PolityView polity={polity} {...props} />
        ) : null}
      </div>
    </aside>
  );
}
