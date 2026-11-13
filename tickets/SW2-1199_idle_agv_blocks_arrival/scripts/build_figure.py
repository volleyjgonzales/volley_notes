"""Figure of the SW2-1199 scenario, drawn with the scheduler_package SVG kit (light theme), in the style of
tickets/SW2-1215_e82nd_drain_hang/scripts/build_figure.py.

Usage: python3 scripts/build_figure.py
  -> figures/01_agv_under_tray.svg   the Pecos Showcase state of RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay
                                     and the first moves planned without and with the fix
The SVG is also exported as a PNG (headless Chrome, 1.5x) for Jira and GitHub.

Geometry, all in metres and read from the volley repo (VOLLEY_WS, default ~/volley), read only:
  nodes, edges, floors, lifts, parking windows  src/config/site_config/layouts/5675_pecos_showcase.yaml
  trays, payloads, AGVs                         src/planner/scheduler/test/scenarios/initial_states/5675_pecos_showcase/
                                                twenty_cars_agv_under_empty_tray_in_bay_ready_to_insert.yaml
  tray 14 ft x 7 ft, AGV 157.5 in x 73.5 in     src/common/include/common/constants.hpp
A footprint is centred on its node with its long side along the heading. Heading 0 faces +y (up), angles grow
counter-clockwise, so 90 faces -x (west). The planned moves are the scheduler's own log lines for that test, with
the fix (commit 9a174e04) and with agv_assignment.cpp reverted to main (see MOVES_*).
"""
import os
import subprocess
import sys
from collections import deque
from contextlib import contextmanager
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
LAYOUT = VOLLEY / "src/config/site_config/layouts/5675_pecos_showcase.yaml"
STATE = (VOLLEY / "src/planner/scheduler/test/scenarios/initial_states/5675_pecos_showcase"
         / "twenty_cars_agv_under_empty_tray_in_bay_ready_to_insert.yaml")
IN = 0.0254
TRAY = (14 * 12 * IN, 7 * 12 * IN)
AGV = (157.5 * IN, 73.5 * IN)
PREFIX = {"Parking": "P", "Waypoint": "W", "BLift": "B", "Lift": "L", "AgvCharge": "C"}
DRAW_TYPE = {"BLift": "Bay", "Lift": "Waypoint"}
LIMITS = {0: ((13.4, 46.6), (24.6, 47.0)), 1: ((19.6, 46.4), (24.0, 42.4))}
FLOOR_NAME = {0: "Floor 0 (ground)", 1: "Floor 1 (mezzanine)"}
C_STORE, C_BAY, C_CHG = facility.C_PARK, facility.C_BAY, facility.C_CHG
BAY = 148


@dataclass
class Node:
    id: int
    x: float
    y: float
    type: str
    real_type: str
    floor: int
    headings: list
    window: tuple

    @property
    def label(self):
        return f"{PREFIX[self.real_type]}{self.id}"


def load_layout():
    data = yaml.safe_load(LAYOUT.read_text())
    windows = {w["name"]: (w["length_m"], w["width_m"]) for w in data["parking_windows"]}
    nodes = {n["id"]: Node(n["id"], float(n["x"]), float(n["y"]), DRAW_TYPE.get(n["type"], n["type"]), n["type"],
                           n["floor"], list(n["headings"]), windows.get(n.get("max_resource_size"), TRAY))
             for n in data["nodes"]}
    edges = [(e["src"], e["dst"]) for e in data["edges"]]
    lifts = [tuple(v["nodes"]) for v in data["vrcs"]]
    return nodes, edges, lifts


ALL_NODES, ALL_EDGES, LIFTS = load_layout()
assert len(ALL_NODES) == 56 and len(ALL_EDGES) == 73 and LIFTS == [(131, 184), (148, 190)], (len(ALL_NODES), LIFTS)


def load_state():
    data = yaml.safe_load(STATE.read_text())
    trays = {t["id"]: (t["pose"]["node_id"], t["pose"]["heading"], "payload_id" in t) for t in data["trays"]}
    agvs = {a["id"]: (a["pose"]["node_id"], a["pose"]["heading"]) for a in data["agvs"]}
    return trays, agvs


TRAYS, AGVS = load_state()
assert AGVS == {1: (148, 90), 2: (196, -90), 3: (195, -90)} and TRAYS[130][0] == BAY, AGVS
assert sum(car for _, _, car in TRAYS.values()) == 20

# First planned moves of the test, from the scheduler's log (SCHEDULER_TEST_LOG=1, lines "Planning N:: ...").
# (agv, node it drives to first, tray it then moves, that tray's destination)
MOVES_WITHOUT_FIX = [(3, 129, 129, 130), (1, 150, 150, 153), (2, 148, 130, 135)]
MOVES_WITH_FIX = [(1, 148, 130, 135), (2, 129, 129, 130), (3, 150, 150, 153)]


@contextmanager
def on_floor(floor: int):
    """The kit's Map reads facility.NODES and facility.EDGES; point them at one floor while drawing it."""
    nodes = {nid: n for nid, n in ALL_NODES.items() if n.floor == floor}
    facility.NODES = nodes
    facility.EDGES = [(a, b) for a, b in ALL_EDGES if a in nodes and b in nodes]
    yield nodes


def node_path(src: int, dst: int) -> list:
    """Shortest walk over the layout's edges; a lift joins its two stops."""
    links = {nid: set() for nid in ALL_NODES}
    for a, b in ALL_EDGES + LIFTS:
        links[a].add(b)
        links[b].add(a)
    previous, queue = {src: None}, deque([src])
    while queue:
        node = queue.popleft()
        if node == dst:
            break
        for nxt in sorted(links[node]):
            if nxt not in previous:
                previous[nxt] = node
                queue.append(nxt)
    path = [dst]
    while previous[path[-1]] is not None:
        path.append(previous[path[-1]])
    return path[::-1]


# ---- geometry (as in the SW2-1215 script) -----------------------------------------------------------------------
def footprint(m: Map, nid: int, heading: int, size) -> BBox:
    x, y = m.P(nid)
    length, width = size
    w, h = (width, length) if heading % 180 == 0 else (length, width)
    return BBox(x - w * m.s / 2, y - h * m.s / 2, x + w * m.s / 2, y + h * m.s / 2)


def placed(m: Map, nid: int, heading: int, inner: str, size, layer: str) -> BBox:
    x, y = m.P(nid)
    box = footprint(m, nid, heading, size)
    m.d.raw(f'<g transform="translate({x:.2f} {y:.2f}) rotate({(90 - heading) % 360})">{inner}</g>', layer, box)
    return box


def light_corridors(self: Map) -> None:
    w = TRAY[1] * self.s
    for a, b in facility.EDGES:
        A, B = facility.NODES[a], facility.NODES[b]
        if {A.type, B.type} <= {"Waypoint", "Bay"}:
            (x0, y0), (x1, y1) = self.P(a), self.P(b)
            self.d.path(f"M{x0} {y0} L{x1} {y1}", stroke="#DCE3EC", sw=w, cap="square", layer="bg",
                        bbox=BBox(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))


Map.corridors = light_corridors


def draw_base(m: Map, nodes: dict) -> None:
    d = m.d
    m.floor(axes=False, grid=False)
    m.clip()
    m.corridors()
    for n in nodes.values():
        if n.real_type == "Parking":
            b = footprint(m, n.id, n.headings[0], n.window)
            d.rect(b.x0, b.y0, b.w, b.h, rx=3, fill=T.tint(C_STORE, 0.10, T.bg_deep),
                   stroke=T.tint(C_STORE, 0.55, T.bg_deep), sw=1.1, layer="under")
        elif n.real_type in ("BLift", "Lift"):
            b = footprint(m, n.id, n.headings[0], n.window)
            col = C_BAY if n.real_type == "BLift" else T.violet
            d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill=T.tint(col, 0.12, T.bg_deep), stroke=col, sw=1.6,
                   dash=None if n.real_type == "BLift" else "5 3", layer="under")
    m.edges()
    m.nodes(labels=False)
    m.unclip()


def draw_tray(m: Map, nid: int, heading: int, label, *, car: bool, emphasis=False) -> BBox:
    L, W = TRAY[0] * m.s, TRAY[1] * m.s
    col = T.amber
    parts = [f'<rect x="{-L / 2:.1f}" y="{-W / 2:.1f}" width="{L:.1f}" height="{W:.1f}" rx="4" '
             f'fill="{T.tint(col, 0.20, T.bg_deep)}" stroke="{col}" stroke-width="{2.6 if emphasis else 1.3}"/>']
    for f in (-0.28, 0.28):
        parts.append(f'<line x1="{-L / 2 + 4:.1f}" y1="{f * W:.1f}" x2="{L / 2 - 4:.1f}" y2="{f * W:.1f}" '
                     f'stroke="{T.tint(col, 0.45, T.bg_deep)}" stroke-width="1"/>')
    if car:
        cw, ch, pk = L * 0.86, W * 0.78, T.pink
        parts.append(f'<rect x="{-cw / 2:.1f}" y="{-ch / 2:.1f}" width="{cw:.1f}" height="{ch:.1f}" '
                     f'rx="{ch * 0.42:.1f}" fill="{T.tint(pk, 0.28, T.bg_deep)}" stroke="{pk}" stroke-width="1.2"/>')
    box = placed(m, nid, heading, "".join(parts), TRAY, "main")
    if label:
        chip(m.d, box.x1 - 2, box.y0 + 1, label, col, anchor="end", size=9, fill=T.tint(col, 0.3, T.bg_deep))
    return box


def draw_agv(m: Map, nid: int, heading: int, label: str) -> BBox:
    L, W = AGV[0] * m.s, AGV[1] * m.s
    col = T.green
    inner = (f'<rect x="{-L / 2:.1f}" y="{-W / 2:.1f}" width="{L:.1f}" height="{W:.1f}" rx="{W * 0.22:.1f}" '
             f'fill="none" stroke="{col}" stroke-width="2.2" stroke-dasharray="5 3"/>'
             f'<path d="M{-L / 2 + 0.14 * L:.1f} {-0.3 * W:.1f} L{-L / 2 + 0.04 * L:.1f} 0 '
             f'L{-L / 2 + 0.14 * L:.1f} {0.3 * W:.1f}" fill="none" stroke="{col}" stroke-width="2.4" '
             f'stroke-linecap="round" stroke-linejoin="round"/>')
    box = placed(m, nid, heading, inner, AGV, "top")
    chip(m.d, box.cx, box.y1 - 1, label, col, anchor="middle", size=9.5, fill=T.tint(col, 0.25, T.bg_deep),
         layer="top")
    return box


def draw_routes(maps: dict, moves: list, colors: dict, offsets: dict) -> None:
    """The AGV that moves t130: its drive to the tray (dashed), then the carry (solid). Others: the drive only."""
    for agv_id, pickup_node, tray_id, tray_dest in moves:
        main = colors[agv_id] != T.faint
        legs = [(node_path(AGVS[agv_id][0], pickup_node), "6 5", 2.6 if main else 1.6)]
        if tray_id == 130:
            legs.append((node_path(pickup_node, tray_dest), None, 3.4))
        numbered = main and len(legs) == 2 and len(legs[0][0]) > 1
        for step, (path, dash, width) in enumerate(legs, start=1):
            is_badge_drawn = not numbered
            for floor, m in maps.items():
                on_this_floor = [nid for nid in path if ALL_NODES[nid].floor == floor]
                if len(on_this_floor) < 2:
                    continue
                with on_floor(floor):
                    m.route(on_this_floor, colors[agv_id], sw=width, dash=dash, offset=offsets[agv_id])
                    if not is_badge_drawn and on_this_floor[0] == path[0]:
                        # Beside the tray, clear of the tray and AGV labels.
                        box = footprint(m, path[0], 90, TRAY)
                        at = (box.x0 + 9, box.y0 - 1) if step == 1 else (box.x1 + 14, box.cy)
                        num_badge(m.d, at[0], at[1], step, colors[agv_id], r=9)
                        is_badge_drawn = True


def draw_panel(d: Doc, oy: float, title: str, title_color: str, moves: list, colors: dict, notes: dict,
               caption: list) -> float:
    scale, gap = 15.5, 46
    maps, ox = {}, 0.0
    labelled = {130, 129, 150, 195, 196}
    for floor in (0, 1):
        (x_lim, y_lim) = LIMITS[floor]
        with on_floor(floor) as nodes:
            m = Map(d, ox, oy + (0 if floor == 0 else 0), scale, x_lim, y_lim)
            d.uses_map = False
            draw_base(m, nodes)
            for tray_id, (node, heading, car) in TRAYS.items():
                if node in nodes:
                    draw_tray(m, node, heading, None, car=car, emphasis=tray_id == 130)
            for agv_id, (node, heading) in AGVS.items():
                if node in nodes:
                    draw_agv(m, node, heading, f"a{agv_id}")
            for tray_id in sorted(labelled):
                node, heading, _ = TRAYS[tray_id]
                if node in nodes:
                    box = footprint(m, node, heading, TRAY)
                    chip(d, box.x1 - 2, box.y0 - 8, f"t{tray_id}", T.amber, anchor="end", size=9,
                         fill=T.tint(T.amber, 0.3, T.bg_deep), layer="top")
            for lift_number, stops in enumerate(LIFTS, start=1):
                for nid in stops:
                    if nid not in nodes:
                        continue
                    box = footprint(m, nid, 90, nodes[nid].window)
                    if nid == BAY:
                        d.text(box.x0 - 6, box.cy - 5, "bay B148", size=10.5, family="mono", weight=700, fill=C_BAY,
                               anchor="end", halo=T.bg_deep, halo_w=3.5, layer="labels")
                        d.text(box.x0 - 6, box.cy + 8, "(lift 2)", size=10, family="mono", weight=600,
                               fill=T.violet, anchor="end", halo=T.bg_deep, halo_w=3.5, layer="labels")
                    else:
                        d.text(box.cx, box.y0 - 6, f"lift {lift_number}", size=10, family="mono", weight=700,
                               fill=T.violet, anchor="middle", halo=T.bg_deep, halo_w=3.5, layer="labels")
            for nid in (135,):
                if nid in nodes:
                    box = footprint(m, nid, 90, nodes[nid].window)
                    d.text(box.x1 - 4, box.y1 - 5, nodes[nid].label, size=9.5, family="mono", weight=600,
                           fill=T.tint(C_STORE, 0.9, T.bg_deep), anchor="end", halo=T.bg_deep, halo_w=3,
                           layer="labels")
            d.text(m.box.x0, m.box.y0 - 8, FLOOR_NAME[floor], size=S.small, family="mono", fill=T.muted,
                   layer="labels")
            maps[floor] = m
        ox += (x_lim[1] - x_lim[0]) * scale + gap
    d.text(maps[0].box.x0, oy - 30, title, size=S.h, weight=600, fill=title_color, layer="labels")
    draw_routes(maps, moves, colors, {1: (0, -5), 2: (0, 5), 3: (0, 0)})
    for (floor, wx, wy), (text, color) in notes.items():
        x, y = maps[floor].P((wx, wy))
        label_pill(d, x, y, text, color=color, size=10.5, bg=T.bg_deep, border=color, anchor="start")
    text_box = d.text_lines(maps[1].box.x0, maps[1].box.y1 + 28, caption, size=S.small, fill=T.fg2, lh=1.45)
    return max(maps[0].box.y1, text_box.y1)


def fig_scenario() -> Doc:
    d = Doc("01_agv_under_tray", "SW2-1199: which AGV moves the tray in the bay",
            "Pecos Showcase with twenty payloads left. AGV 1 stands in bay B148 under the empty tray t130. Top: without "
            "the fix AGV 2 is sent from the mezzanine to fetch t130 and AGV 1 drives away. Bottom: with the fix AGV 1 "
            "moves t130 itself.")
    bad, good = T.red, T.green
    bottom = draw_panel(
        d, 0, "Without the fix: a2 is sent for the tray a1 stands under", bad, MOVES_WITHOUT_FIX,
        {1: T.sky, 2: bad, 3: T.faint},
        {(0, 14.0, 25.7): ("a1 drives off to t150, leaving t130", T.sky),
         (1, 20.2, 41.2): ("1  a2 drives to lift 2 and rides it down to bay B148", bad),
         (0, 13.8, 35.6): ("a2 arrives here", bad),
         (0, 33.0, 30.6): ("2  a2 carries t130 to P135", bad)},
        ["a1 has just delivered a payload to bay B148 and stands under the",
         "now empty tray t130. Before the next payload can come to the bay,",
         "t130 has to be taken out and put away (here on P135).",
         "The scheduler gives that job to a2, which is on the other floor:",
         "(1) a2 drives to lift 2 and rides it down into the bay, then",
         "(2) a2 carries t130 to P135. Meanwhile a1 is sent away to",
         "another tray. a2 cannot enter the bay until a1 has left it.",
         "In some runs the plan still worked, with this detour; in others",
         "it failed, because an AGV was sent to a node that another AGV",
         "still occupied."])
    draw_panel(
        d, bottom + 84, "With the fix: a1 moves the tray it stands under", good, MOVES_WITH_FIX,
        {1: good, 2: T.faint, 3: T.faint},
        {(0, 14.0, 25.7): ("a1 lifts t130 and carries it to P135", good)},
        ["An AGV that already stands under a tray that has to move is the",
         "one that moves it. a1 lifts t130 and carries it out of the bay to",
         "P135. a2 and a3 take the two trays that are in the way of the",
         "next payload (t129 and t150).",
         "No AGV has to enter a node that another AGV occupies, and the",
         "same request now gives the same plan on every run."])
    frame(d, title="Pecos Showcase: the AGV already under a tray should be the one that moves it",
          subtitle="Garage state rebuilt from the log of the Nov 10 nightly drain, 20 payloads left. First planned "
                   "moves from the scheduler's log, without and with the fix.",
          legend=[("fill", T.amber, "tray"), ("fill", T.pink, "payload on a tray"), ("box", T.green, "AGV (under a tray)"),
                  ("dash", T.fg2, "AGV drives to a tray"), ("route", T.fg2, "AGV carries the tray"),
                  ("dash", T.faint, "another AGV's drive")],
          footnote="To scale, from the layout file: stalls are each node's parking window, trays 14 x 7 ft, AGVs "
                   "4.0 x 1.87 m with the chevron at the front. tN = tray_id N, aN = agv_id N, P = parking node. "
                   "Bay B148 on the ground floor and lift 2 on the mezzanine are the two stops of one lift, and so are "
                   "the two lift 1 stops: a route that enters a lift on one floor continues from it on the other. "
                   "Routes follow the shortest walk over the layout's edges, not the planned trajectories.")
    return d


def export_png(svg: Path, width: float, height: float) -> None:
    subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1.5", f"--window-size={round(width)},{round(height)}",
                    f"--screenshot={svg.with_suffix('.png')}", svg.as_uri()], check=True, capture_output=True)


if __name__ == "__main__":
    out_dir = TICKET / "figures"
    out_dir.mkdir(exist_ok=True)
    doc = fig_scenario()
    out = out_dir / f"{doc.name}.svg"
    out.write_text(doc.render(interactive=False), encoding="utf-8")
    export_png(out, doc.canvas.w, doc.canvas.h)
    overlaps = doc.text_overlaps()
    print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
          + (f"  !! overlaps: {overlaps[:8]}" if overlaps else ""))
    sys.exit(1 if overlaps else 0)
