"""SW2-1350 design document: figures and the single-page HTML.

Usage: python3 scripts/build_design_doc.py
  -> figures/NN_*.svg (standalone, light theme) and collision_table_design.html (self-contained: the
     prose of design_doc.src.html with every figure inlined and the fonts embedded once).

Drawn with the scheduler_package SVG kit (light theme), like the SW2-1284 and SW2-1121 figures. Every number
in a figure comes from findings.md, pr_body.md or the code of PR #1098 at f0a510466 (cited in the HTML).
Figure 1 and 4 share one toy layout (8 poses, 20 directed edges) whose answers are computed here with the
same rule as the table: shapes overlap. Footprints are to scale (tray 14 ft x 7 ft, AGV 157.5 in x 73.5 in).
"""
from __future__ import annotations

import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TICKET = HERE.parent
KIT = TICKET.parents[1] / "presentations" / "scheduler_package" / "scripts" / "diagrams"
sys.path.insert(0, str(KIT))
import theme  # noqa: E402

LIGHT = dict(
    bg="#FFFFFF", bg_deep="#F1F5F9", card="#F8FAFC", card_hi="#E2E8F0", muted_bg="#E2E8F0", grid="#E2E8F0",
    fg="#0F172A", fg2="#334155", muted="#64748B", faint="#94A3B8", border="#94A3B8", border_soft="#CBD5E1",
    green="#15803D", sky="#0369A1", violet="#6D28D9", amber="#B45309", red="#B91C1C", teal="#0F766E",
    pink="#BE185D", yellow="#A16207", blue="#1D4ED8",
)
for _name, _value in LIGHT.items():
    setattr(theme.T, _name, _value)


def tint(hex_color: str, alpha: float, over: str = LIGHT["bg"]) -> str:
    a = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(over[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(b[i] + (a[i] - b[i]) * alpha):02X}" for i in range(3))


theme.T.tint = staticmethod(tint)

from components import chip, connect, label_pill, legend_block, num_badge  # noqa: E402
from svgkit import FACES, FONT_DIR, BBox, Doc, _subset_woff2, wrap  # noqa: E402
from theme import S, T  # noqa: E402

FIG_DIR = TICKET / "figures"
SRC_HTML = TICKET / "design_doc.src.html"
OUT_HTML = TICKET / "collision_table_design.html"

C_OLD = "#64748B"      # main before this PR
C_NEW = T.green        # this PR
C_ALT = T.sky          # other lookup layouts
C_FLY = T.amber        # computed on the fly
C_TRAY = T.amber
C_AGV = T.sky
C_HIT = T.red


# ------------------------------------------------------------------------------------------------
# Small drawing helpers
# ------------------------------------------------------------------------------------------------

def box(d: Doc, x, y, w, title, body=None, *, accent=T.border, num=None, code=(), fill=None, title_size=13.5,
        body_size=12, h=None, title_family="sans") -> BBox:
    """Card with a title, optional wrapped prose and optional mono lines. Height follows the content."""
    pad = 12
    tx = x + pad + (26 if num is not None else 0)
    t_lines = wrap(title, x + w - pad - tx, title_size, title_family, 600)
    b_lines = wrap(body, w - 2 * pad, body_size, "sans", 400) if body else []
    content_h = len(t_lines) * title_size * 1.3 + (6 + len(b_lines) * body_size * 1.45 if b_lines else 0) \
        + (6 + len(code) * body_size * 1.5 if code else 0)
    hh = h or (pad * 2 + content_h - 2)
    d.rect(x, y, w, hh, rx=8, fill=fill or T.card, stroke=accent, sw=1.4)
    yy = y + pad
    if num is not None:
        num_badge(d, x + pad + 10, yy + title_size * 0.62, num, accent, r=10)
    for ln in t_lines:
        d.text(tx, yy, ln, size=title_size, weight=600, family=title_family, fill=T.fg, baseline="top")
        yy += title_size * 1.3
    if b_lines:
        yy += 6
        d.text_lines(x + pad, yy, b_lines, size=body_size, fill=T.fg2, lh=1.45)
        yy += len(b_lines) * body_size * 1.45
    if code:
        yy += 6
        for ln in code:
            d.text(x + pad, yy, ln, size=body_size, family="mono", fill=T.fg2, baseline="top")
            yy += body_size * 1.5
    return BBox(x, y, x + w, y + hh)


def arrow(d: Doc, pts, *, color=T.muted, label=None, label_at=None, sw=1.5, dash=None):
    connect(d, pts, kind="flow", color=color, size=8, sw=sw, dash=dash, label=label, label_at=label_at)


def code(d: Doc, x, y, w, lines, *, title=None, size=12.5) -> BBox:
    """Light code panel. A line is a string (// starts a comment) or a list of (text, colour, weight) runs."""
    pad = 14
    lh = size * 1.55
    th = 22 if title else 0
    h = pad * 2 + th + len(lines) * lh - (lh - size)
    d.rect(x, y, w, h, rx=8, fill=T.bg_deep, stroke=T.border_soft, sw=1)
    if title:
        d.text(x + pad, y + pad + 5, title.upper(), size=10.5, family="mono", weight=600, fill=T.muted,
               letter_spacing=0.6)
    yy = y + pad + th + size / 2
    for ln in lines:
        if isinstance(ln, str):
            col = T.muted if ln.lstrip().startswith("//") else T.fg
            d.text(x + pad, yy, ln, size=size, family="mono", fill=col)
        else:
            d.rich(x + pad, yy, [(t, "mono", wt, c) for t, c, wt in ln], size=size)
        yy += lh
    return BBox(x, y, x + w, y + h)


def tip(d: Doc, element: str, text: str, bbox: BBox, layer="main"):
    """An SVG element with a native hover tooltip."""
    i = element.rfind("/>")
    d.raw(element[:i] + f"><title>{text}</title></{element[1:element.find(' ')]}>", layer, bbox)


def heading(d: Doc, x, y, text, *, color=T.muted):
    return d.text(x, y, text.upper(), size=10.5, family="mono", weight=600, fill=color, letter_spacing=0.8)


# ------------------------------------------------------------------------------------------------
# The toy layout shared by figures 1 and 4
# ------------------------------------------------------------------------------------------------

IN = 0.0254
TRAY = (14 * 12 * IN, 7 * 12 * IN)          # kTrayLength, kTrayWidth
AGV = (157.5 * IN, 73.5 * IN)               # kAgvLength, kAgvWidth
COLS = [0.0, 3.2, 6.4, 9.6]
ROWS = [0.0, 2.6]
POSES = [(cx, cy) for cy in ROWS for cx in COLS]                       # P0..P7, heading 0
UNDIRECTED = [(0, 1), (1, 2), (2, 3), (4, 5), (5, 6), (6, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
EDGES = [e for a, b in UNDIRECTED for e in ((a, b), (b, a))]          # graph order: e0..e19
REF_POSE = 1


def aabb(center, size):
    (cx, cy), (length, width) = center, size
    return cx - length / 2, cy - width / 2, cx + length / 2, cy + width / 2


def hull(a, b):
    # Same heading at both ends and axis-aligned moves: the convex hull is the bounding rectangle.
    return min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])


def overlaps(r, s):
    return r[0] < s[2] and s[0] < r[2] and r[1] < s[3] and s[1] < r[3]


TRAY_AT_REF = aabb(POSES[REF_POSE], TRAY)
HIT_POSES = [i for i, p in enumerate(POSES) if overlaps(TRAY_AT_REF, aabb(p, AGV))]
HIT_EDGES = [i for i, (a, b) in enumerate(EDGES)
             if overlaps(TRAY_AT_REF, hull(aabb(POSES[a], AGV), aabb(POSES[b], AGV)))]
TOY_R, TOY_P, TOY_E = 5, len(POSES), len(EDGES)      # BAY_ODP, TRAY_LEGS, TRAY, AGV, one payload window
TOY_L = TOY_P + TOY_E
TOY_LIST = 2 * ((2 * TOY_L + REF_POSE) * TOY_R + 3)

# The whole toy table, built with the generator's rules, so that figures 3 and 4 show real offsets and counts.
# Resource ids are the real ones. Simplified footprints: no bay poses (BAY_ODP is never placed), tray legs are
# four 3 in squares centred on the tray's corners, and the one payload window is an invented 4.8 m x 1.9 m car.
LEG = 3 * IN
PAYLOAD = (4.8, 1.9)
RESOURCE_NAMES = ["BAY_ODP", "TRAY_LEGS", "TRAY", "AGV", "PAYLOAD"]


def toy_shape(resource, location):
    """A footprint as a list of axis-aligned rectangles, or None where the resource is not placed."""
    if resource == 0:
        return None
    if location < TOY_P:
        c = POSES[location]
        if resource == 1:
            return [aabb((c[0] + sx * TRAY[0] / 2, c[1] + sy * TRAY[1] / 2), (LEG, LEG))
                    for sx in (-1, 1) for sy in (-1, 1)]
        return [aabb(c, {2: TRAY, 3: AGV, 4: PAYLOAD}[resource])]
    a, b = EDGES[location - TOY_P]
    ends = [toy_shape(resource, a), toy_shape(resource, b)]
    boxes = [r for end in ends for r in end]            # convex hull of both ends: their bounding rectangle
    return [(min(r[0] for r in boxes), min(r[1] for r in boxes), max(r[2] for r in boxes), max(r[3] for r in boxes))]


def toy_overlap(r, l, c, k):
    one, two = toy_shape(r, l), toy_shape(c, k)
    return one is not None and two is not None and any(overlaps(x, y) for x in one for y in two)


def build_toy_table():
    offsets, indices = [], []
    for r in range(TOY_R):
        for l in range(TOY_L):
            for c in range(TOY_R):
                offsets.append(len(indices))
                indices += [p for p in range(TOY_P) if not (r == 0 and c == 0) and toy_overlap(r, l, c, p)]
                offsets.append(len(indices))
                indices += [e for e in range(TOY_E)
                            if toy_overlap(r, l, c, TOY_P + e) or (l >= TOY_P and toy_overlap(r, TOY_P + e, c, l))]
    offsets.append(len(indices))
    return offsets, indices


TOY_OFFSETS, TOY_INDICES = build_toy_table()
TOY_O = TOY_OFFSETS[TOY_LIST]
assert TOY_INDICES[TOY_O:TOY_OFFSETS[TOY_LIST + 1]] == HIT_POSES
assert TOY_INDICES[TOY_OFFSETS[TOY_LIST + 1]:TOY_OFFSETS[TOY_LIST + 2]] == HIT_EDGES
HEADER = 56
FILE_OFFSETS_AT = HEADER
FILE_INDICES_AT = HEADER + 4 * len(TOY_OFFSETS)
FILE_CHECKSUM_AT = FILE_INDICES_AT + 2 * len(TOY_INDICES)
FILE_SIZE = FILE_CHECKSUM_AT + 8


def edge_name(i):
    a, b = EDGES[i]
    return f"P{a}->P{b}"


# ------------------------------------------------------------------------------------------------
# Figure 1: what the table answers
# ------------------------------------------------------------------------------------------------

def turn_polygon(center, radius, sides=32):
    # RotationCirclePoly: a polygon whose inscribed circle has the given radius.
    big = radius / math.cos(math.pi / sides)
    return [(center[0] + big * math.cos(2 * math.pi * k / sides), center[1] + big * math.sin(2 * math.pi * k / sides))
            for k in range(sides)]


def distance_to_rect(p, r):
    dx = max(r[0] - p[0], 0, p[0] - r[2])
    dy = max(r[1] - p[1], 0, p[1] - r[3])
    return math.hypot(dx, dy)


TURN_POSE = 4
TURN_RADIUS = math.hypot(*AGV) / 2              # half the AGV's longest vertex distance (its diagonal)
TURN_HITS = distance_to_rect(POSES[TURN_POSE], TRAY_AT_REF) < TURN_RADIUS
PARKED = [0, 3, 5]                              # AGV poses drawn in panel 1
assert TURN_HITS and not overlaps(TRAY_AT_REF, aabb(POSES[TURN_POSE], AGV))


def fig_what_it_answers() -> Doc:
    d = Doc("01_what_the_table_answers", "What the collision table answers",
            "A tray at P1; the AGV parked, moving and turning; the calls that ask about each, and their answers.")
    m = 31
    pw, gap = 500, 22
    x_lo, x_hi, y_lo, y_hi = -2.4, 12.0, -1.6, 4.9
    map_h = (y_hi - y_lo) * m
    sent_size, code_size = 12.5, 12

    def code_h(n):
        return 28 + n * code_size * 1.55 - code_size * 0.55

    def true_false(call, answer, comment=""):
        return [(call, T.fg, 400), (" -> ", T.muted, 400),
                (answer, C_HIT if answer == "true" else T.fg2, 600)] + ([(comment, T.muted, 400)] if comment else [])

    # the signatures, once
    width = 2 * pw + gap
    sig = code(d, 40, 40, width, [
        [("Query(reference_resource, candidate_resource, reference_location)", T.fg, 600),
         ("                      -> poses and edges", T.muted, 400)],
        [("Query(reference_resource, candidate_resource, reference_location, candidate_location)", T.fg, 600),
         ("  -> true or false", T.muted, 400)],
    ], title="The two calls. Every card below asks about a TRAY at P1 and an AGV", size=code_size)

    def edge_list(indices):
        names = [edge_name(i) for i in indices]
        return [" ".join(names[i:i + 6]) for i in range(0, len(names), 6)]

    turn = f"P{TURN_POSE}@0->P{TURN_POSE}@90"
    cards = [
        ("AGV parked at a pose",
         "An AGV parked at P0 would overlap the tray at P1 (the dark red area), so the answer for P0 is true. "
         "Parked at P3 or P5 it would not, so the answer is false.",
         [true_false("Query(TRAY, AGV, P1, P0)", "true"),
          true_false("Query(TRAY, AGV, P1, P3)", "false"),
          true_false("Query(TRAY, AGV, P1, P5)", "false")]),
        ("AGV driving along an edge",
         "The table gives the drive from P2 to P6 one shape: the hull around the AGV at P2 and at P6 (solid), "
         "which also covers every position in between (dotted). That shape overlaps the tray, so the answer is "
         "true.",
         [true_false("Query(TRAY, AGV, P1, P2->P6)", "true"),
          "// the edge is the pair of poses {P2, P6}"]),
        ("AGV turning in place",
         f"An AGV parked at P{TURN_POSE} clears the tray, but turning there it sweeps a circle as wide as its "
         f"diagonal, and that circle overlaps the tray. A turn is an edge between two headings at one node; the "
         f"toy layout has none, so this card is illustrative.",
         [true_false(f"Query(TRAY, AGV, P1, P{TURN_POSE})", "false"),
          f"// if the layout had the turn P{TURN_POSE} heading 0 -> P{TURN_POSE} heading 90:",
          true_false(f"Query(TRAY, AGV, P1, {turn})", "true")]),
        ("Everything an AGV must avoid",
         f"The list call asks for every pose and every edge where an AGV would overlap the tray at P1, in one "
         f"call. The answer is the {len(HIT_POSES)} poses and {len(HIT_EDGES)} directed edges drawn red; each red "
         f"line stands for an edge in both directions. Cards 1 and 2 are single entries of this list.",
         [[("Query(TRAY, AGV, P1)", T.fg, 400), (" ->", T.muted, 400)],
          [("  poses  ", T.muted, 400), (" ".join(f"P{i}" for i in HIT_POSES), C_HIT, 600)],
          *[[("  edges  " if k == 0 else "         ", T.muted, 400), (ln, C_HIT, 600)]
            for k, ln in enumerate(edge_list(HIT_EDGES))]]),
    ]
    sentences = [wrap(c[1], pw - 32, sent_size, "sans", 400) for c in cards]
    heights = [44 + map_h + 14 + len(s) * sent_size * 1.45 + 12 + code_h(len(c[2])) + 16
               for s, c in zip(sentences, cards)]
    row_h = [max(heights[0], heights[1]), max(heights[2], heights[3])]
    top = sig.y1 + 20

    def panel(k):
        title, _, lines = cards[k]
        px0 = 40 + (k % 2) * (pw + gap)
        py0 = top + (row_h[0] + gap if k >= 2 else 0)
        h = row_h[k // 2]
        d.rect(px0, py0, pw, h, rx=10, fill=T.bg_deep, stroke=T.border_soft)
        num_badge(d, px0 + 20, py0 + 22, k + 1, T.fg2)
        d.text(px0 + 38, py0 + 22, title, size=13.5, weight=600, fill=T.fg)
        sy = py0 + 44 + map_h + 14
        d.text_lines(px0 + 16, sy, sentences[k], size=sent_size, fill=T.fg, lh=1.45)
        code(d, px0 + 16, sy + len(sentences[k]) * sent_size * 1.45 + 12, pw - 32, lines, size=code_size)
        ox = px0 + (pw - (x_hi - x_lo) * m) / 2 - x_lo * m
        oy = py0 + 44 - y_lo * m

        def at(p):
            return ox + p[0] * m, oy + p[1] * m

        def rect(r, **kw):
            d.rect(ox + r[0] * m, oy + r[1] * m, (r[2] - r[0]) * m, (r[3] - r[1]) * m, rx=2, **kw)

        return at, rect

    def overlap_area(rect, r):
        i = (max(r[0], TRAY_AT_REF[0]), max(r[1], TRAY_AT_REF[1]), min(r[2], TRAY_AT_REF[2]),
             min(r[3], TRAY_AT_REF[3]))
        if i[0] < i[2] and i[1] < i[3]:
            rect(i, fill=tint(C_HIT, 0.45), layer="over")

    def base(at, rect, *, hit_edges=(), hit_poses=()):
        for a, b in UNDIRECTED:
            hit = EDGES.index((a, b)) in hit_edges
            (x1, y1), (x2, y2) = at(POSES[a]), at(POSES[b])
            d.line(x1, y1, x2, y2, stroke=C_HIT if hit else T.border_soft, sw=3 if hit else 1.4, layer="edges")
        rect(TRAY_AT_REF, fill=tint(C_TRAY, 0.22), stroke=C_TRAY, sw=1.6)
        x, y = at((TRAY_AT_REF[0], TRAY_AT_REF[1]))
        d.text(x + 4, y - 8, "TRAY at P1", size=10.5, family="mono", weight=600, fill=C_TRAY, layer="top",
               halo=T.bg_deep)
        for i, p in enumerate(POSES):
            x, y = at(p)
            hit = i in hit_poses
            d.circle(x, y, 4, fill=C_HIT if hit else T.bg, stroke=C_HIT if hit else T.muted, sw=1.4, layer="top")
            d.text(x + 7, y + (12 if i < 4 else -11), f"P{i}", size=11, family="mono", weight=600,
                   fill=C_HIT if hit else T.muted, layer="top", halo=T.bg_deep)

    # 1: parked
    at, rect = panel(0)
    base(at, rect)
    for i in PARKED:
        hit = overlaps(TRAY_AT_REF, aabb(POSES[i], AGV))
        rect(aabb(POSES[i], AGV), fill="none", stroke=C_HIT if hit else C_AGV, sw=1.4, dash=None if hit else "4 3",
             layer="over")
        overlap_area(rect, aabb(POSES[i], AGV))

    # 2: driving
    at, rect = panel(1)
    base(at, rect)
    start, end = aabb(POSES[2], AGV), aabb(POSES[6], AGV)
    swept = hull(start, end)
    rect(swept, fill=tint(T.violet, 0.10), stroke=T.violet, sw=1.4, dash="5 4")
    for t in (1 / 3, 2 / 3):
        mid = (POSES[2][0], POSES[2][1] + t * (POSES[6][1] - POSES[2][1]))
        rect(aabb(mid, AGV), fill="none", stroke=T.violet, sw=1, dash="1.5 3", layer="over")
    for r_ in (start, end):
        rect(r_, fill="none", stroke=T.violet, sw=1.6, layer="over")
    overlap_area(rect, swept)
    (x1, y1), (x2, y2) = at(POSES[2]), at(POSES[6])
    arrow(d, [(x1 + 14, y1 + 8), (x2 + 14, y2 - 8)], color=T.violet, sw=1.6)

    # 3: turning
    at, rect = panel(2)
    base(at, rect)
    poly = [at(p) for p in turn_polygon(POSES[TURN_POSE], TURN_RADIUS)]
    d.polygon(poly, fill=tint(C_HIT, 0.08), stroke=C_HIT, sw=1.4, layer="edges")
    rect(aabb(POSES[TURN_POSE], AGV), fill="none", stroke=C_AGV, sw=1.4, dash="4 3", layer="over")

    # 4: the list
    at, rect = panel(3)
    base(at, rect, hit_edges=HIT_EDGES, hit_poses=HIT_POSES)

    legend_block(d, 40, top + row_h[0] + row_h[1] + gap + 18, width, [
        ("box", C_TRAY, "tray at P1"),
        ("box", C_HIT, "AGV shape that overlaps it"),
        ("fill", tint(C_HIT, 0.45), "the overlap"),
        ("dashbox", C_AGV, "AGV shape that does not"),
        ("dashbox", T.violet, "AGV shape for a drive"),
        ("line", C_HIT, "listed edge"),
    ], title=None)
    return d


# ------------------------------------------------------------------------------------------------
# Figure 2: lookup against on the fly (log scale)
# ------------------------------------------------------------------------------------------------

def fig_lookup_vs_fly() -> Doc:
    d = Doc("02_lookup_vs_on_the_fly", "Cost of one query on Arkona, by method",
            "Nanoseconds per query on a log scale. List queries on the fly are estimates.")
    lab_w = 300
    x0 = 40 + lab_w + 16
    width = 520

    def xs(ns):
        return x0 + math.log10(ns) / 5 * width

    groups = [
        ("List query: everything that collides with one (resource, location, resource)", [
            ("main: hash sets returned by copy", 797, 797, C_OLD, False, ""),
            ("This PR: flat lists, returned as views", 25, 32, C_NEW, False, ""),
            ("On the fly, cached shapes, broad phase", 35000, 35000, C_FLY, True, "~35 µs, estimate"),
            ("On the fly, cached shapes, all locations", 90000, 90000, C_FLY, True, "~90 µs, estimate"),
        ]),
        ("Pair query: does this pair collide? (collision found)", [
            ("main: copies a hash set, then find", 1250, 1310, C_OLD, False, ""),
            ("main's maps read by reference (no copy)", 373, 373, C_ALT, False, ""),
            ("This PR: binary search in a flat list", 127, 150, C_NEW, False, ""),
            ("Bit matrix (96 MB resident, not chosen)", 8.8, 8.8, C_ALT, False, ""),
            ("On the fly, the generator's own calls", 1742, 1742, C_FLY, False, ""),
            ("On the fly, shapes cached per location", 369, 369, C_FLY, False, ""),
        ]),
    ]
    y = 40
    row_h = 30
    rows_top = None
    for title, rows in groups:
        heading(d, 40, y, title, color=T.fg2)
        y += 24
        rows_top = rows_top or y
        for label, lo, hi, color, estimate, note in rows:
            cy = y + row_h / 2
            d.text(x0 - 14, cy, label, size=12.5, fill=T.fg2, anchor="end")
            mid = math.sqrt(lo * hi)
            bx1 = xs(mid)
            fill = tint(color, 0.18) if estimate else color
            el = (f'<path d="M{x0:.1f} {cy - 7:.1f} H{bx1 - 4:.1f} Q{bx1:.1f} {cy - 7:.1f} {bx1:.1f} {cy - 3:.1f} '
                  f'V{cy + 3:.1f} Q{bx1:.1f} {cy + 7:.1f} {bx1 - 4:.1f} {cy + 7:.1f} H{x0:.1f} Z" fill="{fill}"'
                  + (f' stroke="{color}" stroke-width="1.3" stroke-dasharray="4 3"' if estimate else "") + "/>")
            value = note or (f"{lo:,.0f}–{hi:,.0f} ns" if lo != hi else
                             (f"{lo:,.1f} ns" if lo < 10 else f"{lo:,.0f} ns"))
            tip(d, el, f"{label}: {value}", BBox(x0, cy - 7, bx1, cy + 7))
            if lo != hi:
                d.line(xs(lo), cy, xs(hi), cy, stroke=T.fg, sw=1.4, layer="over")
                for v in (lo, hi):
                    d.line(xs(v), cy - 5, xs(v), cy + 5, stroke=T.fg, sw=1.4, layer="over")
            d.text(xs(hi) + 8, cy, value, size=11.5, family="mono", fill=T.fg2)
            y += row_h
        y += 18
    # axis
    axis_y = y - 8
    for k, lab in enumerate(["1 ns", "10 ns", "100 ns", "1 µs", "10 µs", "100 µs"]):
        x = x0 + k / 5 * width
        d.line(x, rows_top - 34, x, axis_y, stroke=T.grid, sw=1, layer="bg")
        d.text(x, axis_y + 14, lab, size=11, family="mono", fill=T.muted, anchor="middle")
    d.line(x0, axis_y, x0 + width, axis_y, stroke=T.border, sw=1)
    legend_block(d, 40, axis_y + 34, lab_w + 16 + width + 90, [
        ("fill", C_OLD, "main before this PR"), ("fill", C_NEW, "this PR"),
        ("fill", C_ALT, "other table layouts measured"), ("fill", C_FLY, "computed on the fly"),
        ("dashbox", C_FLY, "estimate from measured parts"),
    ], title=None)
    return d


# ------------------------------------------------------------------------------------------------
# Figure 3: storage before and after
# ------------------------------------------------------------------------------------------------

def cells(d: Doc, x, y, values, *, w=34, h=26, color=T.fg2, fill=T.bg, stroke=T.border, size=11.5,
          highlight=(), hcolor=T.red):
    for i, v in enumerate(values):
        hot = i in highlight
        d.rect(x + i * w, y, w, h, fill=tint(hcolor, 0.14) if hot else fill, stroke=hcolor if hot else stroke,
               sw=1.2 if hot else 1)
        d.text(x + i * w + w / 2, y + h / 2, str(v), size=size, family="mono", fill=hcolor if hot else color,
               anchor="middle", weight=600 if hot else 400)
    return BBox(x, y, x + len(values) * w, y + h)


def toy_map(d: Doc, x0, y0, m, *, hits=False, edge_numbers=False, labels=True):
    """The toy layout with the tray at P1. Returns at(point) -> px. Map spans x -2.3..11.9 m, y -1.4..4.0 m."""
    ox, oy = x0 + 2.3 * m, y0 + 1.4 * m

    def at(p):
        return ox + p[0] * m, oy + p[1] * m

    for a, b in UNDIRECTED:
        hit = hits and EDGES.index((a, b)) in HIT_EDGES
        (x1, y1), (x2, y2) = at(POSES[a]), at(POSES[b])
        d.line(x1, y1, x2, y2, stroke=C_HIT if hit else T.border, sw=3 if hit else 1.4, layer="edges")
        if edge_numbers:
            i = EDGES.index((a, b))
            mx, my = (x1 + x2) / 2, (y1 + y2) / 2
            if y1 == y2:
                d.text(mx, my - 9, f"{i},{i + 1}", size=10, family="mono", fill=T.violet, anchor="middle",
                       layer="top", halo=T.bg_deep)
            else:
                d.text(mx + 5, my, f"{i},{i + 1}", size=10, family="mono", fill=T.violet, layer="top",
                       halo=T.bg_deep)
    r = TRAY_AT_REF
    d.rect(ox + r[0] * m, oy + r[1] * m, (r[2] - r[0]) * m, (r[3] - r[1]) * m, rx=2, fill=tint(C_TRAY, 0.22),
           stroke=C_TRAY, sw=1.4)
    for i, p in enumerate(POSES):
        x, y = at(p)
        hit = hits and i in HIT_POSES
        d.circle(x, y, 4, fill=C_HIT if hit else T.bg, stroke=C_HIT if hit else T.fg2, sw=1.4, layer="top")
        if labels:
            d.text(x - 7, y + (12 if i < 4 else -11), f"P{i}", size=10.5, family="mono", weight=600,
                   fill=C_HIT if hit else T.fg2, anchor="end", layer="top", halo=T.bg_deep)
    return at


def zoom(d: Doc, a: BBox, b: BBox, color=T.sky):
    """Shaded funnel from the bottom of cell a to the top of strip b."""
    d.polygon([(a.x0, a.y1), (a.x1, a.y1), (b.x1, b.y0), (b.x0, b.y0)], fill=tint(color, 0.07), layer="bg")
    d.line(a.x0, a.y1, b.x0, b.y0, stroke=tint(color, 0.5), sw=1, dash="3 3", layer="bg")
    d.line(a.x1, a.y1, b.x1, b.y0, stroke=tint(color, 0.5), sw=1, dash="3 3", layer="bg")


def strip(d: Doc, x, y, w, labels, *, hot=None, h=30, size=11, subs=None, color=T.sky):
    """Equal cells across width w. Returns the cell boxes."""
    cw = w / len(labels)
    boxes = []
    for i, lab in enumerate(labels):
        on = i == hot
        d.rect(x + i * cw, y, cw, h, fill=tint(color, 0.16) if on else T.bg, stroke=color if on else T.border_soft,
               sw=1.4 if on else 1)
        d.text(x + i * cw + cw / 2, y + (h / 2 if not subs else h / 2 - 6), lab, size=size, family="mono",
               weight=600 if on else 400, fill=color if on else T.fg2, anchor="middle")
        if subs:
            d.text(x + i * cw + cw / 2, y + h / 2 + 8, subs[i], size=10, fill=T.muted, anchor="middle")
        boxes.append(BBox(x + i * cw, y, x + (i + 1) * cw, y + h))
    return boxes


def band(d: Doc, y, n, text):
    num_badge(d, 52, y, n, T.fg2)
    d.text(70, y, text, size=14, weight=600, fill=T.fg)


def fig_layouts() -> Doc:
    d = Doc("03_layout_memory_file", "From the layout to memory to the file",
            "How the toy layout's poses and edges are numbered, how the list of one key is found among all lists, "
            "what its numbers mean, and where the same numbers sit in the cache file.")
    x0, SW = 40, 760                       # strips on the left
    nx, nw = x0 + SW + 28, 302              # explanation column on the right
    W = nx + nw - x0
    n_off, n_ent = len(TOY_OFFSETS), len(TOY_INDICES)
    per_r, per_l = 2 * TOY_L * TOY_R, 2 * TOY_R
    r_ref, c_ref = 2, 3
    tray_first = r_ref * per_r
    loc_first = tray_first + REF_POSE * per_l
    e_ref = 16
    e_first = tray_first + (TOY_P + e_ref) * per_l
    o0, o1, o2 = TOY_OFFSETS[TOY_LIST:TOY_LIST + 3]

    def explain(y, n, title, body):
        num_badge(d, nx + 10, y + 8, n, T.sky, r=9)
        d.text(nx + 26, y + 8, title, size=12.5, weight=600, fill=T.fg)
        lines = wrap(body, nw - 4, 11.5, "sans", 400)
        d.text_lines(nx, y + 22, lines, size=11.5, fill=T.fg2, lh=1.45)
        return y + 22 + len(lines) * 11.5 * 1.45

    # ---- band 1: numbering -------------------------------------------------------------------
    band(d, 40, 1, "The layout: every pose and every directed edge gets a number")
    d.rect(x0, 62, 440, 222, rx=10, fill=T.bg_deep, stroke=T.border_soft)
    at = toy_map(d, x0 + 20, 78, 28, edge_numbers=True)
    d.text(x0 + 14, 270, "Pn is pose n. Violet: the numbers of an edge's two directions.", size=11, fill=T.fg2)
    ax = x0 + 480
    d.text(ax, 76, "poses_", size=12.5, family="mono", weight=600, fill=T.fg)
    d.text(ax + 56, 76, f"vector<Pose>, {TOY_P} in vertex order", size=11.5, fill=T.muted)
    pose_cells = strip(d, ax, 88, 8 * 50, [f"P{i}" for i in range(TOY_P)], hot=REF_POSE, h=26, color=T.fg2)
    for i, c in enumerate(pose_cells):
        d.text(c.cx, c.y1 + 10, str(i), size=10, family="mono", fill=T.muted, anchor="middle")
    d.text(ax, 146, "edges_", size=12.5, family="mono", weight=600, fill=T.fg)
    d.text(ax + 56, 146, f"vector<Edge>, {TOY_E} in edge order (a->b is Pa->Pb)", size=11.5, fill=T.muted)
    edge_cells = []
    for row in range(2):
        labels = [f"{EDGES[i][0]}->{EDGES[i][1]}" for i in range(row * 10, row * 10 + 10)]
        cells_ = strip(d, ax, 158 + row * 44, 600, labels, h=26, size=10.5, color=T.violet,
                       hot=e_ref - 10 if row == 1 else None)
        for k, c in enumerate(cells_):
            d.text(c.cx, c.y1 + 10, str(row * 10 + k), size=10, family="mono", fill=T.muted, anchor="middle")
        edge_cells += cells_
    px_, py_ = at(POSES[REF_POSE])
    d.path(f"M{px_ + 5:.1f} {py_ - 4:.1f} C{px_ + 160:.1f} {py_ - 60:.1f} {ax - 60:.1f} {120:.1f} "
           f"{pose_cells[1].cx - 8:.1f} {pose_cells[1].y0 - 1:.1f}", stroke=T.fg2, sw=1.2, dash="4 3", layer="over",
           bbox=BBox(px_, 88, pose_cells[1].cx, py_))
    (ex1, ey1), (ex2, ey2) = at(POSES[2]), at(POSES[6])
    e16 = edge_cells[e_ref]
    lane = e16.y1 + 26
    d.polyline([(ex1 + 16, (ey1 + ey2) / 2 + 6), (ex1 + 16, lane), (e16.cx, lane), (e16.cx, e16.y1 + 16)],
               stroke=T.violet, sw=1.2, dash="4 3", radius=6, layer="over")
    d.arrowhead((e16.cx, e16.y1 + 15), (e16.cx, lane), kind="filled", color=T.violet, size=7)
    lines = wrap("The constructor walks the garage graph once: its vertices become poses_ and its edges become "
                 "edges_, numbered in graph order. pose_indices_ and edge_indices_ map a Pose or an Edge back to "
                 f"its number. A location number l is a pose's number, or P + an edge's number: edge {e_ref} "
                 f"(P2->P6) is location {TOY_P} + {e_ref} = {TOY_P + e_ref}.", 600, 11.5, "sans", 400)
    d.text_lines(ax, 268, lines, size=11.5, fill=T.fg2, lh=1.45)

    # ---- band 2: memory ------------------------------------------------------------------------
    y = 352
    band(d, y, 2, "In memory: every list, in key order, in two flat arrays")
    d.text(nx, y, "Filled by BuildLists, or by Load from the file", size=11.5, fill=T.muted)
    y += 34
    # the names in the list formula, with the toy values
    n_lists = n_off - 1
    assert n_lists == 2 * TOY_R * TOY_L * TOY_R and TOY_OFFSETS[-1] == n_ent
    lg_y = y - 16
    d.rich(x0 + 14, y + 2, [("The names in the formula  ", "sans", 600, T.fg),
                            ("list = 2·((r·L + l)·R + c)", "mono", 600, T.sky)], size=13)
    col_w = (W - 28) / 2
    groups = [
        ("Sizes: the same for every query, stored in the header", [
            ("R", f"= {TOY_R}", "resources: BAY_ODP, TRAY_LEGS, TRAY, AGV, PAYLOAD"),
            ("P", f"= {TOY_P}", "poses, poses_.size()"),
            ("L", f"= {TOY_L}", f"locations: the P poses, then the {TOY_E} edges"),
        ]),
        ("The key: what one query asks, here Query(TRAY, AGV, P1)", [
            ("r", f"= {r_ref}", "reference resource, the one standing at the location: TRAY"),
            ("l", f"= {REF_POSE}", "location: a pose's number, or P + an edge's number: P1"),
            ("c", f"= {c_ref}", "candidate resource, the one asked about: AGV"),
        ]),
    ]
    for k, (head, rows) in enumerate(groups):
        gx = x0 + 14 + k * (col_w + 14)
        d.text(gx, y + 26, head, size=11, weight=600, fill=T.muted)
        for i, (sym, val, meaning) in enumerate(rows):
            d.rich(gx, y + 46 + i * 19, [(sym, "mono", 700, T.sky), (f" {val:<5}", "mono", 600, T.violet),
                                         (meaning, "sans", 400, T.fg2)], size=11.5)
    lg_lines = wrap(f"The 2 is the two lists of every key, pose numbers first, then edge numbers. So there are "
                    f"2·R·L·R = 2·{TOY_R}·{TOY_L}·{TOY_R} = {n_lists:,} lists, and list_offsets_ has one entry more, "
                    f"{n_off:,}: list n ends where list n+1 starts, at offsets[n+1], so the last list needs an end "
                    f"too. offsets[{n_lists:,}] = {n_ent:,}, the length of collision_indices_.",
                    W - 28, 11.5, "sans", 400)
    d.text_lines(x0 + 14, y + 112, lg_lines, size=11.5, fill=T.fg2, lh=1.45)
    lg_end = y + 112 + len(lg_lines) * 11.5 * 1.45 + 4
    d.rect(x0, lg_y, W, lg_end - lg_y, rx=10, fill=T.bg_deep, stroke=T.border_soft, layer="under")

    # the members: type, length, and what a position and a value mean
    ty = lg_end + 22
    d.text(x0, ty + 8, "The members of CollisionTable: what a position holds and what its value means",
           size=13, weight=600, fill=T.fg)
    cols = [("member", 138, "mono"), ("C++ type", 226, "mono"), ("toy length", 66, "sans"),
            ("position (index)", 280, "sans"), ("value", W - 138 - 226 - 66 - 280, "sans")]
    rows = [
        ("poses_", "vector<Pose>", f"{TOY_P}", f"a pose number, 0 to {TOY_P - 1}",
         "that pose, a GaragePoseMsg", T.fg2),
        ("edges_", "vector<Edge>, Edge = array<Pose, 2>", f"{TOY_E}", f"an edge number, 0 to {TOY_E - 1}",
         "that directed edge: its start and end pose", T.fg2),
        ("pose_indices_", "unordered_map<Pose, uint16_t>", f"{TOY_P}", "keyed by a Pose",
         "its pose number: the inverse of poses_", T.fg2),
        ("edge_indices_", "unordered_map<Edge, uint16_t>", f"{TOY_E}", "keyed by an Edge",
         "its edge number: the inverse of edges_", T.fg2),
        ("list_offsets_", "vector<uint32_t>", f"{n_off:,}",
         "a list number n = 2·((r·L + l)·R + c), +1 for the edge list: one key and one kind",
         f"where list n starts in collision_indices_: a position, 0 to {n_ent:,}. Not a pose or an edge.", C_NEW),
        ("collision_indices_", "vector<uint16_t>  (LocationIndex)", f"{n_ent:,}",
         "an entry of some list; list_offsets_ says which list owns it",
         "a candidate location: a pose number in a pose list, an edge number in an edge list", C_NEW),
    ]
    hy0 = ty + 26
    cx_ = [x0]
    for _, w, _ in cols[:-1]:
        cx_.append(cx_[-1] + w)
    for (head, _, _), cx in zip(cols, cx_):
        d.text(cx + 8, hy0 + 10, head, size=11, weight=600, fill=T.muted)
    ry = hy0 + 22
    d.line(x0, ry, x0 + W, ry, stroke=T.border, sw=1)
    for row in rows:
        *vals, col = row
        wrapped = [wrap(v, w - 14, 11.5, fam, 600 if k == 0 else 400) for k, (v, (_, w, fam)) in
                   enumerate(zip(vals, cols))]
        rh = max(len(w_) for w_ in wrapped) * 11.5 * 1.4 + 12
        if col is C_NEW:
            d.rect(x0, ry, W, rh, fill=tint(C_NEW, 0.06), layer="under")
        for k, (lines_, cx) in enumerate(zip(wrapped, cx_)):
            fam = cols[k][2]
            d.text_lines(cx + 8, ry + 6, lines_, size=11.5, lh=1.4, family=fam, weight=600 if k == 0 else 400,
                         fill=T.fg if k == 0 else (col if k == 1 else T.fg2))
        ry += rh
        d.line(x0, ry, x0 + W, ry, stroke=T.border_soft, sw=1)
    note = wrap("Two integer widths, not one. Offsets are uint32_t because they count entries of the whole table, "
                "about 12 million on Arkona, far past 65,535. Indices are uint16_t because each counts only the poses, or "
                "only the edges, of one layout: at most 65,536 of each. A pose number and an edge number can be "
                "equal; the list they sit in says which one it is. Resources are CollisionEntityId (uint8_t) and "
                "are never stored: they only pick the list. In terms of (r1, p1, r2, p2): the position n in "
                "list_offsets_ fixes r1 = r, p1 = l, r2 = c and whether p2 is a pose or an edge; the p2 values are "
                "the uint16_t entries of that list.", W - 16, 11.5, "sans", 400)
    d.text_lines(x0 + 8, ry + 10, note, size=11.5, lh=1.45, fill=T.fg2)
    y = ry + 10 + len(note) * 11.5 * 1.45 + 40
    d.rich(x0, y, [("list_offsets_", "mono", 600, T.fg),
                   (f"  uint32 x {n_off:,} = 2·R·L·R + 1: list n is collision_indices_[offsets[n], offsets[n+1])",
                    "sans", 400, T.muted)], size=12)
    ya = y + 14
    lvl_a = strip(d, x0, ya, SW, [f"r = {i}  {RESOURCE_NAMES[i]}" for i in range(TOY_R)], hot=r_ref, h=40,
                  subs=[f"lists {i * per_r}-{(i + 1) * per_r - 1}" for i in range(TOY_R)], size=10.5)
    explain(ya - 8, 1, "Reference resource",
            f"Each owns L·R·2 = {per_r} lists. TRAY is r = {r_ref}, so its lists are {tray_first} to "
            f"{tray_first + per_r - 1}, and its numbers fill collision_indices_[{TOY_OFFSETS[tray_first]:,}, "
            f"{TOY_OFFSETS[tray_first + per_r]:,}).")

    yb = ya + 40 + 62
    loc_labels = [f"P{i}" for i in range(TOY_P)] + [f"e{i}" for i in range(TOY_E)]
    lvl_b = strip(d, x0, yb, SW, loc_labels, hot=REF_POSE, h=28, size=9.5)
    eb = lvl_b[TOY_P + e_ref]
    d.rect(eb.x0, eb.y0, eb.w, eb.h, fill="none", stroke=T.violet, sw=1.6, layer="over")
    d.text(eb.cx, eb.y1 + 11, f"l={TOY_P + e_ref}", size=9.5, family="mono", fill=T.violet, anchor="middle")
    d.text(lvl_b[REF_POSE].cx, lvl_b[REF_POSE].y1 + 11, "l=1", size=9.5, family="mono", fill=T.sky,
           anchor="middle")
    zoom(d, lvl_a[r_ref], BBox(x0, yb, x0 + SW, yb + 28))
    explain(yb - 22, 2, "Reference location",
            f"Inside TRAY, each of the {TOY_L} locations owns R·2 = {per_l} lists, poses first. P1 is l = 1: "
            f"{tray_first} + 1·{per_l} = lists {loc_first} to {loc_first + per_l - 1}. Edge {e_ref} (violet) is "
            f"l = {TOY_P + e_ref}: lists {e_first} to {e_first + per_l - 1}.")

    yc = yb + 28 + 62
    lvl_c = strip(d, x0, yc, SW, [f"c = {i}  {RESOURCE_NAMES[i]}" for i in range(TOY_R)], hot=c_ref, h=40,
                  subs=[f"lists {loc_first + 2 * i}, {loc_first + 2 * i + 1}" for i in range(TOY_R)], size=10.5)
    zoom(d, lvl_b[REF_POSE], BBox(x0, yc, x0 + SW, yc + 40))
    explain(yc - 8, 3, "Candidate resource",
            f"Inside P1, each candidate owns 2 lists. AGV is c = {c_ref}: {loc_first} + {c_ref}·2 = lists "
            f"{TOY_LIST} and {TOY_LIST + 1}. In one formula: 2·((r·L + l)·R + c).")

    yd = yc + 40 + 56
    lvl_d = strip(d, x0, yd, SW, [f"list {TOY_LIST}: poses", f"list {TOY_LIST + 1}: edges"], h=40, size=12,
                  subs=[f"offsets[{TOY_LIST}] = {o0:,} to offsets[{TOY_LIST + 1}] = {o1:,}",
                        f"offsets[{TOY_LIST + 1}] = {o1:,} to offsets[{TOY_LIST + 2}] = {o2:,}"], color=C_NEW)
    zoom(d, lvl_c[c_ref], BBox(x0, yd, x0 + SW, yd + 40))
    explain(yd - 8, 4, "Two lists per key",
            f"List {TOY_LIST} holds pose numbers and {TOY_LIST + 1} edge numbers. Three neighbouring offsets bound "
            f"both: {o0:,}, {o1:,} and {o2:,}.")

    ye = yd + 40 + 64
    d.rich(x0 + 70, ye - 34, [("collision_indices_", "mono", 600, T.fg),
                         (f"  uint16 x {n_ent:,}, sorted in each list", "sans", 400, T.muted)], size=12,
           halo=T.bg)
    n_cells = 2 + len(HIT_POSES) + len(HIT_EDGES)
    cw = 40
    ex = x0 + 70
    cells(d, ex, ye, ["…"], w=cw)
    cells(d, ex + cw, ye, HIT_POSES, w=cw, highlight=range(len(HIT_POSES)), hcolor=T.red)
    cells(d, ex + cw * (1 + len(HIT_POSES)), ye, HIT_EDGES, w=cw, highlight=range(len(HIT_EDGES)), hcolor=T.violet)
    cells(d, ex + cw * (n_cells - 1), ye, ["…"], w=cw)
    starts = [ex + cw, ex + cw * (1 + len(HIT_POSES)), ex + cw * (1 + len(HIT_POSES) + len(HIT_EDGES))]
    for sx, idx in zip(starts, (o0, o1, o2)):
        d.text(sx, ye - 8, f"[{idx:,}]", size=10, family="mono", fill=T.fg2, anchor="middle", layer="top",
               halo=T.bg)
    zoom(d, lvl_d[0], BBox(starts[0], ye, starts[1], ye + 26), color=T.red)
    zoom(d, lvl_d[1], BBox(starts[1], ye, starts[2], ye + 26), color=T.violet)
    d.text(ex - 10, ye + 13, "value", size=10.5, family="mono", fill=T.muted, anchor="end")
    # what the numbers mean
    yn = ye + 26 + 14
    names = [f"P{i}" for i in HIT_POSES] + [f"{EDGES[i][0]}->{EDGES[i][1]}" for i in HIT_EDGES]
    for k, name in enumerate(names):
        cx = starts[0] + k * cw + cw / 2
        col = T.red if k < len(HIT_POSES) else T.violet
        d.line(cx, ye + 27, cx, yn - 1, stroke=tint(col, 0.6), sw=1)
        d.rect(cx - cw / 2 + 1, yn, cw - 2, 24, rx=3, fill=T.bg, stroke=tint(col, 0.6), sw=1)
        d.text(cx, yn + 12, name, size=9.5, family="mono", fill=col, anchor="middle")
    d.text(ex - 10, yn + 12, "means", size=10.5, family="mono", fill=T.muted, anchor="end")
    d.text(starts[0], yn + 40, "poses_[0..2]", size=10.5, family="mono", fill=T.red)
    d.text(starts[1], yn + 40, "edges_[0..5] and edges_[12..17], from band 1", size=10.5, family="mono",
           fill=T.violet)
    explain(ye - 30, 5, "The numbers",
            f"collision_indices_[{o0:,}, {o2:,}) holds {len(HIT_POSES)} pose numbers, then {len(HIT_EDGES)} edge "
            "numbers. Each names an entry of poses_ or edges_ from band 1: this is the answer of figure 1, card 4.")

    # ---- band 3: the file ------------------------------------------------------------------------
    y3 = yn + 92
    band(d, y3, 3, "On disk")
    d.text(nx, y3, "Written by Save, read back by Load", size=11.5, fill=T.muted)
    yf = y3 + 40
    parts = [("header", f"0 to {HEADER - 1}", 140, T.violet),
             ("list_offsets_", f"{FILE_OFFSETS_AT:,} to {FILE_INDICES_AT - 1:,}", 220, C_NEW),
             ("collision_indices_", f"{FILE_INDICES_AT:,} to {FILE_CHECKSUM_AT - 1:,}", 320, C_NEW),
             ("checksum", f"{FILE_CHECKSUM_AT:,}+", 80, T.violet)]
    boxes = {}
    xx = x0
    for name, rng, w, col in parts:
        d.rect(xx, yf, w, 40, fill=tint(col, 0.08), stroke=tint(col, 0.6), sw=1.1)
        d.text(xx + w / 2, yf + 20, name, size=11.5, family="mono", weight=600, fill=T.fg, anchor="middle")
        d.text(xx + w / 2, yf + 54, "bytes " + rng, size=10, family="mono", fill=T.muted, anchor="middle")
        boxes[name] = BBox(xx, yf, xx + w, yf + 40)
        xx += w
    ob, ib = boxes["list_offsets_"], boxes["collision_indices_"]
    tx_off = ob.x0 + ob.w * TOY_LIST / n_off
    tx_ind = ib.x0 + ib.w * o0 / n_ent
    for tx, mark in [(tx_off, ob), (tx_ind, ib)]:
        d.line(tx, mark.y0 - 4, tx, mark.y1 + 4, stroke=T.red, sw=1.8, layer="over")
    green_x = lvl_d[0].x0 + 6
    d.polyline([(green_x, lvl_d[0].y1), (green_x, yf - 22), (tx_off, yf - 22), (tx_off, ob.y0 - 3)], stroke=C_NEW,
               sw=1.2, dash="3 3", radius=5, layer="over")
    d.text(tx_off + 6, yf - 9, f"offsets[{TOY_LIST}]: byte {HEADER + 4 * TOY_LIST:,}", size=10, family="mono",
           fill=C_NEW, layer="top", halo=T.bg)
    d.polyline([(starts[0] - 6, ye + 20), (starts[0] - 6, yf - 32), (tx_ind, yf - 32), (tx_ind, ib.y0 - 3)],
               stroke=T.red, sw=1.2, dash="3 3", radius=5, layer="over")
    d.text(tx_ind + 6, yf - 9, f"indices[{o0:,}]: byte {FILE_INDICES_AT + 2 * o0:,}", size=10, family="mono",
           fill=T.red, layer="top", halo=T.bg)
    # header values
    hv = [("magic", "VCTB", ""), ("format", "1", ""), ("identity", "hash", "(figure 7)"),
          ("resources", str(TOY_R), "R"), ("poses", str(TOY_P), "poses_.size()"),
          ("edges", str(TOY_E), "edges_.size()"), ("offsets", f"{n_off:,}", "list_offsets_.size()"),
          ("entries", f"{n_ent:,}", "collision_indices_.size()")]
    hy = yf + 80
    heading(d, x0, hy, "The header's eight fields")
    for k, (name, value, src) in enumerate(hv):
        hx, hyy = x0 + (k % 2) * 380, hy + 20 + (k // 2) * 19
        d.rich(hx, hyy, [(f"{name} ", "sans", 400, T.muted), (value, "mono", 600, T.violet)]
               + ([(("  " if src.startswith("(") else "  = ") + src, "mono", 400, T.fg2)] if src else []),
               size=11.5)
    explain(yf - 8, 6, "The file",
            "The header says which table the file holds: Load checks the identity and the counts against the table "
            "being built before reading anything else (figure 10). The two arrays follow unchanged, then an FNV-1a "
            "checksum (boost::hash2::fnv1a_64) of every byte before it. Load reads each array straight into its vector.")
    # what is not in the file
    yc2 = hy + 20 + 4 * 19 + 14
    box(d, x0, yc2, W, "Not in the file: poses_, edges_, pose_indices_ and edge_indices_",
        "The constructor rebuilds them from the graph at every start, in the same order, and the identity hashes "
        "every pose and edge in that order. A file is therefore only read against the numbering it was written "
        "with: a layout whose numbering differs gets another file name.", accent=T.amber, fill=tint(T.amber, 0.05))
    return d


def fig_one_query() -> Doc:
    d = Doc("04_one_query", "One list query through map, memory and file",
            "Query(TRAY, AGV, P1) step by step: from the key on the map to the numbers in memory and the bytes in "
            "the file, and back to poses and edges on the map.")
    x0, W = 40, 1080
    o0, o1, o2 = TOY_OFFSETS[TOY_LIST:TOY_LIST + 3]

    for k, (title, hits) in enumerate([("The key: a TRAY at P1. Where may an AGV not be?", False),
                                       ("The answer: CollisionLocations { poses, edges }", True)]):
        px0 = x0 + k * (W - 420)
        d.rect(px0, 40, 420, 190, rx=10, fill=T.bg_deep, stroke=T.border_soft)
        d.text(px0 + 14, 60, title, size=12.5, weight=600, fill=T.fg)
        toy_map(d, px0 + 20, 82, 26, hits=hits)
    code(d, x0 + 440, 96, W - 880, [[("Query(", T.fg, 400), ("TRAY", C_TRAY, 600), (", ", T.fg, 400),
                                    ("AGV", C_AGV, 600), (", P1)", T.fg, 400)]], size=12.5)
    arrow(d, [(x0 + 430, 170), (x0 + W - 430, 170)], color=T.fg2)
    d.text(x0 + W / 2, 186, "steps 1 to 5 below", size=11, fill=T.muted, anchor="middle")

    y = 262
    desc_w, vx = 330, x0 + 380
    state = {"y": y}

    def step(n, title, body, h):
        y = state["y"]
        d.rect(x0, y, W, h, rx=10, fill=T.card, stroke=T.border_soft)
        num_badge(d, x0 + 20, y + 20, n, T.sky)
        d.text(x0 + 38, y + 20, title, size=13, weight=600, fill=T.fg)
        d.text_lines(x0 + 16, y + 40, wrap(body, desc_w - 20, 11.5, "sans", 400), size=11.5, fill=T.fg2, lh=1.45)
        state["y"] = y + h + 14
        return BBox(x0, y, x0 + W, y + h)

    s1 = step(1, "Number the reference location", "pose_indices_ turns the Pose P1 into its number. An unknown "
              "location returns empty views here.", 84)
    code(d, vx, s1.y0 + 16, 480, [[("pose_indices_.find(P1)", T.fg, 400), (" -> ", T.muted, 400),
                                   ("1", T.sky, 600)]], size=12)
    s2 = step(2, "Compute the list number", "Lists are in key order: reference resource, reference location, "
              "candidate resource, then poses before edges.", 84)
    code(d, vx, s2.y0 + 16, 690, [[("2 · ((r · L + l) · R + c)", T.fg, 400),
                                   (f" = 2 · ((2 · {TOY_L} + 1) · {TOY_R} + 3) = ", T.muted, 400),
                                   (str(TOY_LIST), T.sky, 600), (f"; edges: {TOY_LIST + 1}", T.muted, 400)]],
         size=12)
    s3 = step(3, "Read three offsets", f"Offsets {TOY_LIST} to {TOY_LIST + 2} bound both lists. In the file they "
              f"are the 12 bytes from {HEADER + 4 * TOY_LIST:,}.", 98)
    labels = [f"{TOY_OFFSETS[TOY_LIST - 1]:,}", f"{o0:,}", f"{o1:,}", f"{o2:,}", f"{TOY_OFFSETS[TOY_LIST + 3]:,}"]
    cells(d, vx, s3.y0 + 22, labels, w=80, highlight=(1, 2, 3), hcolor=C_NEW)
    for i in range(5):
        d.text(vx + 80 * i + 40, s3.y0 + 14, f"[{TOY_LIST - 1 + i}]", size=10, family="mono", fill=T.muted,
               anchor="middle")
    chip(d, vx + 120, s3.y0 + 70, f"file bytes {HEADER + 4 * TOY_LIST:,} to {HEADER + 4 * TOY_LIST + 11:,}",
         T.violet, size=10.5)
    d.text(vx, s3.y0 + 70, "list_offsets_", size=11, family="mono", fill=T.muted)
    s4 = step(4, "Read the indices between them", f"{o1 - o0} pose numbers, then {o2 - o1} edge numbers. A pair "
              "query stops here with a binary search for one number.", 98)
    cw = 38
    cells(d, vx, s4.y0 + 22, HIT_POSES, w=cw, highlight=range(len(HIT_POSES)), hcolor=T.red)
    cells(d, vx + cw * len(HIT_POSES), s4.y0 + 22, HIT_EDGES, w=cw, highlight=range(len(HIT_EDGES)),
          hcolor=T.violet)
    for i, idx in [(0, o0), (len(HIT_POSES), o1)]:
        d.text(vx + cw * i, s4.y0 + 14, f"[{idx:,}]", size=10, family="mono", fill=T.muted, anchor="middle")
    d.text(vx, s4.y0 + 70, "collision_indices_", size=11, family="mono", fill=T.muted)
    first = FILE_INDICES_AT + 2 * o0
    chip(d, vx + 160, s4.y0 + 70, f"file bytes {first:,} to {first + 2 * (o2 - o0) - 1:,}", T.violet,
         size=10.5)
    s5 = step(5, "Name them", "Each number indexes poses_ or edges_. The views hold the numbers and the arrays; "
              "nothing is copied.", 98)
    cells(d, vx, s5.y0 + 22, [f"P{i}" for i in HIT_POSES], w=cw, highlight=range(3), hcolor=T.red)
    names = [f"{EDGES[i][0]}->{EDGES[i][1]}" for i in HIT_EDGES]
    cells(d, vx + cw * 3 + 14, s5.y0 + 22, names, w=44, highlight=range(len(names)), hcolor=T.violet, size=10)
    d.text(vx, s5.y0 + 70, "poses_[0..2]", size=11, family="mono", fill=T.muted)
    d.text(vx + cw * 3 + 14, s5.y0 + 70, "edges_[...], a->b is Pa->Pb", size=11, family="mono", fill=T.muted)
    arrow(d, [(x0 + 210, 230), (x0 + 210, s1.y0)], color=T.sky)
    rx = x0 + W + 18
    arrow(d, [(x0 + W, s5.cy), (rx, s5.cy), (rx, 145), (x0 + W, 145)], color=T.sky)
    return d


# ---- before
    x, y, w = 40, 40, 440
    heading(d, x, y, "main: nested hash maps, ×4", color=C_OLD)
    levels = [
        ("unordered_map  reference resource ->", T.fg2),
        ("unordered_map  reference location ->", T.fg2),
        ("unordered_map  candidate resource ->", T.fg2),
        ("unordered_set  candidate locations", C_OLD),
    ]
    top = y + 22
    for k, (label, col) in enumerate(levels):
        inset = k * 18
        hh = 250 - k * 44
        d.rect(x + inset, top + k * 30, w - 2 * inset, hh, rx=8, fill=tint(C_OLD, 0.05 + 0.05 * k),
               stroke=tint(C_OLD, 0.6), sw=1.1)
        d.text(x + inset + 12, top + k * 30 + 15, label, size=12, family="mono", fill=col)
    # buckets inside the set
    for i in range(9):
        bx = x + 3 * 18 + 22 + (i % 9) * 34
        d.circle(bx, top + 90 + 50, 8, fill=T.bg, stroke=C_OLD, sw=1.1)
        d.line(bx, top + 148, bx + 8, top + 162, stroke=tint(C_OLD, 0.6), sw=1)
        d.circle(bx + 10, top + 166, 5, fill=tint(C_OLD, 0.4))
    d.text(x + 3 * 18 + 12, top + 190, "one heap node per entry, per direction", size=11.5, fill=T.muted)
    d.text(x, top + 270, "ppmap_  pemap_  epmap_  eemap_  (pose/edge × pose/edge)", size=11.5, family="mono",
           fill=T.fg2)
    bl = ["Each pair query copied a whole set, then searched it", "Misses were signalled by catching out_of_range",
          "On disk: one JSON file, parsed whole at start-up",
          "Arkona: 763 MB per process; 651 MB file; 11.5 s to load"]
    for i, s in enumerate(bl):
        d.circle(x + 5, top + 300 + i * 20, 2.5, fill=C_OLD)
        d.text(x + 14, top + 300 + i * 20, s, size=12, fill=T.fg2)

    # ---- after
    x2 = x + w + 60
    heading(d, x2, y, "this PR: dense indices, two flat arrays", color=C_NEW)
    rows = [
        ("poses_", "vector<Pose>", ["P0", "P1", "P2", "P3", "…"], "Arkona 510", T.fg2),
        ("edges_", "vector<Edge>", ["e0", "e1", "e2", "e3", "…"], "Arkona 1,336", T.fg2),
        ("list_offsets_", "vector<uint32_t>", ["0", "3", "15", "15", "…"], "2·R·L·R + 1 = 830,701 · 3.3 MB",
         C_NEW),
        ("collision_indices_", "vector<uint16_t>", ["0", "1", "2", "0", "1", "…"],
         "11,751,128 · 23.5 MB", C_NEW),
    ]
    yy = top + 6
    for name, typ, vals, note_, col in rows:
        d.rich(x2, yy, [(name, "mono", 600, col), ("  " + typ, "mono", 400, T.muted)], size=12.5)
        cells(d, x2, yy + 14, vals, color=col, stroke=tint(col, 0.6))
        d.text(x2 + len(vals) * 34 + 12, yy + 27, note_, size=11.5, family="mono", fill=T.muted)
        yy += 62
    d.rich(x2, yy, [("pose_indices_  edge_indices_", "mono", 600, T.fg2),
                    ("  hash maps Pose/Edge -> uint16 index", "mono", 400, T.muted)], size=12.5)
    al = ["Lists are read in place: a query returns two views", "A pair query is a binary search in one list",
          "On disk: the same two arrays, read straight into place", "Arkona: 26 MB per process; 27 MB file; 0.18 s"]
    for i, s in enumerate(al):
        d.circle(x2 + 5, top + 300 + i * 20, 2.5, fill=C_NEW)
        d.text(x2 + 14, top + 300 + i * 20, s, size=12, fill=T.fg2)
    d.line(x + w + 30, y - 6, x + w + 30, top + 370, stroke=T.border_soft, sw=1, dash="3 4")
    return d


# ------------------------------------------------------------------------------------------------
# Figure 4: addressing one list
# ------------------------------------------------------------------------------------------------

# ------------------------------------------------------------------------------------------------
# Figure 5: generator pipeline
# ------------------------------------------------------------------------------------------------

def fig_generator() -> Doc:
    d = Doc("05_generator", "How the table is built",
            "Footprints are placed once; candidates are picked by floor and enclosing circle; each pair is tested "
            "with the same rules as before.")
    x, w = 40, 430
    nx, nw = x + w + 40, 380
    stages = [
        (1, "Index the locations", "Graph vertices give the poses, graph edges the edges, each listed once, in "
         "graph order. Sizes are checked against the limits before any index is given.", T.fg2,
         "38_gramercy's graph holds one edge twice: the table lists it once, like the hash sets did."),
        (2, "Place every footprint once", "For each resource and location: a bounding circle and a shape. A "
         "move's shape is the convex hull of both ends; a turn in place is a 32-sided circle. The bay door "
         "exists only at bay poses and never on an edge.", T.amber,
         "Before: every polygon was rebuilt inside the innermost loop, for every pair."),
        (3, "One enclosing circle per location", "All footprints at a location share its centre, so one circle "
         "of the largest radius encloses them. The build stops if a centre differs.", T.amber, None),
        (4, "Hash the identity", "The placed footprints, locations, counts and versions give the cache file "
         "its name (figure 7).", T.violet, None),
        (5, "Pick the candidates", "Locations whose floors are compatible (one shared floor, or both on a "
         "VRC) and whose enclosing circles meet. Kept as two index lists: poses, then edges.", T.sky,
         "Exact: a location's own circles are all inside its enclosing circle, so no colliding pair is "
         "dropped here."),
        (6, "Test each candidate resource", "Skip bay door against bay door. Otherwise the bounding circles must "
         "meet, then the shapes must intersect. An edge reference also counts the test with the two edges "
         "exchanged.", T.sky, "Same rules and order of tests as main, so the answers are the same. The circle test is part "
         "of the rule, not only a shortcut: some shapes reach past their bounding circle."),
        (7, "Append to the flat lists", "One offset before each list, then the indices. Candidates are "
         "visited in index order, so every list comes out sorted.", T.green,
         "No nested maps, no sort pass, no second copy of the table."),
    ]
    y = 40
    boxes = {}
    for num, title, body, col, note_ in stages:
        b = box(d, x, y, w, title, body, accent=col, num=num)
        boxes[num] = b
        if note_:
            lines = wrap(note_, nw - 14, 12, "sans", 400)
            d.line(nx, b.y0 + 4, nx, b.y0 + 4 + len(lines) * 17.4 - 4, stroke=tint(col, 0.6), sw=2)
            d.text_lines(nx + 12, b.y0 + 4, lines, size=12, fill=T.fg2, lh=1.45)
        y = b.y1 + 22
    for a in range(1, 7):
        arrow(d, [(x + w / 2, boxes[a].y1), (x + w / 2, boxes[a + 1].y0)], color=T.muted)
    # loops
    # loop brackets with rotated labels
    for top, bottom, label, xx in [(5, 7, "for r in resources, for l in locations", x - 34),
                                   (6, 7, "for c in resources", x - 14)]:
        y0, y1 = boxes[top].y0, boxes[bottom].y1
        d.polyline([(xx + 8, y0), (xx, y0), (xx, y1), (xx + 8, y1)], stroke=T.muted, sw=1.3, radius=0)
        cx, cy = xx - 6, (y0 + y1) / 2
        d.raw(f'<text x="{cx:.1f}" y="{cy:.1f}" transform="rotate(-90 {cx:.1f} {cy:.1f})" text-anchor="middle" '
              f'dominant-baseline="middle" font-family="\'JetBrains Mono\', monospace" font-size="11" '
              f'fill="{T.muted}">{label}</text>', "labels", BBox(cx - 8, y0, cx + 4, y1))
        d.glyphs.setdefault(("mono", 400, "normal"), set()).update(label)
    # result band
    yb = y + 4
    d.rect(x, yb, nx + nw - x, 52, rx=8, fill=tint(C_NEW, 0.08), stroke=tint(C_NEW, 0.5))
    d.rich(x + 14, yb + 17, [("Arkona, cold start: ", "sans", 600, T.fg), ("100 s and 13 GB peak", "sans", 400,
                                                                          C_OLD),
                             ("  ->  ", "sans", 400, T.muted), ("9.5 s and 0.3 GB peak", "sans", 600, C_NEW)],
           size=13)
    d.text(x + 14, yb + 37, "The files it writes are byte-identical to those the previous generator wrote "
           "(550_w21st, 275_sunrise_b, 203_arkona_court).", size=12, fill=T.fg2)
    return d


# ------------------------------------------------------------------------------------------------
# Figure 6: broad phase and narrow phase
# ------------------------------------------------------------------------------------------------

def fig_phases() -> Doc:
    d = Doc("06_candidate_tests", "Three tests, cheapest first",
            "Enclosing circles pick candidate locations, bounding circles reject far resource pairs, shapes decide.")
    pw, gap, ph = 300, 24, 410
    tops = 40
    s = 16                                            # px per metre in panels 2 and 3
    r_tray = math.hypot(*TRAY) / 2 * s
    r_agv = math.hypot(*AGV) / 2 * s
    titles = [("1", "Candidate locations", "once per (r, l)"), ("2", "Bounding circles", "per resource pair"),
              ("3", "Shapes intersect", "per resource pair")]
    for k, (n, t, sub) in enumerate(titles):
        x = 40 + k * (pw + gap)
        d.rect(x, tops, pw, ph, rx=10, fill=T.bg_deep, stroke=T.border_soft)
        num_badge(d, x + 20, tops + 22, n, T.sky)
        d.text(x + 38, tops + 22, t, size=14, weight=600, fill=T.fg)
        d.text(x + pw - 14, tops + 22, sub, size=11, family="mono", fill=T.muted, anchor="end")

    def footer(x, lines):
        for i, ln in enumerate(lines):
            d.text(x + 14, tops + ph - 38 + i * 18, ln, size=11.5, fill=T.fg2)

    # panel 1: enclosing circles of locations
    cx0, cy0, r = 40 + pw / 2, tops + 195, 30
    others = [(-44, -25, None), (47, -12, None), (12, 51, None), (-50, 37, None), (75, 59, None),
              (-75, -53, None), (72, -62, None), (-24, 19, "floor 2")]
    for dx, dy, flag in others:
        x, y = cx0 + dx, cy0 + dy
        hit = math.hypot(dx, dy) < 2 * r and flag is None
        d.circle(x, y, r, fill=tint(T.sky, 0.10) if hit else "none", stroke=T.sky if hit else T.faint,
                 sw=1.3 if hit else 1, dash=None if hit else "4 3")
        d.circle(x, y, 3, fill=T.sky if hit else T.faint, layer="over")
        if flag:
            d.line(x - 5, y - 5, x + 5, y + 5, stroke=T.red, sw=1.6, layer="top")
            d.line(x - 5, y + 5, x + 5, y - 5, stroke=T.red, sw=1.6, layer="top")
            d.text(x - 30, y + 30, flag, size=11, family="mono", weight=600, fill=T.red, anchor="middle",
                   layer="top", halo=T.bg_deep)
    d.circle(cx0, cy0, r, fill=tint(T.amber, 0.18), stroke=T.amber, sw=2, layer="over")
    d.circle(cx0, cy0, 3.5, fill=T.amber, layer="top")
    d.text(cx0, cy0 - r - 9, "l", size=12, family="mono", weight=600, fill=T.amber, anchor="middle", layer="top",
           halo=T.bg_deep)
    footer(40, ["Kept: the circles meet and a floor is shared", "(or both locations are on a VRC)"])

    # panel 2: bounding circles of one resource pair
    x2 = 40 + pw + gap
    for row, (dist, ok) in enumerate([(62, True), (88, False)]):
        y = tops + 130 + row * 160
        d.text(x2 + 14, y - 66, "circles meet: go to 3" if ok else "circles apart: no collision", size=11.5,
               family="mono", weight=600, fill=C_NEW if ok else T.muted)
        ax = x2 + 30 + r_tray
        d.circle(ax, y, r_tray, fill=tint(C_TRAY, 0.12), stroke=C_TRAY, sw=1.4)
        d.circle(ax + dist, y, r_agv, fill=tint(C_AGV, 0.10), stroke=C_AGV, sw=1.4)
        d.text(ax - 6, y, "TRAY", size=11, family="mono", weight=600, fill=C_TRAY, anchor="middle", layer="top")
        d.text(ax + dist + 8, y, "AGV", size=11, family="mono", weight=600, fill=C_AGV, anchor="middle",
               layer="top")
    footer(x2, ["Squared distance against the squared sum", "of the radii: no geometry library"])

    # panel 3: shapes, with the circles that let the pair through
    x3 = 40 + 2 * (pw + gap)
    for row, (dx, dy, hit) in enumerate([(3.9, 2.25, False), (3.1, 1.0, True)]):
        y = tops + 120 + row * 160
        d.text(x3 + 14, y - 56, "overlap: list the index" if hit else "circles meet, shapes apart", size=11.5,
               family="mono", weight=600, fill=C_HIT if hit else T.muted)
        ax = x3 + 30 + r_tray
        bx, by = ax + dx * s, y + dy * s
        d.circle(ax, y, r_tray, fill="none", stroke=tint(C_TRAY, 0.45), sw=1, dash="3 3")
        d.circle(bx, by, r_agv, fill="none", stroke=tint(C_AGV, 0.45), sw=1, dash="3 3")
        tw_, th_ = TRAY[0] * s, TRAY[1] * s
        aw, ah = AGV[0] * s, AGV[1] * s
        d.rect(ax - tw_ / 2, y - th_ / 2, tw_, th_, rx=2, fill=tint(C_TRAY, 0.25), stroke=C_TRAY, sw=1.4)
        d.rect(bx - aw / 2, by - ah / 2, aw, ah, rx=2, fill=tint(C_HIT, 0.15) if hit else tint(C_AGV, 0.12),
               stroke=C_HIT if hit else C_AGV, sw=1.4, layer="over")
    footer(x3, ["boost::geometry::intersects on the shapes", "placed once in step 2 of figure 5"])
    return d


# ------------------------------------------------------------------------------------------------
# Figure 7: identity and file name
# ------------------------------------------------------------------------------------------------

def fig_identity() -> Doc:
    d = Doc("07_identity", "What the cache file's identity covers",
            "Inputs hashed into the 64-bit identity, the file name it gives, and what is deliberately not hashed.")
    x, w = 40, 380
    inputs = [
        ("kFormatVersion", "layout of the bytes in the file", T.violet),
        ("kCollisionRulesVersion", "raised by hand when a rule or shape code changes", T.violet),
        ("BOOST_VERSION", "the geometry library computing the shapes", T.violet),
        ("resource, pose and edge counts", "the dimensions of the table", T.fg2),
        ("every pose and edge", "node id and heading, in index order", T.fg2),
        ("every location's metadata", "floors, on a VRC, is a bay pose", T.fg2),
        ("every placed footprint", "bounding circle, shape kind, every ring vertex (bits of each double)", C_TRAY),
    ]
    y = 40
    heading(d, x, y, "Hashed, in this order")
    y += 20
    ends = []
    for name, desc, col in inputs:
        b = box(d, x, y, w, name, desc, accent=tint(col, 0.6), title_size=12.5, body_size=11.5,
                title_family="mono")
        ends.append(b)
        y = b.y1 + 8
    hx, hy = x + w + 90, (ends[0].y0 + ends[-1].y1) / 2 - 40
    hb = box(d, hx, hy, 190, "FNV-1a, 64 bits", "boost::hash2::fnv1a_64; the identity is 16 hex digits", accent=T.violet,
             fill=tint(T.violet, 0.06))
    for b in ends:
        arrow(d, [(b.x1, b.cy), (b.x1 + 45, b.cy), (b.x1 + 45, hb.cy), (hb.x0, hb.cy)], color=T.faint, sw=1.1)
    fx = hb.x1 + 50
    code(d, fx, hy - 30, 400, [
        "~/.cache/volley/",
        [("275_sunrise_b", T.fg, 400), ("_collision_table_", T.muted, 400)],
        [("5e0c9a3f1b7d2846", T.violet, 600), (".bin", T.fg, 400)],
        "// identity shown is an example",
    ], title="File name")
    arrow(d, [(hb.x1, hb.cy), (fx, hb.cy)], color=T.violet)
    code(d, fx, hy + 104, 400, [
        "identity, resource, pose and edge",
        "counts are also in the header and",
        "must match before the lists are read",
    ], title="Also checked on load")
    # changes and non-changes
    ny = ends[-1].y1 + 30
    cw = (fx + 400 - x - 20) / 2
    b1 = box(d, x, ny, cw, "Gives a new file", None, accent=C_NEW, fill=tint(C_NEW, 0.05), code=[
        "AGV, tray, leg or payload size changes",
        "a node moves, an edge is added",
        "a rule change with its version raised",
        "another Boost version",
    ])
    box(d, x + cw + 20, ny, cw, "Keeps the same file", None, accent=C_OLD, fill=tint(C_OLD, 0.05), code=[
        "a comment or unrelated edit in the YAML",
        "(the layout file's md5 is not hashed)",
        "a rule change WITHOUT a version bump:",
        "stale answers, so raise the version",
    ], h=b1.h)
    return d


# ------------------------------------------------------------------------------------------------
# Figure 8: file layout
# ------------------------------------------------------------------------------------------------

def fig_file_layout() -> Doc:
    d = Doc("08_file_layout", "The cache file, byte by byte",
            "A 56-byte header, the offsets, the indices and a trailing checksum, little-endian.")
    x, y = 40, 70
    bpx = 15.5
    fields = [("magic", "VCTB", 4, T.violet), ("format", "u32 = 1", 4, T.violet),
              ("identity", "u64", 8, T.violet), ("resources", "u64", 8, T.fg2), ("poses", "u64", 8, T.fg2),
              ("edges", "u64", 8, T.fg2), ("offset count", "u64", 8, T.fg2), ("entry count", "u64", 8, T.fg2)]
    heading(d, x, 40, "Header, 56 bytes, to scale")
    pos = 0
    for name, typ, n, col in fields:
        fx = x + pos * bpx
        d.rect(fx, y, n * bpx, 54, fill=tint(col, 0.08), stroke=tint(col, 0.6), sw=1.1)
        d.text(fx + n * bpx / 2, y + 19, name, size=11.5 if n > 4 else 10.5, weight=600, fill=T.fg,
               anchor="middle")
        d.text(fx + n * bpx / 2, y + 37, typ, size=10.5, family="mono", fill=T.muted, anchor="middle")
        d.text(fx, y - 9, str(pos), size=10.5, family="mono", fill=T.muted, anchor="middle")
        pos += n
    d.text(x + pos * bpx, y - 9, str(pos), size=10.5, family="mono", fill=T.muted, anchor="middle")

    y2 = y + 116
    heading(d, x, y2 - 26, "Body, not to scale (sizes for Arkona)")
    parts = [("list_offsets_", "u32 × offset count", "830,701 × 4 B = 3.3 MB", 230, C_NEW),
             ("collision_indices_", "u16 × entry count", "11,751,128 × 2 B = 23.5 MB", 450, C_NEW),
             ("checksum", "u64", "8 B", 88, T.violet)]
    px_ = x
    for name, typ, size_, wpx, col in parts:
        d.rect(px_, y2, wpx, 54, fill=tint(col, 0.08), stroke=tint(col, 0.6), sw=1.1)
        d.text(px_ + wpx / 2, y2 + 19, name, size=11.5, weight=600, family="mono", fill=T.fg, anchor="middle")
        d.text(px_ + wpx / 2, y2 + 37, typ, size=10.5, family="mono", fill=T.muted, anchor="middle")
        d.text(px_ + wpx / 2, y2 + 72, size_, size=11, family="mono", fill=T.fg2, anchor="middle")
        px_ += wpx
    # checksum coverage bracket
    by = y2 + 96
    end = x + 230 + 450
    d.polyline([(x, by - 6), (x, by), (end, by), (end, by - 6)], stroke=T.violet, sw=1.3, radius=0)
    d.text((x + end) / 2, by + 15, "boost::hash2::fnv1a_64 over the header and both arrays = the stored checksum", size=11.5,
           fill=T.violet, anchor="middle")
    d.text(x, by + 44, "Arkona: 56 + 3,322,804 + 23,502,256 + 8 bytes = 26.8 MB.  275_sunrise_b: 11.6 MB.  "
           "550_w21st: 0.4 MB.", size=12, fill=T.fg2)
    d.text(x, by + 64, "The readers check the header before allocating, then read each array straight into the "
           "vector that keeps it.", size=12, fill=T.fg2)
    return d


# ------------------------------------------------------------------------------------------------
# Figure 9: start-up flow
# ------------------------------------------------------------------------------------------------

def fig_startup() -> Doc:
    d = Doc("09_startup_flow", "Start-up: load the file or build the table",
            "The constructor's paths. A cache problem only means the table is built; it never stops start-up.")
    cx, w = 40, 330
    b1 = box(d, cx, 40, w, "Index poses and edges, check the limits", accent=T.fg2, num=1)
    b2 = box(d, cx, b1.y1 + 26, w, "Place the footprints", accent=T.amber, num=2)
    b3 = box(d, cx, b2.y1 + 26, w, "Hash the identity, name the file", accent=T.violet, num=3)
    b4 = box(d, cx, b3.y1 + 26, w, "collision_table_cache::Load", "checks of figure 10", accent=T.sky, num=4,
             title_family="mono")
    for a, b in [(b1, b2), (b2, b3), (b3, b4)]:
        arrow(d, [(a.cx, a.y1), (b.cx, b.y0)])
    # outcomes
    rx = cx + w + 90
    ok = box(d, rx, b4.y0 - 64, 300, "Lists: use them", "INFO  Loaded collision table from <file>", accent=C_NEW,
             fill=tint(C_NEW, 0.06))
    arrow(d, [(b4.x1, b4.cy - 10), (b4.x1 + 40, b4.cy - 10), (b4.x1 + 40, ok.cy), (ok.x0, ok.cy)], color=C_NEW,
          label="lists", label_at=(b4.x1 + 40, (ok.cy + b4.cy) / 2 - 12))
    build = box(d, cx, b4.y1 + 70, w, "Build the lists (figure 5)", "INFO  Building collision table for <layout>",
                accent=T.amber, num=5)
    arrow(d, [(b4.cx - 60, b4.y1), (b4.cx - 60, build.y0)], label="no file", label_at=(b4.cx - 60, b4.y1 + 33))
    arrow(d, [(b4.cx + 60, b4.y1), (b4.cx + 60, build.y0)], color=T.red, label="unusable: WARN + reason",
          label_at=(b4.cx + 100, b4.y1 + 33))
    save = box(d, cx, build.y1 + 30, w, "collision_table_cache::Save", None, accent=T.violet, num=6,
               title_family="mono", code=["mkstemp <file>.tmp.XXXXXX", "write header, lists, checksum (0644)",
                                         "rename over <file>"])
    arrow(d, [(build.cx, build.y1), (save.cx, save.y0)])
    prune = box(d, rx, save.y0 - 14, 300, "Prune", None, accent=T.fg2, code=[
        "keep the 5 newest .bin of the layout", "remove its .tmp files older than 1 h"])
    arrow(d, [(save.x1, prune.cy), (prune.x0, prune.cy)], label="saved", label_at=((save.x1 + prune.x0) / 2,
                                                                                    prune.cy - 14))
    fail = box(d, rx, prune.y1 + 24, 300, "Not cached", "WARN with the reason; the temporary file is removed",
               accent=T.red, fill=tint(T.red, 0.04))
    arrow(d, [(save.x1, fail.cy - 8 if fail.cy - 8 < save.y1 else save.y1 - 12), (save.x1 + 40, save.y1 - 12),
              (save.x1 + 40, fail.cy), (fail.x0, fail.cy)], color=T.red)
    mem = box(d, cx, max(save.y1, fail.y1) + 40, w + 90 + 300, "The table is in memory either way",
              "Throws only when no table can be built: a layout beyond the limits, a node missing from the "
              "layout, or footprints that do not share a centre.", accent=C_NEW, fill=tint(C_NEW, 0.05))
    arrow(d, [(save.cx, save.y1), (save.cx, mem.y0)], color=C_NEW)
    arrow(d, [(ok.x1 + 30, ok.cy), (ok.x1 + 30, mem.cy), (mem.x1, mem.cy)], color=C_NEW)
    d.line(ok.x1, ok.cy, ok.x1 + 30, ok.cy, stroke=C_NEW, sw=1.5, layer="edges")
    return d


# ------------------------------------------------------------------------------------------------
# Figure 10: checks on load
# ------------------------------------------------------------------------------------------------

def fig_load_checks() -> Doc:
    d = Doc("10_load_checks", "Checks before a cached file is used",
            "Each check, in order, with the reason logged when it fails. Any failure means the table is built.")
    x = 40
    checks = [
        ("open(O_RDONLY | O_NONBLOCK | O_CLOEXEC)", "missing -> build, INFO; else “file cannot be opened”"),
        ("fstat: a regular file", "“not a regular file” (a FIFO cannot block the open)"),
        ("size >= 56 + 8 bytes, read the header", "“file is too short”"),
        ("magic = VCTB, format = 1", "“file is not a collision table of this format”"),
        ("identity, counts and offset count = expected", "“file holds another table”"),
        ("entries <= (offsets − 1) / 2 · (P + E)", "“file holds more entries than its lists can name”"),
        ("size = 56 + 4·offsets + 2·entries + 8", "“file size does not match its header”"),
        ("read offsets, indices, checksum in place", "“file cannot be read: …”"),
        ("FNV-1a of header and arrays = checksum", "“file is corrupt”"),
        ("each list in bounds, strictly increasing, index < P or E",
         "“file holds invalid lists”"),
    ]
    row_h = 40
    y = 40
    lw = 600
    for i, (check, fail) in enumerate(checks):
        cy = y + row_h / 2
        d.rect(x, y + 4, lw, row_h - 8, rx=7, fill=T.card, stroke=tint(T.sky, 0.6), sw=1.1)
        num_badge(d, x + 18, cy, i + 1, T.sky, r=10)
        d.text(x + 36, cy, check, size=12, family="mono", fill=T.fg)
        arrow(d, [(x + lw, cy), (x + lw + 34, cy)], color=T.red, sw=1.2)
        d.text(x + lw + 42, cy, fail, size=12, fill=T.red)
        if i:
            d.line(x + 18, y - 4, x + 18, y + 4, stroke=T.sky, sw=1.5)
        y += row_h
    ok = d.rect(x, y + 8, lw, 34, rx=7, fill=tint(C_NEW, 0.1), stroke=C_NEW, sw=1.3)
    d.line(x + 18, y - 4, x + 18, y + 8, stroke=T.sky, sw=1.5)
    d.text(x + 16, ok.cy, "Use the lists: moved into the table, no copy", size=12.5, weight=600, fill=C_NEW)
    d.text(x + lw + 42, ok.cy, "Steps 3 to 7 bound the allocation before any array is read.", size=12,
           fill=T.fg2)
    return d


# ------------------------------------------------------------------------------------------------
# Figure 11: CI test steps
# ------------------------------------------------------------------------------------------------

def fig_ci() -> Doc:
    d = Doc("11_ci_test_steps", "CI colcon test step per package, seconds",
            "Three recent PR runs of other branches against run 45298306505 of this branch, tables already cached.")
    rows = [("scheduler", 211, 213, 16), ("common_ros", 49, 49, 29), ("central", 44, 44, 6),
            ("motion_planner", 20, 21, 7), ("all unit-test steps", 422, 429, 165)]
    x0, width, vmax = 40 + 170, 560, 450
    y = 40

    def xs(v):
        return x0 + v / vmax * width

    for k in range(0, vmax + 1, 50):
        d.line(xs(k), y - 6, xs(k), y + len(rows) * 52, stroke=T.grid, sw=1, layer="bg")
        d.text(xs(k), y + len(rows) * 52 + 14, str(k), size=11, family="mono", fill=T.muted, anchor="middle")
    for name, lo, hi, after in rows:
        d.text(x0 - 14, y + 20, name, size=12.5, family="mono", fill=T.fg2, anchor="end")
        for j, (v, col, lab) in enumerate([(hi, C_OLD, f"{lo}–{hi} s" if lo != hi else f"{lo} s"),
                                           (after, C_NEW, f"{after} s")]):
            by = y + 6 + j * 16
            bx1 = xs(v)
            el = (f'<path d="M{x0:.1f} {by:.1f} H{bx1 - 4:.1f} Q{bx1:.1f} {by:.1f} {bx1:.1f} {by + 4:.1f} '
                  f'V{by + 8:.1f} Q{bx1:.1f} {by + 12:.1f} {bx1 - 4:.1f} {by + 12:.1f} H{x0:.1f} Z" fill="{col}"/>')
            tip(d, el, f"{name}, {'before' if j == 0 else 'this PR'}: {lab}", BBox(x0, by, bx1, by + 12))
            d.text(bx1 + 8, by + 6, lab, size=11, family="mono", fill=T.fg2)
        y += 52
    d.line(x0, 34, x0, y, stroke=T.border, sw=1)
    legend_block(d, 40, y + 34, 170 + width + 40, [("fill", C_OLD, "before (three PR runs of other branches)"),
                                                   ("fill", C_NEW, "this PR (run 45298306505)")], title=None)
    return d


FIGURES = [fig_what_it_answers, fig_lookup_vs_fly, fig_layouts, fig_one_query, fig_generator, fig_phases,
           fig_identity, fig_file_layout, fig_startup, fig_load_checks, fig_ci]


# ------------------------------------------------------------------------------------------------
# HTML
# ------------------------------------------------------------------------------------------------

def font_css(chars: str) -> str:
    """Each face once, cut down to the characters of the page (its markup included, so nothing is missed)."""
    seen = set()
    css = []
    for (family, weight, style), (css_family, file) in FACES.items():
        if file in seen:
            continue
        seen.add(file)
        data = _subset_woff2(FONT_DIR / file, chars)
        css.append(f"@font-face{{font-family:'{css_family}';font-weight:{weight};font-style:{style};"
                   f"font-display:swap;src:url(data:font/woff2;base64,{data}) format('woff2');}}")
    return "\n".join(css)


def inline_svg(svg: str, name: str) -> str:
    svg = re.sub(r"<\?xml[^>]*>\s*", "", svg)
    svg = re.sub(r"@font-face\{[^}]*\}", "", svg)       # the page embeds the full fonts once
    svg = svg.replace('<g id="viewport">', "<g>")
    svg = re.sub(r'width="(\d+)" height="(\d+)"', r'width="\1" height="\2" style="max-width:100%;height:auto"',
                 svg, count=1)
    return svg


def build_html(svgs: dict[str, str]) -> str:
    src = SRC_HTML.read_text(encoding="utf-8")
    numbers = {}

    def figure(m):
        name = m.group(1)
        if name not in svgs:
            raise KeyError(f"unknown figure {name}")
        numbers[name] = len(numbers) + 1
        return (f'<div class="fig-canvas" id="fig-{name}">' + inline_svg(svgs[name], name) +
                '<button class="fig-zoom" type="button" aria-label="Open this figure full screen">'
                '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4'
                'M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
                'Full screen</button>'
                f'<a class="fig-file" href="figures/{name}.svg">{name}.svg</a></div>')

    src = re.sub(r"<!--\s*fig:(\w+)\s*-->", figure, src)
    missing = set(svgs) - set(numbers)
    if missing:
        raise KeyError(f"figures not placed in the page: {sorted(missing)}")
    chars = "".join(sorted(set(src) - set("\n\r\t")))
    return src.replace("/*FONTS*/", font_css(chars))


def main() -> int:
    FIG_DIR.mkdir(exist_ok=True)
    failed = False
    svgs = {}
    for make in FIGURES:
        doc = make()
        svg = doc.render(interactive=False, bg=T.bg)
        (FIG_DIR / f"{doc.name}.svg").write_text(svg, encoding="utf-8")
        svgs[doc.name] = svg
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{doc.name}.svg  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:6]}" if overlaps else ""))
    OUT_HTML.write_text(build_html(svgs), encoding="utf-8")
    print(f"{OUT_HTML.name}  {OUT_HTML.stat().st_size / 1024:.0f} KiB")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
