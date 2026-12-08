"""The card style of the SW2-1350 design document (tickets/SW2-1350_collision_table_performance/scripts/
build_design_doc.py), for figures that are not maps: a card with an accent border, an optional numbered badge,
wrapped prose and optional mono lines; plain arrows; code panels; small upper-case headings. No frame, title
block or legend chrome: the page or slide carries the title.

The helpers use the kit's palette (theme.T), so a figure is drawn once and recoloured for the light theme by
lightmode.py, like every other figure of the study and the deck.
"""
from __future__ import annotations

from components import connect, num_badge
from svgkit import BBox, Doc, wrap
from theme import T


def soft(color: str, alpha: float = 0.10) -> str:
    """A card fill tinted with its accent."""
    return T.tint(color, alpha, T.card)


def box(d: Doc, x, y, w, title, body=None, *, accent=T.border, num=None, code=(), fill=None, title_size=13.5,
        body_size=12, h=None, title_family="sans", dash=None) -> BBox:
    """Card with a title, optional wrapped prose and optional mono lines. Height follows the content."""
    pad = 12
    tx = x + pad + (26 if num is not None else 0)
    t_lines = wrap(title, x + w - pad - tx, title_size, title_family, 600)
    b_lines = wrap(body, w - 2 * pad, body_size, "sans", 400) if body else []
    content_h = len(t_lines) * title_size * 1.3 + (6 + len(b_lines) * body_size * 1.45 if b_lines else 0) \
        + (6 + len(code) * body_size * 1.5 if code else 0)
    hh = h or (pad * 2 + content_h - 2)
    d.rect(x, y, w, hh, rx=8, fill=fill or T.card, stroke=accent, sw=1.4, dash=dash)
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


def box_height(w, title, body=None, *, num=None, code=(), title_size=13.5, body_size=12,
               title_family="sans") -> float:
    """The height box() gives the same content, to align a row before drawing it."""
    pad = 12
    tw = w - 2 * pad - (26 if num is not None else 0)
    t_lines = wrap(title, tw, title_size, title_family, 600)
    b_lines = wrap(body, w - 2 * pad, body_size, "sans", 400) if body else []
    return pad * 2 - 2 + len(t_lines) * title_size * 1.3 + (6 + len(b_lines) * body_size * 1.45 if b_lines else 0) \
        + (6 + len(code) * body_size * 1.5 if code else 0)


def arrow(d: Doc, pts, *, color=T.muted, label=None, label_at=None, sw=1.5, dash=None, label_anchor="middle"):
    connect(d, pts, kind="flow", color=color, size=8, sw=sw, dash=dash, label=label, label_at=label_at,
            label_anchor=label_anchor)


def code(d: Doc, x, y, w, lines, *, title=None, size=12.5) -> BBox:
    """Code panel. A line is a string (// starts a comment) or a list of (text, colour, weight) runs."""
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


def heading(d: Doc, x, y, text, *, color=T.muted, anchor="start"):
    return d.text(x, y, text.upper(), size=10.5, family="mono", weight=600, fill=color, letter_spacing=0.8,
                  anchor=anchor)


def group(d: Doc, x, y, w, h, title, *, color=T.border_soft, dash=None) -> BBox:
    """An outline around related cards, with a heading at its top left."""
    d.rect(x, y, w, h, rx=10, fill="none", stroke=color, sw=1.2, dash=dash, layer="under")
    heading(d, x + 14, y + 16, title)
    return BBox(x, y, x + w, y + h)
