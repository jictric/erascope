import { describe, expect, it } from 'vitest';
import { commonsFile, creditText, galleryFrom, leadPicture, licenseName, pictureUrl, plainArtist } from './media';
import { introParagraphs } from './wiki';

const THUMB =
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Charlemagne_denier.jpg/330px-Charlemagne_denier.jpg';
const ORIG = 'https://upload.wikimedia.org/wikipedia/commons/f/fb/Charlemagne_denier.jpg';
const item = (src1: string, src2: string, caption?: string) => ({
  type: 'image',
  showInGallery: true,
  caption: caption ? { text: caption } : undefined,
  srcset: [
    { src: src1, scale: '1x' },
    { src: src2, scale: '2x' },
  ],
});

describe('commonsFile', () => {
  it('liest den Dateinamen aus verkleinerten und Originaladressen', () => {
    expect(commonsFile(`${THUMB}?utm_source=de.wikipedia.org`)).toBe('Charlemagne_denier.jpg');
    expect(commonsFile(ORIG)).toBe('Charlemagne_denier.jpg');
    expect(commonsFile('//upload.wikimedia.org/wikipedia/commons/thumb/4/4d/P%C3%A9pin.jpg/500px-P%C3%A9pin.jpg')).toBe(
      'Pépin.jpg',
    );
  });

  it('kennt Bilder nur der englischen Wikipedia nicht: Sie dürfen nur dort als Zitat stehen', () => {
    expect(
      commonsFile('https://upload.wikimedia.org/wikipedia/en/thumb/a/ab/Poster.jpg/250px-Poster.jpg'),
    ).toBeUndefined();
  });
});

describe('leadPicture und pictureUrl', () => {
  it('rechnet vorgegebene Breiten und nie größer als das Original', () => {
    const p = leadPicture({ source: `${THUMB}?utm_source=x`, width: 330 }, { source: ORIG, width: 2070 })!;
    expect(p.file).toBe('Charlemagne_denier.jpg');
    expect(pictureUrl(p, 400)).toBe(THUMB.replace('330px-', '500px-'));
    expect(pictureUrl(p, 900)).toBe(THUMB.replace('330px-', '960px-'));
    const small = leadPicture({ source: THUMB, width: 330 }, { source: ORIG, width: 400 })!;
    expect(pictureUrl(small, 400)).toBe(ORIG);
  });

  it('lässt Bilder ohne Commons weg', () => {
    expect(
      leadPicture(
        { source: 'https://upload.wikimedia.org/wikipedia/en/a/ab/Logo.png', width: 200 },
        { source: 'x', width: 200 },
      ),
    ).toBeUndefined();
    expect(leadPicture(undefined, undefined)).toBeUndefined();
  });

  it('findet die Breite auch bei mehrseitigen Dateien', () => {
    const tif = '//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Map.tif/lossy-page1-500px-Map.tif.jpg';
    const [p] = galleryFrom([item(tif, tif.replace('500px', '1280px'))]);
    expect(pictureUrl(p, 250)).toBe(`https:${tif.replace('500px', '250px')}`);
  });
});

describe('galleryFrom', () => {
  const a = '//thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Iron_Crown.JPG/500px-Iron_Crown.JPG?utm_source=x';
  const b = '//thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/Dom.jpg/330px-Dom.jpg';
  const en = '//upload.wikimedia.org/wikipedia/en/thumb/1/12/Film.jpg/250px-Film.jpg';

  it('behält Commons-Bilder in Reihenfolge, ohne Titelbild, Doppelte und Fremdes', () => {
    const list = galleryFrom(
      [
        item(a, a.replace('500px', '1280px'), 'Die Eiserne Krone'),
        item(THUMB, THUMB.replace('330px', '500px')),
        item(en, en.replace('250px', '500px')),
        { type: 'video', showInGallery: true, srcset: [{ src: b, scale: '1x' }] },
        item(b, b.replace('330px', '500px')),
        item(a, a),
      ],
      'Charlemagne_denier.jpg',
    );
    expect(list.map((p) => p.file)).toEqual(['Iron_Crown.JPG', 'Dom.jpg']);
    expect(list[0].caption).toBe('Die Eiserne Krone');
    // Das 2x-Bild ist 1280 breit, also gibt es 960 sicher
    expect(pictureUrl(list[0], 900)).toBe(
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Iron_Crown.JPG/960px-Iron_Crown.JPG',
    );
  });

  it('nimmt höchstens so viele wie verlangt', () => {
    const many = Array.from({ length: 12 }, (_, i) => item(b.replace(/Dom/g, `Dom${i}`), b.replace(/Dom/g, `Dom${i}`)));
    expect(galleryFrom(many, undefined, 8)).toHaveLength(8);
  });
});

describe('plainArtist und licenseName', () => {
  it('macht aus dem HTML von Commons eine kurze Zeile', () => {
    expect(plainArtist('<a href="//commons.wikimedia.org/wiki/User:Jd" title="User:Jd">James Steakley</a>')).toBe(
      'James Steakley',
    );
    expect(plainArtist('<div class="fn">Bundesarchiv &amp; Foto:&nbsp;Max</div>')).toBe('Bundesarchiv & Foto: Max');
    expect(plainArtist('x'.repeat(100), 20)).toHaveLength(20);
    expect(plainArtist('<span></span>')).toBeUndefined();
    expect(plainArtist('<a>Sémhur</a> · <a>✉</a> · <a>✍</a> ·, translated by <a>Jka</a>')).toBe(
      'Sémhur, translated by Jka',
    );
  });

  it('nennt bei gemeinfreien Bildern nur kurze Urheber', () => {
    const page = 'https://commons.wikimedia.org/wiki/File:X.jpg';
    expect(creditText({ artist: 'James Steakley', license: 'CC BY-SA 3.0', page })).toBe(
      'James Steakley · CC BY-SA 3.0',
    );
    expect(creditText({ artist: 'Albrecht Dürer', license: 'gemeinfrei', publicDomain: true, page })).toBe(
      'Albrecht Dürer · gemeinfrei',
    );
    const coin = 'Charlemagne. Autorité émettrice de monnaie indéterminé.';
    expect(creditText({ artist: coin, license: 'gemeinfrei', publicDomain: true, page })).toBe('gemeinfrei');
    expect(creditText(undefined)).toBe('Wikimedia Commons');
  });

  it('nennt gemeinfreie Bilder so', () => {
    expect(licenseName('Public domain')).toMatch(/gemeinfrei|public domain/);
    expect(licenseName('CC BY-SA 3.0')).toBe('CC BY-SA 3.0');
    expect(licenseName(undefined)).toBeUndefined();
  });
});

describe('introParagraphs', () => {
  it('liefert die Absätze nur, wenn sie mehr sagen als der Kurztext', () => {
    const extract = 'Karl der Große war König.';
    expect(
      introParagraphs(`${extract}\n\nEr wurde 800 Kaiser und herrschte über ein großes Reich in Europa.\n`, extract),
    ).toEqual([extract, 'Er wurde 800 Kaiser und herrschte über ein großes Reich in Europa.']);
    expect(introParagraphs(extract, extract)).toBeNull();
  });
});
