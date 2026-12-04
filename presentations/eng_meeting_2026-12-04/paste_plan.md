# Paste plan: Jon's two status slides into the Roundtable deck

Written for an agent to execute.

**Status (2026-12-04):** done. Jon imported both slides; they are slides 8 and 9 of the target deck (object ids
`hf288ee560592a4a_18_2` and `hf288ee560592a4a_18_79`), after Brandon's. `verify.py` on their renders: slide 1
mean diff 1.81/255, slide 2 2.36/255, offsets within 1 px, OK. The steps below are for re-pasting after changes:
delete those two slides first.

## Facts

| What | Value |
|---|---|
| Target deck | [Engineering Team Roundtable](https://docs.google.com/presentation/d/1n4Mb7Nyof_1zBvnLTPE206NdKguxtn4YQZPioyHo1bg/edit), id `1n4Mb7Nyof_1zBvnLTPE206NdKguxtn4YQZPioyHo1bg`, shared with the team, 10 × 5.625 in |
| Where the slides go | After the last presenter slide (on 2026-12-04 that was Brandon's, so positions 8 and 9) |
| Import source | [Jon status slides, Dec 4 (review)](https://docs.google.com/presentation/d/1p8C5scGUE6aEqsIX1wZ5W4okIS4fxiHlRD4YGIWuUDQ/edit), id `1p8C5scGUE6aEqsIX1wZ5W4okIS4fxiHlRD4YGIWuUDQ`, in Jon's My Drive, private, no speaker notes (Jon's choice). Built from `dist/pptx/slides.pptx` |
| Reference look | `exports/slide-1.png`, `exports/slide-2.png` (the reveal.js slides); `exports/google-render-1.png`, `-2.png` (Google's render of the imported slides in the target deck, within tolerance) |

## Why this route

The slides reach Google Slides as a .pptx that Google converts into native, editable shapes and text.
- `extract.mjs` reads every rendered box, gradient, border and text line back from Chrome.
- `pptx.py` writes the .pptx from that, so it carries zero text padding, exact line spacing, letter spacing, corner radii, gradients and embedded icons.

The Slides API alone cannot set those properties and needs public URLs for images, so do not rebuild the slides with `update_presentation` shape requests. The Slides API also cannot copy slides between presentations. That is why step 2 uses **File → Import slides** in the Slides editor.

## Steps

Get Jon's go-ahead in chat before step 2. It edits a shared deck.

1. **Only if the slides changed since 2026-12-04:** rebuild and replace the import source.
   1. Run `npm run export` (reference PNGs) and `npm run pptx` (writes `dist/pptx/slides.pptx`).
   2. Upload `dist/pptx/slides.pptx` with Drive `create_file`: set `contentMimeType` to `application/vnd.openxmlformats-officedocument.presentationml.presentation`, set `base64Content` to the file reference `sha256:<hash>:<absolute path>`, and set the title.
   3. Run step 4's check on the new deck, then use its id below. Ask Jon before trashing the old import source.
2. **Import.** In the target deck:
   1. Open **File → Import slides** and choose the import source.
   2. Click **All slides**, and leave **Keep original theme** ticked.
   3. Click **Import slides**.

   Jon can do this himself; if an agent does it, use the browser where Jon is signed in. Import adds the source's master and layout to the target deck; no other slide uses them.
3. **Place.** Read the target deck with a field mask (`revisionId,slides(objectId,pageElements(shape.text.textElements.textRun.content))`) and find the two imported slides. Slide 1 contains "Scheduling & Motion Planning"; slide 2 contains "Progress" and "Completed since Nov 6". If they aren't right after the last presenter slide, move them with one `updateSlidesPosition` that lists them in order, guarded by `writeControl.requiredRevisionId`. Don't add speaker notes; Jon doesn't want them in Google Slides.
4. **Verify.**
   1. Fetch `read_slide_page_thumbnail` with `WIDTH2000_PX` for both slides.
   2. Download the `contentUrl`s with `curl`.
   3. Run `python3 verify.py <slide1.png> <slide2.png>`. It must print OK for both slides: mean difference ≤ 3/255 and vertical offsets within 2 px.
   4. Look at both images as well.
5. **Report** to Jon: the slide positions, the verify output, and a link to the target deck.

## If something goes wrong

- **Fonts look wrong after import** (Arial instead of IBM Plex Sans): the import probably dropped the source theme. Delete the two imported slides and import again with **Keep original theme** ticked.
- **verify.py prints CHECK on the import source:** the .pptx or Google's conversion changed. Compare with `exports/google-render-*.png` and fix `pptx.py`. The known differences that pass are a slightly longer dash pattern and Google's anti-aliasing of 1 px lines.
- **Undo:** delete the two imported slides (`deleteObject` on their ids, or in the editor). Nothing else in the deck is touched by this plan.

## Don't

- Don't make any file public, or share it beyond Jon.
- Don't edit, move or delete other presenters' slides.
- Don't write to the target deck without a `requiredRevisionId` taken from a read after your last write.
