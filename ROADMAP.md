# Roadmap

Where Erascope is headed and in what order. Vision and phases come from two interviews on 21 December 2026: the
first set the direction, the second (after phase 1 was built) moved relating things in time to the front.

## Vision

### Who it is for and why

- **Audience:** curious people without prior knowledge who like to browse. When in doubt, every decision
  follows them: instantly understandable, no jargon, it has to be fun. Since 22 December 2026: students in
  grades 5–10 and curious adults equally, German and English equal (see [PLAN.md](PLAN.md)).
- **Core question:** *What existed at the same time?* Erascope can answer this better than Wikipedia or a web
  search: who existed alongside Rome, what was happening in the Americas when the Middle Ages began in Europe?
- **Value:** history becomes visible as simultaneity on one map instead of separate articles. The aha moments
  ("Cleopatra lived closer to the Moon landing than to the building of the pyramids") are what people share.
- **Relating is the heart of it.** Many people roughly know what happened with the Egyptians, the Romans or the
  Maya, but not how it lines up: what happened elsewhere while the pyramids were built, what the Maya were doing
  when Rome was at its peak. Documentaries cover one empire at a time because everything at once would be too
  much. Erascope does exactly that lining up, and keeps it readable by showing well-known reference points
  instead of everything.
- **Nobody knows the years.** Nobody knows when the pyramids were built, so the way in is a search for the
  thing, not a year. The answer is a list of familiar things that happened at the same time, not a date.

### How it feels

- **Like a coffee-table book:** browse aimlessly, get caught on beautiful spots. Aesthetics matter a lot.
- **The map is the stage:** full screen, everything else floats on top as an overlay.
- **Start in the present:** on first visit you see today's world and travel back from there.
- **Desktop first.** Good on phones, but reduced: map, slider and empire info work cleanly by touch, the finer
  details are desktop only.

### Guardrails

- **Language:** English first. Build the interface and texts to be translatable from the start, no hard-coded
  strings. More languages (German) can follow.
- **Money:** Erascope should earn money at some point; the model is open. Until then, block nothing: only use
  data and texts that may be used commercially, and keep ownership of the content (see [Licenses](#licenses)).
- **Style:** "Clear" is the default look (see [Design](#design)). The old-atlas style is dropped as default.
  Bundle colors and fonts so that more map styles, the atlas look among them, can be added later to switch
  between, possibly as a paid extra.
- **Not a research tool:** no claim to scholarly precision or sources per border line. Borders may be
  simplified. (Accounts, game elements or longer texts are not ruled out, but they are not a goal.)

## Target picture: features

- **Full-screen map** with year display, time slider and info panel as overlays.
- **Level of detail by zoom:** in the world view large empires stand out, smaller ones appear as you zoom in,
  like place names on an online map.
- **Time slider in era sections** that get more room where more happens.
- **One search field for everything:** civilizations, empires, buildings, people, events and years. A result
  jumps to its time and shows what else was happening then.
- **"At the same time" as small cards on the map:** at their places, one card per well-known thing of that time.
- **Civilizations with phases:** for example Egypt with Old, Middle and New Kingdom, the Maya with Preclassic,
  Classic and Postclassic. The peak is a span, not a year. Each phase says in one line what defined it.
- **Reference points:** buildings, people, inventions and events, chosen by how well known they are, not by kind.
  Cultures without known borders (Caral, Stonehenge, the cities of the Indus) appear as points.
- **Streams view:** civilizations as bands flowing side by side through time, like the "Histomap" poster of
  1931, opened large below the map.
- **Distances in time:** comparisons such as "Cleopatra lived closer to the Moon landing than to the building of
  the pyramids" make a point in time tangible.
- **Play as a documentary:** slower, with stops at key moments and a short caption; chapters; following one
  empire.
- **Click an empire:** first comes its life story: area over time with rise, peak and decline, next to it the
  contemporaries as bars. Below that a short, curated text.
- **Texts:** an AI writes drafts in a consistent tone, every text is checked by hand before it is published.

## Design

Decided on 21 December 2026 after comparing three looks (Clear, Night, Focus) on the design canvas.

### Look: Clear

- Light and flat: a quiet pale sea, neutral land, states in soft pastel colors, sans-serif labels.
- Controls float as white cards over the full-screen map: year and search at the top, details panel on the
  right, time slider with era sections and an activity curve at the bottom.
- **Blue is reserved for water** and never used for a state; otherwise pale states read as sea.

### Big and small

In 1250 the Mongol Empire alone covers 54 % of all land under a state; 30 of 124 states are under 10,000 km²
and invisible at world zoom.

- **Balance the visual weight:** large states get a pale fill and a clear colored outline, small states a
  stronger color.
- **Never smaller than a dot:** a state below about 6 px becomes a dot of fixed size that can be hovered and
  clicked.
- Events and people follow the same rules later: size by impact on a square-root scale, clamped between 8 and
  28 px; kind by shape and color, never by size; overlapping symbols become a count.

### Less empty water

Showing the whole globe, 78 % of the picture is sea or empty corners and 6 % shows a state (1250).

- **Crop the poles and center on about 11° E**, so the Pacific moves to the edges and the map's seam runs
  through the Bering Strait instead of cutting Alaska or Siberia.
- **Frame the active world:** fit the view to where states exist in the chosen year, minus the space the
  overlays cover. In 1250 this brings states to 30 % of the picture. The camera moves on big jumps or on
  request, never while scrubbing.
- Overlays sit over the sea. Land without a state is shown as plain neutral land, never as a void: people
  lived there.

### Motion

- **Crossfade borders** while scrubbing instead of hard jumps. While playing, borders switch year by year:
  crossfades every frame pile up (see [Play as a documentary](#play-as-a-documentary)).
- **Camera glide** to a picked state or search result, with the panel sliding in.
- ~~Pulses where a border really changed~~: removed in phase 2. While playing, rings appeared everywhere
  without showing why.
- Only change moves, nothing decorative. UI 150–250 ms, camera 600–900 ms. With Reduce Motion, borders switch
  and the camera jumps.

### Play

Feedback after phase 1: during play everything just crossfades into everything else; without pauses you cannot
see what is happening. Play becomes a documentary instead:

- **Documentary mode:** slower, stops at key moments with a short caption ("1206: Genghis Khan unites the
  Mongols"), then moves on.
- **Chapters:** jump from key moment to key moment, about 30 moments of world history, each with a stop and text.
- **Follow an empire:** its rise and fall, the camera follows, the rest steps back.
- Not wanted: highlighting every border change while playing (gained areas lighting up, lost ones hatched).
  That is too much at once.

## Phases

First the display of empires, then relating things in time, then the details. After phase 2 you show Erascope
to a few people and watch how they browse. It goes public only once phase 4 is done.

### Phase 1: Display (done for desktop)

Status on 21 December 2026: built for desktop as designed (Clear look, full-screen map, era slider, framing,
motion). The phone view moved to phase 4.

Left over from phase 1:

- The civilization timeline (one bar per curated civilization) is gone with the new slider. Civilizations are
  reachable through the panel for now; phase 2 brings them back as the streams view.
- Play crossfades year by year without pauses; phase 2 turns it into a documentary (see [Play](#play)).
- Pulses can get dense: between 1240 and 1252 about 50 rings appear. In phase 2 they read as noise while
  playing and were removed.

#### Full-screen map, controls as overlays

Done. The world map fills the whole screen. Year, time slider, zoom buttons and the details panel float on top
as white cards.

- Always visible: year with the number of states, time slider, zoom buttons. The details panel only appears
  with a selection; on the first visit a hint points to the slider and disappears after the first interaction.
- The map continues under the overlays. Framing and camera glides account for the covered edges, including the
  panel, so a state never ends up under a card. Labels avoid the cards as well.

#### Time slider in era sections

Today the slider runs linearly from 3400 BC to 2024. Counted in `public/data/polities.json` (start and end
years of all 13,246 entries, i.e. every point where the map changes):

| Period          | Slider width today | Share of changes | Changes per year | Proposed width |
| --------------- | -----------------: | ---------------: | ---------------: | -------------: |
| 3400 – 1000 BC  |               44 % |            0.8 % |             0.09 |           10 % |
| 1000 BC – 0     |               18 % |            7.0 % |              1.9 |           15 % |
| 0 – 500         |                9 % |            5.7 % |              3.0 |           10 % |
| 500 – 1000      |                9 % |           15.6 % |              8.3 |           12 % |
| 1000 – 1500     |                9 % |           25.8 % |             13.7 |           15 % |
| 1500 – 1800     |              5.5 % |           21.4 % |             18.9 |           14 % |
| 1800 – 1900     |              1.8 % |           12.2 % |             32.4 |           10 % |
| 1900 – 2024     |              2.3 % |           11.4 % |             24.3 |           14 % |

Decided: fixed sections with their own width, derived from data density but softened so that early history
does not vanish. Linear within each section. Rejected alternatives: logarithmic towards the present (stretches
the 20th century to a quarter of the width), pure data density (Egypt and Sumer on 1 % of the width), a linear
slider with a magnifier (more to operate).

Done, with the widths from the table (`src/lib/eras.ts`):

- Above the sections an activity curve shows how many borders change per piece of slider width.
- Play moves evenly along the slider instead of evenly in years (the whole history takes about a minute).
- Arrow keys step one year, with Shift ten, Page Up/Down a hundred, in every section.
- Sections are named by years ("1000–1500", "1900–heute") instead of European epoch names.
- The scale is a list of sections, so more can be added on the left later (see [Deep time](#later-deep-time)).

#### Level of detail by zoom

Done in a first version: a state gets a label once it covers enough of the screen, the largest states of the
year in capitals. States below about 6 px become dots; zooming in turns them into areas with labels.

#### Clear look and map rules

Done:

- Clear look; map colors and fonts as style tokens in `src/theme.ts`, interface colors in `styles.css`.
- Visual weight balancing by area (from 1 million km² pale with a colored outline, below 150,000 km² a
  stronger tone) and dots for tiny states.
- Each state keeps its color across all years; neighbors at the same time get different tones.
- Short display names for modern states ("China" instead of "People's Republic of China").
- Framing: poles cropped, seam in the Bering Strait, fit to the active world on start, on "Gehe zu Jahr" and on
  request, never while scrubbing.
- Motion: crossfading borders (220 ms), camera glide (600–900 ms), pulses for real border changes (removed in
  phase 2); with Reduce Motion everything switches without movement.

#### Other

- Done: start view in the present instead of the year 117. Confirmed in the second interview: the start stays
  in the present.

### Phase 2: Relating in time (next)

The heart of Erascope (see [Vision](#vision)). Everything else moves back for it.

Status on 22 December 2026, all 4 steps done: the data, the search field and the cards, the streams, play as a
documentary; distances in time are built too. What is left for phase 2: closing the gap in events (see below),
checking the texts, and the points below.

- 47 civilizations in `src/data/civilizations.json` with phases, peak span, region and a point on the map;
  39 are tied to Cliopatria states, 8 have no known borders and appear as points.
- 145 reference points in `src/data/references.json`: 37 buildings, 64 people, 16 inventions, 28 events.
- Fame from Wikidata (`npm run wikidata`), search logic in `src/lib/history.ts`.
- The 16 test questions run as automated tests against this data (`src/lib/history.test.ts`).
- The panel shows a civilization's phase in the selected year and all its phases; a state shows which
  civilization and phase it belongs to.
- All texts are AI drafts and still need checking by hand.
- One search field for civilizations, phases, reference points, Cliopatria states and years (`src/lib/find.ts`).
  A result sets the year, selects it and moves the map.
- Cards "at the same time" on the map: up to 12 of the best-known reference points and civilization phases,
  placed at their spots without covering each other or the controls (`src/map/cards.ts`); a button switches
  them off. Reference points have their own view in the panel.
- The time window for "at the same time" is ±1 % of the slider width (`src/lib/sametime.ts`): about ±240 years
  around the pyramids, ±21 around 1500, ±9 around 1950. The slider already gives dense eras more room, so
  the window follows the same idea.
- Streams view behind the button "Ströme" (`src/lib/streams.ts`, `src/streams/Streams.tsx`): it opens inside
  the time slider card and shares its time axis, so the year line runs straight down to the slider. One lane per
  region, west to east; within a lane the civilizations are stacked, the oldest on top. A band's width is the
  square root of its area in Cliopatria (collective entities such as "(British Empire)" count instead of their
  members, not on top of them), plus a base width so civilizations without borders stay visible. The peak is
  darker, phases are thin white lines. Hover shows the phase, a click selects the civilization in that year.

- Play as a documentary (`src/lib/documentary.ts`, `src/tour/`): 33 chapters in `src/data/chapters.json`, each
  tied to a reference point or civilization and set in its time, at least one per slider section. Play runs year
  by year, every year shown: the slider moves at an even pace, so the years run faster in sparse sections (60 a
  second early on, about 13 around 1600, 5 to 6 in modern times); without stops it takes a little over three
  minutes. Two tries before that: flowing play with crossfades changed the year every frame, so the crossfades
  piled up (labels twice, washed-out colours, rings everywhere) and you only saw something after pausing. Steps
  to round years every 1.4 seconds with a half-second crossfade were sharp but did not flow; every year should
  simply run through, even when nothing changes. Now borders switch without crossfading while playing, so each
  frame is sharp, and the pulses are gone. It eases in after a stop and slows down before the next one. At each
  chapter it stops for 6 to 12 seconds depending on the text length: the camera flies to the place (or fits the
  civilization's borders), a caption at the bottom left tells what happened, the cards "at the same time"
  appear. A stop works like a pause with a countdown: the play button shows ▶ and a ring that fills up; pressing
  it goes on from that year at once, and while the mouse or keyboard focus rests on the caption the ring stands
  still. There is only this one button for going on; a separate "Weiter" button in the caption doubled the play
  button and was dropped. The arrows in the caption jump to the previous or next chapter. Between stops the
  camera returns to the whole world and only the five best-known cards are candidates. The chapters are dots on
  the slider. Dragging the slider ends a stop and play eases in again from there. With Reduce Motion, play keeps
  the steps to round years.
- Follow a civilization: with a civilization selected, play only runs through its time and stops at each phase.
  The panel stays open. While it plays or holds, every other state fades to 30 % (labels to half), so the
  civilization stands out. The caption then shows only year, phase and title; the phase text is already in the
  panel next to it.
- The chapter texts are AI drafts like the others.

Seen while building step 3: each lane is as high as its busiest moment, and Europe's busiest moment is modern
times with many states side by side. So Rome is a thin band next to modern Russia, and early eras look sparse
overall. Possible later: lanes that change height over time, or a width that compares a civilization with its
own time instead of all of history.

Seen while building step 2: in the present the cards mostly show modern countries ("USA · Weltmacht"), because
fame counts their "History of …" articles; and the list "at the same time" puts Europe first. Both come from
the fame measure (see [Open points: data](#open-points-data)).

#### Feedback after phase 2: too little to do

Said on 22 December 2026: right now Erascope offers little. You watch and read the documentary once, scroll and
look at the time slider for a bit, search for a few things, and the search does not find everything because only
145 reference points are entered.

- Done on 22 December 2026: the gap in events is closed with 2,911 well-known events, people, buildings and
  inventions from Wikidata (798 events, 1,148 people, 749 buildings, 216 inventions), chosen by the number of
  Wikipedia languages, with the Wikidata short
  description and the Wikipedia extract on click instead of own texts. Script `scripts/import-refs.mjs`
  (`npm run refs`), queried through QLever because the Wikidata Query Service stops such queries after 60
  seconds.
- Seen while importing: Wikidata's property for inventions also holds discoveries, so of about 2,000 items
  with 40 languages most were asteroids, moons, galaxies, chemical elements, islands and countries ("Brasilien,
  1500"); they are filtered by class now, about 200 real inventions remain. Buildings brought stadiums,
  airports and modern cities, which are filtered too; ancient cities stay. Dates before Christ are right
  (Marathon −490, Actium −31): Wikidata counts a year 0, Erascope does not.
- Seen after importing: the many famous people filled the cards "at the same time" (in 1950 Donald Trump,
  four years old, came first). People now count from the age of 20, and each further entry of the same kind
  counts 20 % less, so the kinds mix.
- ~~Open: earthquakes, volcanic eruptions, floods and spaceflights (the Lisbon earthquake, the Moon landing) are
  missing. Adding them as further classes, and going down to 30 languages, made the event query so expensive
  that QLever's budget of 600 seconds per hour ran out; they need their own, smaller query. That would also
  bring the total closer to the planned 4,000.~~ Done on 22 December 2026: a query of its own for earthquakes,
  volcanic eruptions, tsunamis, floods, tropical cyclones, famines and spaceflights, from 30 languages, adds
  111 events (71 natural events, 40 spaceflights): the Minoan eruption, Vesuvius 79, Shaanxi 1556, Lisbon
  1755, Krakatoa 1883, the Bengal famine, Tangshan 1976, Vostok 1, the Apollo flights. The Moon landing itself
  is one of the own reference points. 2,930 entries in total.
- Seen while importing the natural events: spaceflights have their launch pad as start point (P1427), not as
  launch site (P448); with it Vostok 1 stands at Baikonur and Apollo 8 at Cape Canaveral instead of in the
  middle of their country. Coordinates on the Moon or Mars (Chang'e 6, Mars Polar Lander) are dropped,
  otherwise they landed somewhere on Earth. With a place, about 50 Space Shuttle flights passed the 30
  languages and filled 1981 to 2011, so spaceflights need 40; below that only five milestones stay by hand
  (Challenger, Columbia, the first Shuttle flight, Shenzhou 5, Voskhod 2). Events keep their own coordinates:
  the Lisbon earthquake therefore lies off the coast where its epicentre was, and its panel names no state.
  Taking the named place first would fix Lisbon but moved others to the wrong place (Shaanxi 1556 to a county
  of the same name in Henan, the North Sea flood into the middle of the sea).
- ~~Open: a few odd inventions remain (red blood cell, natural selection, the semicolon).~~ Done on 22 December
  2026 after reading all 216: 92 were discoveries, not inventions (finds such as the Venus de Milo dated by
  their discovery, laws and effects of physics, mathematics, diseases, substances, pulsars, a letter, a gnome);
  a hand list of their IDs drops them, because Wikidata's classes are too uneven for a filter (59 had none).
  124 remain, among them sports, dishes, algorithms and notations; the semicolon (1494) and the equals sign
  (1557) are real inventions and stay. In total 2,819 entries now.
- Done on 22 December 2026: the imported entries have no `civ`. Their panel now names the civilization or state
  that covered their place at their time, found on the map ("Then in: United States · World power"; a state
  without a civilization links to its own panel). Port cities that fall just into the sea because Cliopatria's
  coasts are coarse are matched through a small circle around them. Of 2,911 entries 1,914 get a civilization,
  895 a state and 102 nothing, mostly classical Greek cities and early Mecca, where Cliopatria draws no state.
- Keep in mind: Erascope needs more things you can do with it and more reasons to come back. Not designed yet;
  collect ideas once the events are in.

#### Ideas: things to do with Erascope

Collected on 22 December 2026, now that the events are in. Nothing of this is built or decided; the list is
for choosing. Each idea says what it builds on and roughly how much work it is.

Reasons to come back:

1. **Daily puzzle.** One puzzle a day, the same for everyone, with a short result to share (like Wordle).
   Kinds that fit the data: "Which came first?" (two reference points, Cleopatra or the pyramids, building on
   the distances in time), "What year is this map?" (borders without the year, guess within a span, the
   slider shows how close), "Who ruled here?" (a place, pick the state of a given year). Small to medium; the
   data is there, the puzzles can be generated. The strongest reason to come back daily.
2. **On this day.** "1 November 1755: the Lisbon earthquake." Needs the exact date, which the import
   drops (it keeps only the year); Wikidata has it for most events and many births. Small once the dates are
   kept.
3. ~~**Your own lifetime.** Enter a birth year (yours, your grandparents'): the map at that year, what happened
   in your lifetime, and comparisons ("Born in 1990: the Moon landing lay about as far back for you as the end
   of the Second World War did for the Moon landing"). Builds on the distances in time. Small.~~ Built on
   22 December 2026 (`src/lib/lifetime.ts`, `src/panel/LifeView.tsx`):
   - The way in is the search: "geboren 1990", "born 1990", "*1990" or "Jahrgang 1990" give the lifetime as the
     first hit, a bare year since 1900 as the second after the jump to the year; "geboren 1990" is also one of
     the examples under the empty search field. In the address as `geboren=`. Years from 1900 to 2024.
   - The panel: the age in the selected year with the events of that year as links; a strip from the birth to
     2024 with every second decade of the life shaded and the events as dots (dragging sets the year); 14
     events as a list, taken in turns from each decade by fame, because newer events have more Wikipedia
     editions and would otherwise leave the first years of a life empty. On the map the best-known event of the
     year is pinned. Imported inventions do not count, as with the anchors ("Baseball" 1900).
   - Comparisons, as bars: something as far before the birth as the birth lies before today (1990: the Korean
     War; within 6 % instead of 3 %, otherwise nothing fits for short lives), and how many lives of this length
     reach back to well-known anchors, one each in three bands (1990: 15 lives to Leonardo, 56 to Jesus, 128 to
     the Great Pyramid). The example from above was dropped: two distances in one sentence read badly.
   - New borders since: the map of the birth year and that of 2024 as grids of half a degree (a scanline fill
     of the polygons, 30 to 50 ms a year), laid over each other. Each state of the birth year with what lies on
     its area today: broken up (the Soviet Union), merged (the GDR into Germany), lost a part that became a
     state (Sudan and South Sudan) or only a new name or order (Burma, Zaire). Up to 12 upheavals, the largest,
     in order of years; names and orders follow on a button. Only a different entry with the same display name
     (Bulgaria, Nepal) does not count, nor a border that moved between states that both existed before.
   - People: well-known people over 60 at the birth who were still alive, and those born the same year.
   - What is opened from the lifetime (an event, a person, a state on the map) shows a button back to it at the
     top of the panel until the panel closes.
   - Seen while building: Cliopatria draws Czechoslovakia from 1969 to 1991 as part of the Soviet Union, so its
     split is dated by the first year of the Czech Republic, not by its own end in 1968. Wikidata gives the Gaza
     war of 2023 the start "2020s" next to 7 October 2023 and Yemen as one of its places; the import took the
     coarse date, now fixed by hand in `scripts/import-refs.mjs`.

Things to do in one visit:

4. ~~**Who ruled here?** Long-press or right-click any place: a strip of all states that covered it over time
   (Jerusalem: Egypt, Assyria, Babylon, Persia, Alexander, the Seleucids, Rome, …), each a link. `polityAt`
   from the imported entries already finds the state at a place and year; sampling it over the years is
   enough. Small to medium, and it uses the map as the way in.~~ Built on 22 December 2026, chosen as the
   first idea (`src/lib/place.ts`, `src/panel/PlaceView.tsx`):
   - Right-click on the map, long-press on a phone (0.55 s, a finger that moves pans instead), or "Wer
     herrschte hier?" in the panel of every reference point. The place goes into the address (`ort=`).
   - Not sampled year by year but read from the snapshots: every snapshot that contains the place, cut at
     each start and end, the smallest state per stretch, the same state in a row merged. Gaps of ten years
     or more stay as their own line. A point-in-polygon test on the plane with a box per part instead of
     `geoContains` on the sphere: Istanbul went from 1.1 s to 0.15 s, most places take under 20 ms.
   - Seen while building: Cliopatria has a 7 by 7 km piece of "Nazi Germany" in the middle of Istanbul from
     1936 to 1944 (Turkey has a hole there); parts under 100 km² of states over 10,000 km² no longer count.
     West Berlin is drawn as part of France from 1945 to 1990 and, simplified, reaches into Mitte, so a click
     on Alexanderplatz names France for those years; that is the data, not fixed.
   - The panel: a strip of the rulers in their colours with the year line (click or drag sets the year), the
     rulers as bars below on the same axis, the state of the selected year as a link, and on the map a card
     at the place with that state and how long it held the place.
5. **Compare any two things.** Two civilizations, states or people side by side on one time axis, with the
   distances between them (already listed as open under distances in time). Medium.
6. **Journeys.** Follow a person across the map: Alexander's campaign, Marco Polo, Zheng He, Ibn Battuta. The
   map moves with the years and draws the route. Needs routes by hand (Wikidata has no routes), so only a few
   at first. Medium per journey, large as a feature.
7. **Your own tours.** Put stops together into a documentary of your own and share it as a link. Teachers
   could build a lesson this way. The documentary already plays stops; a tour would be a list of selections
   and years in the address. Medium.
8. **Share a view as a picture.** The map at a year with the selection and a caption, as an image for chat
   or social media, with the link to open it. Small to medium; also brings new people.

For classrooms (ties in with education licences, see open questions and [SCHOOLS.md](SCHOOLS.md)):

9. **Tasks for students.** Short questions with the answer on the map ("Which empire was larger in 117,
   Rome or Han China?"), checked automatically. Builds on the life story and the search. Medium.

Order suggested from the work and the gain: 4 (Who ruled here) and 3 (Your own lifetime) are small and
build on what exists; 1 (Daily puzzle) gives the reason to come back and can reuse 4; 2 needs a change to
the import first. 4 and 3 are built.

#### For students: easier to use

Decided on 22 December 2026: before a quiz or tasks, make Erascope easier to use for students who learn on
their own, in grades 5 to 10 (Sek I), on school laptops and iPads. Nothing is stored for now, no progress and no
accounts. A walk through the app as such a student found: curriculum terms are not found or find the wrong
thing ("Mittelalter" opened the end of Rome, "Steinzeit" a phase of China, nothing for "Germanen", "Hanse",
"Kolonialismus", "Wiedervereinigung"; "Hitler" found the Beer Hall Putsch first), the slider speaks in numbers
while school speaks in epochs, its labels overlap on an iPad, the top buttons ("Clear", "Ströme") say little,
and the panels are long and dense.

Built so far:

- Search puts whole words before word beginnings: a name that starts with the query as a whole word scores 90,
  a whole word anywhere 85, a mere beginning 80. "Hitler" now finds Adolf Hitler first, "Rom" no longer finds
  Romain Rolland.
- School epochs (`src/data/epochs.json`, `src/lib/epochs.ts`, `src/panel/EpochView.tsx`): five main epochs
  (Frühe Hochkulturen, Antike, Mittelalter, Frühe Neuzeit, Moderne) and 16 periods within them or before them
  (Steinzeit, Bronzezeit, Eisenzeit, Völkerwanderung, Früh-, Hoch- and Spätmittelalter, Renaissance, Zeitalter
  der Entdeckungen, Reformation, Absolutismus, Aufklärung, Industrialisierung, Imperialismus, Zeit des
  Nationalsozialismus, Zeitgeschichte). Each has a short text for this age group, the usual dates, where the
  division applies, a year the map shows and keywords from class ("Ritter", "Burg", "Neandertaler",
  "Germanen", "Kolonialismus"). In the search an epoch gets 12 points on top, so "Antike" finds the epoch
  before Ancient Greece. Its panel shows the text, the period of the selected year with its own text, the
  periods as steps, key events and people, the civilizations elsewhere at the time (for a European epoch only
  those outside Europe: the Maya during the Middle Ages), the epochs before and after, and a note that the
  division comes from European history. Events and people are picked by hand per epoch (`keys`, ids of own and
  imported entries); popularity alone put Hitchcock into the Nazi era and cities like Syracuse into antiquity.
  Where too few are picked, the best known from the time fill up, spread over its length and, for a European
  epoch, from within 2,600 km. Clicking an event sets its year and opens it, with a button back to the epoch.
  In the address as `?jahr=1200&epoche=mittelalter`.
- The time slider names the five main epochs instead of number sections, each as wide as its time on the
  slider, with the boundary years below (800 v., 500, 1500, 1800); a narrow one uses a short form
  ("Hochkulturen", "Fr. Neuzeit"). Clicking an epoch there opens its panel and keeps the clicked year. On the
  phone the name below the bar is a button. The number sections stay as the scale.
- Clearer controls: "Ströme" is now "Zeitleiste" (the word from school), the map style button says
  "Kartenstil" instead of the name of the current style, and "Zur selben Zeit" shows a small switch, so it
  reads as on and off. On iPads and laptops below 1,260 px the panel used to lie under the search bar, its
  close button hidden; now it starts below the bar, and below 1,000 px the switches shrink to their icons. The
  search placeholder names an epoch ("Rom, Mittelalter, 1492"), and "Mittelalter" is among the examples.
- Seven new reference points for topics from class that were missing: the Hanseatic League, the Atlantic slave
  trade, Luther's 95 theses, the founding of the German Empire, Hitler becoming chancellor, the founding of the
  two German states and reunification. The Battle of the Teutoburg Forest is also found as "Germanen" and
  "Arminius".
- Simpler panels: a civilization shows its key facts under the text, then the year, the phases and only then
  the chart, the contemporaries and the distances. The chart and the contemporaries each get one line on how
  to read them ("Die Zahl sagt, wie viele Jahre beide zur gleichen Zeit bestanden"), "1.228 J." became
  "1.228 Jahre". Wikipedia extracts are folded to their first whole sentences with "Weiterlesen"; for states
  and imported points, which have no own text, the extract moved up under the title. Long chips ("Damals in:
  Deutschland · Geteiltes Deutschland") wrap as one text instead of splitting into two columns.
- On the phone the search opens focused, but its examples only appeared after tapping the field again; now they
  show right away.
- More to read and see when a state, person or event is clicked (asked for on 22 December 2026): the lead image
  of the Wikipedia article under the title, a fact file from Wikidata ("Steckbrief": born in, offices,
  participants, capital, preceded and succeeded by …), "Weiterlesen" with the whole introduction instead of one
  paragraph, and up to eight more images from the article, large on a click with caption, creator and licence.
  Links in the fact file lead through the atlas: from the Frankish Kingdom to East Francia, with the year moved
  into its time. A new selection now starts at the top of the panel. Open: whether teachers want the images
  without a network to Wikimedia (some school networks filter), and whether the fact file should name its
  source per line.
- Tidier panel (asked for on 22 December 2026, "zu unübersichtlich"; of three layouts the tabs were chosen):
  like a place in a maps app, a cover image, title, one row of actions and four tabs, "Überblick",
  "Steckbrief", "Zeit" and "Bilder". The overview keeps the text, the box for the selected year and key facts
  as rows. Everything about time (phases, chart, distances, contemporaries) moved to "Zeit", the images from a
  strip to a grid of their own. Open: whether students find "Zeit" without a hint, and whether a tab should be
  remembered when going from one entry to the next.

#### Unit: civilizations

Decided in the second interview. Comparisons are built on about 40 to 60 curated civilizations (Ancient Egypt,
Rome, the Maya, China …), not on the 1,594 states from Cliopatria. "Civilization" means what people generally
understand by it, not a strict scholarly definition. A civilization groups many Cliopatria entries (today 11
civilizations do this via `match` patterns) and adds what Cliopatria lacks:

- Phases with dates and one line each on what defined them, including how far along the civilization was
  ("first cities, writing appears").
- The peak as a span.
- Regions order the streams and the lists (Europe, Near East, Africa, South Asia, East Asia, the Americas,
  Oceania). States stay on the map as the detail you see when zooming in.
- Edge cases, decided: China is one civilization with the dynasties as phases, like Egypt with its kingdoms.
  Byzantium is a civilization of its own, not the late phase of Rome, because people know it as its own thing.

#### Reference points

- Buildings, people, inventions and events in one list, ranked by how well known they are, not by kind. A
  possible measure: the number of Wikipedia language editions with an article (Wikidata sitelinks, CC0).
- Start with a few hundred, each with place, time and one sentence.
- Dates as ranges where they are uncertain ("about 2600–2560 BC"). Rather correct than tied to a single year.
- Cultures without known borders (Caral, Stonehenge, the cities of the Indus) appear as points.

#### Search and "at the same time"

- One search field: a result (say, the pyramids of Giza) sets the year, moves the map there and shows what else
  was happening.
- What else was happening appears as small cards on the map, at their places: the best-known reference points
  and civilization phases of that time.

#### Streams view

- Civilizations as bands flowing side by side through time, like the "Histomap" poster (1931). The width shows
  size, the selected year is a line across all bands.
- Opened at the bottom, above the time slider; the map stays the main thing and gets smaller while it is open.

#### Distances in time

- Comparisons that make a point in time tangible: "Cleopatra lived closer to the Moon landing than to the
  building of the pyramids", "For Caesar the pyramids were older than Caesar is for us".
- Built (`src/lib/distances.ts`, section "Abstände in der Zeit" in the panel). Three kinds, shown as labelled
  bars instead of sentences, because German needs articles that names in the data do not carry ("näher an der
  Mondlandung"):
  - "Was näher liegt": the oldest anchor of the same civilization at least 1,000 years earlier, and the newest
    very well-known anchor from 1900 on that is closer. Cleopatra: Great Pyramid 2,500 years back, World Wide
    Web 2,000 years ahead.
  - "Gleich weit zurück": something at least 100 years older from the same civilization or region, and something
    just as far back from today (within 3 %). Caesar: Alexander the Great, as far back as George Washington is
    for us.
  - "Wie lange" for civilizations (and long events): the duration next to a well-known civilization of the same
    time that has ended, preferably from the same region (Rome next to Egypt, the Maya next to the Aztecs), and
    next to "from X until today".
- Anchors are the own reference points (persons at the middle of their lives) and, from the Wikidata import,
  very well-known events, buildings and inventions of at most 30 years. Entries without a civilization belong to
  the nearest civilization of their time within 1,500 km, so Ötzi is not compared with Genghis Khan. Where no
  fitting anchor exists, nothing is shown (Genghis Khan and the Buddha have none yet with the 145 own entries).
- Open: whether comparisons should also appear in the documentary captions; a tool to compare any two things
  chosen by the user.

#### Play as a documentary

- Documentary mode, chapters and following an empire (see [Play](#play)).
- Following an empire dims the rest of the map, and its caption no longer repeats the panel.
- Decided: the chapters stay a fixed, curated list. Generating them from the best-known reference points would
  pick stops by fame, not by what changes the picture, and their texts would be unchecked.

#### Test questions

Erascope should answer these well. They are the benchmark for phase 2:

1. What happened in the world while the great pyramids of Giza were being built?
2. What were the Maya doing when the Roman Empire was at its largest, and how far along were they?
3. Did Rome already exist when the Buddha lived? Who ruled China at the time?
4. What happened in the Americas when the Middle Ages began in Europe?
5. Who lived at the same time as Julius Caesar, in China, India and the Americas?
6. Which empires existed when Genghis Khan lived, and which of them did he conquer?
7. How old was the Inca Empire when the Spanish arrived?
8. What happened in Africa while the great cathedrals were built in Europe?
9. Did Cleopatra live closer to the Moon landing or to the building of the pyramids?
10. What was going on in Japan when Columbus sailed to the Americas?
11. Did the Byzantine Empire still exist when the Aztecs founded Tenochtitlan?
12. What happened in China while Alexander the Great was conquering?
13. Who lived at the same time as Shakespeare?
14. How long did the Roman Empire last compared with Ancient Egypt?
15. What did Europe look like when Angkor Wat was built?
16. Were there still mammoths when the pyramids were built?

### Phase 3: Empire in detail

Built on 22 December 2026 (`src/lib/lifestory.ts`, `src/panel/LifeStory.tsx`):

- An empire's life story in the panel of every civilization and state: area over its whole time span from
  Cliopatria, a 2 px line in the civilization's colour over a light wash, the largest extent marked with a dot
  and labelled ("Am größten 117: 5,3 Mio. km²"), the selected year as a blue line. The area is read at 160
  even steps plus every start and end in the data, so jumps sit exactly where the borders change. Collective
  entities count like in the streams (the larger of the sum or the collective).
- Hover shows area, year and phase; clicking or dragging in the chart sets the year, so the chart doubles as a
  time slider for that empire. A table "Als Tabelle" lists the largest area per phase.
- Contemporaries as bars below, on the same time axis: the six best-known that share most of the time (shared
  share of the span times Wikipedia languages), shown in order of their start so they form a staircase;
  "Alle zeigen" lists the rest. The old list "Gleichzeitig mit" at the bottom of the panel is gone.
- Civilizations without known borders (Caral, the Indus cities) say so and still show the bars.
- Seen while building: ranked only by shared years, Rome's first six were Japan, China, Maya, Pueblo, India and
  the Polynesians, all with full bars, which says nothing. Ranked by how alike the two time spans are, Kush,
  Pueblo and the Polynesians came first. Fame times shared share gives China, Egypt, Greece, Maya, India,
  Japan; Persia is seventh.
- The curated peak ("Höhepunkt") of a civilization is a light band behind the area, labelled "Peak" at its
  foot; it need not match the largest area (Rome's starts with Augustus, the largest area comes in 117).
- ~~Open: for short-lived states all contemporaries have full bars, which is true but plain.~~ Done on 22
  December 2026: when the first six civilizations all span a state's whole time, which is the case for 1,152 of
  the 1,644 states, the bars show its neighbours at the time instead ("Nachbarn zur selben Zeit"). Both borders
  are laid on a grid of half a degree; a state counts as a neighbour when its border reaches a cell next to the
  other's while both exist, and the number of such cells, roughly the length of the common border, times the
  shared share of time ranks them. South Africa gets the British Empire, British Africa, Portugal's Estado Novo,
  Botswana, Mozambique and Namibia, which come and go as a real staircase; the Weimar Republic gets Poland,
  France, Czechoslovakia, Austria, Denmark and the Netherlands. A few snapshots per state are enough, so it takes
  well under 60 ms even for the United States.

### Phase 4: English, own texts, phone

- Make the interface translatable, English as default. Built on 22 December 2026:
  - `src/lib/lang.ts` picks the language: `?lang=` in the address, then the last choice, then the browser's
    languages, English otherwise. The button next to the name switches and reloads, so nothing on the page is
    half in one language. Short interface texts sit next to each other in the code (`tx('Suche', 'Search')`);
    data texts are `{ de, en }`.
  - Years, numbers and areas follow the language: "44 BC", "117 AD", "5.3 million km²", "1,228 yrs".
  - English for every curated text: 47 civilizations (summary, capital, short name), their 190 phases, 145
    reference points (text and place) and the 33 chapters. AI drafts in the tone of the German ones.
  - Imported Wikidata entries get the English short description and English place names through a small extra
    query over the kept IDs (cached per ID in `data/raw/wikidata-refs/en.json`). Without an English
    description the English interface shows none instead of the German one. All but one of 2,930 have one
    (Wikidata's English text for the Sputnik programme is an administrative note and is dropped); 1,328 place
    names differ in English. The query goes to the Wikidata Query Service in batches of 150 (about 20 s
    each): on QLever it kept waiting for the hourly budget after the large queries. English names of things
    start with a capital ("Penicillin", not Wikidata's "penicillin").
  - Wikipedia extracts come in the interface language first, the other one as fallback, with a note when the
    language differs.
  - The search also knows the English names of phases, and several words in any order ("battle hastings").
  - Tests run in German (`src/test-setup.ts`), so the existing test questions keep their wording.
  - Open: the search terms (`aka`) are mostly German; the English names cover the main cases. The English
    texts are drafts and want the same check by hand as the German ones.
- Curated short texts for the most important civilizations and reference points: AI draft, checked by hand.
- Replace the live fetching of Wikipedia texts (license, see below).
- Phone view: info panel as a bottom sheet, compact slider (see the phone mockups on the design canvas). Built
  on 22 December 2026, up to 760 px width:
  - Year in a small card, search and a menu behind two buttons at the top right. Search opens across the full
    width with "Cancel"; the menu holds the cards switch, the language and the sources (on the desktop they
    stand next to the slider, which on the phone has no room for them).
  - Slider as a bar of eras with a round handle; below it the first year, the current era and "today". No
    curve, no chapter dots and no year field; the chapters are still reachable through the caption.
  - The panel is a sheet: collapsed it shows kind, name and dates above the slider; a tap, the chevron or a
    swipe up opens it from 42 % of the height, the slider then hides under it. The map moves the selection
    into the free part above, for reference points to their place. A new selection starts collapsed; picks from
    inside the open sheet keep it open.
  - No zoom buttons (two fingers).
  - In portrait the world is framed up to 1.4 times closer than its width allows, centred on the states'
    area, so the map is not a thin strip in the middle.
  - Landscape, built on 22 December 2026: up to 500 px height in landscape the phone controls apply as well
    (year card, search and menu behind buttons, slim slider), because the desktop layout left the map a strip
    of 150 px at 390 px height. A bottom sheet would have no room there, so the panel is a column on the right
    over the full height (at most 360 px or 46 % of the width) and scrolls; slider, buttons, hint and chapter
    card sit to its left.
  - Streams on the phone, built on 22 December 2026: from the menu as a layer over the whole view. The width
    of a phone would squeeze 5,400 years into 360 px, so time lies on a strip of 1,500 px to swipe through,
    opened at the selected year, with the eras written below it (the slider with its years is hidden under the
    layer) and the region names kept at the left edge. A tap on a band selects the civilization and closes the
    layer; swiping does not move the year.
- Then: first public version. The way there is in [PLAN.md](PLAN.md) (since 22 December 2026).

### After that

- More reference points and kinds: wars and battles, earthquakes and volcanic eruptions, more people.
- ~~Map styles to switch between.~~ Built on 22 December 2026: Clear, Atlas and Night in `src/theme.ts`, each
  with sea, land, label ink and halo, label font, two palettes of eight tones and its own balance of fills
  (Night turns it around: large states recede dark, small ones glow). Switching redraws without reloading and
  is remembered. A test makes sure no style colors a state blue. Clear and Atlas keep light white cards; Night
  turns the controls dark as well (cards, search, slider, panel, life story, streams), all through CSS
  variables under `[data-style='night']`, so one place holds the dark colors. Open: an atlas with hatched sea or
  relief.
  Tried on 22 December 2026: water lines along the coast for Atlas (three fine lines in the sea at 2.5, 6 and
  10.5 px, the coast stroked wide and then a little narrower in sea colour). It looks like an old atlas, but a
  frame took about 1,200 ms instead of 35 ms once the canvas had to finish drawing, because wide strokes along
  the detailed coast are expensive; dropped. A way that would work: a distance field from the land mask at
  screen resolution (cost by pixels, not by coast points), drawn only when the map stands still and moved
  along as an image while it pans.
- Settle the business model.
- Deep time (see next section).

## Later: deep time

Going further back than written history, in two steps.

### Early humans and how they spread

Where modern humans first appeared and how they spread across the world. This fits the core question well:
Homo sapiens, Neanderthals and Denisovans lived at the same time.

- Origin in Africa about 300,000 years ago, spreading out of Africa, arrival in Australia and later in the
  Americas. Many dates are disputed; the display needs to be able to show ranges and uncertainty.
- Ice-age coastlines: around 20,000 years ago the sea level was up to about 120 m lower. Land bridges such as
  Beringia or Doggerland belong on the map because people crossed them.
- Bridging the gap to 3400 BC, where Cliopatria starts: first farming, first settlements and cities.

### Continental drift

Even further back: how the continents moved, from Pangaea to today, possibly with the history of life as well.

- Today's coastlines no longer fit. The map needs reconstructed paleogeography per period, for example from
  GPlates (EarthByte) or the PALEOMAP project; licenses still need checking.
- Transitions between periods: let the continents move smoothly instead of jumping.

### What this means for the rest

- **Time scale:** from millions of years to single years no longer works with linear sections. The deep-time
  sections need their own scaling, or a switch between "Earth history", "humanity" and "history".
- **Year format:** "years ago" and "million years ago" instead of BC/AD. `src/lib/year.ts` currently only knows
  BC/AD.
- **Base map:** exchangeable per period instead of a fixed Natural Earth coastline.

## Licenses

Important because Erascope should earn money at some point:

- **Cliopatria** (CC BY 4.0): commercial use allowed with attribution.
- **Natural Earth:** public domain.
- **Wikidata** (CC0): free to use, a good source for people and events. The imported reference points come
  from here (via QLever).
- **Wikipedia texts** (CC BY-SA): share-alike, anyone who adapts them has to release their version under the
  same license. Better to use own texts for core content.
- **Wikimedia images:** license varies per image, check each one.
- **Paleogeography (GPlates, PALEOMAP):** still to be checked.

## Open points: data

- ~~Cliopatria stores BC years as negative numbers. Whether `-1` means 1 BC there still has to be checked.~~
  Checked on 22 December 2026: historical numbering. The Roman Empire begins at -31 (Actium, 31 BC) and a new
  snapshot at -27 (Augustus, 27 BC). Snapshots that run into the turn of the era end at 0 and the next starts
  at 1 (five such cases, e.g. Roman Empire -14 to 0, then 1 to 5); no state begins or ends at 0. Erascope reads
  -1 as 1 BC, so a snapshot ending at 0 simply lasts through 1 BC.
- ~~Empire names come from Cliopatria in English. In the English interface that fits; in the German one the
  curated civilizations have German names and the two mix on the map ("Ägypten" next to "Sumerian City-States").~~
  Done on 22 December 2026: 942 of the 1,644 state names get a German form (`npm run names`), from Wikidata
  where the ID's English label matches the Cliopatria name, and 65 by hand for large states whose ID points
  elsewhere. The rest keep the English name: 228 because the ID does not fit (mostly small states), others
  because Wikidata has no German label or the name is the same in both languages. Collective entities in
  parentheses take the name of their core.
- Fame counts Wikipedia language editions. General concepts get high numbers through their concept article
  ("Wheel" 167, "Chess" 203), and countries more than their history ("France" 339, "Ancient Rome" 150). For
  civilizations that reach the present, the "History of …" article is used instead. Good enough for ranking
  cards; page views could refine it later.
- ~~Entries of type `RELATION` are only drawn with a dashed outline for now; their meaning is still unclear.~~
  Done on 22 December 2026: the 50 relations (377 snapshots) name two states and how they relate: 12
  alliances, 20 nominal and 6 real dependencies, 12 personal unions. Their area is that of both states
  together. `src/lib/relations.ts` reads them from the name; a state's panel lists its relations, and a
  relation has a panel of its own. Two sides have no state of that name on the map ("Delhi Sultanate",
  "Polish-Lithuania Kingdom"); their link stays inactive.
- Wikipedia extracts are fetched live on click.
- Cliopatria stores borders as snapshots, often per decade. A new snapshot does not always mean a real border
  change: 41 % of all follow-up snapshots change the area by 1 % or less. The pulses used to appear only when the
  area changed by more than 1 % or a state appeared or disappeared (`src/lib/changes.ts`, removed with the
  pulses in phase 2, still in the git history). A border that moves while the area stays the same was missed;
  comparing geometry would catch it.
- Modern states carry formal names ("People's Republic of China", "Commonwealth of Australia"). Short display
  names are in `src/lib/names.ts`. Names that stood for different territories keep their full name, for example
  "Republic of China" (mainland until 1949, then Taiwan).
- Names in parentheses are collective entities: a state together with its possessions, such as
  "(British Empire)" or "(Russian Federation)" next to "Russian Federation". Their members are entries of their
  own. When the largest part of such an entity lies in one of its own states, the label goes to that state, so
  Great Britain reads "United Kingdom" in 2024 and not "Commonwealth of Nations".
- Land without a state in 2024, because Cliopatria has nothing there: Western Sahara (no entry after 1975) and
  the dried-up bed of the Aral Sea (Cliopatria leaves out the old, larger lake, Natural Earth only has today's
  remnant). The same applies on a small scale around Lake Balkhash.
- Cliopatria draws coasts more coarsely than Natural Earth. When zoomed in far, thin grey strips of land show
  between a state and the sea. Letting the state colour spill over in a narrow band along the coast was tried
  and dropped: the outline then lies inside the coloured area, and a frame took about 27 ms in a test. A real
  fix would extend the borders to the Natural Earth coast at build time.

## Open questions

- Business model: freemium, donations, education licenses or something else. How schools license learning
  apps and what of that could fit Erascope: [SCHOOLS.md](SCHOOLS.md).
- How fame is measured: Wikidata sitelinks, page views, a hand-picked list, or a mix.
- Which civilizations make the first list, and where the remaining borderlines run (for example when Rome
  ends and Byzantium begins, or whether Mesopotamia is one civilization or Sumer, Babylon and Assyria).
- How many civilizations get curated texts.
- How deep time connects to the rest: one continuous slider or separate modes.
