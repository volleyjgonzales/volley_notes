"""Schematic figures: 03 sequential tray moves (schematic garage), 14 VRC multi-floor transfer."""
from __future__ import annotations

from components import chip, connect, frame, label_pill, note, num_badge
from facility import Map
from registry import figure
from svgkit import BBox, Doc, text_width, wrap, pts_to_path
from theme import T, S


@figure("03_garage_xy", "Schematic garage: sequential tray moves", "02-issue-and-proposal.html")
def garage_xy():
    d = Doc("03_garage_xy", "Schematic garage: clearing a route with sequential tray moves",
            "AGV-1 faces +x carrying tray T1 toward the goal; trays T2 and T3 sit on the route and are reparked "
            "into side stalls first.")
    L, Wm = 5.8, 2.4               # schematic cell size in metres
    m = Map(d, 0, 0, 27, (-0.4, 6 * L + 0.4), (-2.3, 2 * Wm + 1.2))
    m.floor(axes=False)
    m.clip()
    lane_y, stall_y = 0.0, Wm + 0.25
    # lane cells N1..N6 and side stalls S3, S4
    cells = {}
    for i in range(6):
        cx = L / 2 + i * L
        cells[f"N{i + 1}"] = (cx, lane_y)
    cells["S3"] = (L / 2 + 2 * L, stall_y)
    cells["S4"] = (L / 2 + 3 * L, stall_y)
    cells["S5"] = (L / 2 + 4 * L, stall_y)
    # lane band
    x0, y0 = m.P((0, lane_y + Wm / 2))
    x1, y1 = m.P((6 * L, lane_y - Wm / 2))
    d.rect(x0, y0, x1 - x0, y1 - y0, fill="#18233A", layer="bg")
    for k, (cx, cy) in cells.items():
        x, y = m.P((cx, cy))
        w, h = (L - 0.12) * m.s, (Wm - 0.2) * m.s
        is_goal = k == "N6"
        d.rect(x - w / 2, y - h / 2, w, h, rx=5, fill=T.tint(T.sky, 0.08, T.bg_deep) if k.startswith("S") else "none",
               stroke=T.green if is_goal else T.tint(T.sky, 0.5, T.bg_deep), sw=2 if is_goal else 1.1,
               dash="6 4" if is_goal else (None if k.startswith("S") else "3 4"), layer="under")
        d.text(x - w / 2 + 7, y - h / 2 + 11, k, size=11, family="mono", weight=600,
               fill=T.green if is_goal else T.tint(T.sky, 0.9, T.bg_deep), halo=T.bg_deep, halo_w=3)
        d.circle(x, y, 2.6, fill=T.tint(T.sky, 0.8, T.bg_deep), layer="over")
    gx, gy = m.P(cells["N6"])
    d.text(gx, gy + 2, "GOAL", size=13, family="mono", weight=700, fill=T.green, anchor="middle", letter_spacing=1)
    # graph edges (schematic)
    for a, b in [("N1", "N2"), ("N2", "N3"), ("N3", "N4"), ("N4", "N5"), ("N5", "N6"), ("N3", "S3"), ("N4", "S4"),
                 ("N5", "S5"), ("S3", "S4"), ("S4", "S5")]:
        (ax, ay), (bx, by) = m.P(cells[a]), m.P(cells[b])
        d.line(ax, ay, bx, by, stroke="#55657F", sw=1.3, layer="edges")
    m.tray(cells["N3"], "T2", chip_pos="tr")
    m.tray(cells["N4"], "T3", chip_pos="tr")
    m.tray(cells["N1"], "T1", payload=True, emphasis=True, chip_pos="tr")
    m.agv(cells["N1"], "", heading=-90)
    m.unclip()
    # moves
    m.route([cells["N3"], cells["S3"]], T.amber, sw=4, offset=(-30, 0), num=1, num_at=0)
    m.route([cells["N4"], cells["S4"]], T.amber, sw=4, offset=(-30, 0), num=2, num_at=0)
    m.route([cells["N1"], cells["N6"]], T.green, sw=4.5, offset=(0, 34), num=3, num_at=0)
    b = m.box
    n1x, n1y = m.P(cells["N1"])
    label_pill(d, n1x, n1y - Wm * m.s / 2 - 22, "AGV-1 carrying T1, facing +x", color=T.green, bg=T.bg_deep,
               border=T.green, size=11)
    # axis glyph (top-right, empty area above the goal)
    ox, oy = b.x1 - 120, b.y0 + 70
    d.line(ox, oy, ox + 46, oy, stroke=T.red, sw=2, layer="top")
    d.arrowhead((ox + 52, oy), (ox, oy), kind="filled", color=T.red, size=8, layer="top")
    d.text(ox + 58, oy, "+x", size=11, family="mono", fill=T.red, layer="top")
    d.line(ox, oy, ox, oy - 40, stroke=T.green, sw=2, layer="top")
    d.arrowhead((ox, oy - 46), (ox, oy), kind="filled", color=T.green, size=8, layer="top")
    d.text(ox, oy - 58, "+y", size=11, family="mono", fill=T.green, anchor="middle", layer="top")
    # dependency fan-in
    sy = b.y1 + 54
    cw = 210
    c1 = BBox(b.x0, sy, b.x0 + cw, sy + 50)
    c2 = BBox(b.x0, sy + 64, b.x0 + cw, sy + 114)
    c3 = BBox(b.x0 + cw + 90, sy + 32, b.x0 + 2 * cw + 90, sy + 82)
    for bb, n, col, kind, txt in ((c1, 1, T.amber, "TrayMove", "T2: N3 -> S3"), (c2, 2, T.amber, "TrayMove", "T3: N4 -> S4"),
                                  (c3, 3, T.green, "TrayMove", "T1: N1 -> GOAL")):
        d.rect(bb.x0, bb.y0, bb.w, bb.h, rx=8, fill=T.card, stroke=col, sw=1.4)
        num_badge(d, bb.x0, bb.y0, n, col, r=10)
        d.text(bb.x0 + 16, bb.y0 + 16, kind, size=11, family="mono", weight=600, fill=col)
        d.text(bb.x0 + 16, bb.y0 + 35, txt, size=12, family="mono", fill=T.fg)
    for bb in (c1, c2):
        mx = (bb.x1 + c3.x0) / 2
        connect(d, [(bb.x1, bb.cy), (mx, bb.cy), (mx, c3.cy), (c3.x0, c3.cy)], kind="flow", color=T.muted, size=8)
    d.text(b.x0, sy - 22, "dependencies: 1 and 2 are independent, both must precede 3", size=12, family="mono",
           fill=T.muted)
    note(d, c3.x1 + 30, sy, b.x1 - c3.x1 - 30,
         "Node IDs, distances and the side-stall choice are didactic. A real layout decides which stalls are "
         "reachable and whether a blocker can stay put.", title="Schematic only")
    frame(d, title="Schematic garage: clearing a route with sequential tray moves",
          subtitle="AGV-1 faces +x and must bring tray T1 to the goal. Trays T2 and T3 lie on the route, so two "
                   "prerequisite tray moves into side stalls are scheduled first.",
          badge_key="schematic",
          legend=[("route", T.amber, "prerequisite tray move"), ("route", T.green, "root tray move"),
                  ("box", T.amber, "tray"), ("box", T.pink, "payload"), ("box", T.sky, "stall / node cell"),
                  ("dashbox", T.green, "goal")])
    return d

