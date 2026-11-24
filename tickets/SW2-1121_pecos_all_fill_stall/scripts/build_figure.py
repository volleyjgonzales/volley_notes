"""Figure of the two SW2-1121 scenario tests of PR #1075, drawn with the scheduler_package SVG kit (light theme),
in the style of tickets/SW2-1215_e82nd_drain_hang/scripts/build_figure.py.

Usage: python3 scripts/build_figure.py
  -> figures/01_tested_scenarios.svg   row A: BayJob.RebalanceReadiesTwoBaysNearFull; row B:
                                       BayJob.RebalanceParksBlockingTrayAfterEmptyTrayLeaves. Each row: the state, the
                                       plan without the fix and the plan with PR #1075
The SVG is also exported as a PNG (headless Chrome, 1.5x) for Jira and GitHub.

Read with `git show` from VOLLEY_REF (default origin/jmg/SW2-1121/order-tray-moves-by-occupancy) in the volley repo
(VOLLEY_WS, default ~/volley), whatever branch the checkout is on:
  layout (floors 0, 1)   src/config/site_config/layouts/5675_pecos_all.yaml
  states                 src/planner/scheduler/test/scenarios/initial_states/5675_pecos_all/<name>.yaml, replayed
                         from a pecos_all fill run on main a6ee111d7 (scripts/replay_state.py)
  plans with the fix     src/planner/scheduler/test/scenarios/plan/bay_job/<Test>.yaml: each tray's carried path,
                         from its lift to its lower
  tray 14 ft x 7 ft      src/common/include/common/constants.hpp (kTrayLength, kTrayWidth)
The plans without the fix failed and have no recording: their tray moves are the scheduler's own (logged after tray
assignment); t175's path from BL148 to B21 in A2 is the layout's shortest, t199's path in B2 is the one the recorded
plan gives the same move. Heading 90 (west) everywhere; the chevron marks a footprint's front.
"""
import os
import subprocess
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
# Read from a git ref, not the working tree, so the figure does not depend on the branch the checkout is on.
REF = os.environ.get("VOLLEY_REF", "origin/jmg/SW2-1121/order-tray-moves-by-occupancy")
LAYOUT = Path("src/config/site_config/layouts/5675_pecos_all.yaml")


def read_repo(path: Path) -> str:
    return subprocess.run(["git", "-C", str(VOLLEY), "show", f"{REF}:{path}"], check=True, capture_output=True,
                          text=True).stdout
IN = 0.0254
TRAY = (14 * 12 * IN, 7 * 12 * IN)          # kTrayLength, kTrayWidth: 4.267 x 2.134
PREFIX = {"Parking": "P", "Waypoint": "W", "Bay": "B", "BLift": "BL", "AgvCharge": "C", "Lift": ""}   # a Lift node is a VRC stop: labelled by its VRC
X_LIM, Y_LIM = (13.4, 46.4), (6.4, 47.0)    # all of floor 0
C_STORE, C_BAY, C_LIFT = facility.C_PARK, facility.C_BAY, T.teal
C_BLIFT = "#4338CA"                         # indigo: a blue like the bays, told apart from B7 and B21
BAY_COLOR = {7: C_BAY, 21: C_BAY, 148: C_BLIFT, 131: C_LIFT, 184: C_LIFT, 190: C_BLIFT}   # VRCs take the bays' shape
VRC_OF = {131: 1, 184: 1, 148: 2, 190: 2}


@dataclass
class Node:
    id: int
    x: float
    y: float
    type: str
    real_type: str
    window: tuple

    @property
    def label(self):
        return f"{PREFIX[self.real_type]}{self.id}"


def load_layout(floor: int):
    data = yaml.safe_load(read_repo(LAYOUT))
    windows = {w["name"]: (w["length_m"], w["width_m"]) for w in data["parking_windows"]}
    nodes = {}
    for n in data["nodes"]:
        if n["floor"] != floor:
            continue
        draw_type = "Lift" if n["type"] in ("Lift", "BLift") else n["type"]
        nodes[n["id"]] = Node(n["id"], float(n["x"]), float(n["y"]), draw_type, n["type"],
                              windows.get(n.get("max_resource_size"), TRAY))
    edges = [(e["src"], e["dst"]) for e in data["edges"] if e["src"] in nodes and e["dst"] in nodes]
    return nodes, edges


FLOORS = {floor: load_layout(floor) for floor in (0, 1)}


def use_floor(floor: int) -> None:
    """The kit's Map reads facility.NODES / EDGES; switch them (and NODES here) to one floor."""
    global NODES
    facility.NODES, facility.EDGES = FLOORS[floor]
    NODES = facility.NODES


use_floor(0)
assert [nid for nid, n in NODES.items() if n.real_type in ("Bay", "BLift")] == [7, 21, 148], "layout changed"
assert {(170, 175), (169, 170)} <= {tuple(sorted(e)) for e in facility.EDGES}, "layout changed"

def light_corridors(self: Map) -> None:
    w = TRAY[1] * self.s
    for a, b in facility.EDGES:
        A, B = NODES[a], NODES[b]
        if {A.real_type, B.real_type} <= {"Waypoint", "Bay"}:
            (x0, y0), (x1, y1) = self.P(a), self.P(b)
            self.d.path(f"M{x0} {y0} L{x1} {y1}", stroke="#DCE3EC", sw=w, cap="square", layer="bg",
                        bbox=BBox(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))


Map.corridors = light_corridors


def footprint(m: Map, nid: int, size) -> BBox:
    x, y = m.P(nid)
    w, h = size[0] * m.s, size[1] * m.s     # heading 90: long side along x
    return BBox(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def front(m: Map, b: BBox, color: str) -> None:
    """Chevron at the front of a heading-90 footprint: the west (left) short side."""
    x, dx, h = b.x0 + 0.13 * b.w, 0.08 * b.w, 0.28 * b.h
    m.d.path(f"M{x:.1f} {b.cy - h:.1f} L{x - dx:.1f} {b.cy:.1f} L{x:.1f} {b.cy + h:.1f}", stroke=color, sw=2,
             layer="top", bbox=BBox(x - dx, b.cy - h, x, b.cy + h))


def door_side(nid: int) -> str:
    """The side of the bay that faces its one neighbour (the garage door), as layout_plotter.py draws it."""
    other = next(b if a == nid else a for a, b in facility.EDGES if nid in (a, b))
    dx, dy = NODES[other].x - NODES[nid].x, NODES[other].y - NODES[nid].y
    if abs(dx) >= abs(dy):
        return "east" if dx > 0 else "west"
    return "north" if dy > 0 else "south"


def draw_bay(m: Map, nid: int) -> None:
    d, n, col = m.d, NODES[nid], BAY_COLOR[nid]
    b = footprint(m, nid, (n.window[0], n.window[1] + 0.9))
    d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill=T.tint(col, 0.12, T.bg_deep), stroke=col, sw=1.6, layer="under")
    side = door_side(nid)
    if side in ("east", "west"):
        x = b.x1 if side == "east" else b.x0
        d.line(x, b.y0 + 4, x, b.y1 - 4, stroke=col, sw=4, cap="round", layer="under")
    else:
        y = b.y0 if side == "north" else b.y1
        d.line(b.x0 + 6, y, b.x1 - 6, y, stroke=col, sw=4, cap="round", layer="under")
    front(m, b, col)
    d.text(b.x0 + 0.24 * b.w, b.y1 - 7, n.label, size=10.5, family="mono", weight=700, fill=col, layer="labels",
           halo=T.bg_deep, halo_w=3)
    if n.real_type in ("BLift", "Lift"):
        d.circle(*m.P(nid), 3.2, fill=col, layer="over")
        d.text(b.x0 + 0.24 * b.w, b.y0 + 8, "BLift" if n.real_type == "BLift" else f"VRC {VRC_OF[nid]}", size=9, family="mono", fill=col, layer="labels",
               halo=T.bg_deep, halo_w=3)


def draw_base(m: Map, *, show_w169: bool = True) -> None:
    d = m.d
    m.floor(axes=True)
    m.clip()
    m.corridors()
    for nid, n in NODES.items():
        if n.real_type == "Parking":
            b = footprint(m, nid, n.window)
            d.rect(b.x0, b.y0, b.w, b.h, rx=3, fill=T.tint(C_STORE, 0.10, T.bg_deep),
                   stroke=T.tint(C_STORE, 0.55, T.bg_deep), sw=1, layer="under")
            d.text(b.x0 + 3, b.y1 - 6, n.label, size=8, family="mono", weight=600,
                   fill=T.tint(C_STORE, 0.9, T.bg_deep), layer="labels", halo=T.bg_deep, halo_w=2.5)
    for nid in BAY_COLOR:
        if nid in NODES:
            draw_bay(m, nid)
    m.edges(sw=1.1)
    m.nodes(labels=False)
    m.unclip()
    if 169 not in NODES or not show_w169:
        return
    x, y = m.P(169)
    d.text(x - 6, y - 8, "W169", size=9, family="mono", fill=T.muted, anchor="end", halo=T.bg_deep, halo_w=3,
           layer="labels")


def draw_tray(m: Map, nid: int, label: str | None, *, emphasis=False, payload=False, chip_pos="tr") -> BBox:
    d, color = m.d, T.amber
    b = footprint(m, nid, TRAY)
    d.rect(b.x0, b.y0, b.w, b.h, rx=4, fill=T.tint(color, 0.25 if emphasis else 0.14, T.bg_deep), stroke=color,
           sw=2.4 if emphasis else 1.1, layer="main")
    if payload:
        cw, ch = b.w * 0.66, b.h * 0.62
        d.rect(b.cx - cw / 2 + 2, b.cy - ch / 2, cw, ch, rx=ch * 0.42, fill=T.tint(T.fg2, 0.35, T.bg_deep),
               stroke=T.fg2, sw=1.1, layer="main")
    front(m, b, color)
    if label:
        if chip_pos == "out":
            chip(d, b.x1 + 8, b.cy, label, color, anchor="start", size=9, fill=T.tint(color, 0.3, T.bg_deep))
        elif chip_pos == "bl":
            chip(d, b.x0 + 0.24 * b.w, b.y1 - 1, label, color, anchor="start", size=9,
                 fill=T.tint(color, 0.3, T.bg_deep))
        else:
            chip(d, b.x1 - 1, b.y0 + 1, label, color, anchor="end", size=8, fill=T.tint(color, 0.3, T.bg_deep))
    return b


def blocked(m: Map, nid: int, toward: int | None = None) -> None:
    """A red X on the node, or halfway to the node `toward`."""
    x, y = m.P(nid)
    if toward is not None:
        tx, ty = m.P(toward)
        x, y = (x + tx) / 2 + 5, (y + ty) / 2
    for s in (-1, 1):
        m.d.line(x - 9, y - 9 * s, x + 9, y + 9 * s, stroke=T.red, sw=3.2, layer="top")


def assignment(m: Map, src: int, dst: int, bend: tuple, color: str) -> None:
    """Dashed curve from the assigned tray to its bay: which tray, not the path it drives."""
    d = m.d
    (x0, y0), (x1, y1), (cx, cy) = m.P(src), m.P(dst), m.P(bend)
    d.path(f"M{x0:.1f} {y0:.1f} Q{cx:.1f} {cy:.1f} {x1:.1f} {y1:.1f}", stroke=color, sw=2, dash="6 4", layer="top",
           bbox=BBox(min(x0, x1, cx), min(y0, y1, cy), max(x0, x1, cx), max(y0, y1, cy)))
    tx, ty = 0.15 * cx + 0.85 * x1, 0.15 * cy + 0.85 * y1
    d.arrowhead((x1, y1), (tx, ty), kind="filled", color=color, size=10, layer="top")


def load_state(name: str) -> tuple[dict, dict]:
    """(node -> (tray id, has payload), node -> agv id), on the current floor."""
    data = yaml.safe_load(read_repo(STATES / f"{name}.yaml"))
    trays = {t["pose"]["node_id"]: (t["id"], "payload_id" in t) for t in data["trays"]
             if t["pose"]["node_id"] in NODES}
    agvs = {a["pose"]["node_id"]: a["id"] for a in data["agvs"] if a["pose"]["node_id"] in NODES}
    return trays, agvs


def carried_paths(test: str) -> tuple[dict, dict]:
    """(tray id -> carried path on floor 0, with (tray, 1) for floor 1; tray id -> carrying agv id), from the recorded
    plan. A VRC 1 ride enters floor 0 at node 131."""
    data = yaml.safe_load(read_repo(PLANS / f"{test}.yaml"))
    trays_by_node = {t["pose"]["node_id"]: t["id"] for t in yaml.safe_load(
        read_repo(STATES / f"{data['initial_state'].split('/')[1]}.yaml"))["trays"]}
    paths, carriers, carrying = {}, {}, {}
    for n in data["output"]["response"]["schedule"]["nodes"]:
        if n["type"] != 1:
            continue
        src, dst = n["agv_command"]["src"], n["agv_command"]["dst"]
        agv = n["agv_id"]
        if not src.get("lift") and dst.get("lift"):
            carrying[agv] = [trays_by_node[src["pose"]["node_id"]], [src["pose"]["node_id"]]]
        elif src.get("lift") and dst.get("lift"):
            carrying[agv][1].append(dst["pose"]["node_id"])
        elif src.get("lift") and not dst.get("lift"):
            tray, path = carrying.pop(agv)
            floor0 = [nid for nid in path if nid in FLOORS[0][0]]
            if floor0 and path[0] not in FLOORS[0][0]:
                floor0 = [131] + floor0
            paths[tray] = floor0
            paths[(tray, 1)] = [nid for nid in path if nid in FLOORS[1][0]]
            carriers[tray] = agv
    return paths, carriers


def draw_agv(m: Map, nid: int, label: str, *, under_tray: bool) -> None:
    """kAgvLength x kAgvWidth, nose (chevron) facing west; dashed when it is under a tray."""
    d, col = m.d, T.green
    b = footprint(m, nid, AGV)
    d.rect(b.x0, b.y0, b.w, b.h, rx=b.h * 0.22, fill="none" if under_tray else T.tint(col, 0.22, T.bg_deep),
           stroke=col, sw=2, dash="5 3" if under_tray else None, layer="top")
    front(m, b, col)
    chip(d, b.cx + 4, b.cy - 6, label, col, anchor="middle", size=8.5, fill=T.tint(col, 0.25, T.bg_deep), layer="top")


STATES = Path("src/planner/scheduler/test/scenarios/initial_states/5675_pecos_all")
PLANS = Path("src/planner/scheduler/test/scenarios/plan/bay_job")
AGV = (157.5 * IN, 73.5 * IN)               # kAgvLength, kAgvWidth: 4.000 x 1.867
X_F1, Y_F1 = (20.6, 46.0), (23.6, 40.6)   # floor 1 (the mezzanine), same axes as floor 0
C_ROUTE, C_ASSIGN = T.fg2, C_BLIFT
STATE_A, TEST_A = "near_full_bays_ready_to_retrieve", "RebalanceReadiesTwoBaysNearFull"
STATE_B, TEST_B = "near_full_empty_tray_behind_loaded_tray", "RebalanceParksBlockingTrayAfterEmptyTrayLeaves"
(PATHS_A, AGV_A), (PATHS_B, AGV_B) = carried_paths(TEST_A), carried_paths(TEST_B)
T175_TO_B21 = [148, 158, 163, 164, 159, 153, 149, 132, 128, 25, 22, 41, 21]   # shortest; the plan on main failed
assert PATHS_A[175] == PATHS_B[175] == [175, 170, 165, 164, 163, 158, 148], PATHS_A
assert PATHS_A[(188, 1)] == [188, 186, 185, 184]
assert PATHS_A[188] == [131, 132, 128, 25, 22, 41, 21] and PATHS_B[199][-1] == 170 and PATHS_B[151][-1] == 21
assert AGV_A == {170: 1, 175: 1, 188: 3} and AGV_B == {170: 3, 175: 3, 199: 2, 151: 2}, (AGV_A, AGV_B)

LEGEND = [("box", T.amber, "tray (thick: the trays that move)"), ("fill", T.tint(T.fg2, 0.5, T.bg), "payload"),
          ("box", T.green, "AGV (dashed: under a tray)"), ("box", C_BAY, "Bay"),
          ("box", C_BLIFT, "BLift (bay VRC, VRC 2)"), ("box", C_LIFT, "VRC 1 (Lift node)"),
          ("dasharrow", C_ASSIGN, "empty tray assigned to a bay"),
          ("dot", C_ROUTE, "where a moving tray starts"), ("route", C_ROUTE, "tray move, numbered in plan order"),
          ("route", T.red, "the move that breaks the plan")]
FOOTNOTE = ("5675_pecos_all as tools/scripts/layout_plotter.py draws it: all of floor 0 in every panel, and floor 1 "
            "on the right of each row. tray-N = tray_id N, agv-N = agv_id N; P parking, W waypoint, B Bay, BL BLift, "
            "a bare number a VRC stop (VRC 1: 131 and 184; VRC 2: 148 and 190). Every tray and AGV in view is drawn, "
            "from the tests' initial states, replayed from a pecos_all fill run on main a6ee111d7 at the rebalance "
            "that stalled it (row A) and at the one that stalled it with only the first fix (row B); AGVs are drawn "
            "in the start panels. Paths and AGVs with the fix are the recorded plans'; without the fix the plans "
            "failed, so their moves are the scheduler's own, without an AGV, and tray-175's path to B21 in A2 is the "
            "layout's shortest. Rebalance target: half of the three bays ready to insert, so two bays in one plan. "
            "To scale; heading 90 (west), the chevron marks the front.")


def fig_tested_scenarios() -> Doc:
    d = Doc("01_tested_scenarios", "5675_pecos_all: the two rebalance plans PR #1075 fixes",
            "Row A: on main, readying B21 takes tray-175 back out of BL148. Row B: with only that fixed, B21's "
            "blocking tray tray-199 parks on P170 before tray-175 has passed. Each row: the state, the plan without "
            "the fix, the plan with PR #1075, and floor 1.")
    scale, gap, row_gap = 13, 64, 280
    pw = (X_LIM[1] - X_LIM[0]) * scale
    ph = (Y_LIM[1] - Y_LIM[0]) * scale

    def panel(col, row, title, color, lines, state, *, emphasis, labels=None, agvs=None, xlim=X_LIM, ylim=Y_LIM):
        m = Map(d, col * (pw + gap), row * (ph + row_gap), scale, xlim, ylim)
        d.uses_map = False
        draw_base(m, show_w169=169 not in state)
        labels = labels or {}
        for nid, (tray, payload) in state.items():
            named = tray in emphasis
            draw_tray(m, nid, f"tray-{tray}" if named else None, emphasis=named, payload=payload,
                      chip_pos=labels.get(tray, "tr"))
        for nid, agv in (agvs or {}).items():
            draw_agv(m, nid, f"agv-{agv}", under_tray=nid in state)
        b = m.box
        d.text(b.x0, b.y0 - 12, title, size=S.h, weight=600, fill=color, layer="labels")
        d.text_lines(b.x0, b.y1 + 40, lines, size=S.small, fill=T.fg2, lh=1.45)
        return m

    def row_heading(row, title, subtitle):
        y = row * (ph + row_gap) - 40
        d.text(0, y - 18, title, size=S.h + 1, weight=600, fill=T.fg, layer="labels")
        d.text(0, y, subtitle, size=S.small, family="mono", fill=T.muted, layer="labels")

    def step(m, path, num, *, color=C_ROUTE, dash=None, offset=(0, 0), at=0.5):
        """A tray move: a dot where the tray starts, the arrow, and the step number on the arrow itself, at `at`
        of its length (halfway by default), so it reads as that arrow's number."""
        pts = m.route(path, color, sw=3, dash=dash, offset=offset)
        d.circle(*pts[0], 5.5, fill=color, stroke=T.bg_deep, sw=2, layer="top")
        lengths = [((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5 for (x0, y0), (x1, y1) in zip(pts, pts[1:])]
        left = at * sum(lengths)
        for (x0, y0), (x1, y1), length in zip(pts, pts[1:], lengths):
            if left <= length:
                f = left / length if length else 0
                num_badge(d, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, num, color, r=9)
                return
            left -= length

    # Row A
    trays_a, agvs_a = load_state(STATE_A)
    row_heading(0, "A. On main: readying B21 takes tray-175 back out of BL148",
                "BayJob.RebalanceReadiesTwoBaysNearFull, state near_full_bays_ready_to_retrieve")
    m = panel(0, 0, "A1. Start: 28 of 36 trays loaded, all bays empty", T.fg,
              ["BL148 and B21 both need an empty tray.",
               "Nearest to BL148: tray-175, behind loaded tray-170.",
               "Nearest to B21, once the plan has put tray-175",
               "in BL148: tray-175 again, taken back out."],
              trays_a, emphasis={170, 175}, labels={}, agvs=agvs_a)
    assignment(m, 175, 148, (46.0, 37.0), C_ASSIGN)
    assignment(m, 148, 21, (15.5, 25.0), T.red)
    m = panel(1, 0, "A2. Plan on main: fails", T.red,
              ["1  tray-170: P170 > W169",
               "2  tray-175: P175 > BL148",
               "3  tray-175: BL148 > B21",
               "The AGV that set tray-175 down in BL148 is",
               "still under it when another is sent to fetch it:",
               "'a2's destination pose 148@90 is on the same",
               "node as a1'. Every retry plans the same."],
              trays_a, emphasis={170, 175}, labels={})
    step(m, PATHS_A[170], 1)
    step(m, PATHS_A[175], 2, offset=(5, 5))
    step(m, T175_TO_B21, 3, color=T.red, dash="6 5", offset=(-5, -5))
    m = panel(2, 0, "A3. With PR #1075: plans", T.green,
              ["The search skips trays standing in another bay.",
               "1  agv-1 carries tray-170: P170 > W169",
               "2  agv-1 carries tray-175: P175 > BL148",
               "3  agv-3 carries tray-188, an empty tray from",
               "   floor 1, down VRC 1 (184 > 131) and to B21"],
              trays_a, emphasis={170, 175}, labels={})
    step(m, PATHS_A[170], 1)
    step(m, PATHS_A[175], 2, offset=(5, 5))
    step(m, PATHS_A[188], 3, offset=(0, 5))
    bb = footprint(m, 131, NODES[131].window)
    label_pill(d, bb.x0 - 4, bb.y0 - 12, "tray-188 from floor 1", color=C_ROUTE, size=9.5, bg=T.bg_deep,
               border=C_ROUTE, anchor="start")
    use_floor(1)
    trays_a1, agvs_a1 = load_state(STATE_A)
    m = panel(3, 0, "A3, floor 1: tray-188 to VRC 1", T.green,
              ["Floor 1 (the mezzanine).",
               "3  agv-3 lifts the empty tray-188 on P188 and",
               "   carries it to VRC 1 (node 184), which takes",
               "   it down to node 131 on floor 0.",
               "Node 190 is VRC 2, the floor-1 stop of BL148."],
              trays_a1, emphasis={188}, agvs=agvs_a1, xlim=X_F1, ylim=Y_F1)
    step(m, PATHS_A[(188, 1)], 3, offset=(0, 5))
    use_floor(0)

    # Row B
    trays_b, agvs_b = load_state(STATE_B)
    named_b = {170, 175, 199, 151}
    labels_b = {}
    row_heading(1, "B. With only the first fix: tray-199 parks on P170 before tray-175 has passed",
                "BayJob.RebalanceParksBlockingTrayAfterEmptyTrayLeaves, state near_full_empty_tray_behind_loaded_tray")
    m = panel(0, 1, "B1. Start: 29 of 36 trays loaded, all bays empty", T.fg,
              ["BL148's empty tray tray-175 is behind loaded tray-170.",
               "B21's empty tray tray-151 is behind loaded tray-199.",
               "tray-170 and tray-199 must move first; the free",
               "spots near full are W169 and P170 (once tray-170",
               "has left)."],
              trays_b, emphasis=named_b, labels=labels_b, agvs=agvs_b)
    assignment(m, 175, 148, (46.0, 37.0), C_ASSIGN)
    assignment(m, 151, 21, (44.5, 24.5), C_ASSIGN)
    m = panel(1, 1, "B2. Plan without the ordering fix: fails", T.red,
              ["Nothing orders tray-199's move after tray-175's,",
               "so it can come first:",
               "1  tray-170: P170 > W169",
               "2  tray-199: P150 > P170, tray-175 still behind it",
               "Then tray-175 has no path to BL148:",
               "'assigned event cost is infeasible'."],
              trays_b, emphasis=named_b, labels=labels_b)
    step(m, PATHS_B[170], 1)
    step(m, PATHS_B[199], 2, color=T.red, offset=(-5, -5))
    m.route(PATHS_B[175], T.red, sw=2.6, dash="6 5", offset=(5, 5))
    blocked(m, 170, toward=165)
    m = panel(2, 1, "B3. With PR #1075: plans", T.green,
              ["tray-199's move waits for the moves through P170:",
               "1  agv-3 carries tray-170: P170 > W169",
               "2  agv-3 carries tray-175: P175 > BL148",
               "3  agv-2 carries tray-199: P150 > P170, after",
               "   tray-175 is down in BL148",
               "4  agv-2 carries tray-151: P151 > B21"],
              trays_b, emphasis=named_b, labels=labels_b)
    step(m, PATHS_B[170], 1)
    step(m, PATHS_B[175], 2, offset=(5, 5))
    step(m, PATHS_B[199], 3, offset=(-6, -7), at=0.38)
    step(m, PATHS_B[151], 4, offset=(6, 7), at=0.7)
    use_floor(1)
    trays_b1, agvs_b1 = load_state(STATE_B)
    panel(3, 1, "B, floor 1: not used by these plans", T.fg,
          ["Floor 1 (the mezzanine) in the same state.",
           "Neither plan moves a tray here: both empty",
           "trays come from floor 0."],
          trays_b1, emphasis=set(), agvs=agvs_b1, xlim=X_F1, ylim=Y_F1)
    use_floor(0)

    frame(d, title="5675_pecos_all fill: the two rebalance plans PR #1075 fixes (SW2-1121)",
          subtitle="One rebalance plan readies BLift BL148 and Bay B21 for insert. States from a pecos_all fill run "
                   "on main, as in the two scenario tests.",
          legend=LEGEND, footnote=FOOTNOTE)
    return d


def export_png(svg: Path, width: float, height: float) -> None:
    """Rasterize with headless Chrome at 1.5x (for Jira), sized to the SVG canvas."""
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    failed = False
    for doc in (fig_tested_scenarios(),):
        out = out_dir / f"{doc.name}.svg"
        out.write_text(doc.render(interactive=False), encoding="utf-8")
        export_png(out, doc.canvas.w, doc.canvas.h)
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:6]}" if overlaps else ""))
    sys.exit(1 if failed else 0)
