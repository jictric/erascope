// Epochen wie im Schulbuch: stimmige Daten, die Hauptepochen auf dem Regler, die Suche nach Begriffen aus dem
// Unterricht und was das Panel zu einer Epoche zeigt, mit den Einträgen aus Wikidata (npm run refs).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAND, bandAt, epoch, epochCivs, epochHighlights, epochs, epochSpan, partsOf } from './epochs';
import { find, foundSelection, foundYear } from './find';
import { addRefs, ref, refs, t, type Ref } from './history';
import { MAX_YEAR, MIN_YEAR } from './year';

const imported = 'public/data/references-wikidata.json';

const must = (id: string) => {
  const e = epoch(id);
  if (!e) throw new Error(`fehlt: Epoche ${id}`);
  return e;
};

describe('Epochen', () => {
  it('haben stimmige Daten in beiden Sprachen', () => {
    expect(new Set(epochs.map((e) => e.id)).size).toBe(epochs.length);
    for (const e of epochs) {
      expect(e.from, e.id).toBeLessThan(e.to);
      expect(e.show, e.id).toBeGreaterThanOrEqual(Math.max(e.from, MIN_YEAR));
      expect(e.show, e.id).toBeLessThanOrEqual(Math.min(e.to, MAX_YEAR));
      if (e.parent) expect(epoch(e.parent), e.id).toBeDefined();
      for (const text of [e.name, e.text, e.where]) {
        expect(text.de, e.id).toBeTruthy();
        expect(text.en, e.id).toBeTruthy();
      }
    }
  });

  it('teilen den Regler lückenlos in fünf Hauptepochen', () => {
    expect(BAND.map((e) => e.id)).toEqual(['hochkulturen', 'antike', 'mittelalter', 'fruehe-neuzeit', 'moderne']);
    expect(BAND[0].from).toBeLessThanOrEqual(MIN_YEAR);
    expect(BAND[BAND.length - 1].to).toBe(MAX_YEAR);
    for (let i = 1; i < BAND.length; i++) expect(BAND[i].from).toBe(BAND[i - 1].to);
  });

  it('ordnen jedes Jahr einer Hauptepoche zu, die Grenze der folgenden', () => {
    expect(bandAt(MIN_YEAR).id).toBe('hochkulturen');
    expect(bandAt(-44).id).toBe('antike');
    expect(bandAt(500).id).toBe('mittelalter');
    expect(bandAt(1492).id).toBe('mittelalter');
    expect(bandAt(1517).id).toBe('fruehe-neuzeit');
    expect(bandAt(MAX_YEAR).id).toBe('moderne');
  });

  it('nennen Zeitspannen, wie man sie liest', () => {
    expect(epochSpan(must('mittelalter'))).toBe('ca. 500 – 1500');
    expect(epochSpan(must('antike'))).toBe('ca. 800 v. Chr. – 500');
    expect(epochSpan(must('moderne'))).toBe('ca. 1800 – heute');
    expect(epochSpan(must('steinzeit'))).toBe('vor 2,6 Millionen Jahren – 2200 v. Chr.');
  });

  it('kennen ihre Zeitabschnitte', () => {
    expect(partsOf(must('mittelalter')).map((e) => e.id)).toEqual([
      'fruehmittelalter',
      'hochmittelalter',
      'spaetmittelalter',
    ]);
    for (const p of partsOf(must('fruehe-neuzeit'))) expect(p.parent).toBe('fruehe-neuzeit');
  });

  it('nennen für das Mittelalter Zivilisationen außerhalb Europas', () => {
    const list = epochCivs(must('mittelalter'));
    expect(list.map((c) => c.id)).toContain('maya');
    expect(list.every((c) => c.region !== 'europe')).toBe(true);
  });
});

describe.skipIf(!existsSync(imported))('Epochen mit allen Einträgen', () => {
  if (existsSync(imported) && !refs.some((r) => r.sitelinks !== undefined))
    addRefs(JSON.parse(readFileSync(imported, 'utf8')) as Ref[]);

  it('finden alle von Hand gewählten Einträge', () => {
    for (const e of epochs) for (const id of e.keys ?? []) expect(ref(id), `${e.id}: ${id}`).toBeDefined();
  });

  it('nennen die gewählten Ereignisse und Menschen zuerst, alles aus ihrer Zeit', () => {
    const ns = epochHighlights(must('ns-zeit'));
    expect(ns.people.map((r) => t(r.name, 'en'))).toEqual(expect.arrayContaining(['Adolf Hitler', 'Anne Frank']));
    expect(ns.events.map((r) => r.id)).toContain('nazi-seizure');
    for (const e of epochs) {
      const { events, people } = epochHighlights(e);
      expect(events.length, e.id).toBeGreaterThan(0);
      expect(events.length, e.id).toBeLessThanOrEqual(8);
      expect(people.length, e.id).toBeLessThanOrEqual(6);
      expect(events.every((r) => r.kind !== 'person')).toBe(true);
      expect(people.every((r) => r.kind === 'person')).toBe(true);
      for (let i = 1; i < events.length; i++) expect(events[i].when[0]).toBeGreaterThanOrEqual(events[i - 1].when[0]);
    }
  });

  it('lassen importierte Städte als Ereignisse weg', () => {
    const { events } = epochHighlights(must('antike'));
    expect(events.every((r) => r.kind === 'event' || r.sitelinks === undefined)).toBe(true);
  });

  it('stehen in der Suche vor gleich gut passenden Einträgen, auch unter Stichwörtern aus dem Unterricht', () => {
    const top = (q: string) => {
      const f = find(q, [])[0];
      return f?.type === 'epoch' ? f.epoch.id : f?.type === 'ref' ? f.ref.id : f?.type;
    };
    expect(top('Mittelalter')).toBe('mittelalter');
    expect(top('Antike')).toBe('antike');
    expect(top('Steinzeit')).toBe('steinzeit');
    expect(top('Neandertaler')).toBe('steinzeit');
    expect(top('Ritter')).toBe('mittelalter');
    expect(top('Germanen')).toBe('voelkerwanderung');
    expect(top('Reformation')).toBe('reformation');
    expect(top('Kolonialismus')).toBe('imperialismus');
    expect(top('Industrielle Revolution')).toBe('industrialisierung');
    expect(top('Nationalsozialismus')).toBe('ns-zeit');
    expect(top('Middle Ages')).toBe('mittelalter');
    expect(top('Hanse')).toBe('hanse');
    expect(top('Wiedervereinigung')).toBe('reunification');
    expect(top('95 Thesen')).toBe('luther-theses');
  });

  it('springen ins Jahr der Epoche und wählen sie aus', () => {
    const f = find('Mittelalter', [])[0];
    expect(foundYear(f, [])).toBe(1200);
    expect(foundSelection(f)).toEqual({ kind: 'epoch', id: 'mittelalter' });
  });
});
