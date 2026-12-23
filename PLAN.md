# Erascope 1.0: from prototype to product

The path to a first public version that holds up next to good products. This plan replaces "Phase 4 → first
public version" in [ROADMAP.md](ROADMAP.md). The roadmap keeps the history, the reasons behind past decisions
and the ideas for after 1.0.

Written on 22 December 2026, after the owner said Erascope should become a polished product people really use,
"not AI slop". The plan rests on three things done that day: a walk through the app as a first-time visitor
(1440×900, 1366×768 and 390×844, German and English), an engineering audit of the code with measured numbers,
and eight decisions by the owner.

## Decisions

Made on 22 December 2026:

| Question                      | Decision                                            | What follows                                                                                                                                                                                    |
| ----------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who is 1.0 for?               | Students in grades 5–10 and curious adults, equally | One product, no "school mode". Texts are written so that a 12-year-old understands them and an adult likes reading them (see [Writing](#writing)). German and English are equal.                |
| How far to clean up features? | Sharpen the core, give the rest a fixed place       | The core gets perfect first. Extras stay, in one layout and a quieter place. What is still weak after polishing is cut (see [Features](#features)).                                             |
| How to publish?               | A website                                           | Own domain, static hosting. No app stores, no installable app, no offline mode.                                                                                                                 |
| Who checks texts and data?    | Claude with sources, the owner by samples           | Every curated text is checked against sources, changes and doubts go into a review list, the owner reads a sample and everything marked unsure (see [M5](#m5-content-checked-and-self-served)). |
| What should it look like?     | "Clear" with a handwriting of its own               | Light and calm stays. New: a logo, a display font, chosen colours, one icon set, strict spacing. Two or three variants to choose from (see [M2](#m2-design-system-and-identity)).               |
| Wikipedia, Wikidata, Commons? | Fetched at build time and served by Erascope        | No request from a visitor's browser goes to Wikimedia. Faster, works behind school filters, and no visitor data goes to Wikimedia.                                                              |
| Testing with real people?     | No, only the owner                                  | Fixed checklists, screenshot reviews at three sizes, and reviews by a separate agent that sees only the app (see [Testing without testers](#testing-without-testers)).                          |
| Which devices matter most?    | Laptop first                                        | Laptop (1280–1920 px) is the reference. iPad and phone must work well, but with fewer details.                                                                                                  |

Assumed, to be confirmed later: the name stays "Erascope"; 1.0 is free, without accounts, ads or tracking;
the business model is decided after 1.0.

## Where Erascope stands

Honest, so the plan aims at the right things. Erascope already does something no other site does: real
borders over 5,400 years on one map, with search, a documentary and a lot of linked knowledge. But it was
built feature by feature in two days, and it shows.

### What a first visitor sees

- **The first screen looks random.** In the present the cards show Bill Gates, Donald Trump, "Wladimir
  Wladimirowitsch…" (cut off, the full Russian name instead of "Wladimir Putin"), Pope Francis, the Crimean
  Bridge, the Statue of Unity and "USA · Weltmacht". Nothing says "history", and two of them are political
  provocations as a first impression.
- **Living people look dead.** Bill Gates "1955 – 2024", Roman Polański "1933 – 2024": the import stores the
  last map year as the end of every living person.
- **"Today" is 2024.** The slider says "heute" at 2024 and the hint says "you start in the present"; it is
  the end of 2026. The lifetime panel counts to 2026 ("36 Jahre bis heute" for 1990), the map stops at 2024.
- **The core question fails at its own example.** At 2560 BC the Great Pyramid has no card: it stands where
  the card for Egypt's Old Kingdom stands, and the cards may not cover each other, so it loses.
- **Search ranks oddly.** "Rom" gives the Roman Empire first, then Clement of Rome, the March on Rome,
  Romain Rolland, Roman Polański, Romano Prodi, the Rome Statute.
- **Dots without meaning.** Dozens of small coloured dots (reference points by kind) cover the map without a
  legend; at world zoom they read as noise.
- **Cards cover labels.** "ROME" under the Plutarch card, "ARGENTINIEN" under a dot.
- **The phone map is a strip.** In portrait the world fills a band of about 200 px in the middle, the
  upper and lower thirds stay empty.
- **The hint stays.** "Du startest in der Gegenwart" remains after searching and after jumping to 117 AD.
- **A place has no name.** A click in Jerusalem opens "Ort in Israel" with coordinates.

### Product

- **Twelve features of equal weight.** Map, slider, search, panel, cards, timeline (streams), documentary,
  epochs, "born in", "who ruled here", distances, contemporaries and neighbours, relations, three map styles.
  They are reached in four different ways (top bar, search syntax, right-click, buttons in panels) and each
  has a panel layout of its own (civilizations and states got tabs, epochs, places and lifetimes did not).
- **Explanations patch the interface.** Many sections start with a sentence on how to read them ("Die Zahl
  sagt, wie viele Jahre beide zur gleichen Zeit bestanden"). A few are fine; their number shows the views
  do not explain themselves.
- **No front door.** No "about", no sources page, no imprint, no way to give feedback, no share function.

### Design

- **Generic.** White cards, pastel fills, Inter, Tailwind blue (#2563eb), rounded corners everywhere: the
  default look of generated apps. No logo; the name is small spaced capitals.
- **No system.** The stylesheet has 25 variables, all colours. In use: 16 font sizes (with 10.5, 11.5, 12.5
  and 13.5 px), 16 radii, 49 paddings, 23 margins, 15 shadows, 11 z-index values, 48 colour literals outside
  variables, everything in px. 33 inline SVG icons, the close icon six times.
- **Dense panels and the timeline.** The streams view has overlapping labels and many pale bands; it looks
  like a data dump before it looks like an overview.

### Content and data

- **All curated texts are unchecked AI drafts:** 47 civilizations, 190 phases, 145 reference points, 33
  chapters, 21 epochs, in two languages.
- **Data gaps:** 702 of 1,644 state names without a German form; 60 imported entries without a German
  description; the English interface falls back to German text silently.
- **Known data artefacts:** West Berlin drawn as France, coasts coarser than the land map, empty land where
  Cliopatria has nothing (most of the Americas and Africa before 1500).

### Engineering (measured)

- **Start:** 4.3 MB gzip (1.7 MB brotli) before the first map, all fetched at once; then about 1.1 s of
  frozen page to parse and build (TopoJSON expanded 19-fold to 3.77 million points; a winding fix over all
  13,246 features costs 550 ms and flips none); about 240 MB memory. A phone is several times slower.
- **Drawing:** every pan, zoom and hover redraws all states at full detail, about 35 ms a frame (under 30 fps).
- **Navigation:** the address is only ever replaced, so the browser's Back button leaves Erascope instead of
  going back to the previous selection. Address parameters are German in the English interface too.
- **Failures:** no timeout or retry; a failed data load in production silently shows 11 sample empires with a
  German developer banner; one failed Wikimedia request is cached as "Wikidata has no details on this" until
  reload; no error boundary, so one exception blanks the page.
- **Accessibility:** states can't be reached by keyboard; Escape stops working after clicking a button;
  every year step is announced to screen readers; the night style's primary button fails contrast (3.7:1).
- **Structure:** `App.tsx` (648 lines) holds layout, address, camera, tour and cards; layout numbers exist
  twice, in CSS and in JS; the year chart is copied three times; no lint, no CI, no tests for the interface.
- **Launch:** no imprint, no privacy policy, no licence page, no social preview, no icons beyond an SVG
  favicon, no cache headers, no error reporting.

## The bar for 1.0

1.0 ships when all of these hold. They are the answer to "not AI slop": every item is something a careful
human team would not let through.

1. **Correct or marked.** Every date, name and number on screen is right or visibly approximate ("ca.").
   Living people show "geb. 1955" / "born 1955". Nothing contradicts the map.
2. **Nothing random.** The first screen, the examples, the cards and the chapters are chosen on purpose. No
   politically loaded or trivial entry in a first impression.
3. **One way for one thing.** One panel layout, one button style, one list style, one chip, one icon set,
   one way to open the extras.
4. **The interface explains itself.** At most one help line per view, and only where a label can't do it.
5. **Short, concrete, checked texts** in one voice (see [Writing](#writing)), each with a source.
6. **Nothing cut, nothing covered.** No truncated names without the full name on hover; cards never cover
   state labels or each other; controls never cover the selection.
7. **Every state designed.** Loading, empty, no image, no Wikipedia article, offline, error: each has a
   designed look and a way out.
8. **Fast.** First map within 2.5 s on a school laptop with 20 Mbit; no frozen page over 200 ms after it
   appears; panning and zooming at 50 fps or more on a laptop; memory under 120 MB.
9. **Keyboard and screen reader basics.** Everything reachable by keyboard, Escape always closes, focus
   visible, WCAG 2.2 AA contrast, no chatty announcements.
10. **One language at a time.** No German in the English interface and no English in the German one,
    neutral address parameters, Back and Forward work.
11. **Reviewed at three sizes** (1440×900, 1024×768, 390×844) in both languages before every commit that
    changes the interface.

## Features

What each feature is in 1.0. "Core" must be excellent; "extra" must be consistent and correct; "cut if"
names the test it has to pass after polishing.

| Feature                     | Role  | Place in 1.0                                              | Cut if                                                             |
| --------------------------- | ----- | --------------------------------------------------------- | ------------------------------------------------------------------ |
| Map with borders            | core  | the stage                                                 | –                                                                  |
| Time slider with epochs     | core  | bottom                                                    | –                                                                  |
| Search                      | core  | top centre                                                | –                                                                  |
| Details panel (tabs)        | core  | right; one layout for every kind of selection             | –                                                                  |
| Cards "at the same time"    | core  | on the map, curated rules                                 | –                                                                  |
| Documentary and chapters    | core  | play button; chapters also in "Entdecken"                 | –                                                                  |
| Epochs                      | core  | slider, search, "Entdecken"                               | –                                                                  |
| Timeline (streams)          | extra | "Entdecken"; opens over the slider as today               | labels still collide, or it can't be read within 10 seconds        |
| "Geboren 1990" (lifetime)   | extra | "Entdecken" and search                                    | the panel still needs its explanation sentence                     |
| "Wer herrschte hier?"       | extra | right-click / long-press, button in panels, "Entdecken"   | places still have no names                                         |
| Distances in time           | extra | tab "Zeit", only the strongest comparison                 | comparisons stay forced for most entries                           |
| Contemporaries / neighbours | extra | tab "Zeit"                                                | –                                                                  |
| Fact file, images           | extra | tabs "Steckbrief", "Bilder", from the build-time snapshot | –                                                                  |
| Relations                   | extra | small panel as today                                      | –                                                                  |
| Map styles                  | extra | settings menu: Clear and Night                            | Atlas is cut for 1.0: today it is a palette, not a look of its own |

**"Entdecken" / "Explore"** is one new button in the top bar that opens a menu of ways in: epochs, chapters
of the documentary, the timeline, "born in …" and "who ruled here". It replaces the "Zeitleiste" button and
makes the extras findable without explanations. Language, map style and the cards switch move into one
settings menu. The top bar then has: name and year on the left, search in the middle, "Entdecken" and
settings on the right.

## Milestones

In this order. M0 and M1 come first because they need no design decision and every later step builds on them.
M2 needs the owner's choice of a variant; while it waits, M1 and M6 go on. Sizes: S up to half a day of
work, M a day or two, L more.

### M0: Safety net

So that polishing does not break what works.

- [x] ESLint with typescript-eslint and react-hooks (exhaustive deps), `npm run lint`; fix or justify the six
      effects with incomplete dependencies. (S)
- [x] `npm run check` = types, lint, tests, build; a GitHub Actions workflow runs it on every push. (S)
- [x] An error boundary around the app and the panel with a designed "Something went wrong" and a reload. (S)
- [x] A screenshot script in the repo (`scripts/shots.mjs`, using the installed Chrome) that captures a fixed
      list of views at the three sizes in both languages into `shots/` (ignored by git), so every interface
      change can be compared before and after. (M)
- [x] Smoke tests in the browser for the main paths: load, search "Rom", open, switch tabs, Escape,
      language switch, play and pause, a shared link. (M)

Done when `npm run check` is green locally and in CI, and the screenshot script produces the full set.

### M1: Trust

Everything that is simply wrong or looks careless. No new design needed.

- [x] **Living people:** keep "alive" from Wikidata in the import; show "geb. 1955" / "born 1955"; the
      lifetime and distances count living people to the present. (S)
- [x] **Present:** one constant for the present (the current year) and one for the last map year (2024).
      The slider ends at "2024", not "heute"; ages and "years until today" count to the present; texts that
      say "today" mean the present. (S)
- [x] **Common names:** persons by the name people know ("Wladimir Putin", not the full patronymic); a
      check that flags names over 28 characters for review. (S)
- [x] **Cards, curated:** in the present no politicians in office, no business people; a short list of what
      may stand for "now". An entry the selection or search is about always gets its card; a civilization
      card yields to a famous building at the same spot, not the other way round. Pyramids at 2560 BC. (M)
      Done more broadly: people count from when they were known (first notable office from Wikidata), the
      present shows only the list, and about thirty entries never get a card on their own.
- [x] **Search ranking:** a test set of 60 queries with the expected first hit in both languages (Rom →
      Roman Empire, then Colosseum, Forum, Caesar …), people only on whole-word matches of their name, places
      over word beginnings. (M) Done with 74 queries; people still show on started words, only further down,
      so typing "Napo" finds Napoleon.
- [x] **Places with names:** "Wer herrschte hier?" names the nearest well-known place (Jerusalem, not "Ort in
      Israel"), from the imported places and a small list of cities. (S) Done with 3,643 places from
      Wikidata instead of a hand list; the state of today moves to the line above the title.
- [x] **Navigation:** a new selection pushes a history entry, Back closes or goes to the previous one;
      address parameters in English (`year`, `civ`, `state`, `ref`, `place`, `born`, `epoch`), the German
      ones keep working; a smoke test for Back. (M)
- [x] **Keys:** Escape always closes the topmost thing (lightbox, menu, panel), also after clicking a button. (S)
- [x] **The hint** goes away after the first search, selection or year change, and does not show on a shared
      link. (S)
- [x] **No sample data in production:** a failed load shows a designed error with retry; the developer banner
      only in development. (S)
- [x] **Wikimedia errors** are not cached as "no data"; a retry link instead of "Wikidata has no details". (S)

Done when the walk-through above finds none of its points again.

### M2: Design system and identity

The look stays light and calm, but gets a handwriting of its own and rules that hold everywhere.

- [x] **Tokens** in one place: a type scale of six sizes in rem, spacing on a 4 px grid (4, 8, 12, 16, 24,
      32, 48), three radii, two shadows, colours by role (ink, muted, line, surface, accent, selection,
      kinds of entries), z-index layers by name. The night style overrides tokens only. (M) Done at the top
      of `src/styles.css`; a third shadow for knobs and pins, and 20 px on the spacing scale. Every colour,
      font size, radius, shadow and global layer uses them; the in-between spacing values (6, 10, 14 px)
      follow when the chosen variant is applied.
- [x] **Two or three identity variants** on the design canvas for the owner to choose: logo (word mark and
      a small mark for the favicon), a display font for the year and titles next to Inter for text, an
      accent colour that is not the default blue, an icon set (one source, one stroke width), the map
      palette, the year display, the cards. Shown on the real start screen, a panel and the phone. (M) Done
      on the canvas "Erascope identity": A Chronik (Fraunces, sealing-wax red, warm), B Instrument (Space
      Grotesk, ochre, cool and fine-lined), C Atlas für alle (Lexend, atlas green, round and brighter), each
      as a sheet and as the start screen with a panel over the map rendered in its palette. The phone waits,
      as agreed (laptop first). The owner chose C, Atlas für alle.
- [ ] **Apply the chosen variant** to every component; remove every colour literal and off-scale value;
      icons from one module. (L) Started: the colours of C as tokens (cool greys, atlas green, its map palette
      and kinds, a night version of both), Lexend for the year, the name, titles and card names, the globe as
      mark and favicon, the name as a lower-case word mark, the start screen maps rendered anew. With it the
      marks of generated sites the owner asked to remove: no Tailwind colours left, no spaced capitals above
      headings, no coloured glow, no hover that lifts or zooms, pills only for chips, buttons that say where
      they lead. Open: icons from one module, the in-between spacing values.
- [ ] **One panel layout** for every kind of selection: civilizations, states, reference points, epochs,
      places, lifetimes, relations, all with cover (where there is an image), title block, actions, tabs.
      (M)
- [ ] **Map styling:** reference points as small symbols by kind with a legend in the settings, fewer at
      world zoom (only the curated ones), larger when famous; labels in the display font for large states. (M)

Done when the stylesheet has no off-scale value and no colour literal outside the tokens, and all panels
share one structure.

### M3: The core, excellent

Laptop first; iPad and phone follow in each item.

- [ ] **First visit:** the present with a curated set of cards that says "history" (for example the Moon
      landing, the fall of the Berlin Wall, the internet, the end of the Second World War, each at its
      place), a hint that leads to one first action, a calm loading screen with the logo. (M) The start
      screen is done, chosen by the owner from three mockups: on every load and reload a big title over six
      fading world maps, one click, then the year with six moments, the tour, the lifetime and search; a shared
      link shows the title too and its click opens the shared view, the name brings it back, and it stands while the data loads. Its hint greets in the
      chosen year. Open: the curated cards for the present.
- [ ] **Top bar** as described under [Features](#features): name and year, search, "Entdecken",
      settings. (M)
- [ ] **Search:** results grouped by kind with at most three per group plus "more"; a year as its own result;
      a designed "nothing found" with suggestions; tolerance for small typos ("Napolean"). (M)
- [ ] **Cards and labels:** a layout that never covers a state label (labels get priority by area, cards move
      or yield); a card's line names the most useful fact (a person's role, a building's place). (M)
- [ ] **Time slider:** epoch names never overlap at 1024 px; chapters as small marks that name themselves on
      hover; the year field accepts "44 v. Chr.", "44 BC", "-44". (S)
- [ ] **Panel:** the "Überblick" tab fits on one laptop screen for most entries; every tab has a designed empty
      state; the hero has a fixed height whether or not an image comes. (M)
- [ ] **Documentary:** a chapter list in "Entdecken"; captions that fit three lines; the camera never ends with
      the place under a control. (M)
- [ ] **Phone:** the map fills the free height (closer framing in portrait), cards fewer and larger. (S)

Done when the [self-test](#testing-without-testers) runs through without a note on the core.

### M4: The extras in place

- [ ] "Entdecken" menu with its five ways in, each with an icon and one line. (S)
- [ ] Lifetime, place, epoch panels in the common layout; their explanation sentences go where the layout now
      says it. (M)
- [ ] Timeline (streams): labels that never collide (drop or shorten by priority), a stronger peak, a clear
      legend of regions; then the "cut if" test. (M)
- [ ] Distances: only the strongest comparison per entry, none when it is forced; then the "cut if" test. (S)
- [ ] Atlas style removed for 1.0, Night kept and checked for contrast. (S)

### M5: Content, checked and self-served

- [ ] **Build-time snapshot** (`npm run wiki`): for every civilization, state and reference point the
      Wikipedia summary and introduction in German and English, the Wikidata fact file with labels, and the
      image list with credits, written as small JSON files per entry that the panel loads on demand. (L)
- [ ] **Images without visitor requests to Wikimedia:** lead images of the curated entries (47 civilizations,
      145 reference points, the chapters' entries) in two sizes as files of Erascope; all other images through
      an own caching image proxy on the host (an edge function), so the visitor's browser only talks to
      Erascope. Sizes and the file limits of the host decide the split. (M)
- [ ] **Sources and licences page:** Cliopatria, Natural Earth, Wikidata, Wikipedia (CC BY-SA, with the
      article link and licence per text in the panel), each image's creator and licence as today. (S)
- [ ] **Text check, in batches** (civilizations and phases; epochs; chapters; reference points): each text
      against Wikipedia and one more source; a review file per batch lists old text, new text, source and
      whether a point is uncertain. The owner reads every marked point and a sample of the rest. (L)
- [ ] **German state names:** the 702 missing ones where Wikidata or a rule gives a good form (articles and
      "Königreich …"), the rest stays English on purpose and is listed. (M)
- [ ] **English search terms** for the curated entries, and no silent fallback to German in the English
      interface. (S)

### M6: Fast and sturdy

Can start in parallel with M2.

- [ ] **Data built for the browser:** geometry precomputed in `scripts/build-data.mjs` (winding fixed at
      build time, shared arcs kept, coordinates quantized), split into eras so the first map needs only its
      own era; references loaded after the first map. (L)
- [ ] **Parsing in a Web Worker,** so the page never freezes; a loading screen with progress. (M) The start
      screen is now the loading screen, with a line that fills; the worker is open.
- [x] **Drawing:** the static map (land, states, borders) cached as an image while it stands still; hover
      draws only the outline on top; detail by zoom; nothing outside the view. (L) Done without detail by zoom,
      which the measurements did not need: while a wheel or pinch zooms in, the last image is scaled and drawn
      sharp when the gesture ends; zooming now holds 60 fps where every tenth frame took 33 to 50 ms.
- [ ] **Hashed file names and cache headers** for data; timeouts and retries for every request. (S)
- [x] **Budgets checked by a script:** transfer to the first map, longest blocking task, frame time while
      panning, memory. (M) Done: `npm run budget` serves `dist/` gzipped at 20 Mbit with the processor slowed
      2×. Starting point on the owner's laptop: 4.4 MB and 4.9–5.4 s to the first map, 1.5–2.1 s frozen before
      it, nothing frozen after it, frames 10 ms while panning and hovering but up to 49 ms while zooming, 51 MB
      JS memory. Drawing a frame costs about 1 ms on the main thread; the cost of zooming is the graphics card
      redrawing every border at the new scale.

Done when the numbers in [the bar](#the-bar-for-10) hold.

### M7: Accessible

- [ ] A list of the states and cards of the year that keyboard users can move through and open; map panning
      with the arrow keys when the map has focus. (M)
- [ ] Focus moves into the panel when it opens and back when it closes; the lightbox and menus keep focus
      inside; the year is announced when it stops changing, not at every step. (S)
- [ ] Contrast fixed in both styles; reduced motion covers all animations; touch targets at least 44 px on
      touch devices. (S)
- [ ] Automated accessibility check (axe) on the key views in the smoke tests. (S)

### M8: Launch

- [ ] **Hosting and domain** (the owner chooses; Cloudflare Pages is the simplest for static files plus the
      image proxy; an EU host like Bunny or Hetzner is the alternative). Deploy from `main` once
      `npm run check` passes. (S)
- [ ] **Imprint and privacy policy** in German and English (the owner provides name and address; no tracking
      means a short policy). (S)
- [ ] **About page:** what Erascope is, for whom, how to read the map, where the data comes from, what is
      simplified, how to report a mistake. (S)
- [ ] **Sharing:** a share button with the link; meta tags, a social preview image, icons, `robots.txt`,
      sitemap, 404 page. (M)
- [ ] **Feedback:** a "report a mistake" link in every panel (mail with the entry and year filled in). (S)
- [ ] **Final pass:** the bar above, item by item, with screenshots, then tag 1.0. (M)

### After 1.0

From the roadmap, in this order of gain: share a view as a picture, the daily puzzle, tasks for students,
compare two things, deep time.

## Writing

One voice for students and adults: like a good museum label.

- Short sentences, concrete nouns and verbs, present tense for what happens in a phase.
- One new term per text at most, and explained by the sentence itself.
- Numbers rounded and marked: "rund 50.000 Menschen", "ca. 2560 v. Chr.".
- No filler and no judgement words: not "faszinierend", "bedeutend", "spannend", "prägend", "eine wichtige
  Rolle", "nicht nur … sondern auch", no lists of three for rhythm, no dashes as decoration.
- Say who did what. "Augustus wird erster Kaiser" rather than "Es beginnt die Kaiserzeit".
- Violence and colonialism named plainly, without drama and without euphemism.
- German first written, English written for itself, not translated word by word.

## Testing without testers

Since nobody else tests before 1.0:

- **Self-test by the owner** after M3 and before launch: ten tasks, each noted with "found it / took long /
  didn't find it / something felt off":
  1. Find out what happened elsewhere while the pyramids were built.
  2. Find the Roman Empire at its largest and how large it was.
  3. Who ruled Jerusalem in 1200?
  4. What did the Maya do when Rome was largest?
  5. Watch the documentary for two minutes and jump to the next chapter.
  6. Find the Middle Ages and three people from it.
  7. See what changed on the map since your birth year.
  8. Find a picture of the Battle of Waterloo in large and see who made it.
  9. Switch to English and back.
  10. Send someone a link to the Han dynasty in 100 AD, open it in a new tab.
- **Fresh-eyes reviews** by a separate agent that gets only the running app and the task list, not the plan or
  the code, after M2, M3 and before launch. Its findings go into the next milestone.
- **Fixed screenshot review** of the full set from M0 at every milestone, compared with the one before.

## What the owner does

- ~~Choose an identity variant (M2).~~ C, Atlas für alle.
- Read the marked points and a sample of each text batch (M5).
- Choose hosting and a domain, provide the details for the imprint (M8).
- Run the self-test (after M3 and before launch).
- Review each milestone's commits before they are pushed.
