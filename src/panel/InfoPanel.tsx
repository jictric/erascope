import { useEffect, useState } from 'react';
import type { Atlas, Civ, Polity, PolityRow } from '../lib/data';
import type { Selection } from '../lib/url';
import { wikiSummary, type Summary, type WikiRef } from '../lib/wiki';
import { formatNumber, formatSpan, formatYear, overlap, yearsBetween } from '../lib/year';

interface Props {
  atlas: Atlas;
  year: number;
  active: PolityRow[];
  selection: Selection;
  onSelect: (s: Selection) => void;
  onYear: (y: number) => void;
  labelFor: (row: PolityRow) => string;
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
    <div>
      <h3 className="panel-h3">Gleichzeitig mit</h3>
      <ul className="panel-list">
        {list.map(({ c, o, n }) => (
          <li key={c.id}>
            <button type="button" onClick={() => onSelect({ kind: 'civ', id: c.id })}>
              <span className="swatch" style={{ background: c.color }} />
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

function CivView({ civ, atlas, year, onSelect, onYear }: { civ: Civ } & Omit<Props, 'selection' | 'active' | 'labelFor'>) {
  const active = civ.from <= year && year <= civ.to;
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">Zivilisation</span>
        <h2>
          <span className="swatch lg" style={{ background: civ.color }} />
          {civ.name}
        </h2>
        <p className="panel-span">{formatSpan(civ.from, civ.to, civ.fromApprox)}</p>
      </header>
      <p className="panel-text">{civ.text}</p>
      <dl className="panel-facts">
        <div>
          <dt>Hauptort</dt>
          <dd>{civ.capital}</dd>
        </div>
        <div>
          <dt>Region</dt>
          <dd>{civ.region}</dd>
        </div>
        <div>
          <dt>Dauer</dt>
          <dd>
            {civ.fromApprox ? 'ca. ' : ''}
            {formatNumber(yearsBetween(civ.from, civ.to))} Jahre
          </dd>
        </div>
        <div>
          <dt>Im Jahr {formatYear(year)}</dt>
          <dd>
            {active
              ? `besteht seit ${formatNumber(yearsBetween(civ.from, year))} Jahren`
              : year < civ.from
                ? 'noch nicht entstanden'
                : 'bereits vergangen'}
          </dd>
        </div>
      </dl>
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

function PolityView({
  polity,
  atlas,
  year,
  onSelect,
}: { polity: Polity } & Omit<Props, 'selection' | 'active' | 'labelFor' | 'onYear'>) {
  const civ = atlas.civs.find((c) => c.id === polity.civ);
  const now = polity.rows.find((r) => r.from <= year && year <= r.to && !r.relation);
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">Reich laut Cliopatria</span>
        <h2>{polity.name}</h2>
        <p className="panel-span">{formatSpan(polity.from, polity.to)}</p>
      </header>
      {civ && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'civ', id: civ.id })}>
          <span className="swatch" style={{ background: civ.color }} />
          Gehört zu: {civ.name}
        </button>
      )}
      <dl className="panel-facts">
        <div>
          <dt>Dauer</dt>
          <dd>{formatNumber(yearsBetween(polity.from, polity.to))} Jahre</dd>
        </div>
        <div>
          <dt>Im Jahr {formatYear(year)}</dt>
          <dd>
            {now?.area
              ? `ca. ${formatNumber(now.area)} km²`
              : polity.from <= year && year <= polity.to
                ? 'besteht'
                : 'nicht auf der Karte'}
          </dd>
        </div>
      </dl>
      <WikiBlock refInfo={{ wikidata: polity.wikidata, enTitle: polity.wikipedia }} />
      <Concurrent span={[polity.from, polity.to]} exclude={polity.civ} civs={atlas.civs} onSelect={onSelect} />
    </>
  );
}

export function InfoPanel(props: Props) {
  const { atlas, year, active, selection, onSelect, labelFor } = props;
  const civ = selection?.kind === 'civ' ? atlas.civs.find((c) => c.id === selection.id) : undefined;
  const polity = selection?.kind === 'polity' ? atlas.polities.get(selection.name) : undefined;

  let body;
  if (civ) body = <CivView civ={civ} {...props} />;
  else if (polity) body = <PolityView polity={polity} {...props} />;
  else {
    const big = active.filter((r) => !r.relation).slice(0, 10);
    body = (
      <>
        <header className="panel-head">
          <span className="panel-eyebrow">Übersicht</span>
          <h2>Im Jahr {formatYear(year)}</h2>
          <p className="panel-span">
            {active.length} {active.length === 1 ? 'Gebiet' : 'Gebiete'} auf der Karte
          </p>
        </header>
        <p className="panel-text">
          Klicke ein Reich auf der Karte an oder wähle eine Zivilisation in der Zeittafel. Die größten Reiche dieses Jahres:
        </p>
        <ul className="panel-list">
          {big.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onSelect({ kind: 'polity', name: r.name })}>
                <span className="swatch" style={{ background: r.color }} />
                <span className="grow">{labelFor(r)}</span>
                {r.area ? <span className="num">{formatNumber(r.area / 1000)} Tsd. km²</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <aside className="panel" aria-label="Details">
      <div className="panel-inner">{body}</div>
      {selection && (
        <button type="button" className="panel-close" aria-label="Auswahl schließen" onClick={() => onSelect(null)}>
          ×
        </button>
      )}
    </aside>
  );
}
