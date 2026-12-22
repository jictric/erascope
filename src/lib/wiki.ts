// Kurztexte aus Wikipedia: bevorzugt der Artikel in der Sprache der Oberfläche, sonst der in der anderen.
import { LANG, type Lang } from './lang';

export interface Summary {
  title: string;
  extract: string;
  url: string;
  lang: 'de' | 'en';
}

export interface WikiRef {
  deTitle?: string;
  wikidata?: string;
  enTitle?: string;
}

const cache = new Map<string, Promise<Summary | null>>();

async function fetchSummary(lang: 'de' | 'en', title: string): Promise<Summary | null> {
  const res = await fetch(
    `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  );
  if (!res.ok) return null;
  const j = await res.json();
  if (!j.extract) return null;
  return {
    title: j.title,
    extract: j.extract,
    url: j.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    lang,
  };
}

/** Artikeltitel in einer Sprache über die Wikidata-ID. */
async function titleFor(qid: string, lang: Lang): Promise<string | null> {
  const res = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}` +
      `&props=sitelinks&sitefilter=${lang}wiki&format=json&origin=*`,
  );
  if (!res.ok) return null;
  const j = await res.json();
  return j.entities?.[qid]?.sitelinks?.[`${lang}wiki`]?.title ?? null;
}

/** Cliopatria speichert den englischen Artikel teils mit „wiki/“-Präfix oder als URL. */
function cleanEnTitle(t: string): string {
  return decodeURIComponent(t.replace(/^https?:\/\/[^/]+\//, '').replace(/^wiki\//, ''));
}

/** Ein Artikel in einer Sprache: der bekannte Titel oder der über Wikidata. */
async function inLang(ref: WikiRef, lang: Lang): Promise<Summary | null> {
  const known = lang === 'de' ? ref.deTitle : ref.enTitle && cleanEnTitle(ref.enTitle);
  if (known) {
    const s = await fetchSummary(lang, known);
    if (s) return s;
  }
  if (ref.wikidata && /^Q\d+$/.test(ref.wikidata)) {
    const title = await titleFor(ref.wikidata, lang);
    if (title && title !== known) return fetchSummary(lang, title);
  }
  return null;
}

async function resolve(ref: WikiRef, lang: Lang): Promise<Summary | null> {
  try {
    return (await inLang(ref, lang)) ?? (await inLang(ref, lang === 'de' ? 'en' : 'de'));
  } catch {
    // offline oder blockiert: das Panel zeigt dann einfach keinen Kurztext
  }
  return null;
}

export function wikiSummary(ref: WikiRef, lang: Lang = LANG): Promise<Summary | null> {
  const key = `${lang}|${ref.deTitle ?? ''}|${ref.wikidata ?? ''}|${ref.enTitle ?? ''}`;
  let p = cache.get(key);
  if (!p) {
    p = resolve(ref, lang);
    cache.set(key, p);
  }
  return p;
}
