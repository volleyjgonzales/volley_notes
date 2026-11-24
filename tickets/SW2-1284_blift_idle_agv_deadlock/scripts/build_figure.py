"""SW2-1284 figure: the two BLifts of the draft 203_arkona_court layout at the failing plans, next to the near-identical
plans that work. Drawn with the scheduler_package SVG kit (light theme), in the style of
tickets/SW2-1121_pecos_all_fill_stall/scripts/build_figure.py.

Usage: python3 scripts/build_figure.py
  -> figures/01_blift_deadlock.svg and .png (headless Chrome, 1.5x)

Inputs (nothing typed by hand except captions):
  layouts      ~/Downloads/SW2-1284_repro/fill_full_123_trays/203_arkona_court_AS_RUN.yaml (fill),
               ~/Downloads/SW2-1284_repro/install_files/203_arkona_court.yaml (drain); not in the repo
  states       ~/volley/artifacts/sw2_1284/{fill,drain}/plan_NNNN_request.yaml, the plan requests extracted from
               Jon Lessner's bags (scripts in the notes README, Phase 1)
  plans        plan_NNNN_response.yaml of the two plans that work (#25 fill, #76 drain): each tray's carried path
  tray size    14 ft x 7 ft (common/constants.hpp kTrayLength, kTrayWidth); AGV kAgvLength x kAgvWidth
The failing plans (#28 fill, #78 drain) have no schedule: only their message. Which step asks for the move of the
other BLift's tray is shown in figure 2 (02_blift_mechanism), from the replay logs. Heading 90 (long side along x).
"""
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
TICKET = HERE.parent
sys.path.insert(0, str(HERE))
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
from plan_paths import carried_moves  # noqa: E402
from svgkit import BBox, Doc  # noqa: E402
from theme import S, T  # noqa: E402

REPRO = Path(os.environ.get("SW2_1284_REPRO", Path.home() / "Downloads" / "SW2-1284_repro"))
PLANS = Path(os.environ.get("SW2_1284_PLANS", TICKET / "repro"))
LAYOUTS = {"fill": REPRO / "fill_full_123_trays" / "203_arkona_court_AS_RUN.yaml",
           "drain": REPRO / "install_files" / "203_arkona_court.yaml"}
IN = 0.0254
TRAY = (14 * 12 * IN, 7 * 12 * IN)
AGV = (157.5 * IN, 73.5 * IN)
PREFIX = {"Parking": "P", "Waypoint": "W", "BLift": "BL", "Lift": ""}
C_BLIFT, C_LIFT, C_STORE, C_ROUTE = "#4338CA", T.teal, facility.C_PARK, T.fg2
BAY_STATE = {2: "ready to retrieve", 3: "ready to insert", 9: "vehicle inserted"}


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


def load_layout(path: Path) -> dict:
    data = yaml.safe_load(path.read_text())
    windows = {w["name"]: (w["length_m"], w["width_m"]) for w in data["parking_windows"]}
    floors = {}
    for n in data["nodes"]:
        draw_type = "Lift" if n["type"] in ("Lift", "BLift") else n["type"]
        floors.setdefault(n["floor"], {})[n["id"]] = Node(n["id"], float(n["x"]), float(n["y"]), draw_type,
                                                         n["type"], windows.get(n.get("max_resource_size"), TRAY))
    edges = [(e["src"], e["dst"]) for e in data["edges"]]
    vrc_of = {nid: v["id"] for v in data["vrcs"] for nid in v["nodes"]}
    return {"floors": floors, "edges": edges, "vrc_of": vrc_of}


LAYOUT = {run: load_layout(path) for run, path in LAYOUTS.items()}
NODES: dict = {}
VRC_OF: dict = {}


def use(run: str, floor: int) -> None:
    """The kit's Map reads facility.NODES / EDGES: switch them to one run's layout and one floor."""
    global NODES, VRC_OF
    lay = LAYOUT[run]
    NODES = lay["floors"][floor]
    facility.NODES = NODES
    facility.EDGES = [(a, b) for a, b in lay["edges"] if a in NODES and b in NODES]
    VRC_OF = lay["vrc_of"]


for run in LAYOUT:
    use(run, 0)
    assert sorted(NODES) == [1, 2] and all(n.real_type == "BLift" for n in NODES.values()), "layout changed"


def load_plan(run: str, number: int, *, response=False) -> dict:
    name = f"plan_{number:04d}_{'response' if response else 'request'}.yaml"
    return yaml.load((PLANS / run / name).read_text(), Loader=yaml.CSafeLoader)


def state(run: str, number: int) -> dict:
    """node -> (tray, has payload) and node -> agv, and bay -> state, on every floor."""
    s = load_plan(run, number)["base_state"]
    trays = {t["pose"]["node_id"]: (t["id"], any(t["payload_id"]["bytes"])) for t in s["trays"]}
    agvs = {a["pose"]["node_id"]: a["id"] for a in s["agvs"]}
    bays = {b["id"]: b["state"] for b in s["bays"]}
    return {"trays": trays, "agvs": agvs, "bays": bays}


def footprint(m: Map, nid: int, size) -> BBox:
    x, y = m.P(nid)
    w, h = size[0] * m.s, size[1] * m.s
    return BBox(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def front(m: Map, b: BBox, color: str) -> None:
    x, dx, h = b.x0 + 0.13 * b.w, 0.08 * b.w, 0.28 * b.h
    m.d.path(f"M{x:.1f} {b.cy - h:.1f} L{x - dx:.1f} {b.cy:.1f} L{x:.1f} {b.cy + h:.1f}", stroke=color, sw=2,
             layer="top", bbox=BBox(x - dx, b.cy - h, x, b.cy + h))


FS = 1.0  # font scale; figure 2 raises it so the figure stays legible when GitHub scales it down


def draw_vrc_stop(m: Map, nid: int, bays: dict | None, *, blift_name=None, state_prefix="") -> BBox:
    d, n = m.d, NODES[nid]
    col = C_BLIFT if n.real_type == "BLift" else C_LIFT
    b = footprint(m, nid, (n.window[0], n.window[1] + 0.3))
    d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill=T.tint(col, 0.12, T.bg_deep), stroke=col, sw=1.6, layer="under")
    front(m, b, col)
    if n.real_type == "BLift":
        name = blift_name(nid) if blift_name else f"BL{nid}  (VRC {VRC_OF[nid]})"
    else:
        name = f"VRC {VRC_OF[nid]} stop {nid}"
    d.text(b.x0 + 4, b.y0 - 6 * FS, name, size=10.5 * FS, family="mono", weight=700, fill=col, layer="labels",
           halo=T.bg_deep, halo_w=3)
    if bays is not None and nid in bays:
        d.text(b.x0 + 4, b.y1 + 13 * FS, state_prefix + BAY_STATE.get(bays[nid], f"state {bays[nid]}"),
               size=9.5 * FS, family="mono", fill=col, layer="labels", halo=T.bg_deep, halo_w=3)
    return b


def draw_tray(m: Map, nid: int, label: str, *, payload: bool, emphasis=True, label_x=None) -> BBox:
    d, color = m.d, T.amber
    b = footprint(m, nid, TRAY)
    d.rect(b.x0, b.y0, b.w, b.h, rx=4, fill=T.tint(color, 0.25 if emphasis else 0.14, T.bg_deep), stroke=color,
           sw=2.2 if emphasis else 1.1, layer="main")
    if payload:
        cw, ch = b.w * 0.66, b.h * 0.62
        d.rect(b.cx - cw / 2 + 2, b.cy - ch / 2, cw, ch, rx=ch * 0.42, fill=T.tint(T.fg2, 0.35, T.bg_deep),
               stroke=T.fg2, sw=1.1, layer="main")
    front(m, b, color)
    if label and label_x is not None:
        chip(d, label_x, b.cy, label, color, anchor="start", size=8.5 * FS, fill=T.tint(color, 0.3, T.bg_deep))
    elif label:
        chip(d, b.x1 - 1, b.y1 - 1, label, color, anchor="end", size=8.5 * FS, fill=T.tint(color, 0.3, T.bg_deep))
    return b


def draw_agv(m: Map, nid: int, label: str, *, under_tray: bool, label_x=None) -> None:
    d, col = m.d, T.green
    b = footprint(m, nid, AGV)
    d.rect(b.x0, b.y0, b.w, b.h, rx=b.h * 0.22, fill="none" if under_tray else T.tint(col, 0.22, T.bg_deep),
           stroke=col, sw=2, dash="5 3" if under_tray else None, layer="top")
    if label_x is not None:
        chip(d, label_x, b.cy + 12 * FS, label, col, anchor="start", size=8.5 * FS, fill=T.tint(col, 0.25, T.bg_deep),
             layer="top")
    else:
        chip(d, b.x0 + 2, b.y0 + 1, label, col, anchor="start", size=8.5 * FS, fill=T.tint(col, 0.25, T.bg_deep),
             layer="top")


def blocked(m: Map, xy) -> None:
    x, y = xy
    for s in (-1, 1):
        m.d.line(x - 11 * FS, y - 11 * FS * s, x + 11 * FS, y + 11 * FS * s, stroke=T.red, sw=3.4 * FS, layer="top")


def step(m: Map, path, num, *, color=C_ROUTE, dash=None, offset=(0, 0), at=0.5) -> None:
    pts = m.route(path, color, sw=3, dash=dash, offset=offset)
    m.d.circle(*pts[0], 5.5, fill=color, stroke=T.bg_deep, sw=2, layer="top")
    lengths = [((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5 for (x0, y0), (x1, y1) in zip(pts, pts[1:])]
    left = at * sum(lengths)
    for (x0, y0), (x1, y1), length in zip(pts, pts[1:], lengths):
        if left <= length:
            f = left / length if length else 0
            num_badge(m.d, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, num, color, r=9 * FS)
            return
        left -= length


X0, Y0 = (34.2, 44.8), (-0.6, 8.6)          # floor 0: the two BLifts
X4, Y4 = (24.0, 44.8), (0.2, 7.6)           # floor 4: VRC 2 stop 411 to P408
SCALE0, SCALE4 = 30, 18
LEGEND = [("box", T.amber, "tray"), ("fill", T.tint(T.fg2, 0.5, T.bg), "payload on the tray"),
          ("box", T.green, "AGV (dashed: under a tray, lift down)"), ("box", C_BLIFT, "BLift (bay VRC), floor 0"),
          ("box", C_LIFT, "VRC stop on a storage floor"), ("route", C_ROUTE, "tray move in the plan that works"),
          ("route", T.red, "the move that fails the plan")]
FOOTNOTE = ("Draft 203_arkona_court (not in the repo): floor 0 holds only the two BLifts, BL1 (VRC 1) and BL2 (VRC 2), "
            "3.99 m apart; no AGV drives on floor 0, every AGV in a BLift rode its VRC down. Each VRC stops at the same "
            "x, y on floors 1-5 (VRC 2: 136, 237, 337, 411, 512). States are the plan requests extracted from Jon "
            "Lessner's bags (local sim on main 48b1856b, RTF 15); the four plans replay identically on the scheduler "
            "alone on 48b1856b and on main 38dfe352a. The working plans' moves are their recorded schedules; the "
            "failing plans return only a message. tray-N = tray_id N, agv-N = agv_id N. To scale; heading 90, the "
            "chevron marks the front.")


def fig_blift_deadlock() -> Doc:
    d = Doc("01_blift_deadlock", "203_arkona_court: inserts and retrieves at one BLift fail while the other holds an AGV",
            "Fill plan #28 and drain plan #78 fail; the near-identical plans #25 and #76 work.")
    gap, row_gap = 70, 340
    pw0, ph0 = (X0[1] - X0[0]) * SCALE0, (Y0[1] - Y0[0]) * SCALE0
    pw4 = (X4[1] - X4[0]) * SCALE4
    cols = [0, pw0 + gap, 2 * (pw0 + gap), 3 * (pw0 + gap)]

    def panel(run, col, row, title, color, lines, st, *, floor=0, emphasis=(), agvs=True):
        use(run, floor)
        xlim, ylim, scale = (X0, Y0, SCALE0) if floor == 0 else (X4, Y4, SCALE4)
        m = Map(d, cols[col], row * (ph0 + row_gap), scale, xlim, ylim)
        d.uses_map = False
        m.floor(axes=True, tick=2 if floor == 0 else 5)
        m.clip()
        if floor:
            for nid, n in NODES.items():
                if n.real_type == "Parking" and m.visible(n, 3):
                    b = footprint(m, nid, n.window)
                    d.rect(b.x0, b.y0, b.w, b.h, rx=3, fill=T.tint(C_STORE, 0.10, T.bg_deep),
                           stroke=T.tint(C_STORE, 0.55, T.bg_deep), sw=1, layer="under")
                    d.text(b.x0 + 3, b.y1 - 5, n.label, size=8, family="mono", weight=600,
                           fill=T.tint(C_STORE, 0.9, T.bg_deep), layer="labels", halo=T.bg_deep, halo_w=2.5)
            m.edges(sw=1.1)
            m.nodes(labels=False)
        m.unclip()
        for nid, n in NODES.items():
            if n.real_type in ("BLift", "Lift") and m.visible(n, 1):
                draw_vrc_stop(m, nid, st["bays"] if floor == 0 else None)
        m.clip()
        for nid, (tray, payload) in st["trays"].items():
            if nid in NODES and m.visible(NODES[nid], 3):
                draw_tray(m, nid, f"tray-{tray}" if tray in emphasis or floor == 0 else None, payload=payload,
                          emphasis=tray in emphasis or floor == 0)
        if agvs:
            for nid, agv in st["agvs"].items():
                if nid in NODES and m.visible(NODES[nid], 3):
                    draw_agv(m, nid, f"agv-{agv}", under_tray=nid in st["trays"])
        m.unclip()
        b = m.box
        d.text(b.x0, b.y0 - 30, title, size=S.h, weight=600, fill=color, layer="labels")
        d.text_lines(b.x0, b.y1 + 44, lines, size=S.small, fill=T.fg2, lh=1.45)
        return m

    def row_heading(row, title, subtitle):
        y = row * (ph0 + row_gap) - 72
        d.text(0, y - 18, title, size=S.h + 1, weight=600, fill=T.fg, layer="labels")
        d.text(0, y, subtitle, size=S.small, family="mono", fill=T.muted, layer="labels")

    # Row A: fill
    s28, s25 = state("fill", 28), state("fill", 25)
    row_heading(0, "A. Fill: an insert at one BLift fails while the other BLift holds an AGV",
                "layout 203_arkona_court_AS_RUN; plan requests #28 (fails) and #25 (works), 2.4 s and 362 s apart")
    panel("fill", 0, 0, "A1. Plan #28: insert at BL1", T.fg,
          ["The payload is on tray-408 in BL1; agv-3, which",
           "lowered it there, is still under it.",
           "BL2 is ready to insert, open to the next",
           "patron: empty tray-133, agv-2 under it.",
           "Both AGVs have their lift down."], s28)
    m = panel("fill", 1, 0, "A2. Plan #28 fails", T.red,
              ["The plan also moves tray-133 out of BL2.",
               "(To clear a route through VRC 2: figure 2.)",
               "agv-2 gets no cost for it: its bay is not",
               "ready to retrieve. So agv-3 is sent to BL2:",
               "'a3 cannot arrive at node 2: a2 is idle",
               "there with no scheduled departure'.",
               "Mirror, plan #30: insert at BL2 sends agv-2",
               "to BL1 with tray-408 loaded there."], s28)
    (x1, y1), (x2, y2) = m.P(1), m.P(2)
    d.path(f"M{x1 + 40:.1f} {y1 + 8:.1f} Q{x1 + 95:.1f} {(y1 + y2) / 2:.1f} {x2 + 40:.1f} {y2 - 8:.1f}",
           stroke=T.red, sw=2.6, dash="6 4", layer="top", bbox=BBox(x1, y1, x1 + 95, y2))
    d.arrowhead((x2 + 40, y2 - 8), (x2 + 70, y2 - 30), kind="filled", color=T.red, size=11, layer="top")
    blocked(m, (x2 + 52, y2 - 2))
    label_pill(d, x1 + 98, (y1 + y2) / 2, "agv-3", color=T.red, size=9.5, bg=T.bg_deep, border=T.red, anchor="start")
    m = panel("fill", 2, 0, "A3. Plan #25 works: insert at BL2", T.green,
              ["Same pair of BLifts, the other way round:",
               "BL1 holds empty tray-408 with agv-3 under it.",
               "1  agv-1 lifts tray-235 in BL2; VRC 2 takes",
               "   both up to floor 4 (stop 411)",
               "2  agv-2 brings empty tray-133 from floor 1",
               "   down VRC 2 to BL2 (bay readiness 1.0)",
               "tray-408 in BL1 is not moved."], s25)
    moves25 = {tray: (agv, path) for agv, tray, path in carried_moves(load_plan("fill", 25),
                                                                      load_plan("fill", 25, response=True))}
    assert moves25[235] == (1, [2, 418, 416, 417, 408]) and moves25[133][1][-1] == 136, moves25
    m = panel("fill", 3, 0, "A3, floor 4: agv-1 parks tray-235", T.green,
              ["1  from VRC 2 stop 411 (right above BL2):",
               "   411 > W418 > W416 > W417 > P408, lower.",
               "Stops 410 and 411 sit exactly above BL1",
               "and BL2: a route on an upper floor passes",
               "the same x, y as the BLifts below."], s25, floor=4, emphasis={235}, agvs=False)
    step(m, [411] + moves25[235][1][1:], 1)

    # Row B: drain
    s78, s76 = state("drain", 78), state("drain", 76)
    row_heading(1, "B. Drain: a retrieve fails while both BLifts hold an AGV under an empty tray",
                "layout 203_arkona_court (current); plan requests #78 (fails) and #76 (works), 1710 s apart")
    panel("drain", 0, 1, "B1. Plan #78: one retrieve", T.fg,
          ["Both BLifts are ready to insert, each with an",
           "empty tray and the AGV that delivered the last",
           "payload, under it: agv-4 in BL1, agv-3 in BL2.",
           "28 of 115 trays are empty: not a full garage."], s78)
    m = panel("drain", 1, 1, "B2. Plan #78 fails", T.red,
              ["agv-1 is sent to pick up tray-323 in BL2:",
               "'a1 cannot arrive at node 2: a3 is idle",
               "there'. The retrieve chose BL1; tray-323",
               "is moved to clear a route via VRC 2, as in A2.",
               "Repeated 935 times until the run ends."], s78)
    x2, y2 = m.P(2)
    blocked(m, (x2 + 52, y2 - 2))
    label_pill(d, x2 + 68, y2 - 2, "agv-1", color=T.red, size=9.5, bg=T.bg_deep, border=T.red, anchor="start")
    moves76 = carried_moves(load_plan("drain", 76), load_plan("drain", 76, response=True))
    first = {tray: (agv, path) for agv, tray, path in reversed(moves76)}
    assert first[324][0] == 2 and first[324][1][0] == 1 and first[510][0] == 4, first
    panel("drain", 2, 1, "B3. Plan #76 works: same shape", T.green,
          ["BL1: empty tray-324, agv-2 under it.",
           "1  agv-2 takes its own tray-324 out of BL1:",
           "   VRC 1 up to floor 3, parks it",
           "2  agv-4 brings the payload on tray-510 from",
           "   floor 5 down VRC 1 into BL1",
           "(plus 8 reshuffles on floors 3 and 5)",
           "tray-323 in BL2 is not moved."], s76)
    frame(d, title="203_arkona_court: BLift insert and retrieve fail while the other BLift holds an AGV (SW2-1284)",
          subtitle="Each row: the state of a failing plan, how it fails, and a near-identical plan that works.",
          legend=LEGEND, footnote=FOOTNOTE)
    return d


LOGS = PLANS  # replay_2b: main + logging; replay_proto: the fix (same plans as the committed d18cf7cb7)
OPEN_SPACE = re.compile(r"SW2-1284 open-space t(\d+) .*?-> (\d+)@-?\d+: (.*)$")
POSE = re.compile(r"(\d+)@(-?\d+)\[([^\]]*)\]")
X2, Y2 = (12.5, 44.8), (-0.6, 8.6)          # floor 2: VRC 1 and 2 stops (236, 237) to W258
SCALE2 = 24


def logged_paths(log: Path, start_marker: str, count: int) -> list[tuple[int, int, list[tuple[int, list[str]]]]]:
    """(tray, destination node, [(node, blockers)]) of the open-space searches logged from `start_marker` on."""
    lines = log.read_text(errors="replace").splitlines()
    first = next(i for i, line in enumerate(lines) if start_marker in line)
    found = []
    for line in lines[first:]:
        if (m := OPEN_SPACE.search(line)) is not None:
            path = [(int(p[0]), [b for b in p[2].split(",") if b]) for p in POSE.findall(m[3])]
            found.append((int(m[1]), int(m[2]), path))
            if len(found) == count:
                break
    return found


def on_floor(path, floor_nodes):
    return [node for node, _ in path if node in floor_nodes]


def dedupe(nodes):
    return [n for i, n in enumerate(nodes) if i == 0 or n != nodes[i - 1]]


def draw_elevation(d: Doc, x0: float, y0: float, w: float, h: float, s28: dict) -> BBox:
    data = yaml.safe_load(LAYOUTS["fill"].read_text())
    floor_z = {f["id"]: float(f["z"]) for f in data["floors"]}
    node_floor = {n["id"]: n["floor"] for n in data["nodes"]}
    z_top = max(floor_z.values()) + 3.0
    box = BBox(x0, y0, x0 + w, y0 + h)
    d.rect(box.x0, box.y0, box.w, box.h, rx=10, fill=T.bg_deep, stroke=T.border_soft, sw=1, layer="bg")

    def zy(z):
        return box.y1 - 84 - (z + 0.5) / (z_top + 0.5) * (box.h - 104)

    shaft_w, platform_h, label_size = 120, 22, 9.5 * FS
    shafts = {vrc["id"]: x0 + 150 + i * (shaft_w + 150) for i, vrc in enumerate(data["vrcs"])}
    for floor, z in floor_z.items():
        y = zy(z)
        d.line(box.x0 + 8, y, box.x1 - 8, y, stroke=T.border_soft, sw=1, layer="under")
        d.text(box.x0 + 12, y - 6, f"floor {floor}", size=label_size, family="mono", fill=T.muted, layer="labels",
               halo=T.bg_deep, halo_w=3)
    for vrc in data["vrcs"]:
        sx = shafts[vrc["id"]]
        d.rect(sx, zy(z_top - 1.0), shaft_w, zy(0) - zy(z_top - 1.0) + platform_h, rx=4, fill="none",
               stroke=C_LIFT, sw=1.6, dash="6 5", layer="under")
        d.text(sx + shaft_w / 2, zy(z_top - 1.0) - 10, f"VRC {vrc['id']}", size=11 * FS, family="mono", weight=700,
               fill=C_LIFT, anchor="middle", layer="labels", halo=T.bg_deep, halo_w=3)
        for nid in vrc["nodes"]:
            if node_floor[nid] == 0:
                continue
            d.text(sx + shaft_w + 8, zy(floor_z[node_floor[nid]]) - 6, f"stop {nid}", size=label_size, family="mono",
                   fill=C_LIFT, layer="labels", halo=T.bg_deep, halo_w=3)
        root = vrc["root_node"]
        y = zy(floor_z[node_floor[root]])
        d.rect(sx + 4, y - platform_h + 2, shaft_w - 8, platform_h, rx=3, fill=T.tint(C_BLIFT, 0.25, T.bg_deep),
               stroke=C_BLIFT, sw=2, layer="main")
        tray_id, payload = s28["trays"][root]
        d.rect(sx + 12, y - platform_h - 8, shaft_w - 24, 8, rx=2, fill=T.tint(T.amber, 0.4, T.bg_deep),
               stroke=T.amber, sw=1.4, layer="main")
        if payload:
            d.rect(sx + 22, y - platform_h - 24, shaft_w - 44, 16, rx=8, fill=T.tint(T.fg2, 0.35, T.bg_deep),
                   stroke=T.fg2, sw=1.2, layer="main")
        d.rect(sx + 28, y - platform_h + 7, shaft_w - 56, 10, rx=3, fill="none", stroke=T.green, sw=1.8,
               dash="4 2", layer="top")
        d.text(sx + shaft_w / 2, y + 50, f"BL{root} = VRC {vrc['id']} at floor 0", size=label_size, family="mono",
               weight=700, fill=C_BLIFT, anchor="middle", layer="labels", halo=T.bg_deep, halo_w=3)
    return box


def fig_mechanism() -> Doc:
    global FS
    saved_sizes = {name: getattr(S, name) for name in ("title", "subtitle", "h", "body", "small", "tiny")}
    FS = 1.7
    for name, size in saved_sizes.items():
        setattr(S, name, size * 1.6)
    try:
        return build_mechanism_figure()
    finally:
        FS = 1.0
        for name, size in saved_sizes.items():
            setattr(S, name, size)


def build_mechanism_figure() -> Doc:
    d = Doc("02_blift_mechanism", "203_arkona_court: why the insert at BL1 planned to move BL2's tray",
            "Plan request 28 of the fill run on the draft 203_arkona_court layout.")
    sc0, sc2, gap, row_gap = 44, 27, 90, 290
    w1 = 640
    h0 = (Y0[1] - Y0[0]) * sc0
    w2 = (X2[1] - X2[0]) * sc2
    y_row2 = h0 + row_gap
    s28 = state("fill", 28)

    def heading(box, title, color, lines):
        d.text(box.x0, box.y0 - 44, title, size=S.h, weight=600, fill=color, layer="labels")
        d.text_lines(box.x0, box.y1 + 64, lines, size=S.small, fill=T.fg2, lh=1.45)

    def floor_panel(x, y, floor, xlim, ylim, scale, *, agvs=True, beside_bays=False):
        use("fill", floor)
        m = Map(d, x, y, scale, xlim, ylim)
        d.uses_map = False
        m.floor(axes=True, tick=2 if floor == 0 else 5)
        m.clip()
        if floor:
            for nid, n in NODES.items():
                if n.real_type == "Parking" and m.visible(n, 3):
                    b = footprint(m, nid, n.window)
                    d.rect(b.x0, b.y0, b.w, b.h, rx=3, fill=T.tint(C_STORE, 0.10, T.bg_deep),
                           stroke=T.tint(C_STORE, 0.55, T.bg_deep), sw=1, layer="under")
            m.edges(sw=1.2)
            m.nodes(labels=False)
        m.unclip()
        for nid, n in NODES.items():
            if n.real_type in ("BLift", "Lift") and m.visible(n, 1):
                draw_vrc_stop(m, nid, s28["bays"] if floor == 0 else None,
                              blift_name=lambda i: f"BL{i} (VRC {VRC_OF[i]})", state_prefix="state: ")
        m.clip()
        for nid, (tray, payload) in s28["trays"].items():
            if nid in NODES and m.visible(NODES[nid], 3):
                label_x = footprint(m, nid, NODES[nid].window).x1 + 10 if beside_bays else None
                draw_tray(m, nid, f"tray-{tray}", payload=payload, label_x=label_x)
        if agvs:
            for nid, agv in s28["agvs"].items():
                if nid in NODES and m.visible(NODES[nid], 3):
                    label_x = footprint(m, nid, NODES[nid].window).x1 + 10 if beside_bays else None
                    draw_agv(m, nid, f"agv-{agv}", under_tray=nid in s28["trays"], label_x=label_x)
        m.unclip()
        return m

    def mark(m, nid, text, color=T.fg2, dx=0, dy=22, anchor="middle"):
        x, y = m.P(nid)
        label_pill(d, x + dx * FS, y + dy * FS, text, color=color, size=9 * FS, bg=T.bg_deep, border=color,
                   anchor=anchor)

    side = draw_elevation(d, 0, 0, w1, h0, s28)
    heading(side, "1. Side view: each BLift is its VRC's floor-0 stop", T.fg,
            ["A VRC is one platform in one shaft; its floor-0 stop is the BLift.",
             "While a BLift holds a tray, the platform stays at floor 0,",
             "so the VRC's stops on floors 1-5 are empty."])

    m = floor_panel(w1 + gap, 0, 0, (34.2, 45.8), Y0, sc0, beside_bays=True)
    heading(m.box, "2. Floor 0 at plan request 28", T.fg,
            ["The insert at BL1 closes BL1 to patrons (transition to retrieve);",
             "VRC 1 then lifts tray-408 and agv-3 to a storage floor.",
             "BL2 keeps the empty tray-133 for the next patron."])

    main = logged_paths(LOGS / "replay_2b" / "fill" / "scheduler_node.log", "open-space t408 (cid 5) immobile=0 -> 235", 4)
    use("fill", 2)
    floor2 = set(NODES)
    root_route = dedupe(on_floor(main[0][2], floor2))
    escape = dedupe(on_floor(main[3][2], floor2))
    assert main[0][0] == 408 and root_route[0] == 236 and escape == [231, 261, 262, 264, 237], (root_route, escape)
    m = floor_panel(0, y_row2, 2, X2, Y2, sc2, agvs=False)
    m.route(root_route, T.muted, sw=3, dash="5 4", offset=(0, -6))
    m.route(escape, T.red, sw=3, dash="7 5")
    blocked(m, m.P(237))
    label_pill(d, m.P(237)[0] - 40, m.P(237)[1] + 30 * FS, "stop 237: tray-133 below", color=T.red, size=9 * FS,
               bg=T.bg_deep, border=T.red, anchor="end")
    mark(m, 235, "P235 (free)")
    heading(m.box, "3. Floor 2 on main: the plan moves tray-133 out of BL2", T.red,
            ["To reach a spot on floor 2, tray-408 must get past tray-131 and tray-327.",
             "Every route for tray-131 down VRC 2 collides with tray-133, because stop 237",
             "has BL2's position; so the plan moves tray-133 out of BL2."])

    fixed = logged_paths(LOGS / "replay_proto" / "fill" / "scheduler_node.log",
                         "open-space t408 (cid 5) immobile=1 -> 235", 4)
    assert [f[0] for f in fixed] == [408, 131, 131, 408] and fixed[2][1] == 258 and fixed[3][1] == 231, fixed
    m = floor_panel(w2 + gap, y_row2, 2, X2, Y2, sc2, agvs=False)
    m.route([233, 235], C_ROUTE, sw=2.4, dash="2 6", head=True)
    (xa, ya), (xb, yb) = m.P(233), m.P(235)
    num_badge(d, xa + (xb - xa) * 0.82, ya + (yb - ya) * 0.82, 1, C_ROUTE, r=9 * FS)
    step(m, dedupe(on_floor(fixed[2][2], floor2)), 2, offset=(0, 6))
    step(m, dedupe(on_floor(fixed[3][2], floor2)), 3, offset=(0, -6))
    mark(m, 258, "W258", dx=-8, dy=0, anchor="end")
    mark(m, 235, "P235")
    heading(m.box, "4. Floor 2 with this fix: no AGV can reach floor 2", T.amber,
            ["tray-133 stays in BL2: 1 tray-327 to P235, 2 tray-131 to W258, 3 tray-408 to P231.",
             "Moves 1 and 2 need an AGV on floor 2; none can get there while both platforms",
             "are at floor 0 (SW2-1287), so pre-motion validation rejects the plan."])

    frame(d, title="203_arkona_court: why the insert at BL1 planned to move BL2's tray (SW2-1284), and what remains "
                   "(SW2-1287)",
          subtitle="Plan request 28 of the fill run on the draft 203_arkona_court layout (not in the repository), "
                   "replayed on the scheduler alone with temporary logging; routes are the scheduler's own.",
          legend=[("box", T.amber, "tray"), ("fill", T.tint(T.fg2, 0.5, T.bg), "payload"),
                  ("box", T.green, "AGV (dashed: under a tray)"), ("box", C_BLIFT, "BLift"),
                  ("box", C_LIFT, "VRC stop, storage floor"), ("route", T.muted, "tray-408's route"),
                  ("route", T.red, "route that led the plan to move BL2's tray"),
                  ("route", C_ROUTE, "planned tray move (1: route not logged)")],
          footnote="VRC 1 stops: BL1, 135, 236, 336, 410, 511; VRC 2: BL2, 136, 237, 337, 411, 512. To scale.")
    return d


def export_png(svg: Path, width: float, height: float) -> None:
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    failed = False
    for doc in (fig_blift_deadlock(), fig_mechanism()):
        out = out_dir / f"{doc.name}.svg"
        out.write_text(doc.render(interactive=False), encoding="utf-8")
        export_png(out, doc.canvas.w, doc.canvas.h)
        overlaps = doc.text_overlaps()
        failed |= bool(overlaps)
        print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:6]}" if overlaps else ""))
    sys.exit(1 if failed else 0)
