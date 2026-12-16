"""SW2-1445 figure 01: the example the bottleneck assignment figures share, drawn as a scene on part of a Pecos floor:
three free AGVs, three ready tray moves, and the time each AGV needs to reach each tray. Drawn with the
scheduler_package SVG kit (light theme), in the style of
tickets/SW2-1248_parked_agv_on_tray_route/scripts/build_figure.py.

Usage (from the repo root): python3 tickets/SW2-1445_bottleneck_assignment_cleanup/scripts/build_scene_figure.py
  -> figures/01_scene.svg and .png (headless Chrome, 1.5x)

Inputs:
  layout       the kit's copy of 5675_pecos_combined.yaml (presentations/scheduler_package/sources): stalls, bays,
               chargers, waypoints and lanes, to scale
  sizes        tray 14 ft x 7 ft, AGV 157.5 in x 73.5 in (src/common/include/common/constants.hpp in ~/volley)
  example      TIMES below, the table shared with build_algorithm_figures.py. Where the AGVs and trays stand is
               chosen so the distances roughly follow the table; the times are not computed from the drawing.
"""
import itertools
import math
import subprocess
import sys
from pathlib import Path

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

from components import chip, frame, label_pill  # noqa: E402
from facility import C_BAY, C_CHG, C_PARK, EDGES, NODES, STALL_L, STALL_W, Map  # noqa: E402
from svgkit import BBox, Doc  # noqa: E402
from theme import S, T  # noqa: E402

IN = 0.0254
TRAY = (14 * 12 * IN, 7 * 12 * IN)       # 4.267 x 2.134 m
AGV = (157.5 * IN, 73.5 * IN)            # 4.000 x 1.867 m

# ---- the shared example ----------------------------------------------------------------------------------------
TIMES = {5: (10, 30, 25), 7: (12, 40, 35), 9: (28, 20, 45)}    # AGV id -> seconds to reach the tray of move 0, 1, 2
CHOSEN = {5: 2, 7: 0, 9: 1}                                    # the bottleneck assignment
NEAREST_FIRST = {5: 0, 9: 1, 7: 2}

# ---- where they stand (node ids of 5675_pecos_combined) --------------------------------------------------------
AGV_AT = {5: 10, 7: (29.38, 10.49), 9: 22}   # AGV 5 on charger C10, AGV 7 1.5 m west of W4, AGV 9 at W22
TRAY_AT = {0: 2, 1: 23, 2: 6}            # move 0's tray on stall P2, move 1's on P23, move 2's on P6
DEST = {0: 7, 1: 21, 2: 17}              # move 0 to bay B7, move 1 to bay B21, move 2 to stall P17
# Per pair: the curve's two inner control points in metres (None: straight), and where along it its time sits
# (0 = AGV, 1 = tray). Chosen so that only three candidate pairs cross; 45 s goes round the top.
CURVE = {(5, 0): (None, 0.62), (5, 1): (((38.0, 16.0), (38.0, 19.0)), 0.6),
         (5, 2): (((41.0, 13.38), (41.7, 13.1)), 0.45),
         (7, 0): (None, 0.5), (7, 1): (None, 0.25), (7, 2): (((34.0, 12.0), (39.0, 12.0)), 0.73),
         (9, 0): (None, 0.25), (9, 1): (None, 0.5), (9, 2): (((31.5, 27.0), (48.8, 24.0)), 0.5)}
C_CAND, C_PICK, C_NECK, C_DEST = T.teal, T.violet, T.red, T.amber
C_GRID_LINE, C_GRID_DOT = "#CDD5DF", "#B6C0CD"

X_LIM, Y_LIM = (19.8, 46.4), (6.6, 25.4)
SCALE = 38


def xy(at) -> tuple:
    return (NODES[at].x, NODES[at].y) if isinstance(at, int) else at


def largest_cost(pairs: dict) -> int:
    return max(TIMES[agv][move] for agv, move in pairs.items())


def check_facts() -> None:
    """The figure's numbers against the shared table, and the layout facts it relies on."""
    assert len(NODES) == 28 and len(EDGES) == 37
    best = min(largest_cost(dict(zip(TIMES, perm))) for perm in itertools.permutations(range(3)))
    assert largest_cost(CHOSEN) == best == 25, best
    assert [p for p in itertools.permutations(range(3)) if largest_cost(dict(zip(TIMES, p))) == best] \
        == [tuple(CHOSEN[a] for a in TIMES)], "the bottleneck answer is not unique"
    assert largest_cost(NEAREST_FIRST) == 35
    assert NODES[AGV_AT[5]].type == "AgvCharge" and all(NODES[n].type == "Parking" for n in TRAY_AT.values())
    assert NODES[DEST[0]].type == NODES[DEST[1]].type == "Bay" and NODES[DEST[2]].type == "Parking"
    # The drawing roughly follows the table: in each row and each column, a longer time means a longer distance.
    dist = {(a, m): math.dist(xy(AGV_AT[a]), xy(TRAY_AT[m])) for a in TIMES for m in range(3)}
    for a in TIMES:
        assert sorted(range(3), key=lambda m: TIMES[a][m]) == sorted(range(3), key=lambda m: dist[a, m]), a
    for m in range(3):
        assert sorted(TIMES, key=lambda a: TIMES[a][m]) == sorted(TIMES, key=lambda a: dist[a, m]), m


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


def footprint(m: Map, nid, size) -> BBox:
    x, y = m.P(nid)
    w, h = size[0] * m.s, size[1] * m.s
    return BBox(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def front(m: Map, b: BBox, color: str, layer="top") -> None:
    x, dx, h = b.x0 + 0.10 * b.w, 0.06 * b.w, 0.26 * b.h
    m.d.path(f"M{x:.1f} {b.cy - h:.1f} L{x - dx:.1f} {b.cy:.1f} L{x:.1f} {b.cy + h:.1f}", stroke=color, sw=2.2,
             layer=layer, bbox=BBox(x - dx, b.cy - h, x, b.cy + h))


def draw_base(m: Map) -> None:
    d, b = m.d, m.box
    m.floor(axes=False, tick=5, grid=False)
    m.clip()
    m.corridors()
    m.stalls(labels=False)
    m.bays(labels=False)
    for a, c in EDGES:
        (x0, y0), (x1, y1) = m.P(a), m.P(c)
        d.line(x0, y0, x1, y1, stroke=C_GRID_LINE, sw=0.9, layer="under")
    for n in NODES.values():
        x, y = m.P(n.id)
        if n.type == "Waypoint":
            d.circle(x, y, 2.4, fill=C_GRID_DOT, layer="under")
        elif n.type == "AgvCharge":
            r = 9
            d.circle(x, y, r, fill=T.tint(C_CHG, 0.12, T.bg_deep), stroke=T.tint(C_CHG, 0.5, T.bg_deep), sw=1.1,
                     layer="under")
            bolt = [(x + 0.12 * r, y - 0.62 * r), (x - 0.38 * r, y + 0.1 * r), (x - 0.02 * r, y + 0.1 * r),
                    (x - 0.14 * r, y + 0.62 * r), (x + 0.38 * r, y - 0.12 * r), (x + 0.02 * r, y - 0.12 * r)]
            d.polygon(bolt, fill=T.tint(C_CHG, 0.5, T.bg_deep), layer="under", join="round")
    m.unclip()
    for n in NODES.values():
        if n.type == "Bay" and m.visible(n, 1.6):
            x, y = m.P(n.id)
            d.text(x - STALL_L * m.s / 2 + 2, y - (STALL_W + 0.9) * m.s / 2 - 10, f"bay {n.label}", size=11.5,
                   family="mono", weight=700, fill=C_BAY, layer="labels", halo=T.bg_deep, halo_w=3)


def draw_tray(m: Map, move: int) -> BBox:
    d, color = m.d, T.amber
    b = footprint(m, TRAY_AT[move], TRAY)
    d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill=T.tint(color, 0.22, T.bg_deep), stroke=color, sw=2.2, layer="main")
    for f in (-0.28, 0.28):
        d.line(b.x0 + 6, b.cy + f * b.h, b.x1 - 6, b.cy + f * b.h, stroke=T.tint(color, 0.45, T.bg_deep), sw=1,
               layer="main")
    front(m, b, color, layer="main")
    chip(d, b.cx, b.cy, f"move {move} to {NODES[DEST[move]].label}", color, anchor="middle", size=11,
         fill=T.tint(color, 0.3, T.bg_deep), layer="top")
    return b


def draw_destination(m: Map, move: int) -> None:
    d, color = m.d, C_DEST
    b = footprint(m, DEST[move], TRAY)
    d.rect(b.x0, b.y0, b.w, b.h, rx=5, fill="none", stroke=color, sw=1.6, dash="6 4", layer="main")
    d.text(b.x0 + 6, b.cy - 13, f"move {move} destination", size=10, family="mono", fill=color, anchor="start",
           layer="labels", halo=T.bg_deep, halo_w=3)


def draw_agv(m: Map, agv: int) -> BBox:
    d, col = m.d, T.green
    b = footprint(m, AGV_AT[agv], AGV)
    d.rect(b.x0, b.y0, b.w, b.h, rx=b.h * 0.2, fill=T.tint(col, 0.24, T.bg_deep), stroke=col, sw=2.2, layer="main")
    front(m, b, col, layer="main")
    chip(d, b.cx + 6, b.cy, f"AGV {agv}", col, anchor="middle", size=11.5, fill=T.tint(col, 0.3, T.bg_deep),
         layer="top")
    return b


def bezier(p0, c0, c1, p1, t):
    u = 1 - t
    return tuple(u ** 3 * p0[i] + 3 * u * u * t * c0[i] + 3 * u * t * t * c1[i] + t ** 3 * p1[i] for i in (0, 1))


def inside(b: BBox, p, pad=0.0) -> bool:
    return b.x0 - pad <= p[0] <= b.x1 + pad and b.y0 - pad <= p[1] <= b.y1 + pad


def connection(m: Map, agv_box: BBox, tray_box: BBox, controls, label_at: float, seconds: int, *, color, sw,
               head: bool, layer: str, label: str | None = None, bold=False) -> None:
    """A curve from the AGV to the tray, cut at both footprints, with its time on it."""
    d = m.d
    p0, p1 = (agv_box.cx, agv_box.cy), (tray_box.cx, tray_box.cy)
    if controls is None:
        c0 = (p0[0] + (p1[0] - p0[0]) / 3, p0[1] + (p1[1] - p0[1]) / 3)
        c1 = (p0[0] + (p1[0] - p0[0]) * 2 / 3, p0[1] + (p1[1] - p0[1]) * 2 / 3)
    else:
        c0, c1 = m.P(controls[0]), m.P(controls[1])
    pts = [bezier(p0, c0, c1, p1, i / 400) for i in range(401)]
    pts = [p for p in pts if not inside(agv_box, p, 3) and not inside(tray_box, p, 3)]
    if head:
        end, before = pts[-1], pts[-6]
        k = 9 / math.dist(end, before)
        body = pts[:-1] + [(end[0] - (end[0] - before[0]) * k, end[1] - (end[1] - before[1]) * k)]
    else:
        body = pts
    path = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in body)
    box = BBox(min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))
    d.path(path, stroke=T.bg_deep, sw=sw + 4, layer=layer, opacity=0.9, bbox=box)
    d.path(path, stroke=color, sw=sw, layer=layer, bbox=box)
    if head:
        d.arrowhead(pts[-1], pts[-6], kind="filled", color=color, size=12, layer=layer)
    x, y = bezier(p0, c0, c1, p1, label_at)
    label_pill(d, x, y, label or f"{seconds} s", color=color, size=11.5 if bold else 10.5, weight=700 if bold else 600,
               bg=T.bg, border=color, anchor="middle")


LEGEND = [("box", T.green, "free AGV"), ("box", T.amber, "tray of a ready tray move"),
          ("dashbox", C_DEST, "destination of the tray move"), ("box", C_BAY, "bay"),
          ("ring", C_CHG, "charger"), ("line", C_CAND, "candidate pair and its cost"),
          ("route", C_PICK, "assigned pair"), ("route", C_NECK, "assigned pair with the largest cost (bottleneck)")]
FOOTNOTE = ("Schematic view of part of floor 0 of the Pecos layout (5675_pecos_combined.yaml). Stalls, bays, trays "
            "(14 x 7 ft) and AGVs (4.0 x 1.87 m) are to scale; the chevron marks the front. AGV and tray positions are "
            "chosen for the example, and the costs are taken from the example table, not measured from the drawing.")


def fig_scene() -> Doc:
    d = Doc("01_scene", "Bottleneck assignment example: three free AGVs and three ready tray moves",
            "Nine candidate pairs with their costs; three assigned pairs with a bottleneck of 25 s.")
    m = Map(d, 0, 0, SCALE, X_LIM, Y_LIM)
    d.uses_map = False
    draw_base(m)
    for move in DEST:
        draw_destination(m, move)
    trays = {move: draw_tray(m, move) for move in TRAY_AT}
    agvs = {agv: draw_agv(m, agv) for agv in AGV_AT}
    neck = largest_cost(CHOSEN)
    for agv, move in itertools.product(TIMES, range(3)):
        if CHOSEN[agv] != move:
            controls, at = CURVE[agv, move]
            connection(m, agvs[agv], trays[move], controls, at, TIMES[agv][move], color=C_CAND, sw=1.8, head=False,
                       layer="edges")
    for agv, move in CHOSEN.items():
        controls, at = CURVE[agv, move]
        seconds = TIMES[agv][move]
        color = C_NECK if seconds == neck else C_PICK
        connection(m, agvs[agv], trays[move], controls, at, seconds, color=color, sw=3.4, head=True, bold=True,
                   layer="over", label=f"{seconds} s, bottleneck" if seconds == neck else None)
    frame(d, title="SW2-1445: bottleneck assignment of free AGVs to ready tray moves",
          subtitle=f"Each ready tray move is assigned one free AGV, and the assignment minimises the largest cost "
                   f"among the assigned pairs ({neck} s here). Assigning the nearest pair first (AGV 5 to move 0, "
                   f"10 s) raises the largest cost to {largest_cost(NEAREST_FIRST)} s.",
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
    doc = fig_scene()
    out = out_dir / f"{doc.name}.svg"
    out.write_text(doc.render(interactive=False), encoding="utf-8")
    export_png(out, doc.canvas.w, doc.canvas.h)
    overlaps = doc.text_overlaps()
    print(f"{out.name} and .png  {doc.canvas.w:.0f} x {doc.canvas.h:.0f}"
          + (f"  !! overlaps: {overlaps[:8]}" if overlaps else ""))
    sys.exit(1 if overlaps else 0)
