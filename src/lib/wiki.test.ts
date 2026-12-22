import { describe, expect, it } from 'vitest';
import { teaser } from './wiki';

// Kurztexte, wie Wikipedia sie liefert
const ROME =
  'Das Römische Reich war das von den Römern, der Stadt Rom bzw. dem römischen Staat beherrschte Gebiet zwischen dem 8. Jahrhundert v. Chr. und 7. Jahrhundert n. Chr., wobei eine eindeutige Abgrenzung weder zur vorrömischen Epoche noch zum Byzantinischen Reich möglich ist. Die Bezeichnung Imperium Romanum für den römischen Machtbereich ist seit der Zeit Ciceros belegt. Die seit Augustus übliche staatsrechtliche Bezeichnung lautete Senatus Populusque Romanus (S.P.Q.R.) – „Der Senat und das Volk von Rom“.';
const KARL =
  'Karl der Große war von 768 bis 814 König des Fränkischen Reichs. Er erlangte am 25. Dezember 800 als erster westeuropäischer Herrscher seit der Antike die Kaiserwürde, die mit ihm erneuert wurde. Der Enkel des Hausmeiers Karl Martell war der bedeutendste Herrscher aus dem Geschlecht der Karolinger. Das Frankenreich gelangte unter ihm zu seiner größten Ausdehnung und Machtentfaltung.';
const OTTOMAN =
  'Das Osmanische Reich, auch das Türkische Reich genannt, war das Reich der Dynastie der Osmanen von ca. 1299 bis 1922. Die im deutschsprachigen Raum veraltete Bezeichnung Ottomanisches Reich, deren Gegenstücke im englisch- und französischsprachigen Raum weiterhin üblich sind, leitet sich von der italianisierten Variante Ottomano der arabischen Namensform Uthman des Dynastiebegründers Osman I. her.';
const EGYPT_START = 'Ägypten lag am Nil. Um 3100 v. Chr. Die Reichseinigung. ';

describe('teaser', () => {
  it('schneidet nach ganzen Sätzen, nicht nach „bzw.“, „8.“ oder „v.“', () => {
    expect(teaser(ROME)).toBe(ROME.slice(0, ROME.indexOf(' Die Bezeichnung')));
  });

  it('lässt kurze Texte und kleine Reste ganz', () => {
    expect(teaser('Ein Satz. Noch einer.')).toBe('Ein Satz. Noch einer.');
    // Nach 200 Zeichen bliebe nur der letzte Satz übrig
    expect(teaser(KARL)).toBe(KARL);
  });

  it('übergeht Ordnungszahlen und römische Zahlen', () => {
    const t = teaser(KARL, 60, 40);
    expect(t).toBe('Karl der Große war von 768 bis 814 König des Fränkischen Reichs.');
    const osman = `${'x'.repeat(30)} unter Osman I. Danach ${'y'.repeat(200)}`;
    expect(teaser(osman, 10, 10)).toBe(osman);
  });

  it('nimmt „ca. 1299“ nicht als Satzende', () => {
    expect(teaser(OTTOMAN, 60, 40)).toMatch(/1922\.$/);
  });

  it('beendet nach „v. Chr.“ einen Satz, wenn ein großes Wort folgt', () => {
    expect(teaser(EGYPT_START + 'z'.repeat(200), 25, 10)).toBe('Ägypten lag am Nil. Um 3100 v. Chr.');
  });
});
