"""Code-walkthrough figures, part 3: tray assignment, freeing moves, AGV matching, AGV expansion, path repair."""
from __future__ import annotations

from components import (EVENT_COLOR, chip, code_panel, connect, event_box, flow, frame, label_pill, note,
                        num_badge)
from facility import Map, NODES, STALL_L, STALL_W, C_BAY, Scene
from registry import figure
from svgkit import BBox, Doc, text_width, wrap
from theme import S, T

DOC1 = "01-software-background.html"
TRAY, AGV, BAYC = T.amber, T.green, T.violet
QA_X, QA_Y = (20.4, 46.4), (15.3, 25.2)


def _box(d: Doc, x, y, w, title, lines=(), *, col=T.border, title_col=T.fg, mono_title=True, h=None, fill=T.card,
         dash=None, size=11.5):
    lh = 16
    hh = h or (26 + len(lines) * lh + 10)
    d.rect(x, y, w, hh, rx=8, fill=fill, stroke=col, sw=1.3, dash=dash)
    d.text(x + 12, y + 17, title, size=12, family="mono" if mono_title else "sans", weight=700 if mono_title else 600,
           fill=title_col)
    for i, ln in enumerate(lines):
        d.text(x + 12, y + 38 + i * lh, ln, size=size, fill=T.muted)
    return BBox(x, y, x + w, y + hh)


def _diamond(d: Doc, cx, cy, text, *, w=200, h=54, col=T.fg2):
    pts = [(cx, cy - h / 2), (cx + w / 2, cy), (cx, cy + h / 2), (cx - w / 2, cy)]
    d.polygon(pts, fill=T.tint(col, 0.1, T.bg), stroke=col, sw=1.3)
    d.text(cx, cy, text, size=11.5, family="mono", fill=T.fg, anchor="middle")
    return BBox(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)


def _hl(d: Doc, bb, col, pad=5):
    """Highlight ring drawn behind a box (use inside d.only)."""
    d.rect(bb.x0 - pad, bb.y0 - pad, bb.w + 2 * pad, bb.h + 2 * pad, rx=12, fill=T.tint(col, 0.14, T.bg),
           stroke=col, sw=2.2, layer="under")


def _hl_diamond(d: Doc, bb, col, pad=7):
    cx, cy, w, h = bb.cx, bb.cy, bb.w / 2 + pad * 1.6, bb.h / 2 + pad
    d.polygon([(cx, cy - h), (cx + w, cy), (cx, cy + h), (cx - w, cy)], fill=T.tint(col, 0.14, T.bg), stroke=col,
              sw=2.2, layer="under")


def _hl_code(d: Doc, panel, first, last=None, *, size=11.5, col=T.sky):
    """Highlight code lines first..last of a code_panel with a title (geometry mirrors code_panel)."""
    last = first if last is None else last
    lh = size * 1.5
    y0 = panel.y0 + 14 + 24 + size / 2 + first * lh - lh / 2
    h = (last - first + 1) * lh
    d.rect(panel.x0 + 6, y0, panel.w - 12, h, rx=4, fill=T.tint(col, 0.16, "#0B1222"), stroke=T.tint(col, 0.6, T.bg),
           sw=1, layer="main")


def _hl_flow(d: Doc, pts, col=T.fg):
    connect(d, pts, kind="flow", color=col, size=9, sw=2.6)


# --------------------------------------------------------------------------------------
# 27 — AssignTrays decision flow
# --------------------------------------------------------------------------------------

@figure("27_tray_assignment_flow", "AssignTrays decision flow", DOC1)
def tray_flow():
    d = Doc("27_tray_assignment_flow", "Inside AssignTrays()",
            "For every event in topological order: apply non-tray events, fill a missing tray, fill a missing "
            "destination, or plan the root path and the moves that clear it. Free functions of the tray_assignment "
            "module decide and return plain results; AssignTrays writes every event and edge into its own copy of "
            "the plan and returns it.")
    MOD = T.teal
    # ---- steps: walk concrete events e0, e1, e2 (+ its blocker e4) through the loop
    S0 = d.step("Start of AssignTrays(services, input, logger) (task_planning/tray_assignment/tray_assignment.cpp): "
                "CopyInputPlan copies the input's event DAG with a copy of every TrayMove, and a TrayAssignmentState "
                "holds that plan, a copy of the initial state (working_state) and an empty occupancy_history. The "
                "loop visits the plan's events in topological order: e0, e1, e2, ...")
    S1 = d.step("e0 is a BayTransition (TO_RETRIEVE on B21), not a TrayMove. RecordTransitionOccupancy() "
                "records it at B21's inbound pose in occupancy_history, it is applied to working_state and the loop "
                "continues.")
    S2 = d.step("e1 moves T21 out of bay B21 but has no destination. AssignDestinationAndUnblockingMoves() asks the "
                "free function ChooseTrayParkingPlan(), whose FindTrayParkingPlan() finds parking spot P23 in tier 1 "
                "and the route to it. The plan has no other moves; CommitRootMove() orders e1 after the earlier "
                "occupants of P23 and B21, records its source and route, applies and chains it.")
    S3 = d.step("e2 (T17: P17 -> B21) has a tray and a destination. PlanRootMove() checks B21 "
                "(ResolveDestinationHeading; B21 is free because e1 already ran) and runs tray_path_search::FindPath: "
                "root path P17 -> P15 -> W13 -> ... -> B21, with T15 on P15 in the way.")
    S4 = d.step("PlanRootPathClearing() works on its own copy of the state. First round: FindTrayParkingPlan(T15) "
                "with T17 immobile and the root path illegal finds P19; the round [T15 -> P19] is applied to the copy.")
    S5 = d.step("CollectTraysBlockingPath() rescans the rest of the root path, each step's pose and the edge swept "
                "to reach it: nothing is left in the way, so PlanRootPathClearing() returns one round.")
    S6 = d.step("Back in AssignTrays, TrayDagWriter::EmitMoveChain() turns the round into event e4 (T15: P15 -> P19): "
                "applied, chained, ordered after earlier occupants of the poses it claims and of its destination, "
                "and recorded. Then the edge e4 -> e2.")
    S7 = d.step("CommitRootMove() finishes e2: edges from the earlier occupants of its destination B21 and its source "
                "P17, its source and remaining path are recorded, ApplyTo(e2), then ChainTrayEvent for T17.")
    S8 = d.step("What if FindTrayParkingPlan had found no spot for T15? Fallback 1 advances T17 one step along its "
                "root path (when that step is clear) and searches again; fallback 2 allows the root path, else the "
                "stage fails.")
    S9 = d.step("A later event e5 that asks for 'any empty tray' has no tray id. ChooseEmptyTray() runs "
                "FindNearestEmptyTray from the destination and returns a TrayChoice, which AssignTrays writes into "
                "the move; then 'has destination?'.")
    S10 = d.step("After the last event the loop ends. Every TrayMove of the plan now has a tray id and a "
                 "destination, and AssignTrays returns the AssignedPlan; Plan() hands it to StoreAssignedPlan, which "
                 "checks it and writes it into the PlanContext. RemoveRedundantEdges() is not called here.")
    cx = 250
    y = 0
    loop = _box(d, cx - 230, y, 460, "for event : plan.event_dag.GetEventsInTopologicalOrder()",
                ["state: plan = CopyInputPlan(input), working_state, occupancy_history"], col=T.sky, title_col=T.sky)
    q1 = _diamond(d, cx, loop.y1 + 60, "TrayMove?", w=170)
    p_l_q1 = [(cx, loop.y1), (cx, q1.y0)]
    connect(d, p_l_q1, kind="flow", color=T.faint, size=7)
    nt = _box(d, cx + 160, q1.cy - 34, 330, "RecordTransitionOccupancy() + ApplyTo",
              ["bay / VECS transition: record its pose and apply;", "AgvMove: apply; continue"],
              col=BAYC, title_col=BAYC)
    p_q1_nt = [(q1.x1, q1.cy), (nt.x0, q1.cy)]
    connect(d, p_q1_nt, kind="flow", color=T.faint, size=7, label="no",
            label_at=((q1.x1 + nt.x0) / 2, q1.cy - 12))
    q2 = _diamond(d, cx, q1.y1 + 70, "has tray id?", w=190)
    p_q1_q2 = [(cx, q1.y1), (cx, q2.y0)]
    connect(d, p_q1_q2, kind="flow", color=T.faint, size=7, label="yes",
            label_at=(cx + 18, (q1.y1 + q2.y0) / 2))
    a1 = _box(d, cx + 160, q2.cy - 34, 330, "ChooseEmptyTray() -> TrayChoice",
              ["FindNearestEmptyTray from the destination;", "AssignTrays sets the tray id and destination"],
              col=MOD, title_col=MOD)
    p_q2_a1 = [(q2.x1, q2.cy), (a1.x0, q2.cy)]
    connect(d, p_q2_a1, kind="flow", color=T.faint, size=7, label="no",
            label_at=((q2.x1 + a1.x0) / 2, q2.cy - 12))
    q3 = _diamond(d, cx, q2.y1 + 70, "has destination?", w=210)
    p_q2_q3 = [(cx, q2.y1), (cx, q3.y0)]
    connect(d, p_q2_q3, kind="flow", color=T.faint, size=7)
    p_a1_q3 = [(a1.cx, a1.y1), (a1.cx, a1.y1 + 14), (cx + 40, a1.y1 + 14), (cx + 40, q3.y0 + 6)]
    connect(d, p_a1_q3, kind="flow", color=T.faint, size=7)
    a2 = _box(d, cx + 160, q3.cy - 52, 330, "AssignDestinationAndUnblockingMoves()",
              ["ChooseTrayParkingPlan() -> TrayParkingPlan:", "destination, tray moves, AGV evictions;",
               "EmitMoveChain + CommitRootMove (occupancy", "from the plan's route); continue"],
              col=TRAY, title_col=TRAY)
    p_q3_a2 = [(q3.x1, q3.cy), (a2.x0, q3.cy)]
    connect(d, p_q3_a2, kind="flow", color=T.faint, size=7, label="no",
            label_at=((q3.x1 + a2.x0) / 2, q3.cy - 12))
    s1 = _box(d, cx - 230, q3.y1 + 40, 460, "PlanRootMove() -> RootTrayPath",
              ["ResolveDestinationHeading, then FindPath: root path,",
               "blocking trays in path order; error if no path"], col=MOD, title_col=MOD)
    p_q3_s1 = [(cx, q3.y1), (cx, s1.y0)]
    connect(d, p_q3_s1, kind="flow", color=T.faint, size=7, label="yes",
            label_at=(cx + 18, (q3.y1 + s1.y0) / 2))
    # blocking loop frame: PlanRootPathClearing, on its own copy of the state
    ly = s1.y1 + 34
    lf = BBox(cx - 250, ly, cx + 250 + 410, ly + 350)
    d.rect(lf.x0, lf.y0, lf.w, lf.h, rx=12, fill=T.tint(MOD, 0.03, T.bg), stroke=T.tint(MOD, 0.5, T.bg), sw=1,
           dash="6 5", layer="bg")
    d.text(lf.x0 + 14, ly + 18, "PlanRootPathClearing(): while blocking trays remain on the root path (own copy)",
           size=12, family="mono", weight=600, fill=MOD)
    r1 = _box(d, cx - 230, ly + 36, 460, "FindTrayParkingPlan(blocker, immobile={root},",
              ["  illegal = root path + earlier dests of this blocker)", "may recurse when the blocker is itself blocked"],
              col=MOD)
    ax = cx + 180
    p_s1_r1 = [(ax, s1.y1), (ax, r1.y0)]
    connect(d, p_s1_r1, kind="flow", color=T.faint, size=7)
    f1 = _box(d, cx + 300, ly + 36, 350, "fallback 1: advance the root tray",
              ["one step along its root path, if that step", "is clear; then search again"],
              col=T.red, title_col=T.red, dash="5 4")
    f2 = _box(d, cx + 300, f1.y1 + 18, 350, "fallback 2: park on the root path",
              ["retry with the root path allowed; else error", "\"Failed to find open space for blocking tray\""],
              col=T.red, title_col=T.red, dash="5 4")
    p_r1_f1 = [(r1.x1, r1.y0 + 24), (f1.x0, r1.y0 + 24)]
    connect(d, p_r1_f1, kind="flow", color=T.red, size=7, dash="4 3",
            label="no dest", label_at=((r1.x1 + f1.x0) / 2, r1.y0 + 10))
    p_f1_f2 = [(f1.cx, f1.y1), (f2.cx, f2.y0)]
    connect(d, p_f1_f2, kind="flow", color=T.red, size=7, dash="4 3")
    r2 = _box(d, cx - 230, r1.y1 + 26, 460, "close the round: ApplyTrayMove on the copy",
              ["round = [root advance], prerequisites, blocker move;", "the blocker move claims the root path"],
              col=MOD)
    p_r1_r2 = [(cx, r1.y1), (cx, r2.y0)]
    connect(d, p_r1_r2, kind="flow", color=T.faint, size=7)
    r3 = _box(d, cx - 230, r2.y1 + 26, 460, "CollectTraysBlockingPath(rest of the root path)",
              ["each step's pose and the edge swept to reach it"], col=MOD)
    p_r2_r3 = [(cx, r2.y1), (cx, r3.y0)]
    connect(d, p_r2_r3, kind="flow", color=T.faint, size=7)
    p_r3_r1 = [(r3.x0, r3.cy), (r3.x0 - 12, r3.cy), (r3.x0 - 12, r1.cy), (r1.x0, r1.cy)]
    connect(d, p_r3_r1, kind="flow", color=MOD, size=7, radius=4)
    em = _box(d, cx - 230, lf.y1 + 30, 460, "per round: TrayDagWriter::EmitMoveChain()",
              ["add, apply and chain the moves; occupancy edges and records;", "edge: last move of the round -> root move"],
              col=TRAY, title_col=TRAY)
    p_lf_em = [(cx, lf.y1), (cx, em.y0)]
    connect(d, p_lf_em, kind="flow", color=T.faint, size=7)
    fin = _box(d, cx - 230, em.y1 + 26, 460, "CommitRootMove(root move, occupancy)",
               ["after the occupants of dest + source; record source and path;",
                "ApplyTo(event); ChainTrayEvent: last / first_event_by_tray"],
               col=T.green, title_col=T.green)
    p_em_fin = [(cx, em.y1), (cx, fin.y0)]
    connect(d, p_em_fin, kind="flow", color=T.faint, size=7)
    with d.at(S10):
        nb = note(d, cx + 300, em.y0 - 4, 350,
                  "AssignTrays returns the plan; StoreAssignedPlan checks it and writes it into the PlanContext. "
                  "RemoveRedundantEdges() is not called here: a comment in Plan() says removing redundant edges "
                  "before AGV assignment changes the plan.",
                  title="After the loop", accent=T.amber)

    # ---- per-step highlights: boxes on the current branch and the arrows taken
    HL = T.fg
    plan = {
        S0: ([loop], [], []),
        S1: ([loop, nt], [q1], [p_l_q1, p_q1_nt]),
        S2: ([loop, a2], [q1, q2, q3], [p_l_q1, p_q1_q2, p_q2_q3, p_q3_a2]),
        S3: ([loop, s1], [q1, q2, q3], [p_l_q1, p_q1_q2, p_q2_q3, p_q3_s1]),
        S4: ([r1, r2], [], [p_s1_r1, p_r1_r2]),
        S5: ([r3], [], [p_r2_r3]),
        S6: ([em], [], [p_lf_em]),
        S7: ([fin], [], [p_em_fin]),
        S8: ([r1, f1, f2], [], [p_r1_f1, p_f1_f2]),
        S9: ([loop, a1], [q1, q2, q3], [p_l_q1, p_q1_q2, p_q2_a1, p_a1_q3]),
        S10: ([loop, nb], [], []),
    }
    for k, (boxes, dias, paths) in plan.items():
        with d.only(k):
            for bb in boxes:
                _hl(d, bb, T.red if bb in (f1, f2) else HL)
            for bb in dias:
                _hl_diamond(d, bb, HL)
            for pts in paths:
                _hl_flow(d, pts, T.red if pts in (p_r1_f1, p_f1_f2) else HL)
    # ---- "current event" panel above the loop
    py = -104
    pw = lf.x1 - (cx - 230)
    d.rect(cx - 230, py, pw, 76, rx=10, fill=T.tint(T.sky, 0.05, T.bg), stroke=T.tint(T.sky, 0.5, T.bg), sw=1.2)
    d.text(cx - 216, py + 16, "current event", size=10.5, family="mono", weight=600, fill=T.muted)
    cur = {
        S0: ("before the first event", T.sky,
             "plan = copy of the input, working_state = initial state, occupancy_history = {}; order: e0, e1, e2, ..."),
        S1: ("e0  BayTransition TO_RETRIEVE @ B21", BAYC,
             "not a TrayMove -> record B21 in occupancy_history, ApplyTo(e0), continue"),
        S2: ("e1  TrayMove T21: B21 -> ?", TRAY,
             "tray id yes, destination no -> ChooseTrayParkingPlan picks P23; e1 records its route; continue"),
        S3: ("e2  TrayMove T17: P17 -> B21", TRAY,
             "PlanRootMove: B21 free (T21 left in e1); root path P17 -> P15 -> W13 -> ... -> B21; blocker: T15"),
        S4: ("e2  PlanRootPathClearing, round 1", MOD,
             "FindTrayParkingPlan(T15, immobile = {T17}, illegal = root path) -> P19; applied to the copy"),
        S5: ("e2  rescan the rest of the root path", MOD, "poses and swept edges clear -> one round returned"),
        S6: ("e2  emit e4: TrayMove T15: P15 -> P19", TRAY,
             "EmitMoveChain: e4 added, ordered by occupancy and recorded; edge e4 -> e2"),
        S7: ("e2  CommitRootMove", T.green, "edges from B21's and P17's earlier occupants; ApplyTo(e2); "
             "last_event_by_tray[T17] = e2"),
        S8: ("what if: no spot for T15?", T.red,
             "fallback 1: move T17 one clear step, search again; fallback 2: allow the root path; else error"),
        S9: ("e5  TrayMove ?: -> dest (empty tray wanted)", TRAY,
             "no tray id -> ChooseEmptyTray returns the nearest empty tray; then 'has destination?'"),
        S10: ("loop finished", T.green, "every TrayMove has a tray id and a destination; return the AssignedPlan"),
    }
    for k, (ev, col, what) in cur.items():
        with d.only(k):
            chip(d, cx - 216, py + 40, ev, col, size=11.5)
            d.text(cx - 216, py + 63, what, size=11, fill=T.fg2)
    frame(d, title="Inside AssignTrays()",
          subtitle="One pass over the event DAG in topological order. Teal boxes are free functions in "
                   "task_planning/tray_assignment that take GarageServices and a state and return plain results; "
                   "AssignTrays and TrayDagWriter in tray_assignment.cpp write the stage's copy of the event DAG, "
                   "which AssignTrays returns as an AssignedPlan.",
          badge_key="as-built",
          legend=[("box", MOD, "free function (tray_assignment module)"), ("box", TRAY, "tray_assignment.cpp: writes the plan"),
                  ("box", BAYC, "non-tray event"), ("dashbox", T.red, "fallback"),
                  ("arrow", T.faint, "control flow"), ("box", T.fg, "current step")])
    return d


# --------------------------------------------------------------------------------------
# 28 — occupancy_history: occupancy -> dependencies
# --------------------------------------------------------------------------------------

@figure("28_freeing_moves", "occupancy_history: occupancy becomes dependencies", DOC1)
def freeing_moves():
    d = Doc("28_freeing_moves", "occupancy_history: turning shared space into dependencies",
            "GarageOccupancyChecker remembers which events used each pose. An event is ordered after every earlier "
            "event recorded at a pose that collides with one it queries, and records the poses it uses itself.")
    S0 = d.step("Start: occupancy_history (a GarageOccupancyChecker in TrayAssignmentState) is empty. T21 sits in "
                "bay B21, T15 on P15, T17 on P17, T20 on P20.")
    S1 = d.step("e0, the BayTransition TO_RETRIEVE, is processed: RecordTransitionOccupancy() records e0 at B21's "
                "inbound pose with the TRAY footprint. The dashed arrow previews the next event, e1 (T21 -> P23).")
    S2 = d.step("e1 (TrayMove T21 -> ?) gets P23 and the route to it from ChooseTrayParkingPlan. CommitRootMove() "
                "queries its destination P23 (nothing) and its source B21 (e0, so e0 -> e1), applies it (T21 now "
                "stands on P23 in working_state) and records its source B21 (TRAY footprint) and its route "
                "B21, W41, W22, P23 (T21's footprint).")
    S3 = d.step("e2 (T17 -> B21) needs T15 out of the way. EmitMoveChain() adds the blocker move e4 (T15 -> P19), "
                "which claims the whole root path P17, P15, W13, ..., B21: GetBlockers returns e0 at B21 and e1 at "
                "B21, W41 and W22, so e0 -> e4 and e1 -> e4, and every pose of the root path is recorded for e4.")
    S4 = d.step("e4's destination P19 is queried (nothing recorded there) and its source P15 is recorded with the "
                "TRAY footprint. AssignTrays then adds e4 -> e2 directly: the last move of the round goes before "
                "the root move.")
    S5 = d.step("CommitRootMove() finishes e2. GetBlockers at its destination B21 returns e0, e1 and e4: edges "
                "e0 -> e2, e1 -> e2 and e4 -> e2 (already there).")
    S6 = d.step("GetBlockers at e2's source P17 returns e4, which claimed the root path. e2's path poses are not "
                "queried, only its destination and source.")
    S7 = d.step("e1 -> e2 was in the DAG already: job expansion added it, because e1 and e2 belong to the same "
                "RETRIEVE job (OrderAfterJobLeafEvents). Because e1 is recorded, a later move of another job through "
                "B21, W41, W22 or P23 also waits for T21 to pass.")
    S8 = d.step("Finally e2 is applied (T17 now stands in B21 in working_state) and records its source P17 and its "
                "remaining path, so later moves that query those poses will depend on e2.")
    s = 24
    m = Map(d, 0, 0, s, QA_X, QA_Y)
    m.base(labels=True, zones=False, axes=False)
    m.tray(20, "T20", payload=True, chip_pos="bl")
    sc = Scene(m)
    sc.tray("T17", 17, payload=True, emphasis=True, chip_pos="tr")
    sc.tray("T21", 21, chip_pos="tr")
    sc.tray("T15", 15, chip_pos="tr")
    sc.drive(S2, "T21", [21, 41, 22, 23])
    sc.drive(S4, "T15", [15, 19])
    sc.drive(S8, "T17", [17, 15, 13, 18, 22, 41, 21], preview=False)   # the root path (from S3) is the preview
    sc.draw()
    for nid, lab, k, e in ((15, "T15 left (e4)", S4, None), (21, "T21 left (e1)", S2, S7), (17, "T17 left (e2)", S8, None)):
        x, y = m.P(nid)
        w, h = (STALL_L - 0.5) * s, (STALL_W - 0.32) * s
        with d.at(k, e):
            d.rect(x - w / 2, y - h / 2, w, h, rx=6, fill="none", stroke=TRAY, sw=1.3, dash="5 4", layer="main")
            d.text(x + w / 2 - 8, y - h / 2 + 11, lab, size=10.5, family="mono", fill=TRAY, anchor="end",
                   halo=T.bg_deep, halo_w=3)
    with d.at(S3):
        m.route([17, 15, 13, 18, 22, 41, 21], TRAY, sw=3.5, offset=(0, 7), num=2, num_at=0)
    # poses with recorded occupants
    for nid, k in ((21, S1), (41, S2), (22, S2), (23, S2), (17, S3), (15, S3), (13, S3), (18, S3)):
        x, y = m.P(nid)
        with d.at(k):
            d.circle(x, y, 13, fill="none", stroke=T.sky, sw=2, layer="top")
    # pose being queried by GetBlockers
    for nid, k in ((23, S2), (21, S2), (21, S3), (19, S4), (21, S5), (17, S6)):
        x, y = m.P(nid)
        with d.only(k):
            d.circle(x, y, 20, fill=T.tint(T.fg, 0.08, T.bg_deep), stroke=T.fg, sw=2.2, layer="over")
    mb = m.box
    # table of the checker contents
    tx = mb.x1 + 36
    tw = 1060 - tx
    d.text(tx, 12, "occupancy_history contents, filled as events are processed", size=12.5, weight=600, fill=T.fg)
    rows = [("B21 (bay pose)", "e0  BayTransition TO_RETRIEVE", "RecordTransitionOccupancy", S1),
            ("B21, W41, W22, P23", "e1  TrayMove T21 -> P23", "source and route of the parking plan", S2),
            ("P17, P15, W13 ... B21", "e4  TrayMove T15 -> P19", "claims the root path", S3),
            ("P15", "e4  (source)", "source, TRAY footprint", S4),
            ("P17, P15, W13 ... B21", "e2  TrayMove T17 -> B21", "source and remaining path", S8)]
    y = 30
    RB = {}
    for pose, ev, why, k in rows:
        d.rect(tx, y, tw, 52, rx=8, fill="none", stroke=T.border_soft, sw=1, dash="3 4", layer="under")
        with d.at(k):
            d.rect(tx, y, tw, 52, rx=8, fill=T.card, stroke=T.border_soft, sw=1)
            d.text(tx + 12, y + 18, pose, size=11.5, family="mono", weight=600,
                   fill=T.sky)
            d.text(tx + 12, y + 37, ev, size=11.5, family="mono", fill=T.fg)
            d.text(tx + tw - 10, y + 18, why, size=10.5, fill=T.muted, anchor="end")
        RB[k] = BBox(tx, y, tx + tw, y + 52)
        y += 60
    with d.only(S0):
        d.text(tx + tw / 2, 30 + 26, "(empty)", size=11.5, family="mono", fill=T.faint, anchor="middle")
    # rows that answer GetBlockers (or are written) in each step
    for k, rk in ((S1, S1), (S2, S1), (S2, S2), (S3, S1), (S3, S2), (S3, S3), (S4, S4), (S5, S1), (S5, S2),
                  (S5, S3), (S6, S3), (S7, S2), (S8, S8)):
        with d.only(k):
            _hl(d, RB[rk], T.fg, pad=4)
    d.text(tx, y + 12, "edges into e1, e4 and e2", size=12.5, weight=600, fill=T.fg)
    edges = [("e0 -> e1", "e1's source B21, where e0 is recorded", S2),
             ("e0 -> e4", "e4 claims B21, where e0 is recorded", S3),
             ("e1 -> e4", "e4 claims B21, W41, W22, on e1's route", S3),
             ("e4 -> e2", "last move of the round, added directly", S4),
             ("e0 -> e2", "e2's destination B21: e0, e1, e4 recorded", S5),
             ("e1 -> e2", "also from job expansion (same job)", S5)]
    y += 26
    for e, why, k in edges:
        with d.at(k):
            chip(d, tx, y + 10, e, TRAY, size=11.5)
            d.text(tx + 92, y + 10, why, size=11.5, fill=T.fg2)
        y += 30
    cp = code_panel(d, 0, max(mb.y1, y) + 30, 1060, [
        "// TrayDagWriter::OrderAfterPriorOccupants and the AddOccupant calls (task_planning/tray_assignment/tray_assignment.cpp), simplified:",
        "TrayAssignmentState state {.plan = CopyInputPlan(input), .working_state = input.initial_state, .occupancy_history = {...}};",
        "auto blockers_or = state.occupancy_history.GetBlockers(pose, collision_id);  // who used this space before? (or error)",
        "for(const auto& blocker : SortEventsByVertex(state.plan.event_dag, blockers_or.value()))  // in vertex order",
        "  state.plan.event_dag.AddDependency(blocker, event);                       // must happen first",
        "state.occupancy_history.AddOccupant(pose, collision_id, event, /*lifted=*/true);    // remember this move too",
    ], title="the occupancy-to-edge pattern", size=11.5)
    for k, (a, b) in {S0: (1, 1), S1: (5, 5), S2: (2, 5), S3: (2, 5), S4: (2, 5), S5: (2, 4), S6: (2, 4),
                      S7: (1, 1), S8: (5, 5)}.items():
        with d.only(k):
            _hl_code(d, cp, a, b)
    frame(d, title="occupancy_history: turning shared space into dependencies",
          subtitle="Collision checks use the CollisionTable, so a pose \"collides\" if the two footprints overlap, "
                   "not only when node ids match. A move whose destination tray assignment fills in records "
                   "the route its parking search found. Redundant edges are pruned later by RemoveRedundantEdges().",
          badge_key="yaml+hyp",
          legend=[("route", TRAY, "e2: T17 -> B21 (the root path)"), ("dashbox", TRAY, "vacated by an earlier event"),
                  ("ring", T.sky, "pose with recorded occupants"), ("ring", T.fg, "pose being queried")])
    return d


# --------------------------------------------------------------------------------------
# 29 — AGV matching (SolveBottleneckAssignment)
# --------------------------------------------------------------------------------------

@figure("29_agv_matching", "Matching AGVs to tray moves", DOC1)
def agv_matching():
    d = Doc("29_agv_matching", "Matching AGVs to root tray moves",
            "MatchReadyTrayMoves builds an AGV-by-TrayMove cost table for the ready tray moves and runs "
            "SolveBottleneckAssignment; infeasible pairs get no edge.")
    S0 = d.step("One round of AssignAgvs (AssignReadyTrayMoves): the ready TrayMoves are e4 (T15 -> P19) and e1 "
                "(T21 -> P23); the candidate AGVs are AGV-1, AGV-2 and AGV-3. The cost table is still empty.")
    S1 = d.step("ComputeAgvAssignmentCost(AGV-1, e4): AGV-1 drives from W26 to T15 on P15 and lifts it, about 41 s.")
    S2 = d.step("AGV-1 -> e1: AGV-1 drives to T21 in bay B21, about 48 s.")
    S3 = d.step("AGV-2 -> e4: AGV-2 at W18 is close to P15, about 19 s, the cheapest pair.")
    S4 = d.step("AGV-2 -> e1: AGV-2 drives to B21, about 36 s.")
    S5 = d.step("AGV-3 already carries T24, so the cost function returns nullopt for both moves and AGV-3 gets no edge.")
    S6 = d.step("SolveBottleneckAssignment() minimises the largest cost used. It sorts the distinct costs (19, 36, 41, "
                "48 s) and binary-searches them for the smallest at which the edges at or below it match every move. "
                "First try, 41 s: with AGV-1/e4, AGV-2/e4 and AGV-2/e1 usable, both moves are matched.")
    S7 = d.step("Next try, 36 s: AGV-2/e4 and AGV-2/e1 both need AGV-2, so only one move can be matched; 36 s is too low.")
    S8 = d.step("So the threshold is 41 s, and the matching found at 41 s, {AGV-1/e4, AGV-2/e1}, is returned. The "
                "cheaper total {AGV-2/e4 19 s, AGV-1/e1 48 s} loses because its worst pair is 48 s.")
    S9 = d.step("The matching goes to BuildAgvOrderDag(), which puts a matched AGV after any matched AGV standing on its "
                "pickup; then each pair is expanded into AGV events (the green legs show the drives to the trays).")
    P1 = d.step("Playing the plan: AGV-1 drives from W26 to P15 and stops under T15, the tray of e4.")
    P2 = d.step("AGV-2 drives from W18 past W22 and W41 into bay B21 and stops under T21, the tray of e1. Neither of the "
                "AGVs stands on the other's pickup, so BuildAgvOrderDag() adds no order between them.")
    s = 22
    m = Map(d, 0, 0, s, QA_X, QA_Y)
    m.base(labels=True, zones=False, axes=False)
    # mobile entities: the matched AGVs drive to their trays in the playback steps
    sc = Scene(m)
    sc.tray("T15", 15, chip_pos="bl")
    sc.tray("T21", 21, chip_pos="tr")
    sc.tray("T17", 17, payload=True, chip_pos="bl")
    sc.tray("T24", 24, chip_pos="bl")
    sc.agv("AGV-1", 26, heading=90, label_side="above")
    sc.agv("AGV-2", 18, heading=90, label_side="right")
    sc.agv("AGV-3", 24, heading=90, label_side="right")
    sc.lift(S0, "AGV-3")                                   # AGV-3 carries T24 throughout
    # the green chosen legs (S8 on) are the previews of these drives
    sc.drive(P1, "AGV-1", [26, 23, 19, 15], preview=False)
    sc.drive(P2, "AGV-2", [18, 22, 41, 21], preview=False)
    sc.draw()
    # travel legs being costed (A, B -> tray pose); kept for the chosen pairs at the end
    legs = {S1: [26, 23, 19, 15], S2: [26, 25, 22, 41, 21], S3: [18, 13, 15], S4: [18, 22, 41, 21]}
    for k, ids in legs.items():
        last = None if k in (S1, S4) else k
        first = k
        with d.only(k):
            m.route(ids, T.fg, sw=3, dash="6 4", offset=(0, 0))
        if k in (S1, S4):
            with d.at(S8, S9 if k == S1 else P1):
                m.route(ids, AGV, sw=3, offset=(5 if k == S1 else 0, 0 if k == S1 else -5))
    mb = m.box
    # bipartite graph
    gx = mb.x1 + 60
    agvs = [("AGV-1", "idle at W26"), ("AGV-2", "idle at W18"), ("AGV-3", "carrying T24")]
    moves = [("e4", "T15 -> P19"), ("e1", "T21 -> P23")]
    ay = [26, 116, 206]
    my = [56, 166]
    AB, MB = [], []
    for (a, sub), y in zip(agvs, ay):
        bb = BBox(gx, y, gx + 130, y + 50)
        d.rect(bb.x0, bb.y0, bb.w, bb.h, rx=25, fill=T.card, stroke=AGV if a != "AGV-3" else T.faint, sw=1.4)
        d.text(bb.x0 + 16, y + 20, a, size=12, family="mono", weight=700, fill=AGV if a != "AGV-3" else T.muted)
        d.text(bb.x0 + 16, y + 37, sub, size=10.5, fill=T.muted)
        AB.append(bb)
    mx = gx + 300
    for (e, t), y in zip(moves, my):
        MB.append(event_box(d, mx, y, "TrayMove " + e, t, size=11.5, w=150))
    costs = {(0, 0): ("41 s", True, S1), (0, 1): ("48 s", False, S2), (1, 0): ("19 s", False, S3),
             (1, 1): ("36 s", True, S4)}
    thresh = {S6: 41, S7: 36, S8: 41}
    for (i, j), (c, chosen, k) in costs.items():
        a, b = AB[i], MB[j]
        t = 0.30 if (i + j) % 2 == 0 else 0.70
        lx, ly = a.x1 + (b.x0 - a.x1) * t, a.cy + (b.cy - a.cy) * t
        # feasible edge, revealed when its cost is computed
        with d.at(k, S7 if chosen else None):
            d.line(a.x1, a.cy, b.x0, b.cy, stroke=T.faint, sw=1.2, dash="4 4", layer="edges")
            label_pill(d, lx, ly, c, color=T.muted, size=11)
        with d.only(k):
            d.line(a.x1, a.cy, b.x0, b.cy, stroke=T.fg, sw=2.2, layer="edges")
        # edges inside the current threshold
        cost = int(c.split()[0])
        for st, th in thresh.items():
            if cost <= th and st != S8:
                with d.only(st):
                    d.line(a.x1, a.cy, b.x0, b.cy, stroke=T.sky, sw=2.2, layer="edges")
        if chosen:
            with d.at(S8):
                d.line(a.x1, a.cy, b.x0, b.cy, stroke=AGV, sw=3, layer="edges")
                label_pill(d, lx, ly, c, color=AGV, size=11)
    for k, (i, j) in ((S1, (0, 0)), (S2, (0, 1)), (S3, (1, 0)), (S4, (1, 1)), (P1, (0, 0)), (P2, (1, 1))):
        with d.only(k):
            _hl(d, AB[i], T.fg, pad=4)
            _hl(d, MB[j], T.fg, pad=4)
    d.text(gx, -12, "edge_costs (illustrative seconds)", size=12, weight=600, fill=T.fg)
    gy = AB[-1].y1 + 22
    with d.only(S5):
        _hl(d, AB[2], T.red, pad=4)
    with d.at(S5):
        for i, ln in enumerate(["no edges from AGV-3: it carries a different tray,",
                                "so ComputeAgvAssignmentCost() returns nullopt"]):
            d.text(gx, gy + i * 16, ln, size=11, fill=T.muted)
    # matching status line
    sy = gy + 50
    status = {S6: ("try <= 41 s", T.sky, "usable: AGV-1/e4, AGV-2/e4, AGV-2/e1 -> 2 of 2"),
              S7: ("try <= 36 s", T.sky, "usable: AGV-2/e4, AGV-2/e1 (both AGV-2) -> 1 of 2"),
              S8: ("threshold 41 s", AGV, "smallest feasible cost -> {AGV-1/e4, AGV-2/e1}: 2 of 2"),
              S9: ("matching", AGV, "{AGV-1/e4, AGV-2/e1}, threshold 41 s -> BuildAgvOrderDag()")}
    for k, (lab, col, txt) in status.items():
        with d.at(k, None if k == S9 else k):
            cb = chip(d, gx, sy, lab, col, size=11.5)
            d.text(cb.x1 + 10, sy, txt, size=11.5, family="mono", fill=T.fg2)
    with d.at(S8):
        nb = note(d, gx, sy + 26, 1080 - gx,
                  "Bottleneck matching minimises the worst single cost. {AGV-1/e4 41 s, AGV-2/e1 36 s} wins with a "
                  "worst case of 41 s, although {AGV-2/e4 19 s, AGV-1/e1 48 s} has the lower total. busy_duration_by_agv "
                  "starts at zero in every call, so work an AGV already has is not modelled.", title="What gets optimised", accent=T.amber)
    cp = code_panel(d, 0, max(mb.y1, nb.y1) + 30, 1080, [
        "// MatchReadyTrayMoves() (matching.cpp) and AssignReadyTrayMoves() (agv_assignment.cpp), one round, trimmed",
        "// cost(agv, move) = max(busy(agv) - earliest_start(move), 0) + travel(agv.pose -> pickup pose) + lift_up",
        "const auto edge_costs = ComputeAssignmentEdgeCosts(services, state, assignable_agv_ids, ready_tray_moves);",
        "// an AGV on a ready tray's node takes that move (MatchAgvsOnTrayNodes); the rest go to SolveBottleneckAssignment",
        "const auto matching_or = SolveBottleneckAssignment({.agv_ids = ..., .tray_move_indices = ..., .edge_costs = ...});",
        "const auto agv_order_dag_or = BuildAgvOrderDag(services, tray_move_by_agv, state.working_state);  // A first if A stands on B's pickup",
    ], title="task_planning/agv_assignment: matching", size=11.5)
    for k in range(S1, S9 + 1):
        a, b = (1, 2) if k <= S5 else ((3, 4) if k <= S8 else (5, 5))
        with d.only(k):
            _hl_code(d, cp, a, b)
    frame(d, title="Matching AGVs to root tray moves",
          subtitle="Each round first applies every non-tray root, then matches AGVs to the TrayMoves that have no "
                   "unassigned parents. AGVs trapped in a bay that is not READY_TO_RETRIEVE get no cost.",
          badge_key="yaml+hyp",
          legend=[("route", AGV, "matched pair"), ("dash", T.faint, "feasible, not chosen"),
                  ("route", T.sky, "within the threshold"), ("box", TRAY, "root TrayMove"),
                  ("box", AGV, "enabled AGV")])
    return d


# --------------------------------------------------------------------------------------
# 30 — what one AGV assignment adds to the DAG
# --------------------------------------------------------------------------------------

@figure("30_agv_event_expansion", "What one AGV assignment adds", DOC1)
def agv_expansion():
    d = Doc("30_agv_event_expansion", "What one AGV assignment adds to the DAG",
            "Assigning AGV-1 to TrayMove e4 adds the pickup move, lift, sets agv_id on the TrayMove, and adds lower, "
            "with four kinds of dependency edges.")
    S0 = d.step("Before: TrayMove e4 (T15: P15 -> P19) is a root of pending_events with no AGV yet. "
                "SolveBottleneckAssignment matched it to AGV-1.")
    S1 = d.step("AddAgvPickupMove() adds an AgvMove that drives AGV-1 from W26 to the pickup pose on P15 "
                "(ChoosePickupPose: AGV-1's heading if it is the tray's or its opposite, else the tray's). It is "
                "skipped when the AGV already stands on P15 at such a heading.")
    S2 = d.step("AddAgvLiftChange(RAISE) adds an AgvMove that lifts T15 onto AGV-1, after the drive.")
    S3 = d.step("SetAgvId(AGV-1) fills in the TrayMove itself: e4 now carries T15 to P19 on AGV-1, after the lift.")
    S4 = d.step("AddAgvLiftChange(LOWER) adds the lower at P19, so AGV-1 is free again after e4.")
    S5 = d.step("Incoming edge 1: AGV-1's previous event (last_event_by_agv[AGV-1], ChainAgvEvent) must finish before AGV-1 drives off: one chain "
                "of events per AGV.")
    S6 = d.step("Incoming edge 2: if a tray stands on AGV-1's route to the pickup pose, that tray's first move "
                "(plan.first_event_by_tray, OrderPickupAfterBlockingTrays) must clear it first.")
    S7 = d.step("Incoming edge 3: OrderArrivalAfterPriorOccupant() makes AGV-1's arrival at P15 wait until the previous AGV on that "
                "node has left.")
    S8 = d.step("Incoming edge 4: if agv_order_dag says another matched AGV (parent AGV-2) must go first, "
                "its last_pickup_move_by_agv[AGV-2] precedes AGV-1's drive.")
    S9 = d.step("Finally the assignment's duration (travel + lift_up + carry + lift_down) is propagated to the "
                "children (earliest_start_by_event) and added to busy_duration_by_agv[AGV-1].")
    W = 1060
    d.text(0, 0, "before", size=12.5, family="mono", weight=700, fill=T.muted)
    pre = event_box(d, 0, 16, "TrayMove e4", "T15: P15 -> P19   agv = ?", size=11.5)
    d.text(pre.x1 + 30, pre.cy, "a root of pending_events, matched to AGV-1 by SolveBottleneckAssignment", size=11.5,
           fill=T.muted)
    with d.only(S0):
        _hl(d, pre, T.fg, pad=4)
    y = pre.y1 + 74
    d.text(0, y - 20, "after", size=12.5, family="mono", weight=700, fill=T.fg)
    bw = 210
    gx = 44
    chain = [("AgvMove", "AGV-1: W26 -> P15", "AddAgvPickupMove()"),
             ("AgvMove", "AGV-1 lift", "AddAgvLiftChange(RAISE)"),
             ("TrayMove e4", "T15 -> P19, agv = AGV-1", "SetAgvId(AGV-1)"),
             ("AgvMove", "AGV-1 lower", "AddAgvLiftChange(LOWER)")]
    xs = [i * (bw + gx) for i in range(4)]
    B = []
    for i, ((k, t, sub), x) in enumerate(zip(chain, xs)):
        d.rect(x, y, bw, 64, rx=8, fill="none", stroke=T.border_soft, sw=1, dash="3 4", layer="under")
        with d.at(S1 + i):
            B.append(event_box(d, x, y, k, t, w=bw, sub=sub, size=11.5, style="new" if k == "AgvMove" else "solid"))
        with d.only(S1 + i):
            _hl(d, B[-1], T.fg, pad=8)
    for i, (a, b) in enumerate(zip(B, B[1:])):
        with d.at(S2 + i):
            connect(d, [(a.x1, a.cy), (b.x0, b.cy)], kind="flow", color=AGV, size=8, sw=1.6)
    # incoming edge kinds
    src_y = y + 170
    kinds = [
        ("AGV-1's previous event", "last_event_by_agv[AGV-1]", AGV, 0, "chain per AGV"),
        ("first move of a path tray", "plan.first_event_by_tray[id]", TRAY, 0, "tray on AGV-1's route clears first"),
        ("prior occupant of P15", "OrderArrivalAfterPriorOccupant()", T.sky, 0, "previous AGV must leave the node"),
        ("parent AGV in agv_order_dag", "last_pickup_move_by_agv", T.violet, 0, "collision order among matches"),
    ]
    for i, (name, code, col, tgt, why) in enumerate(kinds):
        x = i * (bw + gx)
        bb = BBox(x, src_y, x + bw, src_y + 64)
        k = S5 + i
        with d.at(k):
            d.rect(bb.x0, bb.y0, bb.w, bb.h, rx=8, fill=T.bg, stroke=col, sw=1.3, dash="4 3")
            d.text(x + 12, src_y + 17, name, size=11.5, weight=600, fill=col)
            csz = 11 if text_width(code, 11, "mono") <= bw - 22 else 10
            d.text(x + 12, src_y + 36, code, size=csz, family="mono", fill=T.fg2)
            d.text(x + 12, src_y + 53, why, size=10.5, fill=T.muted)
            tx = B[0].x0 + 30 + i * 40
            connect(d, [(bb.cx, bb.y0), (bb.cx, src_y - 26 - i * 0), (tx, src_y - 26), (tx, B[0].y1)], kind="flow",
                    color=col, size=8, sw=1.5, radius=6)
        with d.only(k):
            _hl(d, bb, col, pad=5)
            connect(d, [(bb.cx, bb.y0), (bb.cx, src_y - 26), (tx, src_y - 26), (tx, B[0].y1)], kind="flow",
                    color=col, size=10, sw=3, radius=6)
    # cost strip
    cy = src_y + 120
    with d.at(S9):
        d.text(0, cy, "duration of this assignment", size=12.5, weight=600, fill=T.fg)
        parts = [("travel W26 -> P15", 0.34, AGV), ("lift_up", 0.10, T.violet), ("carry P15 -> P19", 0.42, TRAY),
                 ("lift_down", 0.10, T.violet)]
        x = 0
        total = W - 260
        for lab, f, col in parts:
            w = total * f
            d.rect(x, cy + 14, w - 4, 30, rx=6, fill=T.tint(col, 0.35, T.bg), stroke=col, sw=1)
            d.text(x + 10, cy + 29, lab, size=11, family="mono", fill=T.fg)
            x += w
        d.text(x + 10, cy + 29, "-> PropagateEarliestStartToChildren()", size=11.5, family="mono", fill=T.muted)
        d.text(0, cy + 66, "ComputePathDuration() of the pickup path, ComputeTrayCarryDuration(), ComputeAgvLiftDuration(); "
               "busy_duration_by_agv[AGV-1] += the sum",
               size=11, fill=T.muted)
    frame(d, title="What one AGV assignment adds to the DAG",
          subtitle="Matching only picks pairs; the loop that follows turns each pair into real events and wires them "
                   "into the DAG so motion planning can replay them safely.",
          badge_key="as-built",
          legend=[("box", AGV, "new AgvMove"), ("box", TRAY, "existing TrayMove"), ("dashbox", T.fg2, "where incoming edges come from")])
    return d


# --------------------------------------------------------------------------------------
# 31 — OrderAgvMovesAfterBlockingAgvs
# --------------------------------------------------------------------------------------

@figure("31_agv_path_repair", "OrderAgvMovesAfterBlockingAgvs", DOC1)
def path_repair():
    d = Doc("31_agv_path_repair", "Repairing AGV paths after assignment",
            "OrderAgvMovesAfterBlockingAgvs replays the DAG in topological order; if an AGV reposition is blocked only by "
            "another AGV's body, it gates the move on that AGV's next departure.")
    S0 = d.step("FindNextMissingAgvMoveDependency() replays the DAG in topological order with exact AGV occupancy. At index k it "
                "reaches the AgvMove that sends AGV-1 from W25 to W8.")
    S1 = d.step("Check 1: is AGV-1's path feasible when only AGV-1 itself is ignored? No: the path down past W13 is blocked, "
                "so FindBlockingAgvDeparture() continues.")
    S2 = d.step("Check 2: ignoring every other AGV the path is clear, so the obstacle is an AGV, not a tray or a "
                "disabled node.")
    S3 = d.step("Check 3: try each other AGV X and ignore only {AGV-1, X}. With X = AGV-2 the path clears: AGV-2, "
                "parked on W13, is the blocker.")
    S4 = d.step("Check 4: FindAgvDepartureFromNode(AGV-2, W13) looks after index k for the event in which AGV-2 leaves "
                "W13: AGV-2's AgvMove W13 -> P15 (dashed arrow).")
    S5 = d.step("Check 5: the departure is returned unless WouldCreateCycle() says the edge would form a cycle or the "
                "edge exists already (then the next AGV is tried); the caller adds the edge departure -> AGV-1's move. "
                "AGV-1 now waits until AGV-2 has left W13.")
    S6 = d.step("After one edge the order is stale, so OrderAgvMovesAfterBlockingAgvs starts a fresh replay. It stops "
                "when a full replay finds nothing, on an error, or after 256 passes.")
    P1 = d.step("Playing the repaired order: AGV-2 departs first, driving from W13 into stall P15 under T15. W13 is "
                "now free.")
    P2 = d.step("Only then AGV-1 drives its reposition W25 -> W22 -> W18 -> W13 -> W8, through the node AGV-2 has left.")
    s = 24
    m = Map(d, 0, 0, s, (26.0, 46.4), (11.4, 25.2))
    m.base(labels=True, zones=False, axes=False)
    sc = Scene(m)
    sc.tray("T15", 15, chip_pos="bl")
    sc.tray("T19", 19, chip_pos="bl")
    sc.tray("T23", 23, chip_pos="bl")
    sc.agv("AGV-1", 25, heading=90, label_side="above")
    sc.agv("AGV-2", 13, heading=90, label_side="left")
    sc.drive(P1, "AGV-2", [13, 15], color=T.teal)               # its departure: dashed preview from S4
    sc.drive(P2, "AGV-1", [25, 22, 18, 13, 8], preview=False)  # the intended-path arrow is the preview
    sc.draw()
    x13, y13 = m.P(13)
    with d.at(S4, S5):     # Scene previews only the step before the drive; show B's departure from Check 4 on
        sc._arrow([m.P(13), m.P(15)], T.teal, dash="7 5", sw=3, op=None)
    with d.at(S1, P1):
        m.route([25, 22, 18, 13, 8], AGV, sw=3, offset=(10, 0), dash="7 5")
    with d.only(S1):
        d.circle(x13, y13, 26, fill="none", stroke=T.fg, sw=2, dash="4 3", layer="top")
        label_pill(d, x13 + 30, y13 + 34, "blocked here", color=T.fg, bg=T.bg_deep, border=T.fg, anchor="start",
                   size=11)
    with d.only(S2):
        d.circle(x13, y13, 26, fill=T.tint(T.bg_deep, 0.6, T.bg), stroke=T.faint, sw=2, dash="4 3", layer="top")
        label_pill(d, x13 + 30, y13 + 34, "ignoring all other AGVs: clear", color=T.muted, bg=T.bg_deep,
                   border=T.faint, anchor="start", size=11)
    with d.at(S3, S6):
        d.circle(x13, y13, 26, fill="none", stroke=T.red, sw=2, layer="top")
        label_pill(d, x13 + 30, y13 + 34, "AGV-1 cannot pass while AGV-2 is here", color=T.red, bg=T.bg_deep, border=T.red,
                   anchor="start", size=11)
    mb = m.box
    rx = mb.x1 + 40
    rw = 1060 - rx
    d.text(rx, 8, "topological replay finds", size=12.5, weight=600, fill=T.fg)
    a = event_box(d, rx, 26, "AgvMove (idx k)", "AGV-1: W25 -> W8", w=rw)
    with d.only(S0):
        _hl(d, a, T.fg, pad=4)
    with d.only(P2):
        _hl(d, a, T.fg, pad=4)
    bpos = BBox(rx, a.y1 + 96, rx + rw, a.y1 + 146)
    d.rect(bpos.x0, bpos.y0, bpos.w, bpos.h, rx=8, fill="none", stroke=T.border_soft, sw=1, dash="3 4",
           layer="under")
    with d.at(S4):
        b = event_box(d, rx, a.y1 + 96, "AgvMove (later)", "AGV-2: W13 -> P15  (AGV-2 departs)", w=rw)
    with d.only(S4):
        _hl(d, b, T.fg, pad=4)
    with d.only(P1):
        _hl(d, b, T.fg, pad=4)
    with d.at(S5):
        connect(d, [(b.x0 + 40, b.y0), (b.x0 + 40, a.y1)], kind="flow", color=T.red, size=9, sw=2)
        label_pill(d, a.x0 + 48, (a.y1 + b.y0) / 2, "new edge: departure -> AGV-1's move", color=T.red, anchor="start",
                   size=11)
    steps = [
        "path feasible ignoring only AGV-1?  no -> continue",
        "feasible ignoring every other AGV?  yes -> an AGV is the problem",
        "for each other AGV X: feasible ignoring {AGV-1, X}?  -> X = AGV-2",
        "FindAgvDepartureFromNode(AGV-2, W13) after idx k",
        "edge departure -> move, unless it would form a cycle",
    ]
    yy = b.y1 + 34
    d.text(rx, yy - 8, "FindBlockingAgvDeparture(), in order", size=12, weight=600, fill=T.fg)
    for i, st in enumerate(steps, start=1):
        lines = wrap(st, rw - 30, 11.5, "mono")
        hgt = 16 * len(lines)
        with d.only(S1 + i - 1):
            d.rect(rx - 4, yy + 2, rw + 4, hgt + 8, rx=6, fill=T.tint(T.sky, 0.14, T.bg), stroke=T.sky, sw=1.2,
                   layer="under")
        with d.at(S1 + i - 1):
            num_badge(d, rx + 10, yy + 14, i, T.sky, r=9)
            for j, ln in enumerate(lines):
                d.text(rx + 26, yy + 14 + j * 16, ln, size=11.5, family="mono", fill=T.fg2)
        yy += hgt + 12
    cp = code_panel(d, 0, max(mb.y1, yy) + 24, 1060, [
        "// OrderAgvMovesAfterBlockingAgvs(services, initial_state, event_dag), move_ordering.cpp, trimmed",
        "for(size_t pass = 0; pass < kMaxAgvMoveOrderingPasses; ++pass) {  // 256; each pass adds at most one edge",
        "  const auto missing_dependency_or = FindNextMissingAgvMoveDependency(services, initial_state, event_dag);",
        "  if(!missing_dependency_or.has_value()) return error;      // unsortable DAG or a failed replay",
        "  if(!missing_dependency_or->has_value()) return event_dag;  // full replay needed no repair",
        "  event_dag.AddDependency(departure, agv_move);              // then replay again",
        "}                                                            // cap hit: ValidateEventSequence is the backstop",
    ], title="why a separate pass", size=11.5)
    with d.at(S0, S5):
        _hl_code(d, cp, 2)
    with d.only(S6):
        _hl_code(d, cp, 1, 6)
    frame(d, title="Repairing AGV paths after assignment",
          subtitle="AssignAgvs orders events by its own serial assignment loop, which can differ from the final "
                   "topological order. This pass replays the real order, where AGV occupancy is exact, and adds one "
                   "gating edge at a time. Trays and disabled nodes are not fixed here.",
          badge_key="yaml+hyp",
          legend=[("dasharrow", AGV, "AGV-1's intended path"), ("dasharrow", T.teal, "AGV-2's departure"),
                  ("ring", T.red, "blocking AGV"),
                  ("arrow", T.red, "gating edge added")])
    return d
