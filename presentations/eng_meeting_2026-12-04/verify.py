#!/usr/bin/env python3
"""Compare Google Slides renders with the reference exports.

    python3 verify.py RENDER_1.png RENDER_2.png

Each RENDER_N.png is a 2000 px wide thumbnail of slide N (read_slide_page_thumbnail, WIDTH2000_PX). Prints the mean
pixel difference against exports/slide-N.png and the vertical offset of sample regions, and exits non-zero if a
slide is outside the tolerance measured when the review copy was made (mean <= 3.0/255, offsets within 2 px).
Needs Pillow and numpy.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
MEAN_MAX, SHIFT_MAX = 3.0, 2
# sample regions per slide at 2000 x 1125: title, a status chip or the PR tally, body text, the month scale
REGIONS = {1: [(80, 90, 900, 165), (700, 285, 840, 335), (150, 280, 560, 340), (1370, 285, 1900, 340)],
           2: [(80, 90, 400, 165), (100, 900, 1100, 1060), (1030, 340, 1520, 480), (520, 240, 1910, 280)]}


def gray(path, size=None):
    im = Image.open(path).convert("L")
    return np.asarray(im.resize(size, Image.LANCZOS) if size else im, float)


def shift(ref, got, box):
    x0, y0, x1, y1 = box
    a = ref[y0:y1, x0:x1]
    return min(range(-8, 9), key=lambda dy: np.abs(a - got[y0 + dy:y1 + dy, x0:x1]).mean())


def main(renders):
    ok = True
    for n, render in enumerate(renders, 1):
        got = gray(render)
        ref = gray(HERE / f"exports/slide-{n}.png", (got.shape[1], got.shape[0]))
        mean = np.abs(ref - got).mean()
        shifts = [shift(ref, got, r) for r in REGIONS.get(n, [])]
        good = mean <= MEAN_MAX and all(abs(s) <= SHIFT_MAX for s in shifts)
        ok &= good
        print(f"slide {n}: mean diff {mean:.2f}/255, vertical offsets {shifts} px -> {'OK' if good else 'CHECK'}")
    return 0 if ok else 1


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1:]))
