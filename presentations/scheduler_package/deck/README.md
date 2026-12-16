# Stakeholder deck

A reveal.js deck (42 slides: a title, an outline and four parts) that introduces the scheduler to software stakeholders with no prior
background and walks through the Scheduler Core Refactor: the problem (the planning pipeline, stage by stage, on one
running example), the issues and the Jira ticket (what has landed: the scenario baseline, the renames, the job
expansion module, and AGV and tray assignment as modules that return their plan, PRs #1143 and #1153, so the action
graph is the only stage left in the `Scheduler` class), the proposed changes (the merged tray and AGV stage
interfaces; solver interfaces, SW2-1461, in progress on a branch; module layout; phases and parity), and future
work.

Checked against volley `main` at `067f83ae5` (merged 2026-12-16; checked on 2026-12-16). In-progress work
(SW2-1461) is named from branch names and commit subjects only and marked as not merged.

```
npm ci
npm run build      # writes dist/index.html: one self-contained file (reveal.js, fonts and figures inlined)
npm run serve      # build, then serve dist/ on http://localhost:8010
```

- `src/slides.html`: the slides. Speaker notes are in `<aside class="notes">`; press `S` while presenting.
- `src/deck.css`: theme, the same palette and fonts as the study site.
- `src/deck.js`: reveal.js setup and figure stepping.
- `build.mjs`: inlines everything. A placeholder `<div class="fig" data-fig="NAME" data-crop="header" data-play></div>`
  becomes `../figures/NAME.svg`; `data-crop="header"` removes the figure's own title, and `data-play` turns each
  animation step into a fragment, so "next" steps the figure and the caption below it follows.

The light / dark theme follows the OS setting; the button at the top right or `T` switches it. Figures and the deck's own diagrams are recoloured from `figures/theme-map.json` (the build refreshes it with `scripts/diagrams/lightmode.py --map`).

Every figure on the slides is one of the deck's own, in `deck/figures/`, drawn by two scripts (run from the package root):

- `python3 scripts/diagrams/fig_deck.py` draws `d01`..`d07`, the maps of the running example (Part 1), in the style of the study's map figures.
- `python3 scripts/diagrams/fig_deck_arch.py` draws `a01`..`a13`, the architecture and planning diagrams (system context, the class today, the target pipeline, dependencies, parity, the tray data flow before and after PR #1153, the motion-planner interface, and the small event DAG, action DAG, timetable and prioritized-planning examples). Their facts are those of volley `main` at `067f83ae5` (2026-12-16) unless a figure says otherwise.
- `scripts/diagrams/docstyle.py` holds the card style `fig_deck_arch.py` draws with (cards with an accent border, numbered badges, plain arrows, code panels; no title block or legend frame, since the slide carries the title). It uses the study's palette, so `lightmode.py` recolours these figures like every other.

`fig_deck_arch.py` ends by refreshing the light-theme map, and the deck build refreshes it in any case. A placeholder name is looked up in `deck/figures/` first and then in the study's `figures/` (rebuilt with `python3 scripts/diagrams/build.py NNN_`), so a study figure can still be placed on a slide by its name.

Colour roles and naming rules for the slides are listed in the comment at the top of `src/slides.html`.
