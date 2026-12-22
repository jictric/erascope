// Bilder zu einem Artikel: das Titelbild, eine kleine Galerie und wer sie gemacht hat. Nur Dateien von Wikimedia
// Commons, die frei lizenziert oder gemeinfrei sind; Bilder, die nur die englische Wikipedia als Zitat zeigen darf,
// bleiben weg.
import { LANG } from './lang';

export interface Picture {
  /** Dateiname auf Commons, mit Unterstrichen. */
  file: string;
  caption?: string;
  /** Adresse eines verkleinerten Bilds mit `{w}` für die Breite, wenn Commons eins rechnet. */
  template?: string;
  /** Bis zu dieser Breite gibt es sicher eine verkleinerte Fassung. */
  maxW: number;
  /** Das größte bekannte Bild, wenn eine Breite darüber verlangt ist. */
  original: string;
}

export interface Credit {
  artist?: string;
  license?: string;
  publicDomain?: boolean;
  /** Die Seite der Datei auf Commons, mit allen Angaben. */
  page: string;
}

/** Breiten, die Wikimedia vorrechnet; andere drosselt es für fremde Seiten. */
const STEPS = [120, 250, 330, 500, 960, 1280, 1920];

/** Galerie: höchstens so viele Bilder. */
const GALLERY = 8;

const COMMONS = /\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/;
// Formate, die ein Browser nur als verkleinertes PNG oder JPEG zeigen kann
const NEEDS_THUMB = /\.(tiff?|pdf|djvu|webm|ogv|ogg|mp3|mid|wav|flac)$/i;

const clean = (url: string) => (url.startsWith('//') ? `https:${url}` : url).split('?')[0];

/** Dateiname einer Commons-Adresse, sonst undefined (etwa ein Bild nur der englischen Wikipedia). */
export function commonsFile(url: string): string | undefined {
  const m = COMMONS.exec(url);
  return m ? decodeURIComponent(m[1]) : undefined;
}

/** Aus „…/500px-Name.jpg“ wird „…/{w}px-Name.jpg“; die Breite steht im letzten Teil der Adresse. */
function templateOf(url: string): { template: string; width: number } | undefined {
  const m = /\/thumb\/.*\/[^/]*?(\d+)px-[^/]*$/.exec(url);
  if (!m) return undefined;
  const at = url.lastIndexOf(`${m[1]}px-`);
  return { template: `${url.slice(0, at)}{w}${url.slice(at + m[1].length)}`, width: Number(m[1]) };
}

/** Eine Adresse für mindestens diese Breite: die nächste vorgerechnete, höchstens so groß wie das Original. */
export function pictureUrl(p: Picture, width: number): string {
  const step = STEPS.find((s) => s >= width) ?? STEPS[STEPS.length - 1];
  return p.template && step <= p.maxW ? p.template.replace('{w}', String(step)) : p.original;
}

/** Das Titelbild aus dem Kurztext von Wikipedia (`thumbnail`, `originalimage`). */
export function leadPicture(
  thumb?: { source: string; width: number },
  orig?: { source: string; width: number },
): Picture | undefined {
  if (!thumb || !orig) return undefined;
  const file = commonsFile(thumb.source);
  if (!file) return undefined;
  const t = templateOf(clean(thumb.source));
  if (!t && NEEDS_THUMB.test(file)) return undefined;
  return {
    file,
    template: t?.template,
    maxW: orig.width,
    original: t && NEEDS_THUMB.test(file) ? clean(thumb.source) : clean(orig.source),
  };
}

interface MediaItem {
  type?: string;
  showInGallery?: boolean;
  caption?: { text?: string };
  srcset?: { src: string; scale: string }[];
}

/** Die Bilder eines Artikels in seiner Reihenfolge, ohne das Titelbild, nur Commons. */
export function galleryFrom(items: MediaItem[], lead?: string, max = GALLERY): Picture[] {
  const out: Picture[] = [];
  const seen = new Set(lead ? [lead] : []);
  for (const i of items) {
    if (out.length >= max) break;
    if (i.type !== 'image' || !i.showInGallery || !i.srcset?.length) continue;
    const srcs = i.srcset.map((x) => clean(x.src));
    const file = commonsFile(srcs[0]);
    if (!file || seen.has(file)) continue;
    seen.add(file);
    const shrunk = srcs.map(templateOf).filter((x): x is NonNullable<typeof x> => Boolean(x));
    if (!shrunk.length && NEEDS_THUMB.test(file)) continue;
    // Das größte Bild aus dem srcset: Bis zu seiner Breite rechnet Commons sicher kleinere
    const best = shrunk.reduce<(typeof shrunk)[number] | undefined>(
      (a, b) => (!a || b.width > a.width ? b : a),
      undefined,
    );
    out.push({
      file,
      caption: i.caption?.text?.trim() || undefined,
      template: best?.template,
      maxW: best?.width ?? 0,
      original: srcs[srcs.length - 1],
    });
  }
  return out;
}

const galleries = new Map<string, Promise<Picture[]>>();

/** Die Galerie zum Artikel, aus der Medienliste von Wikipedia. */
export function wikiGallery(lang: 'de' | 'en', key: string, lead?: string): Promise<Picture[]> {
  const id = `${lang}|${key}`;
  let p = galleries.get(id);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(key)}`);
        if (!res.ok) return [];
        const j = await res.json();
        return galleryFrom(j.items ?? [], lead);
      } catch {
        return [];
      }
    })();
    galleries.set(id, p);
  }
  return p;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Commons liefert den Urheber als HTML, oft mit Links und Zusätzen: übrig bleibt eine kurze Zeile Text. */
export function plainArtist(html: string, max = 60): string | undefined {
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) =>
      e[0] === '#'
        ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
        : (ENTITIES[e.toLowerCase()] ?? m),
    )
    // Zeichen wie ✉ und ✍ für „Kontakt“ und „Signatur“, die Trenner dazwischen bleiben sonst allein stehen
    .replace(/\p{So}/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*·)+\s*(?=[,;)]|$)/g, '')
    .replace(/(?:\s*·\s*){2,}/g, ' · ')
    .replace(/^\s*·\s*/, '')
    .trim();
  if (!text) return undefined;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

const isPublic = (short?: string) => Boolean(short && /public domain|^pd\b|^cc0/i.test(short));

/** Lizenz kurz und für Schüler lesbar: „gemeinfrei“ statt „Public domain“. */
export function licenseName(short?: string): string | undefined {
  if (!short) return undefined;
  if (isPublic(short)) return LANG === 'de' ? 'gemeinfrei' : 'public domain';
  return short;
}

/**
 * Die Zeile unter einem Bild: Urheber und Lizenz. Bei gemeinfreien Bildern führt Commons als Urheber oft eine
 * Beschreibung („Charlemagne. Autorité émettrice de monnaie …“); dort steht er nur, wenn er kurz ist wie ein Name.
 */
export function creditText(c?: Credit): string {
  const artist = c?.publicDomain && (c.artist?.length ?? 0) > 32 ? undefined : c?.artist;
  const parts = [artist, c?.license].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Wikimedia Commons';
}

const credits = new Map<string, Promise<Credit | undefined>>();
const key = (file: string) => file.replace(/_/g, ' ');

/** Urheber und Lizenz für alle Dateien in einer Abfrage an Commons; schon bekannte werden nicht wieder gefragt. */
export function commonsCredits(files: string[]): Promise<Map<string, Credit>> {
  const ask = [...new Set(files.map(key))].filter((f) => !credits.has(f));
  if (ask.length) {
    const all = (async () => {
      const found = new Map<string, Credit>();
      try {
        const res = await fetch(
          'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*' +
            '&prop=imageinfo&iiprop=extmetadata|url&iiextmetadatafilter=Artist|Credit|LicenseShortName' +
            `&iiextmetadatalanguage=${LANG}&titles=${encodeURIComponent(ask.map((f) => `File:${f}`).join('|'))}`,
        );
        if (res.ok) {
          const j = await res.json();
          for (const page of j.query?.pages ?? []) {
            const info = page.imageinfo?.[0];
            if (!info) continue;
            const m = info.extmetadata ?? {};
            found.set(String(page.title).replace(/^File:/, ''), {
              artist: plainArtist(m.Artist?.value ?? m.Credit?.value ?? ''),
              license: licenseName(m.LicenseShortName?.value),
              publicDomain: isPublic(m.LicenseShortName?.value),
              page: info.descriptionurl,
            });
          }
        }
      } catch {
        // ohne Angaben steht unter dem Bild nur der Link zu Commons
      }
      return found;
    })();
    for (const f of ask)
      credits.set(
        f,
        all.then((m) => m.get(f)),
      );
  }
  return Promise.all(files.map((f) => credits.get(key(f))!.then((c) => [f, c] as const))).then(
    (list) => new Map(list.filter((x): x is readonly [string, Credit] => Boolean(x[1]))),
  );
}

/** Seite einer Datei auf Commons, auch ohne Antwort der Schnittstelle. */
export const commonsPage = (file: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`;
