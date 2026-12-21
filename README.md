# Erascope – Atlas of Empires and Eras

A world map in the style of an old atlas for placing empires in time: when did the Roman Empire exist, when the
Maya, and who existed at the same time?

## Getting started

```bash
npm install
npm run dev
```

Without further steps the app shows eleven roughly drawn sample empires (a notice at the top of the map says
so). For the real borders, see the next section.

## Loading real borders (Cliopatria)

```bash
npm run data
```

The script `scripts/build-data.mjs`

1. downloads `cliopatria.geojson.zip` from GitHub into `data/raw/` (about 50 MB),
2. unpacks it,
3. simplifies the geometry with mapshaper and writes `public/data/polities.json` (TopoJSON),
4. prints a summary: number of entries, year range and which Cliopatria names were matched to the curated
   civilizations. All names with their time spans go to `data/names.txt`.

This takes a few minutes and needs a lot of memory. If the download fails, fetch the file by hand
([GitHub](https://github.com/Seshat-Global-History-Databank/cliopatria) or
[Zenodo](https://zenodo.org/records/13363121)) and save it as `data/raw/cliopatria.geojson.zip`.

Setting the level of detail (PowerShell):

```powershell
$env:SIMPLIFY="8%"; npm run data   # more detail, larger file
$env:SIMPLIFY="2%"; npm run data   # smaller, coarser
```

`public/data/polities.json` is committed so that Cloudflare Pages can serve it. Pages allows at most 25 MiB
per file; the script warns when it gets close.

## Usage

The interface is still in German; English is planned (see [ROADMAP.md](ROADMAP.md)).

- **Pick a year:** the slider, the "Gehe zu" (go to) field (e.g. `44 v. Chr.`, `-753`, `1066`), clicking and
  dragging on the axis or ruler of the timeline, the arrow keys (with Shift in steps of ten) or play.
- **Click an empire:** the panel shows its time span, its area in the selected year, a short Wikipedia
  extract and which civilizations existed at the same time.
- **Pick a civilization in the timeline:** highlights all of its territories on the map; "Zur Blütezeit
  springen" (jump to its peak) sets the year.
- **Zoom:** mouse wheel, dragging or the buttons at the top right.
- **Share:** year and selection are kept in the address (`?jahr=117&zivi=rom`).

## Structure

```
scripts/build-data.mjs      Cliopatria → mapshaper → public/data/polities.json
public/data/                built data (sample data included)
src/data/civilizations.json curated civilizations: name, time span, color, text, matching
src/lib/year.ts             year logic (no year 0), formatting, parsing input
src/lib/topo.ts             small TopoJSON decoder
src/lib/data.ts             loading, matching to civilizations, colors
src/lib/wiki.ts             short extracts from Wikipedia (German preferred)
src/lib/url.ts              year and selection in the address
src/map/                    canvas map (d3-geo, Natural Earth, hatching, labels)
src/timeline/Zeittafel.tsx  timeline with ruler and year marker
src/panel/InfoPanel.tsx     info panel on the right
```

## Maintaining civilizations

In Cliopatria the Maya are not a single empire but many city states, and Rome consists of several entries.
`src/data/civilizations.json` groups such entries: `match` holds regular expressions for the Cliopatria names,
`exclude` removes matches (e.g. "Holy Roman Empire" for Rome). Only entries that overlap in time with
`from`/`to` count. After `npm run data` the summary shows what was matched; use `data/names.txt` to refine the
patterns.

## Tests and build

```bash
npm test         # year logic and TopoJSON decoder
npm run build    # type check and production build into dist/
```

Cloudflare Pages: build command `npm run build`, output directory `dist`.

## Open points

See [ROADMAP.md](ROADMAP.md), together with the next steps and the vision.

## Sources and licenses

- Borders: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History
  Databank, CC BY 4.0 – the attribution is shown at the bottom of the app.
- Coastlines: Natural Earth (public domain) via the `world-atlas` package.
- Fonts: IM Fell English and IM Fell English SC (SIL Open Font License) via Fontsource, self-hosted.
- Short texts: Wikipedia, CC BY-SA.
