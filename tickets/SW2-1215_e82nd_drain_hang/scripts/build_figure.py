"""Figures of the 175 E 82nd drain hang, drawn with the scheduler_package SVG kit (light theme).

Usage: python3 scripts/build_figure.py
  -> figures/01_drain_states.svg      the layout, the start, the stall on 649f95cf, the end of a passing run (1c5b0473)
  -> figures/02_stall_state.svg       the stall on 649f95cf, annotated
  -> figures/03_plan_divergence.svg   the same state, each build's next path, and where each plan ends
Each SVG is also exported as a PNG (headless Chrome, 1.5x) for Jira.

Geometry, all in metres and read from the volley repo (VOLLEY_WS, default ~/volley), read only:
  nodes, edges, headings, parking windows   src/config/site_config/layouts/175_e82nd.yaml
  tray 14 ft x 7 ft, AGV 157.5 in x 73.5 in src/common/include/common/constants.hpp (kTrayLength/Width, kAgvLength/Width)
  footprint and heading convention          src/planner/scheduler/tools/plan_viewer/garage.py
A footprint is centred on its node with its long side along the heading. Heading 0 faces +y (north, up), angles
grow counter-clockwise, so 90 faces -x (west) and 180 faces -y. A stall is its node's max_resource_size window
(a tray's size for TRAY). Storage nodes and chargers here use heading 90, so they run east-west; bay B1 uses 0
and runs north-south. Occupancy and plans come from the run logs (scripts/replay_poses.py, scripts/extract_plans.py).
"""
import os
import sys
from dataclasses import dataclass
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
from facility import Map  # noqa: E402
from svgkit import BBox, Doc  # noqa: E402
from theme import S, T  # noqa: E402

VOLLEY = Path(os.environ.get("VOLLEY_WS", Path.home() / "volley"))
LAYOUT = VOLLEY / "src/config/site_config/layouts/175_e82nd.yaml"
IN = 0.0254
TRAY = (14 * 12 * IN, 7 * 12 * IN)          # kTrayLength, kTrayWidth: 4.267 x 2.134
AGV = (157.5 * IN, 73.5 * IN)               # kAgvLength, kAgvWidth: 4.000 x 1.867
PREFIX = {"Parking": "P", "EvCharge": "E", "Waypoint": "W", "Bay": "B", "AgvCharge": "C"}
X_LIM, Y_LIM = (0.6, 20.4), (12.6, 32.6)
C_STORE, C_BAY, C_CHG, C_WP = facility.C_PARK, facility.C_BAY, facility.C_CHG, facility.C_WP


@dataclass
class Node:
    id: int
    x: float
    y: float
    type: str
    real_type: str
    headings: list
    window: tuple
    size_class: str

    @property
    def label(self):
        return f"{PREFIX[self.real_type]}{self.id}"


SIZE_SHORT = {"STANDARD": "STD", "MIDSIZE": "MID", "LARGE": "L", "XL": "XL", "TRAY": "TRAY"}


def load_layout():
    data = yaml.safe_load(LAYOUT.read_text())
    windows = {w["name"]: (w["length_m"], w["width_m"]) for w in data["parking_windows"]}
    nodes = {}
    for n in data["nodes"]:
        draw_type = "Parking" if n["type"] == "EvCharge" else n["type"]   # EV spots store trays like P stalls
        window = windows.get(n.get("max_resource_size"), TRAY)
        nodes[n["id"]] = Node(n["id"], float(n["x"]), float(n["y"]), draw_type, n["type"], list(n["headings"]),
                              window, n.get("max_resource_size", ""))
    return nodes, [(e["src"], e["dst"]) for e in data["edges"]]


facility.NODES, facility.EDGES = load_layout()
NODES = facility.NODES
assert len(NODES) == 15 and len(facility.EDGES) == 18, (len(NODES), len(facility.EDGES))
STORAGE = [nid for nid, n in NODES.items() if n.real_type in ("Parking", "EvCharge")]
WAYPOINTS = [nid for nid, n in NODES.items() if n.real_type == "Waypoint"]


@dataclass
class State:
    """trays: tray id -> (node, heading, has payload); agvs: agv id -> (node, heading)."""
    trays: dict
    agvs: dict

    def free_storage(self):
        held = {node for node, _, _ in self.trays.values()}
        return [nid for nid in STORAGE if nid not in held]


INITIAL = State(trays={t: (t, 90, True) for t in (4, 6, 8, 9, 10, 11, 12, 13)},
                agvs={1: (11, -90), 2: (12, 90)})
AFTER_T9 = State(   # 19 s: job 0 (retrieve t9) done and t9's car removed; the same in both builds
    trays={9: (1, 180, False), 4: (4, 90, True), 8: (9, 90, True), 6: (8, 90, True), 10: (10, 90, True),
           11: (11, 90, True), 12: (12, 90, True), 13: (13, 90, True)},
    agvs={1: (8, -90), 2: (1, 180)})
OLD_NEXT_END = State(   # 1c5b0473's next plan (request 4, retrieve t6) done, before t6's car is removed
    trays={9: (6, 90, False), 6: (1, 180, True), 4: (4, 90, True), 8: (9, 90, True), 10: (10, 90, True),
           11: (11, 90, True), 12: (12, 90, True), 13: (13, 90, True)},
    agvs={1: (1, 0), 2: (6, 90)})
NEW_JOB1_END = State(   # 649f95cf's plan for job 1 (retrieve t11) done, before t11's car is removed
    trays={11: (1, 180, True), 6: (4, 90, True), 4: (6, 90, True), 8: (8, 90, True), 9: (9, 90, False),
           10: (10, 90, True), 12: (12, 90, True), 13: (13, 90, True)},
    agvs={1: (1, 0), 2: (4, 90)})
STALL_649F95CF = State(
    trays={11: (1, 180, False), 6: (4, 90, True), 4: (6, 90, True), 8: (8, 90, True), 9: (9, 90, False),
           10: (10, 90, True), 12: (12, 90, True), 13: (13, 90, True)},
    agvs={1: (1, 0), 2: (4, 90)})
END_1C5B0473 = State(
    trays={13: (1, 180, False), 4: (4, -90, False), 10: (8, 90, False), 12: (9, 90, False), 9: (10, 90, False),
           11: (11, 90, False), 6: (12, 90, False), 8: (13, 90, False)},
    agvs={1: (13, -90), 2: (1, 0)})


# ---- geometry -------------------------------------------------------------------------------------------------
def is_vertical(heading: int) -> bool:
    return heading % 180 == 0


def svg_rotation(heading: int) -> int:
    """SVG rotation (clockwise on screen) that turns a shape drawn facing -x (heading 90) to face `heading`."""
    return (90 - heading) % 360


def footprint(m: Map, nid: int, heading: int, size) -> BBox:
    x, y = m.P(nid)
    length, width = size
    w, h = (width, length) if is_vertical(heading) else (length, width)
    return BBox(x - w * m.s / 2, y - h * m.s / 2, x + w * m.s / 2, y + h * m.s / 2)


def placed(m: Map, nid: int, heading: int, inner: str, size, layer: str) -> BBox:
    """Draw `inner` (drawn centred, facing -x) at the node, turned to the heading."""
    x, y = m.P(nid)
    m.d.raw(f'<g transform="translate({x:.2f} {y:.2f}) rotate({svg_rotation(heading)})">{inner}</g>', layer,
            footprint(m, nid, heading, size))
    return footprint(m, nid, heading, size)


# ---- base map --------------------------------------------------------------------------------------------------
def draw_stalls(m: Map, *, highlight=()) -> None:
    d = m.d
    for nid in STORAGE:
        n = NODES[nid]
        b = footprint(m, nid, n.headings[0], n.window)
        hl = nid in highlight
        d.rect(b.x0, b.y0, b.w, b.h, rx=4, fill=T.tint(C_STORE, 0.22 if hl else 0.10, T.bg_deep),
               stroke=C_STORE if hl else T.tint(C_STORE, 0.55, T.bg_deep), sw=2.2 if hl else 1.2,
               dash="6 4" if hl else None, layer="under")
        d.text(b.x0 + 5, b.y0 + 10, f"{n.label} {SIZE_SHORT[n.size_class]}", size=10.5 if m.s > 25 else 9.5,
               family="mono", weight=600,
               fill=T.tint(C_STORE, 0.9, T.bg_deep), layer="labels", halo=T.bg_deep, halo_w=3)


def draw_bay(m: Map, nid: int = 1) -> None:
    d, n = m.d, NODES[nid]
    b = footprint(m, nid, n.headings[0], n.window)
    d.rect(b.x0, b.y0, b.w, b.h, rx=6, fill=T.tint(C_BAY, 0.12, T.bg_deep), stroke=C_BAY, sw=1.6, layer="under")
    d.text(b.x0 + 5, b.y1 - 8, n.label, size=11.5, family="mono", weight=700, fill=C_BAY, layer="labels",
           halo=T.bg_deep, halo_w=3)


def draw_base(m: Map, *, highlight=(), node_labels=True) -> None:
    m.floor(axes=True)
    m.clip()
    m.corridors()
    draw_stalls(m, highlight=highlight)
    draw_bay(m)
    m.edges()
    m.nodes(labels=False)
    m.unclip()
    if not node_labels:
        return
    d = m.d
    for nid, dx, anchor in ((2, -8, "end"), (3, 8, "start"), (5, -8, "end")):
        x, y = m.P(nid)
        d.text(x + dx, y - 9, f"W{nid}", size=10.5, family="mono", fill=T.muted, anchor=anchor, halo=T.bg_deep,
               halo_w=3.5, layer="labels")


def draw_charger_labels(m: Map) -> None:
    for nid, n in NODES.items():
        if n.real_type == "AgvCharge":
            x, y = m.P(nid)
            r = max(9, 0.36 * m.s)
            m.d.text(x + r + 4, y + 4, n.label, size=10.5, family="mono", weight=600, fill=C_CHG, halo=T.bg_deep,
                     halo_w=3.5, layer="labels")


def light_corridors(self: Map) -> None:
    """Travel lanes: a tray-wide band under each waypoint-to-waypoint and waypoint-to-bay edge."""
    w = TRAY[1] * self.s
    for a, b in facility.EDGES:
        A, B = NODES[a], NODES[b]
        if {A.type, B.type} <= {"Waypoint", "Bay"}:
            (x0, y0), (x1, y1) = self.P(a), self.P(b)
            self.d.path(f"M{x0} {y0} L{x1} {y1}", stroke="#DCE3EC", sw=w, cap="square", layer="bg",
                        bbox=BBox(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))


Map.corridors = light_corridors


# ---- entities --------------------------------------------------------------------------------------------------
def draw_tray(m: Map, nid: int, heading: int, label: str | None, *, car: bool, emphasis=False) -> BBox:
    L, W = TRAY[0] * m.s, TRAY[1] * m.s
    col = T.amber
    parts = [f'<rect x="{-L / 2:.1f}" y="{-W / 2:.1f}" width="{L:.1f}" height="{W:.1f}" rx="5" '
             f'fill="{T.tint(col, 0.20, T.bg_deep)}" stroke="{col}" stroke-width="{2.4 if emphasis else 1.5}"/>']
    for f in (-0.28, 0.28):
        parts.append(f'<line x1="{-L / 2 + 5:.1f}" y1="{f * W:.1f}" x2="{L / 2 - 5:.1f}" y2="{f * W:.1f}" '
                     f'stroke="{T.tint(col, 0.45, T.bg_deep)}" stroke-width="1"/>')
    if car:
        cw, ch, pk = L * 0.86, W * 0.78, T.pink
        parts += [
            f'<rect x="{-cw / 2:.1f}" y="{-ch / 2:.1f}" width="{cw:.1f}" height="{ch:.1f}" rx="{ch * 0.42:.1f}" '
            f'fill="{T.tint(pk, 0.28, T.bg_deep)}" stroke="{pk}" stroke-width="1.3"/>',
            f'<rect x="{-cw / 2 + cw * 0.2:.1f}" y="{-ch / 2 + ch * 0.16:.1f}" width="{cw * 0.14:.1f}" '
            f'height="{ch * 0.68:.1f}" rx="2" fill="{T.tint(pk, 0.55, T.bg_deep)}"/>',
            f'<rect x="{cw / 2 - cw * 0.24:.1f}" y="{-ch / 2 + ch * 0.2:.1f}" width="{cw * 0.1:.1f}" '
            f'height="{ch * 0.6:.1f}" rx="2" fill="{T.tint(pk, 0.45, T.bg_deep)}"/>',
        ]
    bb = placed(m, nid, heading, "".join(parts), TRAY, "main")
    if label:
        chip(m.d, bb.x1 - 2, bb.y0 + 1, label, col, anchor="end", size=10 if m.s > 25 else 9,
             fill=T.tint(col, 0.3, T.bg_deep))
    return bb


def draw_agv(m: Map, nid: int, heading: int, label: str, *, under_tray: bool) -> BBox:
    """kAgvLength x kAgvWidth, nose (chevron) along the heading; dashed when it is under a tray."""
    L, W = AGV[0] * m.s, AGV[1] * m.s
    col = T.green
    fill = "none" if under_tray else T.tint(col, 0.22, T.bg_deep)
    dash = ' stroke-dasharray="5 3"' if under_tray else ""
    inner = (f'<rect x="{-L / 2:.1f}" y="{-W / 2:.1f}" width="{L:.1f}" height="{W:.1f}" rx="{W * 0.22:.1f}" '
             f'fill="{fill}" stroke="{col}" stroke-width="2"{dash}/>'
             f'<path d="M{-L / 2 + 0.14 * L:.1f} {-0.3 * W:.1f} L{-L / 2 + 0.04 * L:.1f} 0 '
             f'L{-L / 2 + 0.14 * L:.1f} {0.3 * W:.1f}" fill="none" stroke="{col}" stroke-width="2.4" '
             f'stroke-linecap="round" stroke-linejoin="round"/>')
    bb = placed(m, nid, heading, inner, AGV, "top")
    chip(m.d, bb.cx, bb.y1 - 1, label, col, anchor="middle", size=10 if m.s > 25 else 9,
         fill=T.tint(col, 0.25, T.bg_deep), layer="top")
    return bb


def draw_state(m: Map, state: State, *, emphasis=(), labels=True) -> None:
    tray_nodes = {node for node, _, _ in state.trays.values()}
    for tray_id, (node, heading, car) in state.trays.items():
        draw_tray(m, node, heading, f"t{tray_id}" if labels else None, car=car, emphasis=tray_id in emphasis)
    for agv_id, (node, heading) in state.agvs.items():
        draw_agv(m, node, heading, f"a{agv_id}", under_tray=node in tray_nodes)


def cars_left(state: State) -> int:
    return sum(1 for (_, _, car) in state.trays.values() if car)


FOOTNOTE = ("Node labels: P parking, E EV charging spot (stores trays like a P stall), W waypoint, B bay, C AGV "
            "charger, then the node_id and its size class (XL, L = LARGE, MID = MIDSIZE); each payload is sized to "
            "its start node, so the 4 XL payloads fit only P4, P6, P8, P9 and the waypoints (all XL). tN = tray_id N; "
            "aN = agv_id N. To scale: stalls are each node's parking "
            "window, trays 14 x 7 ft, AGVs 4.0 x 1.87 m with the chevron at the front (dashed when under a "
            "tray). Heading 90 faces west; B1 (heading 0) runs north-south and is entered from W3.")
LEGEND = [("fill", T.amber, "tray"), ("fill", T.pink, "payload on a tray"), ("box", T.green, "AGV"),
          ("dashbox", C_STORE, "free storage node")]


# ---- figures ---------------------------------------------------------------------------------------------------
def fig_states() -> Doc:
    d = Doc("01_drain_states", "175 E 82nd drain: layout, start, stall, expected end",
            "First: the layout alone, every node labelled. Second: the drain's start, every storage node holding a "
            "tray with a payload. Third: the stall on 649f95cf after two retrievals. Fourth: the end of a passing run "
            "on 1c5b0473, every payload retrieved.")
    scale, gap = 22, 40
    pw = (X_LIM[1] - X_LIM[0]) * scale
    panels = [
        ("1. Layout: every node labelled", T.fg, None,
         ["8 storage nodes (P, E), 3 waypoints (W),", "1 bay (B1) and 3 AGV chargers (C).",
          "Lines are the layout's edges; grey bands", "are the travel lanes."]),
        ("2. Start (both builds)", T.fg, INITIAL,
         ["8 trays with payloads on the 8 storage nodes.", "a1 under t11 on E11, a2 under t12 on E12.",
          "The test retrieves all 8 payloads through B1."]),
        ("3. Stall on 649f95cf, 56 s in", T.red, STALL_649F95CF,
         ["Retrieved t9, then t11 second.", "a1 holds empty t11 in B1. E11 is the only",
          "free storage node; t8 (XL payload) blocks", "the route. Every job fails; 6 retrieves dropped."]),
        ("4. End of a passing run, 1c5b0473", T.green, END_1C5B0473,
         ["All 8 payloads retrieved in 297 s, order t9 t6 t4", "t8 t12 t11 t10 t13. Empty trays wait on",
          "W2/W5 while others move. t13 is still in B1."]),
    ]
    for i, (title, col, state, lines) in enumerate(panels):
        m = Map(d, i * (pw + gap), 0, scale, X_LIM, Y_LIM)
        d.uses_map = False
        b = m.box
        if state is None:
            draw_base(m, node_labels=True)
            draw_charger_labels(m)
            subtitle = f"{len(NODES)} nodes, {len(facility.EDGES)} edges"
        else:
            draw_base(m, highlight=state.free_storage(), node_labels=False)
            draw_state(m, state, emphasis=(11,) if state is STALL_649F95CF else ())
            subtitle = f"payloads left: {cars_left(state)} of 8"
        d.text(b.x0, b.y0 - 30, title, size=S.h, weight=600, fill=col, layer="labels")
        d.text(b.x0, b.y0 - 12, subtitle, size=S.small, family="mono", fill=T.muted, layer="labels")
        d.text_lines(b.x0, b.y1 + 44, lines, size=S.small, fill=T.fg2, lh=1.45)
    frame(d, title="175 E 82nd drain: where it should end, and where 649f95cf stops",
          subtitle="system_drain_garage layout:=175_e82nd n_agvs:=2 (fixed seed). States reconstructed from the local "
                   "runs' logs.",
          legend=LEGEND, footnote=FOOTNOTE)
    return d


def fig_stall() -> Doc:
    d = Doc("02_stall_state", "175 E 82nd drain stall on 649f95cf",
            "a1 holds the empty tray t11 in bay B1; every storage node but E11 holds a tray and a2 is idle under t6 "
            "on P4. The free waypoints W2, W3 and W5 all lie on the only open route to E11.")
    scale = 34
    m = Map(d, 0, 0, scale, X_LIM, Y_LIM)
    d.uses_map = False
    draw_base(m, highlight=STALL_649F95CF.free_storage())
    draw_state(m, STALL_649F95CF, emphasis=(11,))
    for nid in WAYPOINTS:   # free waypoints: places a tray can wait during a plan
        x, y = m.P(nid)
        d.circle(x, y, 9, fill="none", stroke=T.violet, sw=2, layer="top")

    bb = footprint(m, 1, 0, NODES[1].window)
    label_pill(d, bb.x1 + 10, m.P(1)[1] - 12, "a1 holds empty t11", color=T.green, size=10.5, bg=T.bg_deep,
               border=T.green, anchor="start")
    label_pill(d, bb.x1 + 10, m.P(1)[1] + 12, "needs a destination", color=T.red, size=10.5, bg=T.bg_deep,
               border=T.red, anchor="start")
    px, py = m.P(4)
    sb = footprint(m, 4, 90, NODES[4].window)
    label_pill(d, sb.x1 + 8, py, "a2 idle under t6", color=T.green, size=10.5, bg=T.bg_deep, border=T.green,
               anchor="start")
    eb = footprint(m, 11, 90, NODES[11].window)
    label_pill(d, eb.cx, eb.y0 - 12, "E11: only free storage", color=C_STORE, size=10, bg=T.bg_deep, border=C_STORE)
    label_pill(d, m.P(3)[0] + 14, m.P(3)[1] + 80, "W2 W3 W5 free, all on the route", color=T.violet, size=10,
               bg=T.bg_deep, border=T.violet, anchor="start")

    m.route([1, 3, 2, 5, 8, 11], T.amber, sw=3, dash="7 5", offset=(-10, 0))
    x8, y8 = m.P(8)
    for s in (-1, 1):
        d.line(x8 - 13, y8 - 13 * s, x8 + 13, y8 + 13 * s, stroke=T.red, sw=3.5, layer="top")
    p8 = footprint(m, 8, 90, NODES[8].window)
    label_pill(d, p8.cx, p8.y1 + 12, "t8 (XL payload) blocks the route", color=T.red, size=10, bg=T.bg_deep,
               border=T.red)

    b = m.box
    d.text_lines(b.x0, b.y1 + 44, [
        "The second retrieve has just emptied t11 in bay B1, and a1 must take it somewhere. E11 is the only",
        "free storage node, and the only open route to it is B1-W3-W2-W5-P8-E11. t8 sits on P8 with an XL",
        "payload (5.79 m). It can't move into E11, a LARGE spot (5.64 m), and the other XL stalls (P4, P6, P9) are",
        "full, so the only free places for it are W2, W3 and W5, which are on t11's route. The other way to",
        "E11, through P4, P6, P9 and E12, is full. The scheduler logs 'Failed to find open space for any",
        "blocking trays of t11' for every retrieve; each one fails its 10 requeues within about a second,",
        "and the drain waits until the CI step times out.",
    ], size=S.small, fill=T.fg2, lh=1.45)

    frame(d, title="175 E 82nd drain: no destination for the empty tray t11 (649f95cf)",
          subtitle="Garage state at the first dropped retrieve of the local reproduction, reconstructed from its "
                   "log. Layout 175_e82nd, 2 AGVs, drain scenario with a fixed seed.",
          legend=LEGEND[:3] + [("route", T.amber, "route from B1 to E11 (blocked at P8)"),
                               ("ring", T.violet, "free waypoint (stash point)"),
                               ("dashbox", C_STORE, "free storage node")],
          footnote=FOOTNOTE)
    return d


def fig_divergence() -> Doc:
    d = Doc("03_plan_divergence", "Where the two builds' plans part",
            "From the same state at 19 s (t9 retrieved, its empty tray in B1), 1c5b0473 retrieves t6 next and "
            "649f95cf retrieves t11. Top right: the two paths side by side. Bottom: where each plan leaves the garage.")
    scale, gap, row_gap = 22, 44, 190
    pw = (X_LIM[1] - X_LIM[0]) * scale
    ph = (Y_LIM[1] - Y_LIM[0]) * scale

    def panel(col, row, title, color, subtitle, state, lines, *, emphasis=()):
        m = Map(d, col * (pw + gap), row * (ph + row_gap), scale, X_LIM, Y_LIM)
        d.uses_map = False
        draw_base(m, highlight=state.free_storage(), node_labels=(col == 0 and row == 0))
        draw_state(m, state, emphasis=emphasis)
        b = m.box
        d.text(b.x0, b.y0 - 30, title, size=S.h, weight=600, fill=color, layer="labels")
        d.text(b.x0, b.y0 - 12, subtitle, size=S.small, family="mono", fill=T.muted, layer="labels")
        d.text_lines(b.x0, b.y1 + 40, lines, size=S.small, fill=T.fg2, lh=1.45)
        return m

    panel(0, 0, "1. Shared start at 19 s (both builds)", T.fg, "t9 retrieved; its empty tray is in B1", AFTER_T9,
          ["Job 0, the same plan in both: t6 P6>W5, t9 P9>P6, t8 P8>P9,",
           "t6 W5>P8, t9 P6>B1, payload out. a2 is under the empty t9 in B1,",
           "a1 under t6 on P8. P6 is the only free storage node."])

    m = panel(1, 0, "2. Next plan from the same start", T.fg, "the builds retrieve different payloads", AFTER_T9,
              ["Both plans first take t9 back to P6 (grey, dashed).",
               "1c5b0473 (green): retrieves t6, P8>W5>W2>W3>B1.",
               "649f95cf (red): retrieves t11, E11>P8>W5>W2>W3>B1, stopping",
               "on P8 and W5 while 8 other moves reshuffle the garage."])
    m.route([1, 3, 2, 5, 6], T.faint, sw=2.5, dash="5 4")
    m.route([8, 5, 2, 3, 1], T.green, sw=3.5, offset=(10, 10), num=1, num_at=0)
    m.route([11, 8, 5, 2, 3, 1], T.red, sw=3.5, offset=(-10, -10), num=2, num_at=0)
    b = m.box
    for k, (label, color) in enumerate((("1  1c5b0473: t6 to B1", T.green), ("2  649f95cf: t11 to B1", T.red))):
        label_pill(d, b.x1 - 10, b.y1 - 46 + 24 * k, label, color=color, size=10, bg=T.bg_deep, border=color,
                   anchor="end")

    panel(0, 1, "3. 1c5b0473 when its plan is done", T.green, "t6 in B1; P8 is free", OLD_NEXT_END,
          ["t6 is in B1 for its payload to come out. Its empty tray can go back",
           "to P8, which is free and next to the lane. The drain carries on;",
           "t11 is retrieved 6th, at 165 s."])
    m = panel(1, 1, "4. 649f95cf when its plan is done", T.red, "t11 in B1; E11 is free, behind P8", NEW_JOB1_END,
              ["Move 6 of the plan put t8 (XL payload) back on P8 (red). Once",
               "t11's payload is out, the empty t11 needs E11, which is behind P8, and t8",
               "can only go to W2, W3 or W5, on that route. Stall (figure 02)."],
              emphasis=(11, 8))
    m.route([9, 8], T.red, sw=3, num=6, num_at=0)

    frame(d, title="175 E 82nd drain: where the plans of 1c5b0473 and 649f95cf part",
          subtitle="Plans and paths from the scheduler's logged tray moves and trajectories in the local runs; "
                   "the Nov 10 and Nov 11 nightlies plan the same.",
          legend=LEGEND[:3] + [("route", T.green, "1c5b0473's path"), ("route", T.red, "649f95cf's path"),
                               ("dash", T.faint, "both builds"), ("dashbox", C_STORE, "free storage node")],
          footnote=FOOTNOTE)
    return d


def export_png(svg: Path, width: float, height: float) -> None:
    """Rasterize with headless Chrome at 1.5x (for Jira), sized to the SVG canvas."""
    import subprocess
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    failed = False
    for doc in (fig_states(), fig_stall(), fig_divergence()):
        out = out_dir / f"{doc.name}.svg"
        out.write_text(doc.render(interactive=False), encoding="utf-8")
        export_png(out, doc.canvas.w, doc.canvas.h)
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:6]}" if overlaps else ""))
    sys.exit(1 if failed else 0)
