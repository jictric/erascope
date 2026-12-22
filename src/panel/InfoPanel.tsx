import { Fragment, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Atlas, Civ, Polity } from '../lib/data';
import { ago, civDistances, refDistances, roundYears, type Comparison, type ComparisonType, type Mark } from '../lib/distances';
import { peakYear, polityAt } from '../lib/find';
import { deTitle, duration, KIND_NAMES, midYear, phaseAt, ref as refById, regionName, t, type Phase, type Ref } from '../lib/history';
import { civStory, contemporaries, lifeStory, neighbors } from '../lib/lifestory';
import { relationVerb } from '../lib/relations';
import { momentsAt, type Moment } from '../lib/sametime';
import type { Selection } from '../lib/url';
import { wikiSummary, type Summary, type WikiRef } from '../lib/wiki';
import { CIRCA, formatArea, formatNumber, formatSpan, formatWhen, formatYear, yearsBetween } from '../lib/year';
import { LANG, tx } from '../lib/lang';
import { swatchFor } from '../theme';
import { KindIcon } from '../ui/KindIcon';
import { civOthers, LifeStory, neighborOthers } from './LifeStory';
import { PlaceView } from './PlaceView';

interface Props {
  atlas: Atlas;
  year: number;
  selection: Selection;
  /** Auswahl aus dem Panel heraus: die Karte fliegt hin. */
  onSelect: (s: Selection) => void;
  onYear: (y: number) => void;
  /** Handy: Das Panel ist ein Sheet von unten, eingeklappt (nur der Kopf) oder offen. */
  sheet?: 'peek' | 'full';
  onSheet?: (s: 'peek' | 'full') => void;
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
  if (loading) return <p className="panel-muted">{tx('Lade Kurztext aus Wikipedia …', 'Loading extract from Wikipedia …')}</p>;
  if (!summary) return null;
  return (
    <div className="panel-wiki">
      <p>{summary.extract}</p>
      <a href={summary.url} target="_blank" rel="noreferrer">
        Wikipedia{summary.lang !== LANG ? tx(' (englisch)', ' (German)') : ''}: {summary.title} ↗
      </a>
    </div>
  );
}

const DISTANCE_TITLES: Record<ComparisonType, string> = {
  same: tx('Gleich weit zurück', 'As far back'),
  closer: tx('Was näher liegt', 'What lies closer'),
  length: tx('Wie lange', 'How long'),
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
        return (
          <div className="dist" key={c.type}>
            <p className="dist-title">
              {DISTANCE_TITLES[c.type]}
              {c.type === 'same' &&
                tx(` · je rund ${formatNumber(roundYears(c.bars[0].years))} Jahre`, ` · about ${formatNumber(roundYears(c.bars[0].years))} years each`)}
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
      <h3 className="panel-h3">{tx('Phasen', 'Phases')}</h3>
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
                {current && <span className="panel-now">{tx('jetzt', 'now')}</span>}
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
  const story = useMemo(() => civStory(civ, atlas.rows), [civ, atlas.rows]);
  const others = useMemo(() => civOthers(contemporaries(atlas.civs, civ.from, civ.to, civ.id)), [civ, atlas.civs]);
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">
          {tx('Zivilisation', 'Civilization')} · {regionName(civ.region)}
        </span>
        <h2>
          <span className="swatch lg" style={{ background: swatchFor(civ.tone) }} />
          {t(civ.name)}
        </h2>
        <p className="panel-span">
          {formatSpan(civ.from, civ.to, civ.approx)} · {civ.approx ? CIRCA[LANG] : ''}
          {formatNumber(duration(civ))} {tx('Jahre', 'years')}
        </p>
      </header>
      <p className="panel-text">{t(civ.summary)}</p>
      <div className="panel-now-box">
        <span className="panel-now-label">{tx(`Im Jahr ${formatYear(year)}`, `In ${formatYear(year)}`)}</span>
        {phase ? (
          <>
            <strong>{t(phase.name)}</strong>
            <p>{t(phase.text)}</p>
          </>
        ) : (
          <p>
            {active
              ? tx(
                  `Besteht seit ${formatNumber(yearsBetween(civ.from, year))} Jahren.`,
                  `Has existed for ${formatNumber(yearsBetween(civ.from, year))} years.`,
                )
              : year < civ.from
                ? tx(
                    `Noch nicht entstanden, das dauert noch ${formatNumber(yearsBetween(year, civ.from))} Jahre.`,
                    `Not yet founded; that takes another ${formatNumber(yearsBetween(year, civ.from))} years.`,
                  )
                : tx(
                    `Schon vergangen, seit ${formatNumber(yearsBetween(civ.to, year))} Jahren.`,
                    `Already gone, for ${formatNumber(yearsBetween(civ.to, year))} years.`,
                  )}
          </p>
        )}
      </div>
      <LifeStory
        story={story}
        tone={civ.tone}
        name={t(civ.name)}
        phases={civ.phases}
        heyday={civ.peak}
        year={year}
        onYear={onYear}
        others={others}
        onSelect={onSelect}
      />
      <Facts
        items={[
          ...(civ.capital ? ([[tx('Hauptorte', 'Centres'), t(civ.capital)]] as [string, string][]) : []),
          ...(civ.peak ? ([[tx('Höhepunkt', 'Peak'), formatSpan(civ.peak[0], civ.peak[1])]] as [string, string][]) : []),
        ]}
      />
      {jump !== undefined && !(civ.peak && civ.peak[0] <= year && year <= civ.peak[1]) && (
        <button type="button" className="panel-action" onClick={() => onYear(jump)}>
          {tx('Zum Höhepunkt springen', 'Jump to the peak')}
        </button>
      )}
      <Phases civ={civ} year={year} onYear={onYear} />
      <Distances list={distances} current={{ kind: 'civ', id: civ.id }} onSelect={onSelect} />
      <WikiBlock refInfo={{ deTitle: deTitle('civ', civ), enTitle: civ.wiki.en }} />
    </>
  );
}

/** Wie der Bezugspunkt im gewählten Jahr dasteht: gebaut, geboren, vorbei. */
function refNow(r: Ref, year: number): string {
  const [a, b] = r.when;
  const ca = r.approx ? tx('etwa ', 'about ') : '';
  const n = (from: number, to: number) => `${ca}${formatNumber(yearsBetween(from, to))}`;
  if (year < a) {
    if (r.kind === 'person') return tx(`Wird in ${n(year, a)} Jahren geboren.`, `Will be born in ${n(year, a)} years.`);
    if (r.kind === 'building') return tx(`Baubeginn in ${n(year, a)} Jahren.`, `Building starts in ${n(year, a)} years.`);
    return tx(`In ${n(year, a)} Jahren.`, `In ${n(year, a)} years.`);
  }
  if (year > b) {
    if (r.kind === 'person') return tx(`Gestorben vor ${n(b, year)} Jahren.`, `Died ${n(b, year)} years ago.`);
    if (r.kind === 'building') return tx(`Fertig seit ${n(b, year)} Jahren.`, `Finished ${n(b, year)} years ago.`);
    return tx(`Vor ${n(b, year)} Jahren.`, `${n(b, year)} years ago.`);
  }
  if (r.kind === 'person') return tx(`Lebt, ist ${n(a, year)} Jahre alt.`, `Alive, ${n(a, year)} years old.`);
  if (r.kind === 'building')
    return a === b ? tx('Wird in diesem Jahr gebaut.', 'Being built this year.') : tx('Wird gerade gebaut.', 'Being built.');
  return a === b ? tx('Geschieht in diesem Jahr.', 'Happens this year.') : tx('Ist im Gange.', 'Under way.');
}

const momentTitle = (m: Moment) => (m.type === 'ref' ? t(m.ref.name) : t(m.civ.short ?? m.civ.name));
const momentSub = (m: Moment) =>
  m.type === 'ref' ? formatWhen(m.ref.when, m.ref.approx) : m.phase ? t(m.phase.name) : tx('Zivilisation', 'Civilization');

/** Was sonst zur selben Zeit bekannt ist, die bekanntesten zuerst. */
function SameTime({ year, exclude, onSelect }: { year: number; exclude: string; onSelect: (s: Selection) => void }) {
  const list = momentsAt(year)
    .filter((m) => m.key !== exclude)
    .slice(0, 10);
  if (!list.length) return null;
  return (
    <div className="panel-section">
      <h3 className="panel-h3">{tx('Zur selben Zeit', 'At the same time')}</h3>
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

/** Bündnisse, Abhängigkeiten und Personalunionen eines Staats, aus den Beziehungen von Cliopatria. */
function Ties({ polity, atlas, onSelect }: { polity: Polity; atlas: Atlas; onSelect: (s: Selection) => void }) {
  const ties = atlas.relations
    .filter((p) => p.relation!.a === polity.name || p.relation!.b === polity.name)
    .sort((a, b) => a.from - b.from);
  if (!ties.length) return null;
  return (
    <div className="panel-section">
      <h3 className="panel-h3">{tx('Bündnisse und Abhängigkeiten', 'Alliances and dependencies')}</h3>
      <ul className="panel-list">
        {ties.map((p) => {
          const rel = p.relation!;
          const other = atlas.polities.get(rel.a === polity.name ? rel.b : rel.a);
          const name = other?.label ?? (rel.a === polity.name ? rel.b : rel.a);
          return (
            <li key={p.name}>
              <button type="button" disabled={!other} onClick={() => other && onSelect({ kind: 'polity', name: other.name })}>
                <span className="swatch tie" style={{ background: other ? swatchFor(other.tone) : undefined }} />
                <span className="grow">
                  {relationVerb(rel, polity.name)} {name}
                  <small>{formatSpan(p.from, p.to)}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Eine Beziehung selbst: wer mit wem und wie lange; eine Fläche oder ein Lebenslauf sagen hier nichts. */
function RelationView({ polity, atlas, onSelect }: { polity: Polity } & Omit<Props, 'selection'>) {
  const rel = polity.relation!;
  const sides = [rel.a, rel.b].map((n) => atlas.polities.get(n)).filter((p): p is Polity => Boolean(p));
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">{tx('Beziehung zwischen zwei Staaten', 'Relation between two states')}</span>
        <h2>{polity.label}</h2>
        <p className="panel-span">
          {formatSpan(polity.from, polity.to)} · {formatNumber(yearsBetween(polity.from, polity.to))} {tx('Jahre', 'years')}
        </p>
        <p className="panel-formal">{polity.name.replace(/^\((.*)\)$/, '$1')}</p>
      </header>
      <p className="panel-text">
        {tx(
          'Auf der Karte gestrichelt: das Gebiet beider Staaten zusammen. Cliopatria führt die Beziehung als eigenen Eintrag.',
          'Dashed on the map: the area of both states together. Cliopatria keeps the relation as an entry of its own.',
        )}
      </p>
      {sides.map((p) => (
        <button key={p.name} type="button" className="panel-chip" onClick={() => onSelect({ kind: 'polity', name: p.name })}>
          <span className="swatch" style={{ background: swatchFor(p.tone) }} />
          {p.label}
          <span className="panel-chip-phase">· {formatSpan(p.from, p.to)}</span>
        </button>
      ))}
      <WikiBlock refInfo={{ wikidata: polity.wikidata, enTitle: polity.wikipedia }} />
    </>
  );
}

function RefView({ r, atlas, year, onSelect, onYear }: { r: Ref } & Omit<Props, 'selection'>) {
  const mid = midYear(r.when);
  // Ohne kuratierte Zivilisation (alle aus Wikidata) zeigt die Karte, wo der Ort damals lag
  const home = useMemo(() => (r.civ ? undefined : polityAt(atlas.rows, r.at, mid)), [r, atlas.rows, mid]);
  const civId = r.civ ?? home?.civ;
  const civ = civId ? atlas.civs.find((c) => c.id === civId) : undefined;
  const state = !civ && home ? atlas.polities.get(home.name) : undefined;
  const partOf = r.civ ? tx('Gehört zu', 'Part of') : tx('Damals in', 'Then in');
  const phase = civ ? phaseAt(civ, mid) : undefined;
  const length = yearsBetween(r.when[0], r.when[1]);
  const inside = r.when[0] <= year && year <= r.when[1];
  const distances = useMemo(() => refDistances(r), [r]);
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">
          {t(KIND_NAMES[r.kind])}
          {t(r.place) && ` · ${t(r.place)}`}
        </span>
        <h2>
          <span className="kind-badge lg" data-kind={r.kind}>
            <KindIcon kind={r.kind} size={16} />
          </span>
          {t(r.name)}
        </h2>
        <p className="panel-span">
          {formatWhen(r.when, r.approx)}
          {length > 0 && ` · ${r.approx ? CIRCA[LANG] : ''}${formatNumber(length)} ${tx('Jahre', 'years')}`}
        </p>
      </header>
      {t(r.text) && <p className="panel-text">{t(r.text)}</p>}
      <div className="panel-now-box">
        <span className="panel-now-label">{tx(`Im Jahr ${formatYear(year)}`, `In ${formatYear(year)}`)}</span>
        <p>{refNow(r, year)}</p>
      </div>
      {!inside && (
        <button type="button" className="panel-action" onClick={() => onYear(mid)}>
          {tx(`Zu ${formatYear(mid)} springen`, `Jump to ${formatYear(mid)}`)}
        </button>
      )}
      {civ && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'civ', id: civ.id })}>
          <span className="swatch" style={{ background: swatchFor(civ.tone) }} />
          {partOf}: {t(civ.name)}
          {phase && <span className="panel-chip-phase">· {t(phase.name)}</span>}
        </button>
      )}
      {state && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'polity', name: state.name })}>
          <span className="swatch" style={{ background: swatchFor(state.tone) }} />
          {partOf}: {state.label}
        </button>
      )}
      <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'place', at: r.at, ref: r.id })}>
        <span className="kind-badge" data-kind="place">
          <KindIcon kind="place" size={12} />
        </span>
        {tx('Wer herrschte hier?', 'Who ruled here?')}
      </button>
      <Distances list={distances} since={mid} current={{ kind: 'ref', id: r.id }} onSelect={onSelect} />
      <SameTime year={mid} exclude={`ref:${r.id}`} onSelect={onSelect} />
      <WikiBlock refInfo={{ deTitle: deTitle('ref', r), enTitle: r.wiki.en }} />
    </>
  );
}

function PolityView({ polity, atlas, year, onSelect, onYear }: { polity: Polity } & Omit<Props, 'selection'>) {
  const civ = atlas.civs.find((c) => c.id === polity.civ);
  const story = useMemo(() => lifeStory(polity.rows, polity.from, polity.to), [polity]);
  // Teilen die ersten Zivilisationen alle die ganze Zeit mit dem Staat, sagen ihre Balken nichts. Dann stehen
  // dort seine Nachbarn, die zu seiner Zeit kamen und gingen
  const others = useMemo(() => {
    const civs = contemporaries(atlas.civs, polity.from, polity.to, polity.civ);
    const span = yearsBetween(polity.from, polity.to);
    if (civs.length && civs.slice(0, 6).every((o) => o.shared >= span)) {
      const near = neighbors(polity, atlas.polities.values());
      if (near.length >= 3) return { title: tx('Nachbarn zur selben Zeit', 'Neighbours at the time'), list: neighborOthers(near) };
    }
    return { title: undefined, list: civOthers(civs) };
  }, [polity, atlas]);
  const now = polity.rows.find((r) => r.from <= year && year <= r.to && !r.relation);
  const exists = polity.from <= year && year <= polity.to;
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">{tx('Staat', 'State')}</span>
        <h2>
          <span className="swatch lg" style={{ background: swatchFor(polity.tone) }} />
          {polity.label}
        </h2>
        <p className="panel-span">
          {formatSpan(polity.from, polity.to)} · {formatNumber(yearsBetween(polity.from, polity.to))} {tx('Jahre', 'years')}
        </p>
        {polity.label !== polity.name.replace(/^\((.*)\)$/, '$1') && <p className="panel-formal">{polity.name}</p>}
      </header>
      {civ && (
        <button type="button" className="panel-chip" onClick={() => onSelect({ kind: 'civ', id: civ.id })}>
          <span className="swatch" style={{ background: swatchFor(civ.tone) }} />
          {tx('Gehört zu', 'Part of')}: {t(civ.name)}
          {phaseAt(civ, year) && <span className="panel-chip-phase">· {t(phaseAt(civ, year)!.name)}</span>}
        </button>
      )}
      <Facts
        items={[
          [
            tx(`Fläche ${formatYear(year)}`, `Area in ${formatYear(year)}`),
            now ? `${CIRCA[LANG]}${formatArea(now.area)}` : exists ? tx('besteht', 'exists') : tx('nicht auf der Karte', 'not on the map'),
          ],
        ]}
      />
      <LifeStory
        story={story}
        tone={polity.tone}
        name={polity.label}
        year={year}
        onYear={onYear}
        others={others.list}
        othersTitle={others.title}
        onSelect={onSelect}
      />
      <Ties polity={polity} atlas={atlas} onSelect={onSelect} />
      <WikiBlock refInfo={{ wikidata: polity.wikidata, enTitle: polity.wikipedia }} />
    </>
  );
}

/** Wischen am Sheet: nach oben öffnet, nach unten klappt ein; ein Tippen auf das eingeklappte Sheet öffnet es. */
function useSheetSwipe(sheet: Props['sheet'], onSheet: Props['onSheet']) {
  const start = useRef<number | null>(null);
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button, a')) return;
      start.current = e.clientY;
      // Auch wenn der Finger oder die Maus das Sheet verlässt, kommt das Loslassen hier an
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      if (start.current === null || !sheet) return;
      const dy = e.clientY - start.current;
      start.current = null;
      if (dy < -24) onSheet?.('full');
      else if (dy > 24) onSheet?.('peek');
      else if (Math.abs(dy) < 8) onSheet?.(sheet === 'peek' ? 'full' : 'peek');
    },
    onPointerCancel: () => (start.current = null),
  };
}

export function InfoPanel(props: Props) {
  const { atlas, selection, onSelect, sheet, onSheet } = props;
  const swipe = useSheetSwipe(sheet, onSheet);
  const scroller = useRef<HTMLDivElement>(null);
  // Eingeklappt beginnt das Sheet wieder oben
  useEffect(() => {
    if (sheet === 'peek') scroller.current?.scrollTo({ top: 0 });
  }, [sheet]);
  const civ = selection?.kind === 'civ' ? atlas.civs.find((c) => c.id === selection.id) : undefined;
  const polity = selection?.kind === 'polity' ? atlas.polities.get(selection.name) : undefined;
  const r = selection?.kind === 'ref' ? refById(selection.id) : undefined;
  const place = selection?.kind === 'place' ? selection : undefined;
  if (!civ && !polity && !r && !place) return null;
  const title = civ ? t(civ.name) : r ? t(r.name) : polity ? polity.label : tx('Wer herrschte hier?', 'Who ruled here?');

  return (
    <aside
      className={`panel card${sheet ? ` sheet is-${sheet}` : ''}`}
      aria-label={`Details: ${title}`}
      {...(sheet === 'peek' ? swipe : {})}
    >
      {sheet && <div className="sheet-grip" aria-hidden="true" {...(sheet === 'full' ? swipe : {})} />}
      <div className={sheet ? 'sheet-actions' : undefined}>
        {sheet && (
          <button
            type="button"
            className="sheet-toggle"
            aria-expanded={sheet === 'full'}
            aria-label={sheet === 'full' ? tx('Details einklappen', 'Collapse details') : tx('Details zeigen', 'Show details')}
            onClick={() => onSheet?.(sheet === 'full' ? 'peek' : 'full')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={sheet === 'full' ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
        <button type="button" className="panel-close" aria-label={tx('Auswahl schließen', 'Close selection')} onClick={() => onSelect(null)}>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="panel-inner" ref={scroller}>
        {civ ? (
          <CivView civ={civ} {...props} />
        ) : r ? (
          <RefView r={r} {...props} />
        ) : polity?.relation ? (
          <RelationView polity={polity} {...props} />
        ) : polity ? (
          <PolityView polity={polity} {...props} />
        ) : place ? (
          <PlaceView at={place.at} refId={place.ref} {...props} />
        ) : null}
      </div>
    </aside>
  );
}
