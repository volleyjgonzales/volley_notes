# Engineering meeting, Fri 2026-12-04: status and progress

Two slides in the style of the Nov 6 slide (`../eng_meeting_2026-11-06/`: same theme, fonts and reveal.js
pipeline). Slide 1 lists the projects I own with their status. Slide 2 shows progress against the Nov 6 roadmap.
They go into the team's
[Engineering Team Roundtable deck](https://docs.google.com/presentation/d/1n4Mb7Nyof_1zBvnLTPE206NdKguxtn4YQZPioyHo1bg/edit)
through a Google Slides copy; see `paste_plan.md`.

| File | What it is |
|---|---|
| `src/slides/01-ownership.html`, `src/slides/02-progress.html` | The two slides, with speaker notes (HTML deck only; the Google Slides copy has none) |
| `src/slides.css` | Theme (Nov 6 tokens). No pseudo-elements or masks, so `extract.mjs` can see every box |
| `build.mjs` | Builds `dist/index.html`, a self-contained deck (reveal.js, fonts and Lucide icons inlined) |
| `export.mjs` | Writes `exports/slide-N.png` (3840 × 2160) and `exports/slides.pdf` |
| `extract.mjs` | Reads the rendered slides back from Chrome into `dist/pptx/` (items and 4× icon crops) |
| `pptx.py` | Writes `dist/pptx/slides.pptx` from that; Google converts it into native, editable Slides. Standard library only |
| `verify.py` | Compares Google's renders with `exports/slide-N.png`; needs Pillow and numpy |
| `exports/slide-N.png`, `exports/slides.pdf` | Reference renders of the HTML slides (`npm run export`) |
| `exports/google-render-N.png` | Google's render of the slides as imported into the Roundtable deck, for comparison |
| `paste_plan.md` | Steps for putting the slides into the Roundtable deck |
| `talking_points.md` | Script, the source of every number, likely questions |

```bash
npm ci
```

```bash
npm run export
```

```bash
npm run pptx
```

To present from the HTML, open `dist/index.html`. `F` goes full screen, `S` opens the speaker notes, and the arrow keys move between slides.
