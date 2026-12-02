"""SW2-1362 figure: a4's in-place 180 degree turn at W107 sweeps into a1, parked at W109 (360 W Broadway v2,
sim-in-cloud job fa1fd742). Drawn with the scheduler_package SVG kit (light theme), in the style of
tickets/SW2-1248_parked_agv_on_tray_route/scripts/build_figure.py.

Usage (from the repo root): python3 tickets/SW2-1362_rotation_vs_parked_agv/scripts/build_figure.py
  -> figures/01_broadway_layout and figures/02_rotation_into_parked_agv, .svg and .png (headless Chrome, 1.5x)

Inputs:
  layout       src/config/site_config/layouts/360_w_broadway.yaml, read from ~/volley at `main` with git show
               (VOLLEY_WS overrides ~/volley). The kit's facility module is Pecos-only, so its node and edge tables
               are swapped for the floor-0 Broadway ones before drawing.
  sizes        AGV 157.5 in x 73.5 in (kAgvLength x kAgvWidth, src/common/include/common/constants.hpp), tray 14 x 7 ft.
               The planner models a rotation as a circle of half the AGV diagonal (PolyAtEdge, collision_geometry.cpp).
  occupancy    typed below from the SW2-1362 ticket: a1 under t103 at 109@-90, a4 unloaded at 107 turning -90 -> 90.
Heading 90 = long side along x, front facing -x (GaragePose convention); -90 faces +x.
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

import facility  # noqa: E402
from components import chip, frame, label_pill, num_badge  # noqa: E402
from facility import C_PARK, STALL_L, STALL_W, Map, Node  # noqa: E402
from svgkit import BBox, Doc, wrap  # noqa: E402
from theme import S, T  # noqa: E402

VOLLEY = Path(os.environ.get("VOLLEY_WS", Path.home() / "volley"))
REF, LAYOUT_PATH = "main", "src/config/site_config/layouts/360_w_broadway.yaml"
IN = 0.0254
AGV = (157.5 * IN, 73.5 * IN)            # 4.000 x 1.867 m
TRAY = (14 * 12 * IN, 7 * 12 * IN)       # 4.267 x 2.134 m
R_TURN = math.hypot(*AGV) / 2            # 2.207 m, PolyAtEdge's rotation circle

# ---- the moment of the collision (SW2-1362) -------------------------------------------------------------------
TURN_NODE, PARK_NODE = 107, 109
TURN_AGV, PARK_AGV, PARK_TRAY = "a4", "a1", "t103"
NEXT_EDGE = (107, 102)                   # a4's next order: Locomote Backward @ E107-102

X_LIM, Y_LIM = (3.9, 24.6), (0.4, 11.0)
SCALE = 58


def load_layout():
    raw = subprocess.run(["git", "-C", str(VOLLEY), "show", f"{REF}:{LAYOUT_PATH}"], check=True, capture_output=True,
                         text=True).stdout
    data = yaml.safe_load(raw)
    nodes = {n["id"]: Node(n["id"], float(n["x"]), float(n["y"]), n["type"], list(n.get("headings", [])),
                           bool(n.get("rotation_allowed")), bool(n.get("faces_reciprocal")), "")
             for n in data["nodes"]}
    floor = {n["id"]: n.get("floor", 0) for n in data["nodes"]}
    size = {n["id"]: n["max_resource_size"] for n in data["nodes"]}
    windows = {w["name"]: w for w in data["parking_windows"]}
    edges = [(e["src"], e["dst"]) for e in data["edges"]]
    return nodes, edges, floor, size, windows, data


NODES, EDGES, FLOOR, SIZE, WINDOWS, LAYOUT = load_layout()
facility.NODES.clear()
facility.NODES.update(NODES)
facility.EDGES[:] = EDGES
facility.PREFIX.update(Lift="L", BLift="BL")
facility.WP_LABEL_BELOW.clear()


def stall_len(nid: int) -> float:
    return WINDOWS[SIZE[nid]]["length_m"] if SIZE[nid] in WINDOWS else STALL_L


def neighbours(nid: int) -> set:
    return {b if a == nid else a for a, b in EDGES if nid in (a, b)}


def check_facts() -> None:
    t, p = NODES[TURN_NODE], NODES[PARK_NODE]
    assert (round(t.x, 2), round(t.y, 2)) == (15.04, 3.99) and (round(p.x, 2), round(p.y, 2)) == (15.04, 6.28)
    assert t.rotation and not p.rotation
    assert abs(math.dist((t.x, t.y), (p.x, p.y)) - 2.29) < 0.005
    assert NEXT_EDGE[1] in neighbours(TURN_NODE)
    assert abs(R_TURN - 2.207) < 0.001
    assert [f["id"] for f in LAYOUT["floors"]] == [0, 1, 2] and len(NODES) == 46 and len(EDGES) == 57
    assert [n for n in NODES if NODES[n].rotation] == [107, 211]
    assert sum(NODES[n].type == "Parking" for n in NODES) == 24
    assert LAYOUT["vrcs"][0]["nodes"] == [116, 221, 300] and [n for n in NODES if FLOOR[n] == 2] == [300]
    print(f"layout {REF}: {len(NODES)} nodes, {len(EDGES)} edges; gap from 107 to a1's side "
          f"{gap_to_parked():.2f} m, turn radius {R_TURN:.2f} m")


def gap_to_parked() -> float:
    return NODES[PARK_NODE].y - AGV[1] / 2 - NODES[TURN_NODE].y


def on_floor(nid: int, floor: int) -> bool:
    return FLOOR[nid] == floor


def corridors(self: Map, floor: int) -> None:
    w = STALL_W * self.s
    lane = {"Waypoint", "Lift"}
    for a, b in EDGES:
        A, B = NODES[a], NODES[b]
        if A.type in lane and B.type in lane and on_floor(a, floor) and on_floor(b, floor):
            (x0, y0), (x1, y1) = self.P(a), self.P(b)
            self.d.path(f"M{x0} {y0} L{x1} {y1}", stroke="#DCE3EC", sw=w, cap="square", layer="bg",
                        bbox=BBox(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))


def stalls(self: Map, floor: int, *, size=11) -> None:
    for n in NODES.values():
        if n.type not in ("Parking", "Lift") or not self.visible(n, 3) or not on_floor(n.id, floor):
            continue
        x, y = self.P(n.id)
        w, h = stall_len(n.id) * self.s - 3, STALL_W * self.s - 3
        color = C_PARK if n.type == "Parking" else T.violet
        self.d.rect(x - w / 2, y - h / 2, w, h, rx=4, fill=T.tint(color, 0.10, T.bg_deep),
                    stroke=T.tint(color, 0.55, T.bg_deep), sw=1.2, layer="under")
        label = n.label + ("  lift" if n.type == "Lift" else "")
        self.d.text(x - w / 2 + 6, y - h / 2 + 10, label, size=size, family="mono", weight=600,
                    fill=T.tint(color, 0.9, T.bg_deep), layer="labels", halo=T.bg_deep, halo_w=3)


def edges(self: Map, floor: int) -> None:
    for a, b in EDGES:
        if on_floor(a, floor) and on_floor(b, floor):
            (x0, y0), (x1, y1) = self.P(a), self.P(b)
            self.d.line(x0, y0, x1, y1, stroke="#55657F", sw=1.5, layer="edges")


def charger(self: Map, n: Node, *, size=11) -> None:
    x, y = self.P(n.id)
    r = 9
    self.d.circle(x, y, r, fill=T.tint(T.yellow, 0.25, T.bg_deep), stroke=T.yellow, sw=1.6, layer="over")
    bolt = [(x + 0.12 * r, y - 0.62 * r), (x - 0.38 * r, y + 0.1 * r), (x - 0.02 * r, y + 0.1 * r),
            (x - 0.14 * r, y + 0.62 * r), (x + 0.38 * r, y - 0.12 * r), (x + 0.02 * r, y - 0.12 * r)]
    self.d.polygon(bolt, fill=T.yellow, layer="over", join="round")
    self.d.text(x + r + 4, y + 1, n.label, size=size, family="mono", weight=600, fill=T.yellow, halo=T.bg_deep,
                halo_w=3.5, layer="labels")


def waypoints(self: Map, floor: int, unlabelled=(), *, size=10.5) -> None:
    for n in NODES.values():
        if not self.visible(n, 0.2) or not on_floor(n.id, floor):
            continue
        if n.type == "AgvCharge":
            charger(self, n, size=size)
            continue
        x, y = self.P(n.id)
        if n.type == "Waypoint":
            self.d.circle(x, y, 4.5, fill=T.fg2, stroke=T.bg_deep, sw=1.5, layer="over")
            if n.id not in unlabelled:
                self.d.text(x - 8, y - 10, n.label, size=size, family="mono", fill=T.muted, anchor="end",
                            halo=T.bg_deep, halo_w=3.5, layer="labels")
            if n.rotation:
                self.d.circle(x, y, 8.5, stroke=T.fg2, sw=1.2, dash="2 2.5", layer="over")
        else:
            self.d.circle(x, y, 2.6, fill=T.tint(C_PARK, 0.8, T.bg_deep), layer="over")


def draw_base(m: Map, floor: int = 0, unlabelled=(), *, label_size=11) -> None:
    d, b = m.d, m.box
    m.floor(axes=True, tick=2, grid=False)
    m.clip()
    for g in range(math.ceil(m.xmin / 2) * 2, int(m.xmax) + 1, 2):
        d.line(m.X(g), b.y0 + 1, m.X(g), b.y1 - 1, stroke=T.border_soft, sw=0.7, layer="bg", cap="butt")
    for g in range(math.ceil(m.ymin / 2) * 2, int(m.ymax) + 1, 2):
        d.line(b.x0 + 1, m.Y(g), b.x1 - 1, m.Y(g), stroke=T.border_soft, sw=0.7, layer="bg", cap="butt")
    corridors(m, floor)
    stalls(m, floor, size=label_size)
    edges(m, floor)
    waypoints(m, floor, unlabelled, size=label_size - 0.5)
    m.unclip()


def rect_at(m: Map, nid: int, size, heading: int) -> BBox:
    x, y = m.P(nid)
    along_x = heading in (90, -90)
    w, h = (size[0], size[1]) if along_x else (size[1], size[0])
    return BBox(x - w * m.s / 2, y - h * m.s / 2, x + w * m.s / 2, y + h * m.s / 2)


def chevron(m: Map, b: BBox, color: str, facing: str, layer="top") -> None:
    """The AGV's front: facing 'w' (heading 90), 'e' (-90) or 'n' (0, mid-turn)."""
    if facing in ("w", "e"):
        h, dx = 0.26 * b.h, 0.06 * b.w
        x = b.x0 + 0.10 * b.w if facing == "w" else b.x1 - 0.10 * b.w
        tip = x - dx if facing == "w" else x + dx
        m.d.path(f"M{x:.1f} {b.cy - h:.1f} L{tip:.1f} {b.cy:.1f} L{x:.1f} {b.cy + h:.1f}", stroke=color, sw=2.2,
                 layer=layer, bbox=BBox(min(x, tip), b.cy - h, max(x, tip), b.cy + h))
    else:
        w, dy = 0.26 * b.w, 0.06 * b.h
        y = b.y0 + 0.10 * b.h
        m.d.path(f"M{b.cx - w:.1f} {y:.1f} L{b.cx:.1f} {y - dy:.1f} L{b.cx + w:.1f} {y:.1f}", stroke=color, sw=2.0,
                 layer=layer, bbox=BBox(b.cx - w, y - dy, b.cx + w, y))


def draw_agv(m: Map, nid: int, heading: int, label: str, *, color=T.green, dashed=False, facing=None,
             label_at="tl") -> BBox:
    b = rect_at(m, nid, AGV, heading)
    m.d.rect(b.x0, b.y0, b.w, b.h, rx=min(b.w, b.h) * 0.2, fill="none" if dashed else T.tint(color, 0.24, T.bg_deep),
             stroke=color, sw=1.8 if dashed else 2.2, dash="5 3" if dashed else None,
             layer="top" if dashed else "main")
    chevron(m, b, color, facing or ("w" if heading == 90 else "e"), layer="top")
    if label:
        x, y = (b.x0 + 3, b.y0 + 1) if label_at == "tl" else (b.x0 + 3, b.y1 - 1)
        chip(m.d, x, y, label, color, anchor="start", size=10, fill=T.tint(color, 0.25, T.bg_deep), layer="top")
    return b


def draw_tray(m: Map, nid: int, label: str) -> BBox:
    color = T.amber
    b = rect_at(m, nid, TRAY, 90)
    m.d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill=T.tint(color, 0.22, T.bg_deep), stroke=color, sw=2.2, layer="main")
    for f in (-0.28, 0.28):
        m.d.line(b.x0 + 6, b.cy + f * b.h, b.x1 - 6, b.cy + f * b.h, stroke=T.tint(color, 0.45, T.bg_deep), sw=1,
                 layer="main")
    chip(m.d, b.x1 - 2, b.y1 - 1, label, color, anchor="end", size=10, fill=T.tint(color, 0.3, T.bg_deep),
         layer="top")
    return b


def hatch(d: Doc, name: str, color: str) -> str:
    d.defs.append(f'<pattern id="{name}" width="9" height="9" patternUnits="userSpaceOnUse" '
                  f'patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="{color}" '
                  f'stroke-width="2.2" opacity="0.5"/></pattern>')
    return f"url(#{name})"


def overlap_polygon(m: Map) -> list:
    """The part of the turn circle at 107 that lies inside a1's footprint at 109 (a circular segment)."""
    t, p = NODES[TURN_NODE], NODES[PARK_NODE]
    y_side = p.y - AGV[1] / 2
    half = math.sqrt(R_TURN ** 2 - (y_side - t.y) ** 2)
    a0 = math.atan2(y_side - t.y, half)
    a1 = math.pi - a0
    pts = [m.P((t.x + R_TURN * math.cos(a0 + (a1 - a0) * i / 40), t.y + R_TURN * math.sin(a0 + (a1 - a0) * i / 40)))
           for i in range(41)]
    return pts


def pill(d: Doc, x, y, text, color, *, anchor="middle", size=10.5):
    return label_pill(d, x, y, text, color=color, size=size, bg=T.bg_deep, border=color, anchor=anchor)


def dim_line(m: Map, a, b, text, color, *, side=1, text_dx=8) -> None:
    """A dimension between two world points along y, with end ticks and a label beside it."""
    d = m.d
    (x0, y0), (x1, y1) = m.P(a), m.P(b)
    d.line(x0, y0, x1, y1, stroke=color, sw=1.4, layer="top")
    for x, y in ((x0, y0), (x1, y1)):
        d.line(x - 6, y, x + 6, y, stroke=color, sw=1.4, layer="top")
    d.text(x0 + side * text_dx, (y0 + y1) / 2, text, size=10.5, family="mono", weight=600, fill=color,
           anchor="start" if side > 0 else "end", halo=T.bg_deep, halo_w=3.5, layer="labels")


def heading(d: Doc, box: BBox, title: str, color: str) -> None:
    d.text(box.x0, box.y0 - 34, title, size=S.h + 2, weight=600, fill=color, layer="labels")


def prose(d: Doc, x0: float, y0: float, width: float, text: str) -> BBox:
    lines = wrap(text, width, S.body + 0.5, "sans", 400)
    return d.text_lines(x0, y0, lines, size=S.body + 0.5, fill=T.fg2, lh=1.5)


# ---- B: the checks the plan went through ------------------------------------------------------------------------
CHECKS = [
    ("ok", "Collision table", "360_w_broadway cache: rotation (107@-90, 107@90) collides with 109@-90, both ways"),
    ("ok", "Deconflict input", "a1 at 109@-90 during [01:38:08, inf) as an initial motion"),
    ("ok", "AvoidMotionIn", "blocks the table hits for a4 from 01:38:08 on, but on one graph edge: boost::edge(107@-90, 107@90)"),
    ("bad", "Timed route search", "107@-90 has two edges to 107@90 (ROT_RIGHT, ROT_LEFT); the unblocked twin reads as free for all time"),
    ("bad", "FindCollisions", "final check gets planned_trajectories_ only, not initial motions (SW2-1348): a1 never compared"),
    ("crash", "Sim", "a4 starts turning at 107 and hits a1: Collision: a1 collided with a4!"),
]


def check_flow(d: Doc, x0: float, y0: float, width: float) -> BBox:
    colors = {"ok": T.green, "bad": T.red, "crash": T.red}
    row_h, gap, name_w = 44, 10, 190
    y = y0
    for i, (kind, name, text) in enumerate(CHECKS):
        c = colors[kind]
        fill = T.tint(c, 0.10 if kind != "crash" else 0.16, T.bg)
        d.rect(x0, y, width, row_h, rx=8, fill=fill, stroke=c, sw=1.4 if kind == "ok" else 2, layer="main")
        d.circle(x0 + 22, y + row_h / 2, 11, fill=c, layer="over")
        mx, my = x0 + 22, y + row_h / 2
        if kind == "ok":
            mark = f"M{mx - 5} {my} L{mx - 1.5} {my + 4} L{mx + 5} {my - 4}"
        elif kind == "bad":
            mark = f"M{mx - 4} {my - 4} L{mx + 4} {my + 4} M{mx + 4} {my - 4} L{mx - 4} {my + 4}"
        else:
            mark = f"M{mx} {my - 5} L{mx} {my + 1.5} M{mx} {my + 4.5} L{mx} {my + 4.6}"
        d.path(mark, stroke=T.bg, sw=2.4, layer="top", bbox=BBox(mx - 6, my - 6, mx + 6, my + 6))
        d.text(x0 + 44, y + row_h / 2, name, size=12.5, family="mono", weight=600, fill=c if kind != "ok" else T.fg,
               layer="labels")
        d.text(x0 + 44 + name_w, y + row_h / 2, text, size=12, fill=T.fg2, layer="labels")
        if i < len(CHECKS) - 1:
            d.line(x0 + 22, y + row_h, x0 + 22, y + row_h + gap, stroke=T.border, sw=1.6, layer="under")
        y += row_h + gap
    return BBox(x0, y0, x0 + width, y - gap)


LEGEND = [("box", T.green, "AGV (dashed: under a tray, or a4 mid-turn)"), ("box", T.amber, "tray"),
          ("box", C_PARK, "parking stall"), ("box", T.violet, "lift"),
          ("dashbox", T.red, "circle the planner sweeps for a turn at W107 (r = 2.21 m)"),
          ("box", T.red, "where the turn overlaps a1")]
FOOTNOTE = ("To scale, x and y in metres from 360_w_broadway.yaml (floor 0) on main. AGVs are kAgvLength x kAgvWidth "
            "(4.0 x 1.87 m), the chevron marks the front; heading 90 faces -x, -90 faces +x. W107 allows rotation "
            "(dotted ring); W109 does not. t103 is drawn where the sim log says a1 lowered it. "
            "Times are sim timestamps from job fa1fd742 (sim-sha-5573002, RTF 10); 1 collision in 400 v2 drains, on "
            "retrieve 12 of 24. In B, green rows did their job and red rows "
            "let the plan through.")


def fig() -> Doc:
    d = Doc("02_rotation_into_parked_agv", "360 W Broadway v2: a4 turns 180° at W107 into a1 parked at W109",
            "Top: floor 0 at the moment of the collision, to scale. Bottom: the checks the plan passed.")

    m = Map(d, 0, 0, SCALE, X_LIM, Y_LIM)
    draw_base(m)
    box = m.box
    heading(d, box, "A. What happened: a4's turn at W107 sweeps into a1, 2.29 m away at W109", T.red)

    t = NODES[TURN_NODE]
    cx, cy = m.P(TURN_NODE)
    r = R_TURN * m.s
    d.circle(cx, cy, r, fill=hatch(d, "hatch-red", T.red), stroke=T.red, sw=1.8, dash="6 4", layer="under")

    tray = draw_tray(m, PARK_NODE, PARK_TRAY)
    parked = draw_agv(m, PARK_NODE, -90, PARK_AGV, dashed=True, label_at="bl")
    d.polygon(overlap_polygon(m), fill=T.tint(T.red, 0.55, T.bg_deep), stroke=T.red, sw=1.6, layer="over")

    start = draw_agv(m, TURN_NODE, -90, TURN_AGV, label_at="tl")
    mid = draw_agv(m, TURN_NODE, 0, "", dashed=True, facing="n")

    # where a4 goes next: E107-102 backward
    (x2, y2) = m.P(NEXT_EDGE[1])
    d.line(start.x1 + 6, cy + 14, x2 - STALL_L * m.s / 2 - 8, y2 + 14, stroke=T.muted, sw=1.6, dash="4 4", layer="top")
    d.arrowhead((x2 - STALL_L * m.s / 2 - 6, y2 + 14), (start.x1, y2 + 14), kind="filled", color=T.muted, size=10)

    # turn arrow around 107
    ra = r * 0.24
    d.path(f"M{cx - ra:.1f} {cy:.1f} A{ra:.1f} {ra:.1f} 0 0 1 {cx + ra:.1f} {cy:.1f}", stroke=T.fg, sw=2.2,
           layer="top", bbox=BBox(cx - ra, cy - ra, cx + ra, cy))
    d.arrowhead((cx + ra, cy + 5), (cx + ra, cy - 7), kind="filled", color=T.fg, size=9, layer="top")

    # dimensions, west of the AGVs
    xdim = t.x - R_TURN - 0.35
    for y_ in (t.y, NODES[PARK_NODE].y):
        d.line(m.X(xdim), m.Y(y_), cx - 6, m.Y(y_), stroke=T.faint, sw=1, dash="2 3", layer="top")
    dim_line(m, (xdim, t.y), (xdim, NODES[PARK_NODE].y), "2.29 m", T.fg2, side=-1)
    xg = t.x + 0.9
    dim_line(m, (xg, t.y), (xg, t.y + gap_to_parked()), f"{gap_to_parked():.2f} m", T.red, side=-1)
    ang = math.radians(225)
    ex, ey = t.x + R_TURN * math.cos(ang), t.y + R_TURN * math.sin(ang)
    d.line(cx, cy, m.X(ex), m.Y(ey), stroke=T.red, sw=1.4, layer="top")
    d.text(m.X(ex) - 6, m.Y(ey) + 8, "r 2.21 m", size=10.5, family="mono", weight=600, fill=T.red,
           anchor="end", halo=T.bg_deep, halo_w=3.5, layer="labels")

    # call-outs
    pill(d, mid.x1 + 10, mid.y0 + 18, "a4 halfway through the turn reaches y 5.99", T.fg2, anchor="start")
    pill(d, start.x1 + 10, cy + 34, "next: Locomote Backward @ E107-102", T.muted, anchor="start", size=10)
    ov = overlap_polygon(m)
    oy = min(p[1] for p in ov)
    pill(d, tray.x1 + 14, oy - 12, "1795475374.37  a1 collided with a4", T.red, anchor="start")
    pill(d, tray.x1 + 14, tray.y0 - 14, "a1 idle at 109@-90 under t103 since 1795475295.9", T.green, anchor="start",
         size=10)
    pill(d, cx - r - 12, m.Y(3.1), "plan: (107@-90, 107@90), a4 at W107 1795475373.9", T.fg2, anchor="end", size=10)

    text_a = prose(d, box.x0, box.y1 + 48, box.w,
                   "a1 brought tray t103 to W109, lowered it and stayed there, facing +x. Almost a minute later a "
                   "replan gave a4 an in-place turn at W107 from -90 to 90 (it was about to back into P102). The planner "
                   f"treats a turning AGV as a circle of half its diagonal, {R_TURN:.2f} m, and a1's near side is only "
                   f"{gap_to_parked():.2f} m from W107, so the circle covers a 0.86 m deep band of a1 (dark red). "
                   "Halfway through, a4 lies along the aisle and its front reaches y 5.99, 0.65 m into a1. The sim "
                   "flagged the collision 0.47 s after a4 started turning.")

    # ---- B ------------------------------------------------------------------------------------------------------
    by = text_a.y1 + 92
    flow_box = BBox(box.x0, by, box.x1, by)
    heading(d, flow_box, "B. Every input knew about a1; the plan got past two checks", T.red)
    flow = check_flow(d, box.x0, by, box.w)
    prose(d, box.x0, flow.y1 + 20, box.w,
          "W107 has one heading axis, so its allowed headings are only -90 and 90. The pose graph gives 107@-90 a "
          "clockwise and a counter-clockwise turn neighbour, both 180° to 107@90, and GarageGraph adds a graph edge for "
          "each: two parallel edges. AvoidMotionIn finds the rotation in the collision table and blocks it through "
          "boost::edge(), which returns one of them. SafeIntervalTable keys blocks by (collision id, edge), and Boost "
          "compares edges by property pointer, so the twin has no entry and FindSafeInterval returns AllTime(). The "
          "search took the free twin. The final FindCollisions pass could have caught it, but it is never given initial "
          "motions.")

    frame(d, title="SW2-1362, 360 W Broadway v2 sim: AGV a4 turning at W107 collides with AGV a1 parked at W109",
          subtitle="sim-in-cloud job fa1fd742 (sim-sha-5573002, main 11/23), 24 trays / 4 AGVs random drain; "
                   "floor 0 rebuilt from the layout and the ticket's sim timestamps.",
          legend=LEGEND, footnote=FOOTNOTE)
    return d


OV_X, OV_Y, OV_SCALE = (0.2, 30.8), (0.3, 12.1), 40
OV_LEGEND = [("box", C_PARK, "parking stall (24)"), ("box", T.violet, "VRC lift stop"), ("ring", T.yellow, "AGV charger"),
             ("dash", T.fg2, "rotation allowed (dotted ring): W107 and W211 only"),
             ("dashbox", T.red, "SW2-1362: a4's turn circle at W107, a1 parked at W109")]
OV_FOOTNOTE = ("To scale, x and y in metres from 360_w_broadway.yaml on main: 46 nodes, 57 edges, 3 floors (z 0, 3.66, "
               "7.32 m). Stalls are the LARGE (5.33 m) and XL (5.79 m) parking windows by each node's max_resource_size. "
               "Every node has heading 90 (long side along x). VRC 1 stops at L116 (floor 0), L221 (floor 1) and BL300 "
               "(floor 2, root node); floor 2 has no other node. Chargers are TRAY-size nodes next to a LARGE stall.")


def floor_panel(d: Doc, oy: float, floor: int, title: str, color: str) -> Map:
    m = Map(d, 0, oy, OV_SCALE, OV_X, OV_Y)
    draw_base(m, floor, label_size=10)
    d.text(m.box.x0, m.box.y0 - 30, title, size=S.h + 2, weight=600, fill=color, layer="labels")
    return m


def fig_overview() -> Doc:
    d = Doc("01_broadway_layout", "360 W Broadway: full layout, floors 0 and 1",
            "Both parking floors to scale, with the SW2-1362 spot on floor 0.")
    counts = {f: sum(NODES[n].type == "Parking" for n in NODES if FLOOR[n] == f) for f in (0, 1)}
    m0 = floor_panel(d, 0, 0, f"Floor 0 (z 0 m): {counts[0]} stalls, 2 chargers, rotation at W107", T.fg)
    cx, cy = m0.P(TURN_NODE)
    d.circle(cx, cy, R_TURN * m0.s, fill=hatch(d, "hatch-ov", T.red), stroke=T.red, sw=1.8, dash="6 4", layer="under")
    draw_tray(m0, PARK_NODE, PARK_TRAY)
    draw_agv(m0, PARK_NODE, -90, PARK_AGV, dashed=True, label_at="bl")
    draw_agv(m0, TURN_NODE, -90, TURN_AGV, label_at="tl")
    d.line(m0.X(17.05), cy, m0.X(24.9), m0.Y(5.0), stroke=T.red, sw=1.2, dash="3 3", layer="top")
    pill(d, m0.X(24.9), m0.Y(5.0), "SW2-1362, figure 02", T.red, anchor="start")
    x116, y116 = m0.P(116)
    pill(d, x116, y116 + 30, "VRC 1 to floors 1 and 2", T.violet, size=10)

    m1 = floor_panel(d, m0.box.y1 + 110, 1, f"Floor 1 (z 3.66 m): {counts[1]} stalls, 2 chargers, rotation at W211",
                     T.fg)
    x221, y221 = m1.P(221)
    pill(d, x221, y221 + 30, "VRC 1: floors 0 and 2", T.violet, size=10)
    d.uses_map = False
    frame(d, title="360 W Broadway: 2 parking floors, 24 stalls, 4 chargers, 1 VRC",
          subtitle="Layout 360_w_broadway.yaml on main. Floor 2 is only the VRC's top stop (BL300), so it is not drawn.",
          legend=OV_LEGEND, footnote=OV_FOOTNOTE)
    return d


def export_png(svg: Path, width: float, height: float) -> None:
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    check_facts()
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    failed = False
    for doc in (fig_overview(), fig()):
        out = out_dir / f"{doc.name}.svg"
        out.write_text(doc.render(interactive=False), encoding="utf-8")
        export_png(out, doc.canvas.w, doc.canvas.h)
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:8]}" if overlaps else ""))
    sys.exit(1 if failed else 0)
