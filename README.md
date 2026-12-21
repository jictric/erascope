# Erascope – Atlas der Reiche und Zeiten

Eine Weltkarte im Stil eines alten Atlas, um Reiche zeitlich einzuordnen: Wann gab es das Römische Reich,
wann die Maya, und wer existierte gleichzeitig?

## Starten

```bash
npm install
npm run dev
```

Ohne weitere Schritte zeigt die App elf grob gezeichnete Beispielreiche (ein Hinweis oben auf der Karte
sagt das). Für die echten Grenzen siehe den nächsten Abschnitt.

## Echte Grenzen laden (Cliopatria)

```bash
npm run data
```

Das Skript `scripts/build-data.mjs`

1. lädt `cliopatria.geojson.zip` von GitHub nach `data/raw/` (ca. 50 MB),
2. entpackt es,
3. vereinfacht die Geometrie mit mapshaper und schreibt `public/data/polities.json` (TopoJSON),
4. gibt eine Übersicht aus: Anzahl der Einträge, Jahresbereich und welche Cliopatria-Namen den kuratierten
   Zivilisationen zugeordnet wurden. Alle Namen mit Zeitspanne landen in `data/names.txt`.

Das dauert einige Minuten und braucht viel Arbeitsspeicher. Wenn der Download scheitert, die Datei von Hand
laden ([GitHub](https://github.com/Seshat-Global-History-Databank/cliopatria) oder
[Zenodo](https://zenodo.org/records/13363121)) und als `data/raw/cliopatria.geojson.zip` ablegen.

Detailgrad einstellen (PowerShell):

```powershell
$env:SIMPLIFY="8%"; npm run data   # mehr Details, größere Datei
$env:SIMPLIFY="2%"; npm run data   # kleiner, gröber
```

`public/data/polities.json` gehört ins Repo, damit Cloudflare Pages sie ausliefert. Pages erlaubt höchstens
25 MiB pro Datei; das Skript warnt, wenn es knapp wird.

## Bedienung

- **Jahr wählen:** Regler, Feld „Gehe zu“ (z. B. `44 v. Chr.`, `-753`, `1066`), auf Achse oder Lineal der
  Zeittafel klicken und ziehen, Pfeiltasten (mit Umschalt in Zehnerschritten) oder Abspielen.
- **Reich anklicken:** Das Panel zeigt Zeitraum, Fläche im gewählten Jahr, einen Kurztext aus Wikipedia und
  mit welchen Zivilisationen es gleichzeitig existierte.
- **Zivilisation in der Zeittafel wählen:** hebt alle zugehörigen Gebiete auf der Karte hervor; „Zur
  Blütezeit springen“ setzt das Jahr.
- **Zoomen:** Mausrad, Ziehen oder die Knöpfe oben rechts.
- **Teilen:** Jahr und Auswahl stehen in der Adresse (`?jahr=117&zivi=rom`).

## Aufbau

```
scripts/build-data.mjs      Cliopatria → mapshaper → public/data/polities.json
public/data/                fertige Daten (Beispieldaten liegen bei)
src/data/civilizations.json kuratierte Zivilisationen: Name, Zeitraum, Farbe, Text, Zuordnung
src/lib/year.ts             Jahreslogik (kein Jahr 0), Formatierung, Eingaben lesen
src/lib/topo.ts             kleiner TopoJSON-Decoder
src/lib/data.ts             Laden, Zuordnung zu Zivilisationen, Farben
src/lib/wiki.ts             Kurztexte aus Wikipedia (deutsch bevorzugt)
src/lib/url.ts              Jahr und Auswahl in der Adresse
src/map/                    Canvas-Karte (d3-geo, Natural Earth, Schraffur, Beschriftung)
src/timeline/Zeittafel.tsx  Zeittafel mit Lineal und Jahresmarke
src/panel/InfoPanel.tsx     Info-Panel rechts
```

## Zivilisationen pflegen

In Cliopatria sind die Maya kein einzelnes Reich, sondern viele Stadtstaaten, und Rom besteht aus mehreren
Einträgen. `src/data/civilizations.json` bündelt solche Einträge: `match` enthält reguläre Ausdrücke für die
Cliopatria-Namen, `exclude` schließt Treffer aus (z. B. „Holy Roman Empire“ bei Rom). Gezählt wird nur, was
sich zeitlich mit `from`/`to` überschneidet. Nach `npm run data` zeigt die Übersicht, was zugeordnet wurde;
mit `data/names.txt` lassen sich die Muster nachschärfen.

## Tests und Build

```bash
npm test         # Jahreslogik und TopoJSON-Decoder
npm run build    # Typprüfung und Produktionsbuild nach dist/
```

Cloudflare Pages: Build-Befehl `npm run build`, Ausgabeordner `dist`.

## Offene Punkte im MVP

- Cliopatria speichert Jahre v. Chr. als negative Zahlen. Ob `-1` dort 1 v. Chr. bedeutet, ist noch zu prüfen.
- Reichsnamen kommen englisch aus Cliopatria; nur die kuratierten Zivilisationen haben deutsche Namen.
- Einträge vom Typ `RELATION` werden vorerst nur gestrichelt umrandet, ihre Bedeutung ist noch zu klären.
- Wikipedia-Kurztexte werden beim Anklicken live geladen.

## Quellen und Lizenzen

- Grenzen: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History
  Databank, CC BY 4.0 – die Quellenangabe steht in der App unten.
- Küsten: Natural Earth (gemeinfrei) über das Paket `world-atlas`.
- Schriften: IM Fell English und IM Fell English SC (SIL Open Font License) über Fontsource, selbst gehostet.
- Kurztexte: Wikipedia, CC BY-SA.
