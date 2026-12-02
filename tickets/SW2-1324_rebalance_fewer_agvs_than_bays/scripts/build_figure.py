"""SW2-1324 figures: why a pecos_all fill with one or two AGVs fails its startup rebalance, and the fix. Drawn with
the scheduler_package SVG kit (light theme), reusing the layout drawing of
tickets/SW2-1121_pecos_all_fill_stall/scripts/build_figure.py.

Usage: python3 scripts/build_figure.py
  -> figures/01_one_agv.svg and .png (02_two_agvs is not rebuilt: its 36-tray state was removed) (headless Chrome, 1.5x)

Inputs:
  layout   src/config/site_config/layouts/5675_pecos_all.yaml at VOLLEY_REF (default origin/main), floor 0
  state    src/planner/scheduler/test/scenarios/initial_states/5675_pecos_all/
           empty_trays_p2_p5_free_one_agv_on_charger_10.yaml (sim-in-cloud v1, 34 trays, 1 AGV), and the recorded plan
           plan/bay_job/StartupReadiesThreeBaysWith34TraysOneAgv.yaml, both from the working tree of ~/volley
           (VOLLEY_WS) on jmg/SW2-1324/rebalance-bays-in-parallel
  sizes    tray 14 ft x 7 ft, AGV 157.5 in x 73.5 in (src/common/include/common/constants.hpp)
The plan on main fails before it has any moves, so the moves drawn on main are examples: each bay's empty tray is the stall
nearest to it, and every leg is the layout's shortest path. Which bay a1 fills first does not change the failure.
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
import svgkit  # noqa: E402
from svgkit import BBox, Doc  # noqa: E402
from theme import S, T  # noqa: E402

VOLLEY = Path(os.environ.get("VOLLEY_WS", Path.home() / "volley"))
# Read from a git ref, not the working tree, so the figure does not depend on the branch the checkout is on.
REF = os.environ.get("VOLLEY_REF", "origin/main")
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


def draw_agv(m: Map, nid: int, label: str, *, under_tray: bool) -> None:
    """kAgvLength x kAgvWidth, nose (chevron) facing west; dashed when it is under a tray."""
    d, col = m.d, T.green
    b = footprint(m, nid, AGV)
    d.rect(b.x0, b.y0, b.w, b.h, rx=b.h * 0.22, fill="none" if under_tray else T.tint(col, 0.22, T.bg_deep),
           stroke=col, sw=2, dash="5 3" if under_tray else None, layer="top")
    front(m, b, col)
    if label:
        chip(d, b.cx + 4, b.cy - 6, label, col, anchor="middle", size=8.5, fill=T.tint(col, 0.25, T.bg_deep),
             layer="top")




# ---- SW2-1324 ----

import heapq  # noqa: E402
import math  # noqa: E402

AGV = (157.5 * IN, 73.5 * IN)               # kAgvLength, kAgvWidth: 4.000 x 1.867
STATES = VOLLEY / "src/planner/scheduler/test/scenarios/initial_states/5675_pecos_all"
STATE = STATES / "empty_trays_p2_p5_free_one_agv_on_charger_10.yaml"     # sim-in-cloud v1, 34 trays, 1 AGV
STATE_TWO_AGVS = STATES / "empty_trays_in_every_stall_agvs_on_chargers_10_and_12.yaml"
RECORDING = VOLLEY / "src/planner/scheduler/test/scenarios/plan/bay_job/StartupReadiesThreeBaysWith34TraysOneAgv.yaml"
CHARGER, BAYS = 10, (7, 21, 148)
TRAY_FOR_BAY = {7: 15, 21: 23, 148: 173}    # tray assignment's choice, as recorded with the fix


def read_recorded_legs(path: Path) -> tuple[list, list, list]:
    """a1's legs in the recorded startup plan: the CLEAN_GARAGE leg, (empty, carried) per tray move, the standby leg."""
    nodes = yaml.safe_load(path.read_text())["output"]["response"]["schedule"]["nodes"]
    moves = [n["agv_command"] for n in nodes if n["type"] == 1]
    clean_job = min(n["job_id"] for n in nodes)
    clean = [n["agv_command"] for n in nodes if n["type"] == 1 and n["job_id"] == clean_job]
    path_of = lambda cmds: [cmds[0]["src"]["pose"]["node_id"]] + [c["dst"]["pose"]["node_id"] for c in cmds
                                                                    if c["dst"]["pose"]["node_id"] != c["src"]["pose"]["node_id"]]
    rebalance = moves[len(clean):]
    legs, current, carrying = [], [], False
    for cmd in rebalance:
        lifted, lowered = cmd["dst"].get("lift", False), cmd["src"].get("lift", False)
        if not carrying and lifted:
            empty, current, carrying = current, [], True
        elif carrying and lowered and not lifted:
            legs.append((path_of(empty), path_of(current)))
            current, carrying = [], False
        else:
            current.append(cmd)
    return path_of(clean), legs, path_of(current)


CLEAN_LEG, RECORDED_TRAY_LEGS, STANDBY_LEG = read_recorded_legs(RECORDING)
RECORDED_LEGS = [(empty, carried, offset) for (empty, carried), offset
                 in zip(RECORDED_TRAY_LEGS, [(6, 0), (-6, 6), (6, -6)])]
# Logged on main (two AGVs): round 1 a1 takes t173 to BL148, round 2 a2 takes t23 to B21; round 3 fails on t5.
MAIN_LEGS_TWO_AGVS = {1: (CHARGER, 173, 148), 2: (12, 23, 21)}
C_AGV = {1: T.teal, 2: T.violet}
OFFSET_AGV = {1: (-7, -7), 2: (7, 7)}     # recorded: the AGV left in BL148 drives to charger C156
C_ROUTE, C_EMPTY_LEG, C_OPEN, C_HELD = T.fg2, T.green, T.amber, C_BAY


def load_state(path: Path = STATE) -> tuple[dict, dict, dict]:
    data = yaml.safe_load(path.read_text())
    trays = {t["pose"]["node_id"]: t["id"] for t in data["trays"]}
    agvs = {a["pose"]["node_id"]: a["id"] for a in data["agvs"]}
    bays = {b["id"]: b["state"] for b in data["bays"]}
    return trays, agvs, bays


TRAYS_ALL, AGVS, BAY_STATES = load_state()
# Recorded plan BayJob.RebalanceReadiesThreeBaysWithTwoAgvs (jmg/SW2-1324/rebalance-bays-in-parallel): agv -> [(empty leg, carried leg)]
RECORDED_LEGS_TWO_AGVS = {
    2: [([12, 11, 6, 5], [5, 9, 8, 31, 7]),
        ([7, 31, 8, 13, 18, 22, 25, 128, 132, 149, 153, 159, 164, 169, 174, 173], [173, 168, 163, 158, 148])],
    1: [([10, 9, 8, 13, 18, 22, 23], [23, 22, 41, 21])],
}
TRAYS = {nid: tid for nid, tid in TRAYS_ALL.items() if nid in NODES}


def shortest(src: int, dst: int) -> list:
    adj = {}
    for a, b in facility.EDGES:
        w = math.dist((NODES[a].x, NODES[a].y), (NODES[b].x, NODES[b].y))
        adj.setdefault(a, []).append((b, w))
        adj.setdefault(b, []).append((a, w))
    queue, seen = [(0.0, src, [src])], set()
    while queue:
        cost, node, path = heapq.heappop(queue)
        if node == dst:
            return path
        if node in seen:
            continue
        seen.add(node)
        for nxt, w in adj.get(node, []):
            heapq.heappush(queue, (cost + w, nxt, path + [nxt]))
    raise ValueError(f"no path {src} -> {dst}")


def check_facts() -> None:
    assert len(TRAYS_ALL) == 34 and 2 not in TRAYS_ALL and 5 not in TRAYS_ALL, len(TRAYS_ALL)
    assert AGVS == {CHARGER: 1} and NODES[CHARGER].real_type == "AgvCharge"
    assert [carried[-1] for _, carried in RECORDED_TRAY_LEGS] == [7, 21, 148], RECORDED_TRAY_LEGS
    assert {carried[0]: carried[-1] for _, carried in RECORDED_TRAY_LEGS} == {v: k for k, v in TRAY_FOR_BAY.items()}
    assert set(BAY_STATES) == set(BAYS) and set(BAY_STATES.values()) == {2}, BAY_STATES   # all ready to retrieve
    assert all(nid in TRAYS for nid in TRAY_FOR_BAY.values())
    for bay, stall in TRAY_FOR_BAY.items():
        nearest = min((len(shortest(p, bay)), p) for p in TRAYS)
        assert sum(math.dist((NODES[a].x, NODES[a].y), (NODES[b].x, NODES[b].y))
                   for a, b in zip(shortest(stall, bay), shortest(stall, bay)[1:])) == min(
            sum(math.dist((NODES[a].x, NODES[a].y), (NODES[b].x, NODES[b].y))
                for a, b in zip(shortest(p, bay), shortest(p, bay)[1:])) for p in TRAYS), (bay, stall, nearest)
    print(f"state: {len(TRAYS_ALL)} empty trays ({len(TRAYS)} on floor 0), a1 on C{CHARGER}, bays {BAYS} ready to retrieve")
    print(f"recorded: clean {CLEAN_LEG}, tray legs {RECORDED_TRAY_LEGS}, standby {STANDBY_LEG}")


def bay_pill(m: Map, nid: int, text: str, color: str) -> None:
    b = footprint(m, nid, (NODES[nid].window[0], NODES[nid].window[1] + 0.9))
    label_pill(m.d, b.x0, b.y0 - 11, text, color=color, size=9, bg=T.bg_deep, border=color, anchor="start")


def ghost_tray(m: Map, nid: int) -> None:
    b = footprint(m, nid, TRAY)
    m.d.rect(b.x0, b.y0, b.w, b.h, rx=4, fill=T.bg_deep, stroke=T.amber, sw=1.3, dash="4 3", layer="main")


def leg(m: Map, path: list, color: str, *, dash=None, offset=(0, 0), num=None, at=0.5, sw=3) -> None:
    pts = m.route(path, color, sw=sw, dash=dash, offset=offset)
    if num is None:
        return
    lengths = [math.dist(p, q) for p, q in zip(pts, pts[1:])]
    left = at * sum(lengths)
    for (x0, y0), (x1, y1), length in zip(pts, pts[1:], lengths):
        if left <= length:
            f = left / length if length else 0
            num_badge(m.d, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, num, color, r=9)
            return
        left -= length


def x_mark(m: Map, xy) -> None:
    x, y = xy
    for color, sw in ((T.bg_deep, 7.5), (T.red, 3.8)):
        for s_ in (-1, 1):
            m.d.line(x - 11, y - 11 * s_, x + 11, y + 11 * s_, stroke=color, sw=sw, layer="top")


def _subset_with_ligatures(path: Path, chars: str) -> str:
    """The kit's subsetter with `calt` kept for JetBrains Mono too, so `->` renders as its arrow ligature."""
    key = (path, chars, "calt")
    if key in svgkit._subset_cache:
        return svgkit._subset_cache[key]
    opts = svgkit.ft_subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga", "calt"]
    opts.name_IDs = []
    opts.notdef_outline = True
    font = svgkit.TTFont(str(path), recalcTimestamp=False)
    sub = svgkit.ft_subset.Subsetter(opts)
    sub.populate(text=chars)
    sub.subset(font)
    buf = svgkit.io.BytesIO()
    font.flavor = "woff2"
    font.save(buf)
    data = svgkit.base64.b64encode(buf.getvalue()).decode("ascii")
    svgkit._subset_cache[key] = data
    return data


svgkit._subset_woff2 = _subset_with_ligatures


def paragraph(d: Doc, x: float, y: float, lines: list, *, size=S.small, lh=1.5) -> None:
    """Lines of prose; spans in backticks are set in JetBrains Mono (node sequences, with the arrow ligature)."""
    for i, line in enumerate(lines):
        runs = [(part, "mono" if k % 2 else "sans", 400, T.fg2) for k, part in enumerate(line.split("`")) if part]
        if runs:
            d.rich(x, y + i * size * lh, runs, size=size, baseline="top")


LEGEND = [("box", T.amber, "empty tray (bold: moved)"), ("dashbox", T.amber, "vacated stall"),
          ("box", T.green, "AGV (dashed: under a tray)"), ("box", C_BAY, "bay"), ("box", C_BLIFT, "BLift"),
          ("dasharrow", C_BLIFT, "planned tray move"), ("dash", C_EMPTY_LEG, "AGV travelling empty"),
          ("route", C_ROUTE, "AGV carrying a tray (number: round)"),
          ("dasharrow", T.red, "tray move with no eligible AGV")]
FOOTNOTE = ("Floor 0 of 5675_pecos_all at origin/main, to scale; floor 1 holds the remaining 8 empty trays. Initial "
            "state and jobs as in the sim-in-cloud fill with 34 trays and one AGV, and the scenario test "
            "BayJob.StartupReadiesThreeBaysWith34TraysOneAgv. A2 and A3: AGV assignment's rounds on main, which fail "
            "before any path is planned, so a1's path in A2 is the layout's shortest. B: a1's paths in the plan "
            "recorded with the fix (PR #1108). Bay states are those of AGV assignment's working state. tN: tray from stall N; a1: AGV 1; "
            "P parking, B bay, BL BLift, C charger. Heading 90; the chevron marks the front.")


def fig_one_agv_rebalance() ->Doc:
    d = Doc("01_one_agv", "5675_pecos_all: one AGV cannot ready three bays in one rebalance",
            "A1 to A3: AGV assignment on main. B: the proposed fix.")
    scale, gap = 13, 64
    pw = (X_LIM[1] - X_LIM[0]) * scale

    def panel(col, title, color, lines, *, moved=(), at_bays=(), agv_at=None, under=False):
        m = Map(d, col * (pw + gap), 0, scale, X_LIM, Y_LIM)
        d.uses_map = False
        draw_base(m, show_w169=False)
        for nid in TRAYS:
            if nid in moved:
                ghost_tray(m, nid)
            else:
                draw_tray(m, nid, None)
        for bay in at_bays:
            draw_tray(m, bay, None, emphasis=True)
        if agv_at is not None:
            draw_agv(m, agv_at, "" if agv_at in BAYS else "a1", under_tray=under)
        b = m.box
        d.text(b.x0, b.y0 - 12, title, size=S.h, weight=600, fill=color, layer="labels")
        paragraph(d, b.x0, b.y1 + 40, lines)
        return m

    def planned(m, bays, color):
        for bay in bays:
            stall = TRAY_FOR_BAY[bay]
            assignment(m, stall, bay, ((NODES[stall].x + NODES[bay].x) / 2, NODES[bay].y + 3.5), color)

    m = panel(0, "A1. Initial state", T.fg,
              ["34 empty trays; stalls P2 and P5 are free.",
               "B7, B21 and BL148 are empty and ready to retrieve.",
               "a1, the only AGV, is on charger C10.",
               "The startup plan, CLEAN_GARAGE and",
               "REBALANCE_GARAGE at bay readiness 1.0, needs",
               "three tray moves, each before its bay opens."], agv_at=CHARGER)
    for bay in BAYS:
        bay_pill(m, bay, "ready to retrieve", C_BAY if bay != 148 else C_BLIFT)
    planned(m, BAYS, C_BLIFT)

    m = panel(1, "A2. Round 1 on main: a1 fills BL148", T.fg,
              ["The rebalance chains the bays: each bay's tray",
               "move waits for the previous bay to open. Only",
               "t173 `P173->BL148` is ready in round 1.",
               "1  a1 drives `C10->P173`, carries t173 to BL148",
               "and lowers it; a1 remains under t173.",
               "BL148 then opens before round 2, a1 still inside."],
              moved={173}, at_bays=[148], agv_at=148, under=True)
    leg(m, shortest(CHARGER, 173), C_EMPTY_LEG, dash="5 4", offset=(6, 0))
    leg(m, shortest(173, 148), C_ROUTE, num=1, at=0.5)
    bay_pill(m, 148, "ready to insert, a1 under t173", C_OPEN)
    bay_pill(m, 21, "ready to retrieve", C_BAY)
    bay_pill(m, 7, "ready to retrieve", C_BAY)

    m = panel(2, "A3. Round 2 on main: no AGV is eligible", T.red,
              ["Ready now: t23 `P23->B21`; t15 `P15->B7` waits for",
               "B21 to open. An AGV in a bay that is not ready to",
               "retrieve is excluded from cost evaluation, so the",
               "move has no candidate. The job fails with",
               "\"no AGV has a cost for any tray move\". Both jobs",
               "fail, and the fill never inserts a car."],
              moved={173}, at_bays=[148], agv_at=148, under=True)
    bay_pill(m, 148, "ready to insert, a1 under t173", C_OPEN)
    bay_pill(m, 21, "ready to retrieve", C_BAY)
    bay_pill(m, 7, "ready to retrieve", C_BAY)
    planned(m, (21, 7), T.red)
    x_mark(m, (footprint(m, 148, AGV).x1 + 2, footprint(m, 148, AGV).y0 - 2))

    def stops(path):
        names = {7: "B7", 21: "B21", 148: "BL148"}
        return "->".join(names.get(n, f"C{n}" if NODES[n].real_type == "AgvCharge" else f"P{n}") for n in path)

    lines = ["Each bay's tray move waits only for its own bay,",
             "and a bay opens only after its AGV has driven out.",
             f"0  CLEAN_GARAGE: a1 `{stops([CLEAN_LEG[0], CLEAN_LEG[-1]])}`"]
    for num, (empty_leg, carried_leg) in enumerate(RECORDED_TRAY_LEGS, start=1):
        lines.append(f"{num}  a1 `{stops([empty_leg[0], carried_leg[0], carried_leg[-1]])}`, lowers t{carried_leg[0]}")
    lines.append(f"a1 then waits on C{STANDBY_LEG[-1]}, free for the first insert.")
    m = panel(3, "B. Fix: the recorded plan", T.green, lines,
              moved={carried[0] for _, carried in RECORDED_TRAY_LEGS}, at_bays=list(BAYS), agv_at=STANDBY_LEG[-1],
              under=False)
    leg(m, CLEAN_LEG, C_EMPTY_LEG, dash="5 4", offset=(0, 6))
    for num, (empty_leg, carried_leg, offset) in enumerate(RECORDED_LEGS, start=1):
        leg(m, empty_leg, C_EMPTY_LEG, dash="5 4", offset=offset)
        leg(m, carried_leg, C_ROUTE, num=num, at=0.5)
    leg(m, STANDBY_LEG, C_EMPTY_LEG, dash="5 4", offset=(-6, 0))
    for bay in BAYS:
        bay_pill(m, bay, "opens after a1 leaves", C_OPEN)

    frame(d, title="SW2-1324, 5675_pecos_all fill with one AGV: the startup rebalance cannot assign a second tray move",
          subtitle="Within one plan, AGV assignment matches AGVs to tray moves in rounds, at most one move per AGV "
                   "per round. On main the rebalance chains the bays, so a1 fills BL148, BL148 opens with a1 inside, "
                   "and an AGV in an open bay is not eligible for the next move. Two AGVs run out the same way one "
                   "bay later.",
          legend=LEGEND, footnote=FOOTNOTE)
    return d


def fig_two_agvs() -> Doc:
    d = Doc("02_two_agvs", "5675_pecos_all: two AGVs cannot ready three bays in one rebalance",
            "A1 to A3: AGV assignment on main. B: the plan recorded with the fix.")
    scale, gap = 13, 64
    pw = (X_LIM[1] - X_LIM[0]) * scale

    def panel(col, title, color, lines, *, moved=(), at_bays=(), agvs=()):
        m = Map(d, col * (pw + gap), 0, scale, X_LIM, Y_LIM)
        d.uses_map = False
        draw_base(m, show_w169=False)
        for nid in TRAYS:
            if nid in moved:
                ghost_tray(m, nid)
            else:
                draw_tray(m, nid, None)
        for bay in at_bays:
            draw_tray(m, bay, None, emphasis=True)
        for nid, label in agvs:
            draw_agv(m, nid, "" if nid in BAYS else label, under_tray=nid in BAYS)
        b = m.box
        d.text(b.x0, b.y0 - 12, title, size=S.h, weight=600, fill=color, layer="labels")
        paragraph(d, b.x0, b.y1 + 40, lines)
        return m

    def planned(m, bays, color):
        for bay in bays:
            stall = TRAY_FOR_BAY[bay]
            assignment(m, stall, bay, ((NODES[stall].x + NODES[bay].x) / 2, NODES[bay].y + 3.5), color)

    m = panel(0, "A1. Initial state", T.fg,
              ["36 empty trays, one per stall (28 on floor 0).",
               "B7, B21 and BL148 are empty and ready to retrieve.",
               "a1 is on charger C10 and a2 on charger C12.",
               "REBALANCE_GARAGE at bay readiness 1.0 needs",
               "three tray moves, each followed by its bay's",
               "transition to insert."], agvs=[(10, "a1"), (12, "a2")])
    for bay in BAYS:
        bay_pill(m, bay, "ready to retrieve", C_BAY if bay != 148 else C_BLIFT)
    planned(m, BAYS, C_BLIFT)

    m = panel(1, "A2. Rounds 1 and 2 on main: the AGVs' paths", T.fg,
              ["The bays are chained, so each round has one move.",
               "1  a1 drives `C10->P173`, carries t173 to BL148",
               "2  a2 drives `C12->P23`, carries t23 to B21",
               "t5 `P5->B7` waits for B21 to open and never moves.",
               "Assignments logged on main; the plan fails before",
               "any path is planned, so paths are the shortest."],
              moved={173, 23}, at_bays=[148, 21], agvs=[(148, "a1"), (21, "a2")])
    for agv_id, (start, stall, bay) in MAIN_LEGS_TWO_AGVS.items():
        leg(m, shortest(start, stall), C_AGV[agv_id], dash="5 4", offset=OFFSET_AGV[agv_id])
        leg(m, shortest(stall, bay), C_AGV[agv_id], num=agv_id, at=0.5, offset=OFFSET_AGV[agv_id])
    planned(m, (7,), T.red)

    m = panel(2, "A3. Round 3 on main: both AGVs are in open bays", T.red,
              ["Each bay opened before the next round with its",
               "AGV inside: a1 in BL148, a2 in B21. An AGV in a",
               "bay that is not ready to retrieve is excluded from",
               "cost evaluation, so t5 `P5->B7` has no eligible AGV",
               "and the job fails with \"no AGV has a cost for any",
               "tray move\"."],
              moved={173, 23}, at_bays=[148, 21], agvs=[(148, "a1"), (21, "a2")])
    bay_pill(m, 148, "ready to insert, a1 under t173", C_OPEN)
    bay_pill(m, 21, "ready to insert, a2 under t23", C_OPEN)
    bay_pill(m, 7, "ready to retrieve", C_BAY)
    planned(m, (7,), T.red)
    for bay in (148, 21):
        x_mark(m, (footprint(m, bay, AGV).x1 + 2, footprint(m, bay, AGV).y0 - 2))

    m = panel(3, "B. Fix: recorded plan with two AGVs", T.green,
              ["Round 1: a2 `C12->P5->B7`, lowers t5;",
               "a1 `C10->P23->B21`, lowers t23.",
               "Round 2: a2 `B7->P173->BL148`, lowers t173.",
               "a2 then waits on C156 `BL148->C156`, free for the",
               "first insert; B7 and BL148 open after a2 leaves.",
               "a1 stays under t23, and B21 opens with it inside."],
              moved={5, 23, 173}, at_bays=[7, 21, 148], agvs=[(21, "a1"), (156, "a2")])
    for agv_id, legs in RECORDED_LEGS_TWO_AGVS.items():
        for num, (empty_leg, carried_leg) in enumerate(legs, start=1):
            leg(m, empty_leg, C_AGV[agv_id], dash="5 4", offset=OFFSET_AGV[agv_id])
            leg(m, carried_leg, C_AGV[agv_id], num=num, at=0.5, offset=OFFSET_AGV[agv_id])
    leg(m, STANDBY_LEG, C_AGV[2], dash="5 4", offset=OFFSET_AGV[2])
    bay_pill(m, 7, "opens after a2 leaves", C_OPEN)
    bay_pill(m, 21, "opens with a1 under t23", C_OPEN)
    bay_pill(m, 148, "opens after a2 leaves", C_OPEN)

    frame(d, title="SW2-1324, 5675_pecos_all fill with two AGVs: the startup rebalance cannot assign the third tray move",
          subtitle="On main the rebalance chains the bays, so each round has one tray move. After two rounds both "
                   "AGVs stand in bays that have opened, and neither is eligible for the move to B7. With the fix the "
                   "three moves are ready together, a bay opens only after the AGV inside it has left, and one AGV waits on "
                   "a charger so the first insert has an AGV.",
          legend=LEGEND_TWO_AGVS, footnote=FOOTNOTE_TWO_AGVS)
    return d


LEGEND_TWO_AGVS = [("box", T.amber, "empty tray (bold: moved)"), ("dashbox", T.amber, "vacated stall"),
                   ("box", T.green, "AGV (dashed: under a tray)"), ("box", C_BAY, "bay"), ("box", C_BLIFT, "BLift"),
                   ("dasharrow", C_BLIFT, "planned tray move"), ("route", C_AGV[1], "a1's legs"),
                   ("route", C_AGV[2], "a2's legs"), ("dash", T.fg2, "dashed: travelling empty"),
                   ("route", T.fg2, "solid: carrying a tray (number: round)"),
                   ("dasharrow", T.red, "tray move with no eligible AGV")]
FOOTNOTE_TWO_AGVS = (
    "Floor 0 of 5675_pecos_all at origin/main, to scale; floor 1 holds the remaining 8 empty trays. Initial state and "
    "job as in BayJob.RebalanceReadiesThreeBaysWithTwoAgvs. A2 and A3: the rounds and AGV choices logged on main; the "
    "plan fails before any path is planned, so the paths in A2 are the layout's shortest. B: the paths in the plan "
    "recorded with the fix (jmg/SW2-1324/rebalance-bays-in-parallel). Each AGV's paths are drawn in its colour and "
    "shifted to their own side of the lane. "
    "tN: tray from stall N; aN: AGV N; P parking, B bay, BL BLift, C charger. Heading 90; the chevron marks the front.")


def export_png(svg: Path, width: float, height: float) -> None:
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    check_facts()
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    failed = False
    for doc in (fig_one_agv_rebalance(),):
        out = out_dir / f"{doc.name}.svg"
        out.write_text(doc.render(interactive=False), encoding="utf-8")
        export_png(out, doc.canvas.w, doc.canvas.h)
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:8]}" if overlaps else ""))
    sys.exit(1 if failed else 0)
