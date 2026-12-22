// Kurztexte aus Wikipedia: bevorzugt der Artikel in der Sprache der Oberfläche, sonst der in der anderen.
import { LANG, type Lang } from './lang';
import { leadPicture, type Picture } from './media';
import { getJson, remember } from './remember';

export interface Summary {
  title: string;
  /** Titel, wie ihn die Schnittstellen erwarten: mit Unterstrichen. */
  key: string;
  extract: string;
  url: string;
  lang: 'de' | 'en';
  /** Wikidata-ID des gefundenen Artikels. */
  qid?: string;
  /** Das Bild, das Wikipedia für den Artikel zeigt, nur von Wikimedia Commons. */
  image?: Picture;
}

export interface WikiRef {
  deTitle?: string;
  wikidata?: string;
  enTitle?: string;
}

const cache = new Map<string, Promise<Summary | null>>();

async function fetchSummary(lang: 'de' | 'en', title: string): Promise<Summary | null> {
  const j = await getJson(
    `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  );
  if (!j?.extract) return null;
  return {
    title: j.title,
    key: j.titles?.canonical ?? title.replace(/ /g, '_'),
    extract: j.extract,
    url: j.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    lang,
    qid: j.wikibase_item,
    image: leadPicture(j.thumbnail, j.originalimage),
  };
}

/** Artikeltitel in einer Sprache über die Wikidata-ID. */
async function titleFor(qid: string, lang: Lang): Promise<string | null> {
  const j = await getJson(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}` +
      `&props=sitelinks&sitefilter=${lang}wiki&format=json&origin=*`,
  );
  return j?.entities?.[qid]?.sitelinks?.[`${lang}wiki`]?.title ?? null;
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

/** Der Artikel in der Sprache der Oberfläche, sonst in der anderen. Ohne Verbindung wirft es. */
async function resolve(ref: WikiRef, lang: Lang): Promise<Summary | null> {
  return (await inLang(ref, lang)) ?? (await inLang(ref, lang === 'de' ? 'en' : 'de'));
}

/** Abkürzungen, nach deren Punkt kein Satz endet. Ordnungszahlen, einzelne Buchstaben und römische Zahlen fängt
 * `sentenceEnds` schon so ab. */
const ABBR = new Set([
  ...'bzw ca etc usw Jh Jhd Jhdt sog vgl evtl inkl Mio Mrd St Dr Nr Prof geb gest ggf bspw Hl hl ehem'.split(' '),
  ...'Mr Mrs Ms vs approx'.split(' '),
]);

/** Die Stellen hinter einem Satzende: Punkt, Ausrufe- oder Fragezeichen, dann Leerzeichen und ein Großbuchstabe. */
function sentenceEnds(text: string): number[] {
  const ends: number[] = [];
  const re = /[.!?](?=\s+["„“'(]?\p{Lu})/gu;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const i = m.index;
    if (text[i] === '.') {
      const word = /[^\s(„"]*$/.exec(text.slice(0, i))![0];
      // „5. Jahrhundert“, „v. Chr.“ davor, „Osman I.“, „U.S.“, „bzw.“: kein Satzende
      if (/^\d{1,2}$/.test(word) || word.length < 2 || /^[IVXLCDM]+$/.test(word) || word.includes('.')) continue;
      if (ABBR.has(word)) continue;
    }
    ends.push(i + 1);
  }
  return ends;
}

/**
 * Der Anfang eines Kurztexts für Schüler: ganze Sätze, bis mindestens `min` Zeichen dastehen. Bleibt danach weniger
 * als `rest` übrig, lohnt das Einklappen nicht, dann kommt der ganze Text zurück.
 */
export function teaser(text: string, min = 200, rest = 120): string {
  const end = sentenceEnds(text).find((i) => i >= min);
  if (end === undefined || text.length - end < rest) return text;
  return text.slice(0, end);
}

export function wikiSummary(ref: WikiRef, lang: Lang = LANG): Promise<Summary | null> {
  const key = `${lang}|${ref.deTitle ?? ''}|${ref.wikidata ?? ''}|${ref.enTitle ?? ''}`;
  return remember(cache, key, () => resolve(ref, lang));
}

const intros = new Map<string, Promise<string[] | null>>();

/**
 * Die ganze Einleitung des Artikels als Absätze, für „Weiterlesen“. Der Kurztext ist nur ihr erster Absatz; die
 * Einleitung ist meist zwei- bis neunmal so lang. Null, wenn sie nicht mehr sagt als der Kurztext.
 */
export function wikiIntro(s: Summary): Promise<string[] | null> {
  return remember(intros, `${s.lang}|${s.key}`, async () => {
    const j = await getJson(
      `https://${s.lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1` +
        `&format=json&formatversion=2&origin=*&titles=${encodeURIComponent(s.key.replace(/_/g, ' '))}`,
    );
    return introParagraphs(j?.query?.pages?.[0]?.extract ?? '', s.extract);
  });
}

/** Absätze der Einleitung; null, wenn sie kaum länger ist als der Kurztext. */
export function introParagraphs(text: string, extract: string): string[] | null {
  const paras = text
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  return paras.join(' ').length > extract.length + 40 ? paras : null;
}
