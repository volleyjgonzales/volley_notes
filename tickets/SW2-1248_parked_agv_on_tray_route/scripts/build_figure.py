"""SW2-1248 figure: the insert at bay B7 that failed to plan at Pecos on 2026-11-19 10:49:57 MST, with idle AGV a17
parked on charger C10. Drawn with the scheduler_package SVG kit (light theme), in the style of
tickets/SW2-905_insert_blocked_by_agv/scripts/build_pr_figure.py (same layout) and
tickets/SW2-1284_blift_idle_agv_deadlock/scripts/build_figure.py (to-scale footprints, PNG export).

Usage (from the repo root): python3 tickets/SW2-1248_parked_agv_on_tray_route/scripts/build_figure.py
  -> figures/01_bay7_insert_blocked.svg and .png (headless Chrome, 1.5x)

Inputs:
  layout       the kit's copy of 5675_pecos_combined.yaml (presentations/scheduler_package/sources), checked here
               against the deployed tag: git -C ~/volley show 26.46:src/config/site_config/layouts/5675_pecos_combined.yaml
               (read only; VOLLEY_WS overrides ~/volley; the check is skipped with a warning if the repo is missing)
  tray size    14 ft x 7 ft, AGV 157.5 in x 73.5 in (src/common/include/common/constants.hpp on 26.46)
  occupancy    typed below from jira_drafts.md / central_log_excerpt.txt in this folder: the garage state when the
               insert failed. Tray positions are each tray's last move in the central log.
  routes       the three ways into P6 are the layout's own edges into node 6; the working route and the reachable
               stalls are the path replay recorded in jira_drafts.md (not recomputed here).
All headings are 90 (long side along x, front facing -x), except the tray's arrival at P6 (-90, turned at W8).
"""
import math
import os
import subprocess
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
TICKET = HERE.parent
sys.path.insert(0, str(TICKET.parents[1] / "presentations" / "scheduler_package" / "scripts" / "diagrams"))
import theme  # noqa: E402

LIGHT = dict(
    bg="#FFFFFF", bg_deep="#F1F5F9", card="#F8FAFC", card_hi="#E2E8F0", muted_bg="#E2E8F0", grid="#E2E8F0",
    fg="#0F172A", fg2="#334155", muted="#64748B", faint="#94A3B8", border="#94A3B8", border_soft="#CBD5E1",
    green="#15803D", sky="#0369A1", violet="#6D28D9", amber="#B45309", red="#B91C1C", teal="#0F766E",
    pink="#BE185D", yellow="#A16207", blue="#1D4ED8",
)
for name, value in LIGHT.items():
    setattr(theme.T, name, value)


def tint(hex_color: str, alpha: float, over: str = LIGHT["card"]) -> str:
    a = [int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(over[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{round(b[i] + (a[i] - b[i]) * alpha):02X}" for i in range(3))


theme.T.tint = staticmethod(tint)

from components import chip, frame, label_pill, num_badge  # noqa: E402
from facility import C_BAY, C_CHG, C_PARK, EDGES, NODES, STALL_L, STALL_W, Map  # noqa: E402
from svgkit import BBox, Doc, pts_to_path, wrap  # noqa: E402
from theme import S, T  # noqa: E402

VOLLEY = Path(os.environ.get("VOLLEY_WS", Path.home() / "volley"))
TAG, LAYOUT_PATH = "26.46", "src/config/site_config/layouts/5675_pecos_combined.yaml"
IN = 0.0254
TRAY = (14 * 12 * IN, 7 * 12 * IN)       # 4.267 x 2.134 m
AGV = (157.5 * IN, 73.5 * IN)            # 4.000 x 1.867 m

# ---- the garage state at 10:49:57 (jira_drafts.md, central_log_excerpt.txt) -------------------------------------
BAY, BAY_TRAY, BAY_AGV = 7, "t2", "a16"          # the patron's car is on t2, a16 under it
CHARGER, JUNCTION, PARKED_AGV = 10, 9, "a17"     # a17 idle on charger C10
PARKED_TRAYS = {5: "t4", 2: "t8", 23: "t1", 19: "t5"}
DEST = 6                                         # tray assignment's choice for t2
WAYS_IN = {1: [8, 9, 11, 6], 2: [8, 4, 5, 6], 3: [8, 4, 1, 2, 3, 6]}   # from W8, one per edge into P6
BLOCKED_AT = {1: JUNCTION, 2: 5, 3: 2}
WORKING_ROUTE = [7, 31, 8, 9, 11, 6]             # replay with a17 removed; the tray turns 180 degrees at W8
REACHABLE = (15, 17, 20, 24)                     # replay with a17 on C10: still reachable from bay 7
C_WAY, C_DEST = T.fg2, T.violet

X_LIM, Y_ALL, Y_LOW = (19.8, 46.4), (6.6, 25.4), (6.6, 15.6)
SCALE = 38


def neighbours(nid: int) -> set:
    return {b if a == nid else a for a, b in EDGES if nid in (a, b)}


def check_facts() -> None:
    """Every layout fact the figure draws or states, against the kit's copy and the deployed tag."""
    try:
        raw = subprocess.run(["git", "-C", str(VOLLEY), "show", f"{TAG}:{LAYOUT_PATH}"], check=True,
                             capture_output=True, text=True).stdout
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"warning: layout not checked against tag {TAG} ({error})")
    else:
        deployed = yaml.safe_load(raw)
        assert {n["id"]: (float(n["x"]), float(n["y"]), n["type"]) for n in deployed["nodes"]} \
            == {n.id: (n.x, n.y, n.type) for n in NODES.values()}, "node geometry differs from the deployed tag"
        assert [(e["src"], e["dst"]) for e in deployed["edges"]] == EDGES, "edges differ from the deployed tag"
        print(f"layout matches {TAG}: {len(NODES)} nodes, {len(EDGES)} edges")
    assert len(NODES) == 28 and len(EDGES) == 37
    assert NODES[BAY].type == "Bay" and NODES[CHARGER].type == "AgvCharge" and NODES[JUNCTION].type == "Waypoint"
    assert abs(math.dist((NODES[9].x, NODES[9].y), (NODES[10].x, NODES[10].y)) - 0.61) < 0.005
    assert neighbours(JUNCTION) == {5, 8, 10, 11} and neighbours(DEST) == {3, 5, 11}
    assert {way[-2] for way in WAYS_IN.values()} == neighbours(DEST), "one way in per edge into the destination"
    for route in list(WAYS_IN.values()) + [WORKING_ROUTE]:
        assert all(b in neighbours(a) for a, b in zip(route, route[1:])), route
    assert NODES[8].rotation and not any(NODES[n].rotation for n in (7, 31, 9, 11, 6))
    assert all(NODES[n].type == "Parking" for n in (DEST, *REACHABLE, *PARKED_TRAYS))


def light_corridors(self: Map) -> None:
    """The kit draws the travel corridors in a hard-coded dark band; a light band here (as in SW2-905)."""
    w = STALL_W * self.s
    for a, b in EDGES:
        A, B = NODES[a], NODES[b]
        if {A.type, B.type} <= {"Waypoint", "Bay"} and not (A.type == B.type == "Bay"):
            if not (self.visible(A, 3) or self.visible(B, 3)):
                continue
            (x0, y0), (x1, y1) = self.P(a), self.P(b)
            self.d.path(f"M{x0} {y0} L{x1} {y1}", stroke="#DCE3EC", sw=w, cap="square", layer="bg",
                        bbox=BBox(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))


Map.corridors = light_corridors


def footprint(m: Map, nid: int, size) -> BBox:
    x, y = m.P(nid)
    w, h = size[0] * m.s, size[1] * m.s
    return BBox(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def stall_box(m: Map, nid: int, inset=3.0) -> BBox:
    x, y = m.P(nid)
    w, h = STALL_L * m.s - inset, STALL_W * m.s - inset
    return BBox(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def front(m: Map, b: BBox, color: str, layer="top") -> None:
    x, dx, h = b.x0 + 0.10 * b.w, 0.06 * b.w, 0.26 * b.h
    m.d.path(f"M{x:.1f} {b.cy - h:.1f} L{x - dx:.1f} {b.cy:.1f} L{x:.1f} {b.cy + h:.1f}", stroke=color, sw=2.2,
             layer=layer, bbox=BBox(x - dx, b.cy - h, x, b.cy + h))


def draw_base(m: Map, *, unlabelled=()) -> None:
    d, b = m.d, m.box
    m.floor(axes=True, tick=5, grid=False)
    m.clip()
    for g in range(math.ceil(m.xmin / 5) * 5, int(m.xmax) + 1, 5):
        d.line(m.X(g), b.y0 + 1, m.X(g), b.y1 - 1, stroke=T.border_soft, sw=0.8, layer="bg", cap="butt")
    for g in range(math.ceil(m.ymin / 5) * 5, int(m.ymax) + 1, 5):
        d.line(b.x0 + 1, m.Y(g), b.x1 - 1, m.Y(g), stroke=T.border_soft, sw=0.8, layer="bg", cap="butt")
    m.corridors()
    m.stalls(labels=True)
    m.bays(labels=False)
    m.edges()
    m.nodes(labels=True, only=set(NODES) - set(unlabelled))
    m.unclip()
    for n in NODES.values():
        if n.type == "Bay" and m.visible(n, 1.6):
            x, y = m.P(n.id)
            d.text(x - STALL_L * m.s / 2 + 2, y - (STALL_W + 0.9) * m.s / 2 - 10, f"{n.label}  customer bay",
                   size=11, family="mono", weight=700, fill=C_BAY, layer="labels", halo=T.bg_deep, halo_w=3)


def node_label(m: Map, nid: int, dx: float, dy: float, *, anchor="end") -> None:
    """A node id placed by hand, for the nodes whose kit label position is covered by a route or a footprint."""
    n = NODES[nid]
    x, y = m.P(nid)
    charger = n.type == "AgvCharge"
    m.d.text(x + dx, y + dy, n.label, size=11 if charger else 10.5, family="mono", weight=600 if charger else 400,
             fill=C_CHG if charger else T.muted, anchor=anchor, halo=T.bg_deep, halo_w=3.5, layer="labels")


def draw_tray(m: Map, nid: int, label: str, *, car=False, emphasis=False, ghost=False) -> BBox:
    d, color = m.d, T.amber
    b = footprint(m, nid, TRAY)
    if ghost:
        d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill=T.tint(color, 0.08, T.bg_deep), stroke=color, sw=1.8, dash="6 4",
               layer="main")
    else:
        d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill=T.tint(color, 0.22, T.bg_deep), stroke=color,
               sw=2.2 if emphasis else 1.6, layer="main")
        for f in (-0.28, 0.28):
            d.line(b.x0 + 6, b.cy + f * b.h, b.x1 - 6, b.cy + f * b.h, stroke=T.tint(color, 0.45, T.bg_deep), sw=1,
                   layer="main")
    if car and not ghost:
        m.car(b.cx, b.cy, b.w * 0.74, b.h * 0.70)
    if label:
        chip(d, b.x1 - 2, b.y1 - 1, label, color, anchor="end", size=10, fill=T.tint(color, 0.3, T.bg_deep),
             layer="top")
    return b


def draw_agv(m: Map, nid: int, label: str, *, under_tray=False, ghost=False) -> BBox:
    d, col = m.d, T.faint if ghost else T.green
    b = footprint(m, nid, AGV)
    solid = not (under_tray or ghost)
    d.rect(b.x0, b.y0, b.w, b.h, rx=b.h * 0.2, fill=T.tint(col, 0.24, T.bg_deep) if solid else "none", stroke=col,
           sw=2.2 if solid else 1.8, dash=None if solid else "5 3", layer="main" if solid else "top")
    if not ghost:
        front(m, b, col, layer="over" if solid else "top")
    if label:
        chip(d, b.x0 + 3, b.y0 + 1, label, col, anchor="start", size=10, fill=T.tint(col, 0.25, T.bg_deep),
             layer="top")
    return b


def blocked_mark(m: Map, xy, num=None) -> None:
    x, y = xy
    for color, sw in ((T.bg_deep, 7.5), (T.red, 3.8)):
        for s in (-1, 1):
            m.d.line(x - 10, y - 10 * s, x + 10, y + 10 * s, stroke=color, sw=sw, layer="top")
    if num is not None:
        num_badge(m.d, x - 18, y + 19, num, T.red, r=9.5)


def polyline(m: Map, pts, color, *, sw=3.2, dash=None, head=False, halo=True) -> None:
    d = m.d
    body = list(pts)
    if head:
        (xa, ya), (xb, yb) = pts[-2], pts[-1]
        length = math.hypot(xb - xa, yb - ya)
        body[-1] = (xb - (xb - xa) / length * 9, yb - (yb - ya) / length * 9)
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    box = BBox(min(xs), min(ys), max(xs), max(ys))
    if halo:
        d.path(pts_to_path(body, 8), stroke=T.bg_deep, sw=sw + 4, layer="over", opacity=0.9, bbox=box)
    d.path(pts_to_path(body, 8), stroke=color, sw=sw, dash=dash, layer="over", bbox=box)
    if head:
        d.arrowhead(pts[-1], pts[-2], kind="filled", color=color, size=12, layer="over")


def edge_of(m: Map, box: BBox, toward) -> tuple:
    """Where the straight line from `toward` to the centre of `box` enters the box."""
    tx, ty = toward
    if abs(tx - box.cx) > abs(ty - box.cy):
        return (box.x0 if tx < box.cx else box.x1, box.cy)
    return (box.cx, box.y0 if ty < box.cy else box.y1)


def way_in(m: Map, num: int, offset=(0, 0)) -> tuple:
    """One way from W8 into the destination: drawn up to where it is blocked, dotted from there on."""
    route, stop = WAYS_IN[num], BLOCKED_AT[num]
    k = route.index(stop)
    before = [m.P(n) for n in route[:k]]
    block = edge_of(m, footprint(m, stop, TRAY), before[-1])
    after = [m.P(n) for n in route[k:-1]]
    end = edge_of(m, stall_box(m, route[-1], 0), after[-1])
    shift = lambda pts: [(x + offset[0], y + offset[1]) for x, y in pts]  # noqa: E731
    polyline(m, shift([block] + after) + [end], T.muted, sw=2.4, dash="2 6", head=True, halo=False)
    polyline(m, shift(before + [block]), C_WAY, dash="7 5")
    return block[0] + offset[0], block[1] + offset[1]


def hatch(d: Doc, name: str, color: str) -> str:
    d.defs.append(f'<pattern id="{name}" width="9" height="9" patternUnits="userSpaceOnUse" '
                  f'patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="{color}" '
                  f'stroke-width="2.2" opacity="0.5"/></pattern>')
    return f"url(#{name})"


def turn_mark(m: Map, nid: int, color: str) -> None:
    """A half-circle arrow over a node: the tray turns round here."""
    x, y = m.P(nid)
    r, cy = 16, y - 13
    for stroke, sw in ((T.bg_deep, 6.5), (color, 2.6)):
        m.d.path(f"M{x - r:.1f} {cy:.1f} A{r} {r} 0 0 1 {x + r:.1f} {cy:.1f}", stroke=stroke, sw=sw, layer="top",
                 bbox=BBox(x - r, cy - r, x + r, cy))
    m.d.arrowhead((x + r, cy + 6), (x + r, cy - 6), kind="filled", color=color, size=10, layer="top")


def pill(d: Doc, x, y, text, color, *, anchor="middle", size=10.5):
    return label_pill(d, x, y, text, color=color, size=size, bg=T.bg_deep, border=color, anchor=anchor)


def bay_scene(m: Map) -> BBox:
    b = draw_tray(m, BAY, BAY_TRAY, car=True, emphasis=True)
    draw_agv(m, BAY, BAY_AGV, under_tray=True)
    return b


def heading(d: Doc, box: BBox, title: str, color: str) -> None:
    d.text(box.x0, box.y0 - 34, title, size=S.h + 2, weight=600, fill=color, layer="labels")


def prose(d: Doc, box: BBox, text: str) -> BBox:
    lines = wrap(text, box.w, S.body + 0.5, "sans", 400)
    return d.text_lines(box.x0, box.y1 + 48, lines, size=S.body + 0.5, fill=T.fg2, lh=1.5)


LEGEND = [("box", T.amber, "tray"), ("box", T.pink, "car on the tray"),
          ("box", T.green, "AGV (dashed: under a tray)"), ("ring", C_CHG, "AGV charger"),
          ("box", C_PARK, "parking stall"), ("box", C_BAY, "customer bay"),
          ("dashbox", C_DEST, "stall the scheduler picked for t2"),
          ("dash", C_WAY, "way into P6, up to where it is blocked (red X)"),
          ("dashbox", T.red, "room a tray needs at W9, taken by a17"),
          ("dashbox", T.green, "free stall t2 could still reach"),
          ("route", T.green, "t2's route once a17 is off C10")]
FOOTNOTE = ("To scale, x and y in metres from the layout file 5675_pecos_combined.yaml at tag 26.46: stalls are the XL "
            "parking window, trays 14 x 7 ft, AGVs 4.0 x 1.87 m, the chevron marks the front. P, W, B, C + number = "
            "parking, waypoint, bay and charger node; tN = tray N, aN = AGV N. Tray positions are each tray's last "
            "move in the central log, which names only these five trays; whether the parked ones carry cars is not "
            "logged, so they are drawn empty. Charger C10 is 0.61 m from W9: the site's collision table closes W9 "
            "and every edge into it (from W8, W11, P5 and C10) to any tray while an AGV is on C10. The free stalls "
            "in A and the route in B come from replaying the search on that collision table outside the scheduler. "
            "B does not say where a17 should go, only that it is off C10.")


def fig_bay7_insert() -> Doc:
    d = Doc("01_bay7_insert_blocked", "Pecos 2026-11-19: the insert at bay B7 fails to plan with idle AGV a17 on "
            "charger C10", "Top: garage state at 10:49:57 with the three blocked ways into stall P6. Bottom: the "
            "route that works once a17 is off the charger.")

    # ---- A: what happened -------------------------------------------------------------------------------------
    m = Map(d, 0, 0, SCALE, X_LIM, Y_ALL)
    draw_base(m, unlabelled=(CHARGER, JUNCTION, 4, 1))
    node_label(m, 4, -17, -10)
    node_label(m, 1, -17, -10)
    box_a = m.box
    heading(d, box_a, "A. What happened: all three ways into the chosen stall P6 are blocked", T.red)
    tray_bay = bay_scene(m)
    for nid, name in PARKED_TRAYS.items():
        draw_tray(m, nid, name)
    agv = draw_agv(m, CHARGER, PARKED_AGV)
    need = footprint(m, JUNCTION, TRAY)
    d.rect(need.x0, need.y0, need.w, need.h, rx=5, fill=hatch(d, "hatch-red", T.red), stroke=T.red, sw=1.8,
           dash="6 4", layer="over")

    for nid in REACHABLE:
        s = stall_box(m, nid, 9)
        d.rect(s.x0, s.y0, s.w, s.h, rx=4, fill=T.tint(T.green, 0.10, T.bg_deep), stroke=T.green, sw=2,
               dash="6 4", layer="under")
        chip(d, s.cx, s.cy - 17, "free, reachable", T.green, anchor="middle", size=10,
             fill=T.tint(T.green, 0.16, T.bg_deep))
    s = stall_box(m, DEST, 9)
    d.rect(s.x0, s.y0, s.w, s.h, rx=4, fill=T.tint(C_DEST, 0.08, T.bg_deep), stroke=C_DEST, sw=2.2, dash="6 4",
           layer="under")
    pill(d, s.cx, s.cy, "picked for t2: P6", C_DEST)

    polyline(m, [(tray_bay.x1, tray_bay.cy), m.P(31), m.P(8)], C_WAY, dash="7 5")
    marks = {1: way_in(m, 1), 2: way_in(m, 2, offset=(5, 0)), 3: way_in(m, 3, offset=(-5, 0))}
    d.circle(*m.P(8), 5.5, fill=C_WAY, stroke=T.bg_deep, sw=2, layer="top")
    for num, xy in marks.items():
        blocked_mark(m, xy, num)
    pill(d, agv.cx, agv.y0 - 17, "1  a17, idle on charger C10, sits in the lane at W9 (0.61 m apart)", T.red)
    node_label(m, CHARGER, need.x1 - m.P(CHARGER)[0] + 8, -3, anchor="start")
    node_label(m, JUNCTION, need.x1 - m.P(JUNCTION)[0] + 8, 13, anchor="start")
    for num, nid in ((2, 5), (3, 2)):
        t = footprint(m, nid, TRAY)
        pill(d, t.cx + 10, t.cy - 20, f"{num}  tray {PARKED_TRAYS[nid]} parked here", T.red, size=10)

    bay = m.P(BAY)
    cx0, cy0 = m.X(20.25), bay[1] + (STALL_W + 0.9) * m.s / 2 + 16
    cw, ch = m.X(29.75) - cx0, 92
    d.rect(cx0, cy0, cw, ch, rx=8, fill=T.bg, stroke=T.red, sw=1.4, layer="over")
    d.text(cx0 + 12, cy0 + 17, "10:49:56 to 10:49:58, three planning attempts fail:", size=11.5, weight=600,
           fill=T.red)
    d.text(cx0 + 12, cy0 + 38, "Cannot find path from 7@90 to 6@-90", size=11.5, family="mono", weight=600,
           fill=T.fg)
    d.text(cx0 + 12, cy0 + 58, "The insert job is dropped (\"Job was not retained\").", size=11.5, fill=T.fg2)
    d.text(cx0 + 12, cy0 + 76, "The car stays in bay B7; no new attempt in the next 8 min of log.", size=11.5,
           fill=T.fg2)
    text_a = prose(d, box_a,
                   "The patron's car is on tray t2 in bay B7 with AGV a16 under it, and the insert is confirmed. The "
                   "scheduler picks stall P6 for the tray. P6 can be entered from three sides and each is blocked: "
                   "(1) from W11, the lane passes W9, where the scheduler had just parked idle AGV a17 on charger C10 "
                   "(arrived 10:49:15, not in low-battery charging); (2) from P5, where tray t4 is parked; (3) from P3, which is reached through "
                   "P2, where tray t8 is parked. The scheduler picks the stall without looking at parked AGVs, then "
                   "rejects the route because of a17. Four free stalls were still reachable (green), so treating "
                   "a17 as an obstacle when picking the stall would have planned this insert.")

    # ---- B: with a17 off the charger -------------------------------------------------------------------------
    oy = text_a.y1 + 92
    m = Map(d, 0, oy, SCALE, X_LIM, Y_LOW)
    draw_base(m, unlabelled=(8, JUNCTION))
    node_label(m, 8, -9, 15)
    node_label(m, JUNCTION, -7, 25)
    heading(d, m.box, "B. With a17 off charger C10, the route to P6 is open", T.green)
    tray_bay = bay_scene(m)
    for nid, name in PARKED_TRAYS.items():
        if m.visible(NODES[nid]):
            draw_tray(m, nid, name)
    ghost = draw_agv(m, CHARGER, "", ghost=True)
    pill(d, ghost.cx, ghost.y0 - 15, "a17 is no longer on C10", T.muted)
    dest = draw_tray(m, DEST, "", ghost=True)
    pill(d, dest.cx, dest.cy + 14, "t2 and the car on P6", T.amber)
    pts = [(tray_bay.x1, tray_bay.cy)] + [m.P(n) for n in WORKING_ROUTE[1:-1]] + [(dest.cx, dest.y0 + 16)]
    polyline(m, pts, T.green, sw=4, head=True)
    d.circle(*pts[0], 5.5, fill=T.green, stroke=T.bg_deep, sw=2, layer="top")
    turn_mark(m, 8, T.fg)
    x8, y8 = m.P(8)
    pill(d, x8 + 16, y8 + 28, "the tray turns 180° at W8", T.fg2, anchor="start")
    d.uses_map = False
    prose(d, m.box,
          "Same trays, same request, a17 moved off the charger: a16 carries t2 from bay B7 through W31 to W8, turns "
          "it 180° there (W8 is the rotation node on this side), and continues through W9 and W11 into P6 "
          "(7 > 31 > 8 > 9 > 11 > 6). Trays t4 and t8 stay where they are.")

    frame(d, title="SW2-1248, Pecos 2026-11-19 10:49: the car in bay B7 cannot be parked with AGV a17 on charger C10",
          subtitle="Garage state when the insert failed to plan, rebuilt from the central log (central-comb, software "
                   "26.46, layout 5675_pecos_combined).",
          legend=LEGEND, footnote=FOOTNOTE)
    return d


def export_png(svg: Path, width: float, height: float) -> None:
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    check_facts()
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    doc = fig_bay7_insert()
    out = out_dir / f"{doc.name}.svg"
    out.write_text(doc.render(interactive=False), encoding="utf-8")
    export_png(out, doc.canvas.w, doc.canvas.h)
    overlaps = doc.text_overlaps()
    print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
          + (f"  !! overlaps: {overlaps[:8]}" if overlaps else ""))
    sys.exit(1 if overlaps else 0)
