import { useEffect, useState } from 'react';
import type { Atlas, Civ, Polity } from '../lib/data';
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
                {c.name}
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

function CivView({ civ, atlas, year, onSelect, onYear }: { civ: Civ } & Omit<Props, 'selection'>) {
  const active = civ.from <= year && year <= civ.to;
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">Zivilisation</span>
        <h2>
          <span className="swatch lg" style={{ background: swatchFor(civ.tone) }} />
          {civ.name}
        </h2>
        <p className="panel-span">
          {formatSpan(civ.from, civ.to, civ.fromApprox)} · {civ.fromApprox ? 'ca. ' : ''}
          {formatNumber(yearsBetween(civ.from, civ.to))} Jahre
        </p>
      </header>
      <p className="panel-text">{civ.text}</p>
      <Facts
        items={[
          ['Hauptort', civ.capital],
          ['Region', civ.region],
          [
            `Im Jahr ${formatYear(year)}`,
            active
              ? `besteht seit ${formatNumber(yearsBetween(civ.from, year))} Jahren`
              : year < civ.from
                ? 'noch nicht entstanden'
                : 'bereits vergangen',
          ],
        ]}
      />
      {civ.peak !== undefined && civ.peak !== year && (
        <button type="button" className="panel-action" onClick={() => onYear(civ.peak!)}>
          Zur Blütezeit springen ({formatYear(civ.peak)})
        </button>
      )}
      <WikiBlock refInfo={{ deTitle: civ.wiki }} />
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
          Gehört zu: {civ.name}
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
  const title = civ?.name ?? polity?.label ?? '';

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
