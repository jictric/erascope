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
3. simplifies the geometry with mapshaper into `data/raw/polities.topo.json` (TopoJSON). Every part of an
   entry is simplified on its own, so that islands such as Corsica, the Canaries or the Andamans stay on the
   map,
4. packs it for the browser into `public/data/polities.json` (`scripts/pack-polities.mjs`): the 13,246
   snapshots share most of their rings, so each ring is stored once and the snapshots point to it; arcs and
   references are stored as differences in flat lists. 16 MB TopoJSON (3.6 MB gzip) become 6.4 MB (1.4 MB
   gzip) with the same geometry, and the app unpacks a state only when it is shown,
5. downloads the Natural Earth 1:50m lakes into `data/raw/` and writes `public/data/lakes.json` without
   reservoirs. The map draws the lakes as water below the states, so they only show where no state covers
   them (Lake Victoria, Baikal, the Great Lakes),
6. prints a summary: number of entries, year range and which Cliopatria names were matched to the curated
   civilizations. All names with their time spans go to `data/names.txt`.

This takes a few minutes and needs a lot of memory. If the download fails, fetch the file by hand
([GitHub](https://github.com/Seshat-Global-History-Databank/cliopatria) or
[Zenodo](https://zenodo.org/records/13363121)) and save it as `data/raw/cliopatria.geojson.zip`.

Setting the level of detail (PowerShell). The value is the distance in metres below which points are
dropped; the default is 3000. A value with a percent sign keeps that share of the points instead.

```powershell
$env:SIMPLIFY="1500"; npm run data   # more detail, larger file
$env:SIMPLIFY="6000"; npm run data   # smaller, coarser
```

`public/data/polities.json` and `public/data/lakes.json` are committed so that Cloudflare Pages can serve them. Pages allows at most 25 MiB
per file; the script warns when it gets close.

German state names: Cliopatria names its states in English. `npm run names` (`scripts/polity-names.mjs`)
fetches the German label of each state's Wikidata ID and writes `public/data/polity-names-de.json`, which only
the German interface loads. Cliopatria's ID sometimes points to an era or event instead of the state ("Lower
Egypt" to the Old Kingdom, "British Africa" to the Scramble for Africa), so a German name is only taken when the
English label of the ID matches the Cliopatria name or its short form; the largest states without a match have
their German name in the script. Modern states lose formal prefixes as in English ("Volksrepublik China" →
"China"). Run it again after `npm run data`.

## Usage

Erascope speaks English and German. It follows the browser's language (English unless the browser prefers
German); the button next to the name switches and remembers the choice, `?lang=en` or `?lang=de` in the
address sets it directly. Switching reloads the page, so texts, numbers and years change together.

Every load and reload starts with the start screen, a shared link too; only a language switch on the map reloads
straight back to the map. First the title over world maps of six years that fade into each other, one click on
it, then "Which year do you want to see?": a year (a number counts in the chosen era, "44 BC" says it
itself), one of six moments that each open their chapter of the documentary (the Great Pyramid, Rome in 117,
Genghis Khan, Columbus, the First World War, the present), the guided tour from its first chapter, the own
lifetime from a birth year, or search. A freshly opened shared link (one with a year or a selection in the
address) skips the question: one click on the title opens the shared view. Escape goes straight to the map, the
name at the top left brings the start screen back. It needs no map data: the data loads behind it, and a choice
that needs the map waits for it. The maps are pictures from `npm run intro-maps`; the five that only fade in later load after the first map.

Past the start screen without a choice, Erascope shows the present (2024) and frames the states of that year.

- **Search:** one field at the top for civilizations, their phases, buildings, people, inventions, events,
  states from Cliopatria and years (`/` jumps into it). A result sets the year, selects it and moves the map:
  to its borders, or to the world of that year when it has none. A civilization jumps to its peak, a phase,
  building, person or event to the middle of its time, a state to the year it was largest. Ranking: whole names
  before started words, a person's surname counts almost like the full name ("Hitler" brings Adolf Hitler before
  the events named after him), a started word counts less for people ("Rom" brings the Roman Empire, Colosseum and
  St. Peter's, not Romain Rolland), a place matches what stands there, hand-picked entries win ties, and English
  plurals work ("Incas", "Crusades"). `src/lib/search.test.ts` holds 74 queries in German and English with the
  hit that must come first.
- **At the same time:** small cards on the map show the best-known reference points and civilization phases
  around the selected year, at their places; the selected one is dark and always shown. "At the same time"
  spans about ±1 % of the slider width, so centuries in the early eras and a few years in modern times. People
  count for the year itself and only from when they were known: from age 20, or for office holders born from 1850
  from shortly before their first notable office (from Wikidata), so Trump does not show at 1970. In the last ten
  years of the map only a short list of what stands for them gets cards on its own (the pandemic, the wars in
  Ukraine and Gaza, the Paris Agreement, Greta Thunberg, Malala Yousafzai …), no civilizations; about thirty
  entries that are famous by numbers only (a school in Auckland, JSON, Messina as an "Italian municipality" in
  800 BC) never do. A civilization stands back behind a famous building at its spot, so the pyramids show at
  2560 BC. Cards sit above, below or beside their place, long titles wrap to two lines, cards never cover each
  other or the controls, state labels make way for them, and they hide while playing. The button "Zur selben
  Zeit", with a small switch in it, turns them off. Clicking a card opens it in the panel without changing the
  year.
- **Streams:** the button "Zeitleiste" (timeline, the word used in school) opens all civilizations as bands flowing side by side through time, above
  the time slider and on the same time axis. Each region has its own lane (from the Americas in the west to
  Oceania in the east), a band's width follows the civilization's area from Cliopatria, the darker part is its
  peak and thin white lines mark its phases. Hover a band for its phase in that year; click it to jump there and
  select the civilization; click empty space or drag to move the year. On the phone the streams open from the
  menu over the whole view: time lies on a wide strip to swipe through, starting at the selected year, with the
  eras below it and the region names kept at the left edge; tapping a band selects the civilization.
- **Play as a documentary:** the play button runs through history year by year, faster where little happens (60
  years a second in the earliest section, about 13 around 1600, 5 to 6 in modern times); the slider moves at an
  even pace. Borders switch without crossfading, so the map stays sharp while it runs, and a few of the
  best-known cards stay on. It slows down before each of 33 key moments (the first writing, the pyramids,
  Caesar, Genghis Khan, Columbus, the Moon landing …). At each stop the camera flies there, a caption tells what
  happened and the cards show what else was going on; a stop works like a pause: the play button turns into ▶
  with a ring that fills up until play moves on by itself, and pressing it goes on right away. While the mouse
  rests on the caption, the ring stands still. The dots on the slider are the chapters: click one to jump there.
  "Mehr dazu" opens the topic in the panel. Dragging the slider ends a stop and play goes on from there.
- **Follow a civilization:** with a civilization selected, play runs through its time only and stops at the
  start of each of its phases; the dots on the slider then mark its phases. While it plays, every other state
  fades back so the civilization stands out, and the caption only names the phase because the panel already
  tells it.
- **Pick a year:** drag on the time slider at the bottom, use the arrow keys (Shift for steps of ten, Page
  Up/Down for a hundred) or play. The slider is split into eras that get more room where more happens; the
  curve above it shows how many borders change. Typing a year into "Gehe zu Jahr" (e.g. `44 v. Chr.`, `-753`,
  `1066`) jumps there and frames the states of that year.
- **Hover a state:** a card shows its name, time span and area. States too small for the current zoom appear
  as dots and can still be hovered and clicked.
- **Click a state:** the panel on the right shows its time span, its area in the selected year, the
  civilization it belongs to and that civilization's phase in the selected year (e.g. "China · Song-Dynastie"),
  a short Wikipedia extract and its life story (see below). Picking a civilization there flies the map to it.
- **Panel layout** (`src/panel/Detail.tsx`), the same for civilizations, states and reference points, like a
  place in a maps app: the lead image as a cover at the top, the title with kind and time span, one row of
  action buttons (the jump to the right year filled in green, "Wer herrschte hier?" for a place), then tabs.
  "Überblick" holds the text, a box with what happens in the selected year and key facts as label and value
  rows, values that lead elsewhere in green with "›". "Steckbrief" holds the fact file, "Zeit" the phases,
  life story, distances and contemporaries, "Bilder" all images as a grid (only with two or more). The tabs
  stay at the top while the panel scrolls; on the phone they scroll along, since the buttons to fold and close
  the sheet sit there. Arrow keys, Home and End move between tabs. A new selection opens on "Überblick".
- **Wikipedia text** shows its first whole sentences, about four lines (`teaser` in `src/lib/wiki.ts`, which does
  not end a sentence at "bzw.", "8." or "Osman I."). "Weiterlesen" shows the whole introduction of the article,
  usually two to nine times as long as the extract, fetched when the panel opens. For states it opens the overview;
  for reference points and civilizations it follows the key facts, under "Aus Wikipedia" where a text of their
  own stands above.
- **Pictures:** the panel of a civilization, state or reference point shows the article's lead image as its
  cover (on the phone under the title) and up to eight more images from the article in the "Bilder" tab. A
  click shows an image large over the map with its caption, the arrows or the buttons go through all of them,
  Esc or a click beside it closes.
  Under each image: who made it and the licence, linked to the file on Commons. Only files from Wikimedia
  Commons are shown, so nothing the English Wikipedia may only show as a quotation (`src/lib/media.ts`). For
  public-domain images the creator is only named when the line is short like a name, since Commons often has a
  description there instead.
- **Fact file ("Steckbrief", its own tab):** from Wikidata, by kind (`src/lib/facts.ts`). People: born in, died in,
  occupation, offices, notable works, awards, parents. Events: place, participants, winner, part of, cause,
  effects, deaths. Buildings: place, architect, commissioned by, style, height, part of, events. Inventions:
  inventor, origin. States and civilizations: capital, government, languages, religion, currency, preceded by,
  succeeded by. Values the atlas knows are links; if the selected year lies outside their time, the year moves
  to the nearest year within it, so "Nachfolger: Ostfrankenreich" from 800 opens East Francia in 850 on the map.
  Values without a name in the interface language are left out rather than mixing languages.
- **Life story:** the panel of a civilization or state shows its area over time from Cliopatria, with the
  largest extent marked ("Am größten 117: 5,3 Mio. km²"), a civilization's curated peak as a light band and the
  selected year as a green line. A line under the heading says how to read it. Hovering reads off area, year
  and phase; clicking or dragging sets the year. "Als Tabelle" lists the largest area per phase. Below, on the
  same time axis, the best-known contemporaries as bars (share of the shared time times fame), in order of their
  start, each with the years both existed at once and a line explaining bar and number; "Alle zeigen" lists the
  rest. A bar is rounded where a contemporary really begins or ends and cut off square where it goes on beyond
  the axis. When the first six civilizations all span a state's whole time (South Africa, 92 years), the bars
  show its neighbours instead: states whose borders came within about 100 km of its own while both existed,
  those with the longest common border first.
- **Alliances and dependencies:** Cliopatria records 50 relations between two states as entries of their own
  (12 alliances, 20 nominal and 6 real dependencies, 12 personal unions). The panel of a state lists its
  relations ("Nominell abhängig von Ming-Dynastie, 1395 – 1571"); clicking one opens the other state. The
  relation itself, which the map draws dashed over the area of both states, can be found through search and
  has a panel of its own with links to both sides.
- **Civilization view:** what defined the civilization in the selected year and how far along it was, its
  peak as a span ("Zum Höhepunkt springen" sets the year), and all its phases; clicking a phase jumps to it.
- **Reference point view:** kind, place, time, where it stood in the selected year (a person's age, "being
  built"), the civilization it belongs to and what else happened at the same time.
- **Who ruled here?** Right-click any place on the map (long-press on a phone), or "Wer herrschte hier?" in a
  reference point's panel: the panel lists every state that covered the place, one after the other until
  today, as a coloured strip and as a staircase of bars on the same time axis (Jerusalem: 36 states since 1800
  BC, from the Hyksos through Babylon, Rome, the caliphates and the crusaders to Israel). Clicking the strip
  or a ruler sets the year, so the map shows the place under that ruler; the state of the selected year is a
  link, and a card on the map names it ("Ayyubid Sultanate, here 1177 – 1249"). Where states overlap the
  smaller one counts, a port that falls just into the sea through Cliopatria's coarse coasts takes the state
  around it, and gaps of ten years or more show as "Kein Staat verzeichnet". The panel is titled with the
  well-known place the point lies in or near ("Jerusalem", "Near Giza"), the line above it with the state of
  today ("A place in Israel"); far from any known place the state of today is the title.
- **Your own lifetime:** search for a birth year ("geboren 1990", or a year since 1900 and the second hit):
  the map jumps to that year and the panel follows a life until today. A strip of the years with the best-known
  events on it (dragging it moves the year, the map then carries the event of that year), the events as a list
  with the age at the time ("Terroranschläge am 11. September 2001, mit 11"), comparisons ("Koreakrieg → deine
  Geburt" as far back as "deine Geburt → heute"; 15 lives like this one back to Leonardo, 128 to the Great
  Pyramid), the new borders since the birth (the Soviet Union into 15 states, the GDR into Germany, South Sudan
  from Sudan, found by laying the map of the birth year over today's) and well-known people who were over 60 at
  the time or were born the same year. What is opened from there leads back with a button at the top.
- **School epochs:** the slider names the epochs used in school (Frühe Hochkulturen, Antike, Mittelalter, Frühe
  Neuzeit, Moderne) with the years where they meet; clicking one opens it. The search also finds 16 periods
  (Steinzeit, Völkerwanderung, Reformation, Industrialisierung, Zeit des Nationalsozialismus …) and words from
  class ("Ritter", "Germanen", "Kolonialismus"). An epoch's panel explains it in a few sentences, shows the
  period of the selected year, its periods, key events and people picked by hand, and what existed elsewhere at
  the time (the Maya during the Middle Ages).
- **Distances in time:** the panel of a reference point or civilization shows comparisons as small bars. "Was
  näher liegt": Cleopatra lived closer to the World Wide Web than to the Great Pyramid. "Gleich weit zurück":
  for Caesar, Alexander the Great lay as far back as George Washington does for us. "Wie lange": Rome lasted
  1,228 years, Ancient Egypt 3,070, as long as from Charlemagne until today. The names are links, and a line
  says how many generations ago it was.
- **Watch the changes:** borders crossfade while you scrub; while playing they switch year by year. With
  "reduce motion" switched on in the system, borders switch, the camera jumps and play moves in steps to round
  years (250 years apart early on, 10 in modern times).
- **Zoom:** mouse wheel, dragging or the buttons at the bottom right; the lowest button frames the states of
  the year again.
- **Map style:** the button "Kartenstil" next to the language (on phones in the menu) switches between Clear (light and
  flat, the default), Atlas (paper, watercolor tones and serif labels like an old atlas) and Night (dark sea,
  muted states, light labels). The map redraws at once and the choice is remembered; swatches, the life story
  and the streams take the colors of the chosen style. Night also darkens the controls: cards, slider, panel
  and streams.
- **Share:** year and selection are kept in the address (`?year=117&civ=maya`,
  `?year=-2577&ref=giza-pyramid`, a state as `?year=800&state=Frankish%20Kingdom`, a place as
  `?year=1500&place=35.23,31.78`, a lifetime as `?year=1990&born=1990`, an epoch as `?year=1200&epoch=mittelalter`).
  Links with the earlier German names (`jahr`, `zivi`, `reich`, `bezug`, `ort`, `geboren`, `epoche`) still work. A
  new selection is a step in the browser history, so Back returns to the previous one; moving the year is not.
- **Tablets and small laptops:** below 1,260 px the panel starts under the search bar instead of beside it, so
  its head and close button stay free; below 1,000 px the two switches show only their icons and the search
  gets the room.
- **Phone:** up to 760 px width the year sits in a small card at the top left, search and a menu (cards on or
  off, language, sources) are two buttons at the top right, and the slider shrinks to a bar with the epoch
  below it. A selection opens as a sheet from the bottom: first only its name and dates, a tap or a swipe up
  opens the full panel from about two fifths of the height, and the map moves the selection above it. Zoom with
  two fingers. In portrait the world is framed up to 1.4 times closer than the width would allow, towards the
  middle of the states. In landscape up to 500 px height the same controls apply, but the panel stands as a
  column on the right over the full height, and the slider and buttons move to its left.

## Structure

```
scripts/build-data.mjs      Cliopatria → mapshaper → public/data/polities.json, lakes → public/data/lakes.json
scripts/pack-polities.mjs   packs the TopoJSON from mapshaper for the browser (read by src/lib/packed.ts)
public/data/                built data (sample data included)
src/data/civilizations.json curated civilizations: phases, peak, region, texts, matching to Cliopatria
src/data/references.json    reference points: buildings, people, inventions, events
src/data/chapters.json      key moments for playing as a documentary, each tied to a reference point or civilization
src/data/epochs.json        school epochs and periods: texts, dates, keywords, key events and people
src/data/wikidata.json      generated: Wikidata ID, fame (Wikipedia languages), German title
scripts/wikidata.mjs        fetches src/data/wikidata.json
scripts/import-refs.mjs     imports well-known events, people, buildings, inventions from Wikidata
scripts/polity-names.mjs    German names for the Cliopatria states → public/data/polity-names-de.json
scripts/import-places.mjs   well-known places from Wikidata → public/data/places.json
scripts/budget.mjs          measures load time, frozen time, frame time and memory against the 1.0 bar
scripts/intro-maps.mjs      the world maps behind the start screen and on its moments → public/intro/*.webp
public/data/references-wikidata.json  generated by npm run refs
src/theme.ts                map styles Clear, Atlas, Night: colors, fonts, size classes; the chosen style (UI tokens at the top of styles.css)
src/lib/lang.ts             interface language: detection, switch, tx('Deutsch', 'English') for short texts
src/lib/year.ts             year logic (no year 0), formatting in both languages, parsing input
src/lib/eras.ts             time slider in era sections, activity curve
src/lib/epochs.ts           school epochs: on the slider, in the search, key events and people
src/lib/tones.ts            colors that stay the same per state and differ between neighbors
src/lib/names.ts            short display names for modern states
src/lib/topo.ts             small TopoJSON decoder (land, lakes)
src/lib/packed.ts           reads the packed map; unpacks a state's shape only when it is drawn or queried
src/lib/data.ts             loading, matching to civilizations, colors
src/lib/history.ts          civilizations and reference points: types, lookups by year, search
src/lib/relations.ts        relations between two states: alliance, dependency, personal union, read from the name
src/lib/find.ts             one search for everything (adds years and Cliopatria states), where a result jumps
src/lib/sametime.ts         what counts as "at the same time" around a year, mixing kinds
src/lib/distances.ts        distances in time: comparisons that make a point in time tangible
src/lib/lifestory.ts        life story: area over time, largest extent, contemporaries, neighbours, axis years
src/lib/lifetime.ts         your own lifetime: events, people and the new borders since a birth year
src/lib/place.ts            who ruled here: all states that covered a place over time, in order
src/lib/placenames.ts       the name of a point on the map: the well-known place it lies in or near
src/lib/streams.ts          layout of the streams: lanes per region, band width from area
src/lib/documentary.ts      stops for playing: key moments of world history or the phases of one civilization
src/lib/wiki.ts             short extracts from Wikipedia (interface language first, the other as fallback)
src/lib/media.ts            pictures from the article: lead image, gallery, sizes, creator and licence from Commons
src/lib/remember.ts         requests to Wikimedia: kept once answered, forgotten when they fail, with a timeout
src/lib/facts.ts            fact file from Wikidata per kind, values that lead to entries of the atlas
src/lib/url.ts              year and selection in the address
src/map/                    canvas map (d3-geo, Natural Earth, framing, camera, labels, dots, cards)
src/search/SearchBox.tsx    search field with results
src/streams/Streams.tsx     streams view above the time slider
src/tour/                   playing as a documentary: the loop with stops (useTour) and the caption
src/intro/                  the start screen: title, then the year; its moments and when it appears
src/ui/KindIcon.tsx         one icon per kind (building, person, invention, event, civilization, state, year, epoch)
src/ui/LangSwitch.tsx       button that switches the language
src/ui/StyleSwitch.tsx      map style picker with a small preview per style
src/ui/useMapStyle.ts       hook: redraw when the map style changes
src/ui/PhoneTools.tsx       phone: search and menu buttons at the top right
src/ui/LoadStatus.tsx       what stands before the map: loading, or a message with "try again"
src/ui/ErrorBoundary.tsx    an error while drawing shows a message instead of a blank page
src/timeline/TimeSlider.tsx time slider with the school epochs
src/panel/Distances.tsx     distances in time as labelled bars
src/panel/InfoPanel.tsx     details panel on the right, on phones a sheet from the bottom
src/panel/LifeStory.tsx     life story chart in the panel: area, contemporaries as bars
src/panel/LifeView.tsx      a lifetime in the panel: strip, events, comparisons, new borders, people
src/panel/EpochView.tsx     an epoch in the panel: text, periods, key events and people, elsewhere at the time
src/panel/PlaceView.tsx     a place in the panel: its rulers as a strip and as bars
src/panel/Detail.tsx        panel parts: tabs, action buttons, label and value rows, the box for the year
src/panel/WikiMore.tsx      cover image, Wikipedia text, fact file, image grid and the large image view
```

## Civilizations and reference points

Comparisons are built on about 50 curated civilizations, not on the 1,594 states in Cliopatria. "Civilization"
means what people generally understand by it: China is one civilization with its dynasties as phases, like
Egypt with its kingdoms; Byzantium is its own.

`src/data/civilizations.json`, one entry per civilization:

- `phases`: what defined each phase and how far along the civilization was. Dates are ranges; `approx` marks
  uncertain ones. Rather correct than tied to a single year.
- `peak`: the peak as a span. `region` orders the streams and lists. `at` is the point on the map, also used
  for cultures without known borders (Caral, the Celts, Great Zimbabwe …). A phase may move it (`at`).
- `states`: Cliopatria names that belong to it, optionally limited to a time window
  (`{ "name": "Republic of China", "to": 1949 }`). `match`/`exclude` hold regular expressions for cases with
  many small entries (the Maya city states). Only entries that overlap in time count.
- `map: "civ"`: all its states share one color and the civilization's name on the map. Without it, each state
  keeps its own name and color and only the panel shows where it belongs.

`src/data/references.json` holds reference points: buildings, people, inventions and events, each with a time
span (lifetime, construction, duration), place and one sentence. What counts is how well known they are, not
their kind.

Fame is the number of Wikipedia language editions with an article. `npm run wikidata` fetches it into
`src/data/wikidata.json`, together with the Wikidata ID and the German article title; run it after adding
entries. `npm run data` lists which Cliopatria names each civilization matched and which listed names are
missing.

Next to the curated ones come about 2,900 reference points from Wikidata, so the search finds more than the
145 own ones: `npm run refs` writes `public/data/references-wikidata.json` (`scripts/import-refs.mjs`), the app
loads it with the map data. They have no own text: the panel shows the Wikidata short description (German and
English, fetched for the kept entries in a small extra query; when there is no English one, the English
interface shows none) and the Wikipedia extract. Where they belong comes from the map: the panel names the
civilization or state that covered their place at their time ("Then in: United States"). Chosen by the number of
Wikipedia languages:

- events (wars, battles, sieges, treaties, revolutions, uprisings, disasters, epidemics, massacres, attacks,
  expeditions …) from 40 languages, with a date and a place;
- natural events (earthquakes, volcanic eruptions, tsunamis, floods, tropical cyclones, famines) from 30
  languages, and spaceflights from 40 at their launch pad, plus five milestones by hand (Challenger,
  Columbia, the first Shuttle flight, Shenzhou 5, Voskhod 2); coordinates on the Moon or Mars do not count;
- people from 100 languages, born before 1961; living people are marked and show "geb. 1955" / "born 1955",
  people who died after 2024, where the map ends, keep their year of death;
- buildings from 40 languages with a construction date and coordinates, without stadiums, airports and today's
  cities (ancient cities such as Troy or Carthage stay);
- inventions from 40 languages with a date of invention, without celestial bodies, chemical elements,
  countries, islands, species, particles and theories (Wikidata uses one property for inventions and
  discoveries). A hand list in the script drops what remains of discoveries: finds such as the Venus de Milo,
  laws and effects of physics, mathematics, diseases, natural substances.

Curated entries win: a Wikidata item that is already one of the own reference points is left out. Raw answers
are cached in `data/raw/wikidata-refs/` (not in git), so filters can be changed without asking again;
`npm run refs -- --refresh` asks again. The queries go to QLever (University of Freiburg), because the Wikidata
Query Service stops them after 60 seconds; QLever allows 600 seconds of query time per hour and the script
waits when it is used up. The small English lookup over the kept IDs goes to the Wikidata Query Service.

A point on the map is named after the well-known place it lies in: `npm run places`
(`scripts/import-places.mjs`) writes `public/data/places.json` with 3,221 inhabited places, 135 without
inhabitants (ruined cities such as Troy and Babylon, hills such as the Acropolis, dissolved ones such as East
Berlin) and 287 excavation sites that are no settlement (Colosseum, Stonehenge), from Wikidata: settlements
from 60 Wikipedia languages, sites from 40; historical states that Wikidata also lists as city-states are left
out. A place reaches 1 km plus 1 km per 150 × √population (Rome 12 km, Potsdam 4 km); one without inhabitants
2.5 km. Inside several, the best-known inhabited one wins (Athens on the Acropolis, New York City on Times
Square, Berlin on Alexanderplatz; Potsdam stays Potsdam), then one without inhabitants, then a site within 3 km;
otherwise the point is "near" the place whose edge is closest, up to 15 km. The populations come from small
queries to the Wikidata Query Service. The app loads the list right after the map. Raw answers are cached in
`data/raw/wikidata-places/`.

"At the same time" counts people from the age of 20, and every further entry of the same kind counts 20 % less,
so people, events, buildings, inventions and civilizations mix instead of the many famous people filling every
card.

## Tests and build

```bash
npm test         # year logic, era scale, border changes, colors, names, TopoJSON decoder,
                 # civilization and reference data, search, the test questions from ROADMAP.md
npm run build    # type check and production build into dist/
npm run lint     # ESLint, including the React hook rules
npm run format   # Prettier over code and docs
npm run check    # everything above in one go: types, lint, format, unit tests, build
npm run e2e      # browser smoke tests (Playwright in the installed Chrome) against vite preview of dist/
npm run shots -- --url=http://localhost:5173   # screenshots of the key views at laptop, tablet and phone
                 # size in German and English into shots/; --only=civ,ref --size=laptop --lang=de narrow it
npm run budget   # after npm run build: serves dist/ gzipped, throttles to 20 Mbit and a 2× slower processor,
                 # and measures transfer and time to the first map, the longest frozen moment after it,
                 # frame times while zooming, panning and hovering, and JS memory against the 1.0 bar;
                 # --cpu=1 --mbit=50 --runs=3 change the setup, --strict fails when a limit is broken
npm run intro-maps -- --url=http://localhost:5173   # renders the six start-screen maps again; needed when
                 # the map colours change
```

GitHub Actions runs `npm run check` and the browser tests on every push (`.github/workflows/check.yml`).

Cloudflare Pages: build command `npm run build`, output directory `dist`.

## Open points

See [ROADMAP.md](ROADMAP.md), together with the next steps and the vision.
The way to a first public version, with the bar it has to meet: [PLAN.md](PLAN.md).
How school licences for learning apps work and what could fit Erascope: [SCHOOLS.md](SCHOOLS.md).

## Sources and licenses

- Borders: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History
  Databank, CC BY 4.0 – the attribution is shown in the time slider.
- Coastlines: Natural Earth (public domain) via the `world-atlas` package. Lakes: Natural Earth (public domain).
- Fonts: Inter for text and Lexend for the year, names and titles (both SIL Open Font License) via Fontsource,
  self-hosted.
- Texts in the panel: Wikipedia, CC BY-SA, fetched live.
- Pictures in the panel: Wikimedia Commons, each under its own licence (named under the image, with a link to the
  file page), loaded live from the Wikimedia servers like the texts.
- Fact file: [Wikidata](https://www.wikidata.org), CC0, fetched live.
- Fame and German article titles: [Wikidata](https://www.wikidata.org), CC0.
- Imported reference points (names, dates, places, short descriptions): Wikidata, CC0, queried through
  [QLever](https://qlever.dev).
- Texts of civilizations, phases, reference points and chapters: written for Erascope in German and English
  (AI draft, to be checked by hand).
