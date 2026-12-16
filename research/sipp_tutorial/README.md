# Safe interval path planning (SIPP): an interactive tutorial

`index.html` is the document to read: one page, theory first (the problem, safe intervals, the state, the expansion,
the search, why it is correct, where it stops being correct), then prioritized planning for many robots, then how our
motion planner uses it. Open the file in a browser; the equations need an internet connection (MathJax from a CDN),
everything else is inside the file.

The page is generated. Edit the sources under `scripts/page/` and rebuild:

```bash
python3 research/sipp_tutorial/scripts/build_sipp_html.py     # writes index.html
for t in research/sipp_tutorial/scripts/test_*.mjs; do node "$t"; done   # checks the search code the figures run
node research/sipp_tutorial/scripts/check_page.mjs            # loads the page in headless Chrome, reports errors
```

## Layout

| Path | What it is |
|---|---|
| `index.html` | The generated page |
| `scripts/build_sipp_html.py` | The build: Markdown to one HTML page. A copy of the Hito navigation page's build script (`investigations/hito_firmware/scripts/build_nav_html.py`) with the source split into one file per section |
| `scripts/page/content/NN-name.md` | The text, one file per section, joined in file-name order |
| `scripts/page/content/03-notation.md` | The symbols. Its tables feed the hover cards and the symbol list |
| `scripts/page/content/03-notation_09.md`, `03-notation-10.md` | Symbols that only the proofs, and only the limits and many-robots sections, use. They are joined onto the notation section |
| `scripts/page/engine.js` | The search code the figures run: safe intervals, SIPP, A* with a time dimension. No page dependencies, so Node can test it |
| `scripts/page/worlds.js` | The example worlds, each one named and fixed |
| `scripts/page/engine-NN-name.js`, `worlds-NN-name.js` | Search code and worlds that one section needs: the ends-only check of section 04, the kinodynamic, weighted and other-cost searches of section 10, the prioritized planner of section 11, the model of our C++ of section 12 |
| `scripts/page/views.js` | Drawings several figures share: the space-time diagram, the grid, the timeline strip, the step controls |
| `scripts/page/widgets/NN-name.js` | One file per interactive figure. `NN` is the number of the content file that shows it |
| `scripts/page/widgets/NN-name.css` | Optional styles for one figure, scoped to `[data-widget="name"]` |
| `scripts/page/kit.js`, `mount.js`, `page.js`, `page.css`, `page.html` | The page shell, taken from the Hito page: element helpers, full screen and zoom, section list, symbol lookup |
| `scripts/test_engine.mjs` | Tests of `engine.js` and `worlds.js` |
| `scripts/test_NN_name.mjs` | Tests of the section engines |
| `scripts/check_page.mjs` | Headless check of the built page, with a screenshot of each figure |

## Rules for the text

These are the Hito navigation page's rules (`investigations/hito_firmware/scripts/nav_page/content.md`), which the
build script enforces or the reader relies on.

**Math**

- Inline math is `$...$`. A displayed equation is a fenced block with the language `math`. Nothing else: no `$$`, no
  `\(`, no HTML entities for symbols, no Unicode math letters in prose where a symbol is meant.
- The one equation a section exists for starts with `\boxed{`; the page then frames it as the main relationship.
- Every quantity has a symbol, and every symbol is a row of a table in `03-notation.md`. Numbers appear only in
  worked examples. Use the symbols exactly as that file writes them (`t_{lo}`, not `t_{\text{lo}}` or `t_\mathrm{lo}`),
  or the hover cards will not find them.
- Do not edit `03-notation.md`. If a section needs a symbol that is not there, put it in a file of your own named
  `03-notation-<your section number>.md` that holds only a `### Group name` heading and a table with the same four
  columns (`Symbol | Type | Meaning | In the paper` or `In the code`). It lands inside the notation section.
- Subscripts that are words are italic, in braces: `v_{start}`. Text inside an equation is `\text{...}`.

**Structure**

- A file starts with its `## Heading`. Subsections are `###`. Only `01-overview.md` has the `#` title.
- Headings are noun phrases. Other sections link to them by slug (`[Safe intervals](#safe-intervals)`), so do not
  rename the headings listed in the plan.
- A figure is the line `<!-- widget: name -->` on its own. Refer to it in the text as `@fig:name@`, which becomes
  "Figure N" with a link. Figures are numbered in page order by the build.
- A question with a hidden answer is `<details class="check"><summary>Question</summary>` ... `</details>`, with a
  blank line after the opening tag so the Markdown inside is rendered. The one idea of a section goes in
  `<div class="takeaway">`, same rule about the blank line.
- A claim about our code carries `[v]` if the cited lines were read and say exactly that, or `[i]` if it is a
  conclusion drawn from the code. Cite code as `file.cpp:123`.

**Voice**

- Short declarative sentences. Say what a thing is, then what it does.
- A term is in bold where it is defined, and is used with that one meaning afterwards. The terms of the paper are
  kept: configuration, safe interval, collision interval, timeline, state, successor, expansion.
- No em dashes, no rhetorical questions, no "simply", "just", "obviously", "note that".
- Say where a statement comes from: the paper and the figure or theorem number, or the file and line.

## Rules for the figures

- A figure file is one function in a closure:

  ```js
  (function (K) {
    'use strict';
    var S = K.S, H = K.H;
    K.W['name'] = function (fig) {
      fig.appendChild(H('h4', {}, 'Title: what the figure is'));
      fig.appendChild(H('p', { class: 'lede' }, 'One line: what to do with it.'));
      // an <svg>, then controls, then K.figCaption(fig, 'Full sentences that say what the picture shows.')
    };
  })(window.SIPP);
  ```

  The order matters: the title and lede first, the drawing (`<svg>`) next, then the controls, the legend and the
  caption. `mount.js` moves them into the full-screen layout by that order: what comes after the drawing becomes
  the side panel. Step controls (`views.stepper`) go right after the drawing.
- Every number and every state a figure shows is computed by `engine.js` from a world in `worlds.js`. Nothing is
  typed in by hand. If a figure needs a world or a function that is not there, add it there and test it.
- Colours come from the CSS classes in `page.css` (`f-primary`, `s-accent`, `f-red`, ...) or from the CSS variables,
  never from a literal colour, so the dark theme works. The meaning of each colour is fixed in `views.js` and is the
  same in every figure.
- Plain browser JavaScript, no libraries, no modules, no network. Controls are real `<button>`, `<input>` and
  `<select>` elements with labels. An `<svg>` has `role="img"` and an `aria-label`.
- The drawing scales with its `viewBox`. Check it at a width of 380 px and of 900 px.
- A figure that animates starts stopped, and has Play, Step and Reset.
- Symbols in a figure's labels match the notation: use `K.sy('t', 'lo')` for *t*<sub>lo</sub>, and the same letters
  as the text.
