# The site

A static website for the twelve tabs of the Scheduler Engineering Guide. Their **sources are the HTML files in
`src/content/`**; they are the single source of truth. The build adds everything that could otherwise go stale: numbers, cross-references, keyword links, hover
cards and figure copies.
The tabs describe volley `main` at `86310aafb` (2026-12-03), the commit named in every scope box; the evidence
and the snapshots behind the hover cards are described in [`../README.md`](../README.md) ("Sources").

## Use

```bash
cd site
npm ci                      # exact versions from package-lock.json
npm run dev                 # http://localhost:4321 (reload after editing a content file)
npm run verify              # check every tab without writing anything; or: npm run verify -- <tab key or number>
npm run verify -- --full    # also runs the Astro build into a temporary folder and checks the built page
npm run check               # type-check the Astro/TypeScript sources
npm run build               # -> dist/index.html + dist/figures/ + dist/exercises/ (copies ../figures and ../exercises into public/ first)
npm run check-dist          # check a built page: twelve panels, five group labels, unique ids, no dangling links
npm run artifact            # -> dist-artifact/ (dist/ without the html/head/body skeleton, for claude.ai artifacts)
```

`dist/` is self-contained: one HTML file with inlined CSS and JS, plus the SVG figures and the event DAG exercise
(`dist/exercises/event_dag/`, linked from tabs 04 and 05; see [`../exercises/event_dag/README.md`](../exercises/event_dag/README.md)). Open it from any static
host or from disk. Web fonts load from Google Fonts and fall back to system fonts offline.

`npm run verify` renders all twelve tabs with the real pipeline in one Node process (a few seconds), reports every
problem grouped by file, and exits 1 if there is any; it writes nothing, so it is safe to run while someone else
edits. `npm run build` fails with the same list.

## What the page does

- **Twelve tabs in five groups** (Start here; Concepts and data; The pipeline; Working on the code; Change and
  background), shown as a second row of the top bar with a small label over each group. Every heading and figure
  has a stable id, so any URL hash is a deep link (`#bg-the-blocking-tray-loop`, `#ds-fig-177_dispatch_response_checks`).
  Back and forward work. Old tab keys still resolve: `#doc-background` goes to `#doc-overview`, `#doc-proposal` to
  `#doc-refactor`, `#doc-verification` to `#doc-build-test-debug` (`DOC_ALIASES` in `src/data/docs.ts`).
- **Left contents**: sticky, scrolls on its own, follows your position (scroll spy), expands the current section,
  and filters as you type. **Right rail** (wide screens): the subsections of the section you are reading.
- **Each tab opens** with an intro and a scope box (what you will learn, what to read first, what is not covered,
  the commit it was checked against) and ends with "Previous" and "Next" tab cards.
- **Computed at build time**:
  - section numbers (from `data-num` on headings) and figure numbers (document order, per tab);
  - the text of every `<a class="ref">`: "section 13.5", "Figure 12", always the current number, with the tab
    name added for a reference into another tab;
  - **keywords** from `src/data/glossary.yaml` → the section that explains them, first mention per subsection,
    with a hover card showing the definition;
  - **declarations** from `src/data/definitions.yaml`: hovering a type or function in inline code shows its
    declaration, extracted from the snapshots in `../sources/`; every ROS message gets one automatically.
- **Search** (`Ctrl K`, `⌘K` or `/`): headings and glossary terms across all tabs.
- **Figures**: click to open a pan/zoom viewer; animated figures play inline; "Pan / zoom viewer" opens the
  gallery (`figures/viewer.html`).
- **Keys**: `1`–`9` open tabs 01–09, `0` opens tab 10, `[` and `]` go to the previous and next tab.
- **Themes**: light and dark follow the system, with a toggle; figures follow the theme too (`<img>` figures switch
  to `figures/light/`, inlined animated figures are recoloured by the generated `src/styles/figures-light.css`).

## How it is built

| Piece | File |
|---|---|
| Page shell, top bar, tab strip, dialogs | `src/pages/index.astro` |
| Contents sidebar, section rail | `src/components/Sidebar.astro`, `src/components/Rail.astro` |
| Tab sources (edit these) | `src/content/01-overview.html` … `src/content/12-theory.html` |
| HTML sources → page pipeline (numbering, references, figures, MathML, Shiki highlighting, keyword links, hover cards, all checks) | `src/lib/render.ts` |
| Tab list: key, number, group, file, id prefix, tab name, card summary; old-key aliases | `src/data/docs.ts` |
| Keyword links and definitions | `src/data/glossary.yaml` |
| Hover-card declarations | `src/data/definitions.yaml` (checked offline by `../docs_plan/tools/check_definitions.py`) |
| Styles (design tokens at the top) | `src/styles/site.css`; figure light theme `src/styles/figures-light.css` (generated) |
| Client behaviour (routing, aliases, scroll spy, search, lightbox, deep-dive opening) | `src/scripts/app.js` |
| Design system and this page's overrides | `design-system/scheduler-study/` |
| Checks and helpers | `scripts/verify.mjs`, `scripts/check-dist.mjs`, `scripts/sync-figures.mjs` and `scripts/sync-exercises.mjs` (`predev` / `prebuild`), `scripts/make-artifact.mjs` |

The pipeline parses the sources with unified/rehype directly (not Astro's Markdown support), so numbers, references
and keyword links are computed with every tab's headings known. The build **fails** on a duplicate id, a heading or
figure without an id, a link to a missing id, a `ref` to an unnumbered heading or with a lead word other than
"section" or "Figure", a `#doc-<key>` link to an unknown tab, a missing figure file, a KaTeX error, a glossary target
or `decl` that does not exist, and a `definitions.yaml` extract whose snapshot file or line is missing.

### Editing a tab

The header comment of each source file lists the conventions. In short:

```html
<h2 data-num id="bg-the-garage-model-in-code">The garage model in code</h2>   <!-- numbered: "6" -->
<h3 data-num id="gm-what-the-state-holds">What the state holds</h3>          <!-- numbered: "6.3" -->
<h3 id="bg-how-to-read-the-code-snippets">How to read the code snippets</h3>  <!-- not numbered -->

<p>... see <a class="ref" href="#gm-what-the-state-holds">section 0</a> and
   <a class="ref" href="#bg-fig-76_garage_graph_vertex">Figure 0</a> ...</p>     <!-- numbers rewritten at build -->
<p>... in the Dispatch tab (<a class="ref bare" href="#ds-jobs-in-dispatch">section 0</a>) ...</p>  <!-- "bare": no tab name -->
<td><a class="ref title" href="#ad-graphs-and-orders">Graphs and orders</a></td>  <!-- "title": "2 Graphs and orders" -->
<p>... see the <a href="#doc-dispatch">Dispatch</a> tab ...</p>                   <!-- link to a whole tab -->

<figure id="bg-fig-76_garage_graph_vertex">
  <img src="figures/76_garage_graph_vertex.svg" alt="What a GarageGraph Vertex is">
  <figcaption>Caption without "Figure N —"; the build adds the label.</figcaption>
</figure>

<blockquote class="scope"> … </blockquote>                                     <!-- once per tab, after the intro -->
<details class="deep-dive"><summary>Deep dive: …</summary> … </details>         <!-- collapsed detail -->
<span class="status status-landed">landed</span>                               <!-- also -in-progress, -proposed, -dropped -->
<span class="math">\mathbf p=[x,y]^\mathsf T</span>   <div class="math">\pi(u) &lt; \pi(v)</div>
<pre><code class="language-cpp">// highlighted by Shiki</code></pre>
```

Ids are permanent: they are the deep links. Give a new heading an id once and keep it when the title changes or the
section moves to another tab. Ids keep the prefix of the tab they were first written in (`bg-`, `ad-`, `ly-`, `mp-`,
`pr-`, `nm-`, `vr-`, `ds-`, `sm-` from the old tabs); new ids use the tab's prefix from `docs.ts` (`ov`, `gm`, `ly`,
`pc`, `tp`, `mp`, `ag`, `ds`, `dv`, `sm`, `pr`, `th`). Figure ids are `<prefix>-fig-<svg name>`. A figure is drawn by
`../scripts/diagrams/` (see the package README) and copied in by the build.

### Adding a keyword

Add an entry to `src/data/glossary.yaml`, pointing at the section that explains the term best. Give an old name of
the same thing as another spelling of the same entry, not as a new entry; a spelling may belong to one entry only.

```yaml
- term: working_state
  code: [working_state]            # inline-code spellings
  text: [working state]            # plain-text phrases
  to: bg-every-job-sees-the-garage-through-working_state   # heading id
  decl: DiscreteGarageState        # optional: a definitions.yaml entry to show in the card
  def: A scratch copy of initial_state advanced by replaying events.
```

### Adding a hover card

Add an entry under `cpp:` in `src/data/definitions.yaml` with the spellings (`names`), the snapshot (`from`), the
file inside it and the first line of the declaration (`parts`); the header of that file explains the options. Run
`python3 ../docs_plan/tools/check_definitions.py` or `npm run verify` to check it.
