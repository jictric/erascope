// Mehr zu einem Reich, einer Person oder einem Ereignis: Titelbild, Text aus Wikipedia mit der ganzen Einleitung,
// ein Steckbrief aus Wikidata und die Bilder des Artikels, groß in einer Ansicht über der Karte.
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Atlas } from '../lib/data';
import { atlasTargets, wikiFacts, type Fact, type FactKind, type Target } from '../lib/facts';
import { t } from '../lib/history';
import { LANG, tx } from '../lib/lang';
import {
  commonsCredits,
  commonsPage,
  creditText,
  pictureUrl,
  wikiGallery,
  type Credit,
  type Picture,
} from '../lib/media';
import type { Selection } from '../lib/url';
import { teaser, wikiIntro, wikiSummary, type Summary, type WikiRef } from '../lib/wiki';

/** Breite des Titelbilds im Panel; die doppelte für scharfe Bildschirme. */
const HERO_W = 380;
/** Vorschaubilder im Raster der Bilder, drei nebeneinander. */
const THUMB_W = 120;
const BIG_W = 960;

export interface Wiki {
  summary: Summary | null;
  loading: boolean;
  /** Wikipedia war nicht erreichbar; retry fragt noch einmal. */
  failed: boolean;
  retry: () => void;
  /** Titelbild zuerst, dann die Galerie. */
  pictures: Picture[];
  credits: Map<string, Credit>;
  shown: number | null;
  show: (i: number | null) => void;
}

/** Kurztext, Bilder und Bildnachweise zu einem Artikel; jeder neue Artikel beginnt von vorn. */
export function useWiki(ref: WikiRef): Wiki {
  const key = `${ref.deTitle ?? ''}|${ref.wikidata ?? ''}|${ref.enTitle ?? ''}`;
  const [state, setState] = useState<{ key: string; summary: Summary | null; loading: boolean; failed?: boolean }>({
    key: '',
    summary: null,
    loading: true,
  });
  const [attempt, setAttempt] = useState(0);
  const [gallery, setGallery] = useState<{ key: string; list: Picture[] }>({ key: '', list: [] });
  const [credits, setCredits] = useState<Map<string, Credit>>(new Map());
  const [shown, show] = useState<number | null>(null);

  const load = useEffectEvent(() => wikiSummary(ref));
  useEffect(() => {
    let alive = true;
    setState({ key, summary: null, loading: true });
    show(null);
    load()
      .then((summary) => {
        if (!alive) return;
        setState({ key, summary, loading: false });
        if (!summary) return;
        wikiGallery(summary.lang, summary.key, summary.image?.file)
          .then((list) => {
            if (!alive) return;
            setGallery({ key, list });
            const files = [...(summary.image ? [summary.image.file] : []), ...list.map((p) => p.file)];
            if (files.length) commonsCredits(files).then((c) => alive && setCredits(c));
          })
          // Ohne Galerie bleibt das Titelbild; beim nächsten Öffnen wird neu gefragt
          .catch(() => {});
      })
      .catch(() => alive && setState({ key, summary: null, loading: false, failed: true }));
    return () => {
      alive = false;
    };
  }, [key, attempt]);

  const summary = state.key === key ? state.summary : null;
  const list = gallery.key === key ? gallery.list : [];
  const pictures = summary?.image ? [summary.image, ...list] : list;
  const failed = state.key === key && Boolean(state.failed);
  const retry = () => setAttempt((n) => n + 1);
  return { summary, loading: state.key !== key || state.loading, failed, retry, pictures, credits, shown, show };
}

// Das doppelt so große Bild für scharfe Bildschirme, aber nie über 1280 Pixel
const srcSet = (p: Picture, w: number) => `${pictureUrl(p, w)} 1x, ${pictureUrl(p, Math.min(w * 2, 1280))} 2x`;

function CreditLine({ file, credit }: { file: string; credit?: Credit }) {
  return (
    <a className="wiki-credit" href={credit?.page ?? commonsPage(file)} target="_blank" rel="noreferrer">
      {tx('Bild', 'Image')}: {creditText(credit)}
    </a>
  );
}

/**
 * Titelbild über die ganze Breite des Panels, auf dem Handy unter dem Titel. Solange der Artikel lädt, hält eine ruhige
 * Fläche die Stelle frei, damit der Titel nicht springt; ohne Bild fällt sie weg.
 */
export function Hero({ wiki }: { wiki: Wiki }) {
  const lead = wiki.summary?.image;
  if (wiki.loading) return <div className="detail-hero is-loading" aria-hidden="true" />;
  if (!lead) return null;
  return (
    <figure className="detail-hero">
      <button type="button" onClick={() => wiki.show(0)} aria-label={tx('Bild groß zeigen', 'Show image large')}>
        <img src={pictureUrl(lead, HERO_W)} srcSet={srcSet(lead, HERO_W)} alt={wiki.summary!.title} decoding="async" />
      </button>
      <figcaption>
        <CreditLine file={lead.file} credit={wiki.credits.get(lead.file)} />
      </figcaption>
    </figure>
  );
}

/** Der Anfang des Kurztexts; „Weiterlesen“ zeigt die ganze Einleitung des Artikels. */
export function WikiText({ wiki, heading }: { wiki: Wiki; heading?: boolean }) {
  const { summary, loading } = wiki;
  const [intro, setIntro] = useState<{ url: string; paras: string[] | null } | null>(null);
  const [openUrl, setOpenUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!summary) return;
    let alive = true;
    wikiIntro(summary)
      .then((paras) => alive && setIntro({ url: summary.url, paras }))
      // Ohne die ganze Einleitung zeigt „Weiterlesen“ den Kurztext ganz
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [summary]);

  if (loading) return <p className="panel-muted">{tx('Lade Text aus Wikipedia …', 'Loading text from Wikipedia …')}</p>;
  if (wiki.failed) return <Unreachable what={tx('Wikipedia', 'Wikipedia')} onRetry={wiki.retry} />;
  if (!summary) return null;
  const paras = intro?.url === summary.url ? intro.paras : null;
  const short = teaser(summary.extract);
  const more = Boolean(paras) || short !== summary.extract;
  const open = openUrl === summary.url;
  const body = open ? (paras ?? [summary.extract]) : [short];
  return (
    <div className="panel-wiki">
      {heading && <h3 className="panel-h3">{tx('Aus Wikipedia', 'From Wikipedia')}</h3>}
      {body.map((p, i) => (
        <p key={i}>
          {p}
          {i === body.length - 1 && more && (
            <>
              {' '}
              <button
                type="button"
                className="panel-more"
                aria-expanded={open}
                onClick={() => setOpenUrl(open ? null : summary.url)}
              >
                {open ? tx('Weniger', 'Less') : tx('Weiterlesen', 'Read more')}
              </button>
            </>
          )}
        </p>
      ))}
      <a href={summary.url} target="_blank" rel="noreferrer">
        Wikipedia{summary.lang !== LANG ? tx(' (englisch)', ' (German)') : ''}: {summary.title} ↗
      </a>
    </div>
  );
}

/** Eine Quelle antwortet nicht: das sagen und einen neuen Versuch anbieten, statt „keine Angaben“. */
function Unreachable({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <p className="panel-muted">
      {tx(`${what} ist gerade nicht erreichbar.`, `${what} can't be reached right now.`)}{' '}
      <button type="button" className="panel-more" onClick={onRetry}>
        {tx('Noch einmal versuchen', 'Try again')}
      </button>
    </p>
  );
}

interface FactProps {
  qid?: string;
  kind: FactKind;
  /** Eigenschaften, die das Panel schon aus eigenen Daten zeigt. */
  skip?: string[];
  atlas: Atlas;
  year: number;
  current: Selection;
  onSelect: (s: Selection) => void;
  onYear: (y: number) => void;
}

const same = (a: Selection, b: Selection) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Steckbrief aus Wikidata. Werte, die es im Atlas gibt, sind Links; liegt das gewählte Jahr außerhalb ihrer Zeit,
 * springt es zur nächsten Stelle darin, damit Vorgänger und Nachfolger auch auf der Karte stehen.
 */
export function FactSheet({
  qid,
  kind,
  skip,
  atlas,
  year,
  current,
  onSelect,
  onYear,
  children,
}: FactProps & { children?: ReactNode }) {
  const [facts, setFacts] = useState<{ qid: string; list: Fact[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const skipKey = skip?.join(',') ?? '';
  useEffect(() => {
    if (!qid) return;
    let alive = true;
    wikiFacts(qid, kind, skipKey ? skipKey.split(',') : undefined)
      .then((list) => alive && setFacts({ qid, list }))
      .catch(() => alive && setFacts({ qid, list: null }));
    return () => {
      alive = false;
    };
  }, [qid, kind, skipKey, attempt]);
  const targets = atlasTargets(atlas);
  const go = (target: Target) => {
    if (year < target.from) onYear(target.from);
    else if (year > target.to) onYear(target.to);
    onSelect(target.select);
  };
  const answered = qid && facts?.qid === qid;
  const ready = answered ? facts.list : null;
  return (
    <>
      {qid && !answered && (
        <p className="panel-muted">{tx('Lade Steckbrief aus Wikidata …', 'Loading fact file from Wikidata …')}</p>
      )}
      {answered && !ready && (
        <Unreachable
          what="Wikidata"
          onRetry={() => {
            setFacts(null);
            setAttempt((n) => n + 1);
          }}
        />
      )}
      {ready && ready.length > 0 && (
        <div>
          <dl className="info-rows">
            {ready.map((f) => (
              <div key={f.label.de}>
                <dt>{t(f.label)}</dt>
                <dd>
                  {f.values.map((v, i) => {
                    const target = v.qid ? targets.get(v.qid) : undefined;
                    return (
                      <span key={v.qid ?? v.label}>
                        {i > 0 && ', '}
                        {target && !same(target.select, current) ? (
                          <button type="button" className="fact-link" onClick={() => go(target)}>
                            {v.label}
                          </button>
                        ) : (
                          v.label
                        )}
                      </span>
                    );
                  })}
                </dd>
              </div>
            ))}
          </dl>
          <a className="fact-source" href={`https://www.wikidata.org/wiki/${qid}`} target="_blank" rel="noreferrer">
            {tx('Aus Wikidata', 'From Wikidata')} ↗
          </a>
        </div>
      )}
      {ready && !ready.length && !children && (
        <p className="panel-muted">{tx('Wikidata hat dazu keine Angaben.', 'Wikidata has no details on this.')}</p>
      )}
      {children}
    </>
  );
}

/** Alle Bilder des Artikels als Raster, das Titelbild zuerst; ein Klick zeigt sie groß mit Urheber und Lizenz. */
export function ImageGrid({ wiki }: { wiki: Wiki }) {
  return (
    <>
      <ul className="image-grid">
        {wiki.pictures.map((p, i) => (
          <li key={p.file}>
            <button type="button" onClick={() => wiki.show(i)} title={p.caption}>
              <img
                src={pictureUrl(p, THUMB_W * 2)}
                alt={p.caption ?? p.file.replace(/_/g, ' ').replace(/\.[a-z]+$/i, '')}
                loading="lazy"
                decoding="async"
              />
            </button>
          </li>
        ))}
      </ul>
      <p className="detail-note">
        {tx(
          'Bilder aus dem Wikipedia-Artikel, von Wikimedia Commons. Ein Klick zeigt sie groß, mit Urheber und Lizenz.',
          'Images from the Wikipedia article, from Wikimedia Commons. A click shows them large, with creator and licence.',
        )}
      </p>
    </>
  );
}

/** Ein Bild groß über allem, mit Unterschrift, Urheber und Blättern; Esc oder ein Klick daneben schließt. */
export function Lightbox({ wiki }: { wiki: Wiki }) {
  const { shown, pictures, show } = wiki;
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  const isOpen = shown !== null && shown < pictures.length;
  useEffect(() => {
    if (!isOpen) return;
    opener.current = document.activeElement;
    close.current?.focus();
    return () => {
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [isOpen]);
  if (!isOpen) return null;
  const p = pictures[shown];
  const n = pictures.length;
  const step = (d: number) => show((shown + d + n) % n);
  const caption = p.caption ?? (shown === 0 && wiki.summary?.image ? wiki.summary.title : undefined);
  const onKey = (e: KeyboardEvent) => {
    // Nicht bis zur Karte: Dort schließen Esc die Auswahl und die Pfeile das Jahr
    if (e.key === 'Escape') show(null);
    else if (e.key === 'ArrowRight' && n > 1) step(1);
    else if (e.key === 'ArrowLeft' && n > 1) step(-1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return createPortal(
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={caption ?? tx('Bild', 'Image')}
      onKeyDown={onKey}
      onClick={(e) => e.target === e.currentTarget && show(null)}
    >
      <button
        ref={close}
        type="button"
        className="lightbox-close"
        aria-label={tx('Bild schließen', 'Close image')}
        onClick={() => show(null)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      {n > 1 && (
        <>
          <button
            type="button"
            className="lightbox-nav is-prev"
            aria-label={tx('Voriges Bild', 'Previous image')}
            onClick={() => step(-1)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M15 5l-7 7 7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="lightbox-nav is-next"
            aria-label={tx('Nächstes Bild', 'Next image')}
            onClick={() => step(1)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M9 5l7 7-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </>
      )}
      <figure className="lightbox-figure" onClick={(e) => e.target === e.currentTarget && show(null)}>
        <img key={p.file} src={pictureUrl(p, BIG_W)} srcSet={srcSet(p, BIG_W)} alt={caption ?? ''} />
        <figcaption>
          {caption && <span className="lightbox-caption">{caption}</span>}
          <span className="lightbox-meta">
            {n > 1 && `${shown + 1} / ${n} · `}
            <CreditLine file={p.file} credit={wiki.credits.get(p.file)} />
          </span>
        </figcaption>
      </figure>
    </div>,
    document.body,
  );
}
