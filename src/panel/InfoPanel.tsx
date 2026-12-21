import { useEffect, useState } from 'react';
import type { Atlas, Civ, Polity, PolityRow } from '../lib/data';
import { deTitle, duration, midYear, phaseAt, regionName, t, type Phase } from '../lib/history';
import type { Selection } from '../lib/url';
import { wikiSummary, type Summary, type WikiRef } from '../lib/wiki';
import { formatArea, formatNumber, formatSpan, formatYear, overlap, yearsBetween } from '../lib/year';
import { swatchFor } from '../theme';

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

/** Jahr für „Zum Höhepunkt“: dort, wo die Zivilisation in ihrer Blüte am größten ist. */
function peakYear(civ: Civ, rows: PolityRow[]): number | undefined {
  if (!civ.peak) return undefined;
  const [a, b] = civ.peak;
  let best: PolityRow | undefined;
  for (const r of rows)
    if (r.civ === civ.id && !r.relation && r.from <= b && r.to >= a && (!best || r.area > best.area)) best = r;
  if (!best) return midYear(civ.peak);
  return Math.min(b, Math.max(a, midYear([best.from, best.to])));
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
      <WikiBlock refInfo={{ deTitle: deTitle('civ', civ), enTitle: civ.wiki.en }} />
      <Concurrent span={[civ.from, civ.to]} exclude={civ.id} civs={atlas.civs} onSelect={onSelect} />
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
  if (!civ && !polity) return null;
  const title = civ ? t(civ.name) : (polity?.label ?? '');

  return (
    <aside className="panel card" aria-label={`Details: ${title}`}>
      <button type="button" className="panel-close" aria-label="Auswahl schließen" onClick={() => onSelect(null)}>
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      <div className="panel-inner">
        {civ ? <CivView civ={civ} {...props} /> : polity ? <PolityView polity={polity} {...props} /> : null}
      </div>
    </aside>
  );
}
