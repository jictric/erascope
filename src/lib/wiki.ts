// Kurztexte aus Wikipedia: bevorzugt der deutsche Artikel, sonst der englische.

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

async function germanTitle(qid: string): Promise<string | null> {
  const res = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}` +
      '&props=sitelinks&sitefilter=dewiki&format=json&origin=*',
  );
  if (!res.ok) return null;
  const j = await res.json();
  return j.entities?.[qid]?.sitelinks?.dewiki?.title ?? null;
}

/** Cliopatria speichert den englischen Artikel teils mit „wiki/“-Präfix oder als URL. */
function cleanEnTitle(t: string): string {
  return decodeURIComponent(t.replace(/^https?:\/\/[^/]+\//, '').replace(/^wiki\//, ''));
}

async function resolve(ref: WikiRef): Promise<Summary | null> {
  try {
    if (ref.deTitle) {
      const s = await fetchSummary('de', ref.deTitle);
      if (s) return s;
    }
    if (ref.wikidata && /^Q\d+$/.test(ref.wikidata)) {
      const de = await germanTitle(ref.wikidata);
      if (de) {
        const s = await fetchSummary('de', de);
        if (s) return s;
      }
    }
    if (ref.enTitle) return await fetchSummary('en', cleanEnTitle(ref.enTitle));
  } catch {
    // offline oder blockiert: das Panel zeigt dann einfach keinen Kurztext
  }
  return null;
}

export function wikiSummary(ref: WikiRef): Promise<Summary | null> {
  const key = `${ref.deTitle ?? ''}|${ref.wikidata ?? ''}|${ref.enTitle ?? ''}`;
  let p = cache.get(key);
  if (!p) {
    p = resolve(ref);
    cache.set(key, p);
  }
  return p;
}
