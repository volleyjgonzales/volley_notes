# Page override: the scheduler site (`src/pages/index.astro`)

Overrides MASTER.md for the single-page site (the Scheduler Engineering Guide). Everything not listed here follows MASTER.md.

| Topic | MASTER.md | This page | Why |
|---|---|---|---|
| Interactive accent | Green `#22C55E` | Sky `#38BDF8` (dark) / `#0369A1` (light); green kept for the reading-progress bar and "term" labels | The figures already use green, sky, amber and violet as meanings (response side, request side, ...). Links in sky stay distinct from figure semantics, and green on near-black is a cliché we avoid |
| Background | `#020617` | `#0B1120` page, `#0F172A` surfaces and figure frames | `#0F172A` is the figures' own background, so figures sit flush in their frames |
| Heading font | JetBrains Mono | IBM Plex Sans 600; JetBrains Mono for section numbers, tabs, labels and code | Long headings with inline code read better in a proportional face |
| Themes | Dark | Dark first, full light theme (`prefers-color-scheme` + manual toggle). Figures follow the theme: `<img>` figures switch to `figures/light/`, inlined animated figures are recoloured by `src/styles/figures-light.css` | Readers print and scan in light mode; one colour map (`figures/theme-map.json`) keeps figure meanings in both themes |
| Motion | Scroll reveal | None on content; 150–250 ms hover/focus transitions only; all disabled under `prefers-reduced-motion` | Long-form reading; content is complete at rest |

Layout: sticky top bar in two rows (brand, search and theme; then the tab strip: twelve tabs under five group labels, scrolling
sideways below about 1240 px, numbers only below 960 px) · left sticky contents that scroll on their own · reading column of
~46rem with figures, tables and code up to ~62rem · right "On this section" rail at ≥1280 px · contents become a drawer below
960 px · "Previous" and "Next" tab cards at the end of each tab.

Components added for the twelve-tab layout, all built from the tokens at the top of `src/styles/site.css`:

| Component | Markup | Look |
|---|---|---|
| Scope box | `<blockquote class="scope">` right after each tab's intro | Quiet surface, accent rule on the left, a "This tab" label, smaller text |
| Deep dive | `<details class="deep-dive"><summary>Deep dive: …</summary>` | Collapsed by default, chevron and a "Show / Hide" hint |
| Status chip | `<span class="status status-landed">` (also `-in-progress`, `-proposed`, `-dropped`) | Pill in mono caps, outlined in the status colour: `--mark`, `--amber`, `--accent`, `--faint` (struck through) |
| Cost tier | `<span class="tier tier-a">` (`-b`, `-c`, `-k`) | Square-cornered outlined chip; for cost tiers only, not for status |
