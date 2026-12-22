import { useEffect, useMemo, useRef, type PointerEvent, type ReactNode } from 'react';
import type { Atlas, Civ, Polity } from '../lib/data';
import { civDistances, refDistances } from '../lib/distances';
import { epoch as epochById } from '../lib/epochs';
import { qidOf } from '../lib/facts';
import { peakYear, polityAt } from '../lib/find';
import {
  deTitle,
  duration,
  KIND_NAMES,
  midYear,
  phaseAt,
  ref as refById,
  refWhen,
  regionName,
  t,
  type Phase,
  type Ref,
} from '../lib/history';
import { civStory, contemporaries, lifeStory, neighbors } from '../lib/lifestory';
import { relationVerb } from '../lib/relations';
import { momentsAt, type Moment } from '../lib/sametime';
import type { Selection } from '../lib/url';
import { CIRCA, formatArea, formatNumber, formatSpan, formatYear, formatYearShort, yearsBetween } from '../lib/year';
import { LANG, tx } from '../lib/lang';
import { swatchFor } from '../theme';
import { KindIcon } from '../ui/KindIcon';
import { Distances } from './Distances';
import { EpochView } from './EpochView';
import { LifeView } from './LifeView';
import { civOthers, LifeStory, neighborOthers } from './LifeStory';
import { PlaceView } from './PlaceView';
import { Actions, ActionButton, DetailTabs, InfoRows, Lead, NowBox, type DetailTab, type InfoRow } from './Detail';
import { FactSheet, Hero, ImageGrid, Lightbox, useWiki, WikiText, type Wiki } from './WikiMore';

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
  /** Von hier kam man: eine Lebenszeit oder Epoche, zu der ein Knopf oben zurückführt. */
  back?: Selection;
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

/** Die Reiter, die es gibt: Steckbrief nur mit Angaben, Bilder erst ab zwei (eins steht schon oben). */
function detailTabs(wiki: Wiki, overview: ReactNode, facts: ReactNode | null, time: ReactNode): DetailTab[] {
  const tabs: DetailTab[] = [{ id: 'overview', label: tx('Überblick', 'Overview'), content: overview }];
  if (facts) tabs.push({ id: 'facts', label: tx('Steckbrief', 'Fact file'), content: facts });
  tabs.push({ id: 'time', label: tx('Zeit', 'Time'), content: time });
  if (wiki.pictures.length > 1)
    tabs.push({
      id: 'images',
      label: tx('Bilder', 'Images'),
      count: wiki.pictures.length,
      content: <ImageGrid wiki={wiki} />,
    });
  return tabs;
}

function CivView({ civ, atlas, year, onSelect, onYear }: { civ: Civ } & Omit<Props, 'selection'>) {
  const active = civ.from <= year && year <= civ.to;
  const phase = active ? phaseAt(civ, year) : undefined;
  const jump = peakYear(civ, atlas.rows);
  const distances = useMemo(() => civDistances(civ), [civ]);
  const story = useMemo(() => civStory(civ, atlas.rows), [civ, atlas.rows]);
  const others = useMemo(() => civOthers(contemporaries(atlas.civs, civ.from, civ.to, civ.id)), [civ, atlas.civs]);
  const qid = qidOf('civ', civ.id) ?? undefined;
  const wiki = useWiki({ deTitle: deTitle('civ', civ), enTitle: civ.wiki.en, wikidata: qid });
  const factQid = qid ?? wiki.summary?.qid;
  const status = active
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
        );
  const rows: InfoRow[] = [
    ...(civ.capital ? [{ label: tx('Hauptorte', 'Centres'), value: t(civ.capital) }] : []),
    ...(civ.peak ? [{ label: tx('Höhepunkt', 'Peak'), value: formatSpan(civ.peak[0], civ.peak[1]) }] : []),
    { label: tx('Region', 'Region'), value: regionName(civ.region) },
  ];
  const overview = (
    <>
      <Lead>{t(civ.summary)}</Lead>
      {phase ? <NowBox year={year} title={t(phase.name)} text={t(phase.text)} /> : <NowBox year={year} text={status} />}
      <InfoRows rows={rows} />
      <WikiText wiki={wiki} heading />
    </>
  );
  const facts = factQid ? (
    <FactSheet
      qid={factQid}
      kind="state"
      skip={civ.capital ? ['P36'] : []}
      atlas={atlas}
      year={year}
      current={{ kind: 'civ', id: civ.id }}
      onSelect={onSelect}
      onYear={onYear}
    />
  ) : null;
  const time = (
    <>
      <Phases civ={civ} year={year} onYear={onYear} />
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
      <Distances list={distances} current={{ kind: 'civ', id: civ.id }} onSelect={onSelect} />
    </>
  );
  const atPeak = civ.peak && civ.peak[0] <= year && year <= civ.peak[1];
  return (
    <>
      <Hero wiki={wiki} />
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
      {jump !== undefined && !atPeak && (
        <Actions>
          <ActionButton icon="peak" primary onClick={() => onYear(jump)}>
            {tx('Zum Höhepunkt', 'To the peak')}
          </ActionButton>
        </Actions>
      )}
      <DetailTabs label={t(civ.name)} tabs={detailTabs(wiki, overview, facts, time)} />
      <Lightbox wiki={wiki} />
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
    if (r.kind === 'building')
      return tx(`Baubeginn in ${n(year, a)} Jahren.`, `Building starts in ${n(year, a)} years.`);
    return tx(`In ${n(year, a)} Jahren.`, `In ${n(year, a)} years.`);
  }
  if (year > b) {
    if (r.kind === 'person') return tx(`Gestorben vor ${n(b, year)} Jahren.`, `Died ${n(b, year)} years ago.`);
    if (r.kind === 'building') return tx(`Fertig seit ${n(b, year)} Jahren.`, `Finished ${n(b, year)} years ago.`);
    return tx(`Vor ${n(b, year)} Jahren.`, `${n(b, year)} years ago.`);
  }
  if (r.kind === 'person') return tx(`Lebt, ist ${n(a, year)} Jahre alt.`, `Alive, ${n(a, year)} years old.`);
  if (r.kind === 'building')
    return a === b
      ? tx('Wird in diesem Jahr gebaut.', 'Being built this year.')
      : tx('Wird gerade gebaut.', 'Being built.');
  return a === b ? tx('Geschieht in diesem Jahr.', 'Happens this year.') : tx('Ist im Gange.', 'Under way.');
}

const momentTitle = (m: Moment) => (m.type === 'ref' ? t(m.ref.name) : t(m.civ.short ?? m.civ.name));
const momentSub = (m: Moment) =>
  m.type === 'ref' ? refWhen(m.ref) : m.phase ? t(m.phase.name) : tx('Zivilisation', 'Civilization');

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
              <button
                type="button"
                disabled={!other}
                onClick={() => other && onSelect({ kind: 'polity', name: other.name })}
              >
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

const hasTies = (polity: Polity, atlas: Atlas) =>
  atlas.relations.some((p) => p.relation!.a === polity.name || p.relation!.b === polity.name);

/** Eine Beziehung selbst: wer mit wem und wie lange; eine Fläche oder ein Lebenslauf sagen hier nichts. */
function RelationView({ polity, atlas, onSelect }: { polity: Polity } & Omit<Props, 'selection'>) {
  const rel = polity.relation!;
  const sides = [rel.a, rel.b].map((n) => atlas.polities.get(n)).filter((p): p is Polity => Boolean(p));
  const wiki = useWiki({ wikidata: polity.wikidata, enTitle: polity.wikipedia });
  return (
    <>
      <header className="panel-head">
        <span className="panel-eyebrow">{tx('Beziehung zwischen zwei Staaten', 'Relation between two states')}</span>
        <h2>{polity.label}</h2>
        <p className="panel-span">
          {formatSpan(polity.from, polity.to)} · {formatNumber(yearsBetween(polity.from, polity.to))}{' '}
          {tx('Jahre', 'years')}
        </p>
        <p className="panel-formal">{polity.name.replace(/^\((.*)\)$/, '$1')}</p>
      </header>
      <Lead>
        {tx(
          'Auf der Karte gestrichelt: das Gebiet beider Staaten zusammen. Cliopatria führt die Beziehung als eigenen Eintrag.',
          'Dashed on the map: the area of both states together. Cliopatria keeps the relation as an entry of its own.',
        )}
      </Lead>
      <InfoRows
        rows={sides.map((p, i) => ({
          label: i === 0 ? tx('Zwischen', 'Between') : tx('und', 'and'),
          value: `${p.label} · ${formatSpan(p.from, p.to)}`,
          swatch: swatchFor(p.tone),
          onClick: () => onSelect({ kind: 'polity', name: p.name }),
        }))}
      />
      <WikiText wiki={wiki} heading />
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
  // Bei Lebenden keine Dauer: when endet nur mit der Karte
  const length = r.alive ? 0 : yearsBetween(r.when[0], r.died ?? r.when[1]);
  const inside = r.when[0] <= year && year <= r.when[1];
  const distances = useMemo(() => refDistances(r), [r]);
  const qid = qidOf('ref', r.id);
  const wiki = useWiki({ deTitle: deTitle('ref', r), enTitle: r.wiki.en, wikidata: qid });
  const factQid = qid ?? wiki.summary?.qid;
  const rows: InfoRow[] = [
    ...(t(r.place) ? [{ label: tx('Ort', 'Place'), value: t(r.place) }] : []),
    ...(civ
      ? [
          {
            label: partOf,
            value: phase ? `${t(civ.name)} · ${t(phase.name)}` : t(civ.name),
            swatch: swatchFor(civ.tone),
            onClick: () => onSelect({ kind: 'civ', id: civ.id }),
          },
        ]
      : []),
    ...(state
      ? [
          {
            label: partOf,
            value: state.label,
            swatch: swatchFor(state.tone),
            onClick: () => onSelect({ kind: 'polity', name: state.name }),
          },
        ]
      : []),
  ];
  const overview = (
    <>
      {t(r.text) && <Lead>{t(r.text)}</Lead>}
      <NowBox year={year} text={refNow(r, year)} />
      <InfoRows rows={rows} />
      <WikiText wiki={wiki} heading={Boolean(t(r.text))} />
    </>
  );
  const facts = factQid ? (
    <FactSheet
      qid={factQid}
      kind={r.kind}
      atlas={atlas}
      year={year}
      current={{ kind: 'ref', id: r.id }}
      onSelect={onSelect}
      onYear={onYear}
    />
  ) : null;
  const time = (
    <>
      <Distances list={distances} since={mid} current={{ kind: 'ref', id: r.id }} onSelect={onSelect} />
      <SameTime year={mid} exclude={`ref:${r.id}`} onSelect={onSelect} />
    </>
  );
  return (
    <>
      <Hero wiki={wiki} />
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
          {refWhen(r)}
          {length > 0 && ` · ${r.approx ? CIRCA[LANG] : ''}${formatNumber(length)} ${tx('Jahre', 'years')}`}
        </p>
      </header>
      <Actions>
        {!inside && (
          <ActionButton icon="jump" primary onClick={() => onYear(mid)}>
            {tx(`Zu ${formatYearShort(mid)}`, `To ${formatYearShort(mid)}`)}
          </ActionButton>
        )}
        <ActionButton icon="place" onClick={() => onSelect({ kind: 'place', at: r.at, ref: r.id })}>
          {tx('Wer herrschte hier?', 'Who ruled here?')}
        </ActionButton>
      </Actions>
      <DetailTabs label={t(r.name)} tabs={detailTabs(wiki, overview, facts, time)} />
      <Lightbox wiki={wiki} />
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
      if (near.length >= 3)
        return { title: tx('Nachbarn zur selben Zeit', 'Neighbours at the time'), list: neighborOthers(near) };
    }
    return { title: undefined, list: civOthers(civs) };
  }, [polity, atlas]);
  const now = polity.rows.find((r) => r.from <= year && year <= r.to && !r.relation);
  const exists = polity.from <= year && year <= polity.to;
  const wiki = useWiki({ wikidata: polity.wikidata, enTitle: polity.wikipedia });
  const factQid = polity.wikidata ?? wiki.summary?.qid;
  const phase = civ ? phaseAt(civ, year) : undefined;
  const status = now
    ? tx(`Fläche etwa ${formatArea(now.area)}.`, `Area about ${formatArea(now.area)}.`)
    : exists
      ? tx('Besteht, ohne bekannte Grenzen in diesem Jahr.', 'Exists, without known borders this year.')
      : year < polity.from
        ? tx(
            `Noch nicht gegründet, das dauert noch ${formatNumber(yearsBetween(year, polity.from))} Jahre.`,
            `Not yet founded; that takes another ${formatNumber(yearsBetween(year, polity.from))} years.`,
          )
        : tx(
            `Schon vergangen, seit ${formatNumber(yearsBetween(polity.to, year))} Jahren.`,
            `Already gone, for ${formatNumber(yearsBetween(polity.to, year))} years.`,
          );
  const rows: InfoRow[] = [
    ...(civ
      ? [
          {
            label: tx('Zivilisation', 'Civilization'),
            value: phase ? `${t(civ.name)} · ${t(phase.name)}` : t(civ.name),
            swatch: swatchFor(civ.tone),
            onClick: () => onSelect({ kind: 'civ', id: civ.id }),
          },
        ]
      : []),
    ...(story.peak
      ? [
          {
            label: tx('Am größten', 'Largest'),
            value: `${formatYear(story.peak.year)} · ${formatArea(story.peak.area)}`,
          },
        ]
      : []),
  ];
  const overview = (
    <>
      <WikiText wiki={wiki} />
      <NowBox year={year} text={status} />
      <InfoRows rows={rows} />
    </>
  );
  const ties = hasTies(polity, atlas);
  const facts =
    factQid || ties ? (
      <FactSheet
        qid={factQid}
        kind="state"
        atlas={atlas}
        year={year}
        current={{ kind: 'polity', name: polity.name }}
        onSelect={onSelect}
        onYear={onYear}
      >
        <Ties polity={polity} atlas={atlas} onSelect={onSelect} />
      </FactSheet>
    ) : null;
  const time = (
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
  );
  return (
    <>
      <Hero wiki={wiki} />
      <header className="panel-head">
        <span className="panel-eyebrow">{tx('Staat', 'State')}</span>
        <h2>
          <span className="swatch lg" style={{ background: swatchFor(polity.tone) }} />
          {polity.label}
        </h2>
        <p className="panel-span">
          {formatSpan(polity.from, polity.to)} · {formatNumber(yearsBetween(polity.from, polity.to))}{' '}
          {tx('Jahre', 'years')}
        </p>
        {polity.label !== polity.name.replace(/^\((.*)\)$/, '$1') && <p className="panel-formal">{polity.name}</p>}
      </header>
      {story.peak && year !== story.peak.year && (
        <Actions>
          <ActionButton icon="peak" primary={!exists} onClick={() => onYear(story.peak!.year)}>
            {tx(
              `Größte Ausdehnung ${formatYearShort(story.peak.year)}`,
              `Largest extent ${formatYearShort(story.peak.year)}`,
            )}
          </ActionButton>
        </Actions>
      )}
      <DetailTabs label={polity.label} tabs={detailTabs(wiki, overview, facts, time)} />
      <Lightbox wiki={wiki} />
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
  const { atlas, selection, onSelect, sheet, onSheet, back } = props;
  const swipe = useSheetSwipe(sheet, onSheet);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);
  // Etwas Neues gewählt, etwa über den Steckbrief: Es beginnt oben, nicht mitten im vorigen Text
  const picked = JSON.stringify(selection);
  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
    scroller.current?.scrollTo({ top: 0 });
  }, [picked]);
  // Eingeklappt beginnt das Sheet wieder oben
  useEffect(() => {
    if (sheet === 'peek') scroller.current?.scrollTo({ top: 0 });
  }, [sheet]);
  const civ = selection?.kind === 'civ' ? atlas.civs.find((c) => c.id === selection.id) : undefined;
  const polity = selection?.kind === 'polity' ? atlas.polities.get(selection.name) : undefined;
  const r = selection?.kind === 'ref' ? refById(selection.id) : undefined;
  const place = selection?.kind === 'place' ? selection : undefined;
  const life = selection?.kind === 'life' ? selection : undefined;
  const ep = selection?.kind === 'epoch' ? epochById(selection.id) : undefined;
  if (!civ && !polity && !r && !place && !life && !ep) return null;
  const backEpoch = back?.kind === 'epoch' ? epochById(back.id) : undefined;
  const title = civ
    ? t(civ.name)
    : r
      ? t(r.name)
      : polity
        ? polity.label
        : life
          ? tx(`Geboren ${life.born}`, `Born in ${life.born}`)
          : ep
            ? t(ep.name)
            : tx('Wer herrschte hier?', 'Who ruled here?');

  return (
    <aside
      ref={box}
      className={`panel card${sheet ? ` sheet is-${sheet}` : ''}`}
      aria-label={`Details: ${title}`}
      {...(sheet === 'peek' ? swipe : {})}
    >
      {sheet && <div className="sheet-grip" aria-hidden="true" {...(sheet === 'full' ? swipe : {})} />}
      <div className={sheet ? 'sheet-actions' : 'panel-top'}>
        {sheet && (
          <button
            type="button"
            className="sheet-toggle"
            aria-expanded={sheet === 'full'}
            aria-label={
              sheet === 'full' ? tx('Details einklappen', 'Collapse details') : tx('Details zeigen', 'Show details')
            }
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
        <button
          type="button"
          className="panel-close"
          aria-label={tx('Auswahl schließen', 'Close selection')}
          onClick={() => onSelect(null)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="panel-inner" ref={scroller}>
        {back?.kind === 'life' && !life && (
          <button type="button" className="panel-back" onClick={() => onSelect(back)}>
            <span aria-hidden="true">←</span>
            <span className="kind-badge" data-kind="life">
              <KindIcon kind="life" size={12} />
            </span>
            {tx(`Geboren ${back.born}`, `Born in ${back.born}`)}
          </button>
        )}
        {backEpoch && !ep && (
          <button type="button" className="panel-back" onClick={() => onSelect({ kind: 'epoch', id: backEpoch.id })}>
            <span aria-hidden="true">←</span>
            <span className="kind-badge" data-kind="epoch">
              <KindIcon kind="epoch" size={12} />
            </span>
            {t(backEpoch.name)}
          </button>
        )}
        {civ ? (
          // Ein neuer Eintrag beginnt wieder beim Überblick
          <CivView key={civ.id} civ={civ} {...props} />
        ) : r ? (
          <RefView key={r.id} r={r} {...props} />
        ) : polity?.relation ? (
          <RelationView polity={polity} {...props} />
        ) : polity ? (
          <PolityView key={polity.name} polity={polity} {...props} />
        ) : place ? (
          <PlaceView at={place.at} refId={place.ref} {...props} />
        ) : life ? (
          <LifeView born={life.born} {...props} />
        ) : ep ? (
          <EpochView epoch={ep} {...props} />
        ) : null}
      </div>
    </aside>
  );
}
