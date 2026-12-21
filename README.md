# Erascope – Atlas of Empires and Eras

A full-screen world map for placing empires in time: when did the Roman Empire exist, when the Maya, and who
existed at the same time? Year, time slider and details float as cards over the map.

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

Erascope opens in the present (2024) and frames the states of that year.

- **Pick a year:** drag on the time slider at the bottom, use the arrow keys (Shift for steps of ten, Page
  Up/Down for a hundred) or play. The slider is split into eras that get more room where more happens; the
  curve above it shows how many borders change. Typing a year into "Gehe zu Jahr" (e.g. `44 v. Chr.`, `-753`,
  `1066`) jumps there and frames the states of that year.
- **Hover a state:** a card shows its name, time span and area. States too small for the current zoom appear
  as dots and can still be hovered and clicked.
- **Click a state:** the panel on the right shows its time span, its area in the selected year, a short
  Wikipedia extract and which civilizations existed at the same time. Picking a civilization there flies the
  map to it; "Zur Blütezeit springen" (jump to its peak) sets the year.
- **Watch the changes:** borders crossfade while you scrub or play; rings pulse where a border really changed.
  With "reduce motion" switched on in the system, borders switch, the camera jumps and the rings stand still.
- **Zoom:** mouse wheel, dragging or the buttons at the bottom right; the lowest button frames the states of
  the year again.
- **Share:** year and selection are kept in the address (`?jahr=117&zivi=rom`).

## Structure

```
scripts/build-data.mjs      Cliopatria → mapshaper → public/data/polities.json
public/data/                built data (sample data included)
src/data/civilizations.json curated civilizations: name, time span, text, matching
src/theme.ts                map style "Clear": colors, fonts, size classes (UI colors in styles.css)
src/lib/year.ts             year logic (no year 0), formatting, parsing input
src/lib/eras.ts             time slider in era sections, activity curve
src/lib/changes.ts          real border changes vs. mere new snapshots (for the pulses)
src/lib/tones.ts            colors that stay the same per state and differ between neighbors
src/lib/names.ts            short display names for modern states
src/lib/topo.ts             small TopoJSON decoder
src/lib/data.ts             loading, matching to civilizations, colors
src/lib/wiki.ts             short extracts from Wikipedia (German preferred)
src/lib/url.ts              year and selection in the address
src/map/                    canvas map (d3-geo, Natural Earth, framing, camera, labels, dots, pulses)
src/timeline/TimeSlider.tsx time slider with era sections
src/panel/InfoPanel.tsx     details panel on the right
```

## Maintaining civilizations

In Cliopatria the Maya are not a single empire but many city states, and Rome consists of several entries.
`src/data/civilizations.json` groups such entries: `match` holds regular expressions for the Cliopatria names,
`exclude` removes matches (e.g. "Holy Roman Empire" for Rome). Only entries that overlap in time with
`from`/`to` count. After `npm run data` the summary shows what was matched; use `data/names.txt` to refine the
patterns.

## Tests and build

```bash
npm test         # year logic, era scale, border changes, colors, names, TopoJSON decoder
npm run build    # type check and production build into dist/
```

Cloudflare Pages: build command `npm run build`, output directory `dist`.

## Open points

See [ROADMAP.md](ROADMAP.md), together with the next steps and the vision.

## Sources and licenses

- Borders: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History
  Databank, CC BY 4.0 – the attribution is shown in the time slider.
- Coastlines: Natural Earth (public domain) via the `world-atlas` package.
- Font: Inter (SIL Open Font License) via Fontsource, self-hosted.
- Short texts: Wikipedia, CC BY-SA.
