"""Motion planning figures (Motion planning tab): where the event trajectory planner sits between the two
DAGs, what a GarageTimeline holds (the GarageTimelineToSchedule test, drawn as a timeline), the planner's loop,
trapezoid timing of runs, and prioritized planning with safe intervals (animated). 98 (CBS) belongs to the
Theory tab."""
from __future__ import annotations

from components import connect, frame, label_pill, note
from registry import figure
from svgkit import BBox, Doc, text_width
from theme import T

DOC1 = "06-motion-planning.html"


def _stage(d: Doc, x, y, w, h, title, lines, color, *, dashed=False, title_mono=False):
    d.rect(x, y, w, h, rx=10, fill=T.card, stroke=color, sw=1.5, dash="6 4" if dashed else None)
    d.text(x + 14, y + 20, title, size=13, weight=600, family="mono" if title_mono else "sans", fill=color)
    for i, ln in enumerate(lines):
        mono = ln.startswith("`")
        d.text(x + 14, y + 44 + i * 18, ln.strip("`"), size=11 if mono else 11.5, family="mono" if mono else "sans",
               fill=T.fg2)
    return BBox(x, y, x + w, y + h)


# --------------------------------------------------------------------------------------
# 91 — which graph is which
# --------------------------------------------------------------------------------------

@figure("91_planning_pipeline", "Event DAG, event trajectory planner, action DAG: the order of the pipeline", DOC1)
def planning_pipeline():
    d = Doc("91_planning_pipeline", "Two DAGs around one motion planner",
            "The textbook pipeline (task assignment, MAPF, ADG, executor) above the scheduler's: the event DAG is "
            "a task graph built before any timing, PlanEventTrajectories plans timed motions from it, and only then "
            "is the action DAG (the ADG) built from the planned GarageTimeline.")
    W, H, GAP = 250, 150, 120
    xs = [i * (W + GAP) for i in range(4)]
    # textbook row
    d.text(0, -40, "Textbook pipeline (ADG papers and most MAPF execution work)", size=13, weight=600, fill=T.muted)
    book = [
        ("1  Tasks / goals", ["who goes where;", "for MAPF-PC also a", "precedence order between", "goals of different agents"]),
        ("2  MAPF", ["timed, collision-free paths", "for all agents at once", "(CBS, prioritized + SIPP, ...)"]),
        ("3  ADG", ["actions + Type 1 / Type 2", "edges, from the paths"]),
        ("4  Executor", ["dispatch an action when", "all its parents are done"]),
    ]
    bb = []
    for x, (t, ls) in zip(xs, book):
        bb.append(_stage(d, x, 0, W, H - 20, t, ls, T.faint))
    for a, b in zip(bb, bb[1:]):
        connect(d, [(a.x1, a.cy), (b.x0, b.cy)], kind="flow", color=T.faint, size=8)
    # ours
    Y = 230
    d.text(0, Y - 40, "The scheduler (Scheduler::Plan)", size=13, weight=600, fill=T.fg)
    ours = [
        ("1  Event DAG", ["`ctx->event_dag : EventDag`", "built by Expand*Job, tray and", "AGV assignment, RemoveRedundantEdges()",
                          "WHAT happens, in which order;", "no times, no paths"], T.violet),
        ("2  Motion planning", ["`PlanEventTrajectories`", "prioritized planning: events", "one at a time in a topological",
                      "order, each timed against the", "motions already planned"], T.amber),
        ("3  Action DAG = ADG", ["`BuildActionGraph`", "one ActionNode per motion with", "a state change; same-entity,",
                                 "occupancy and event edges", "`-> PlanResponse.schedule.nodes`"], T.green),
        ("4  Dispatch", ["runs Schedule.nodes by", "parents (central)"], T.sky),
    ]
    ob = []
    for x, (t, ls, c) in zip(xs, ours):
        ob.append(_stage(d, x, Y, W, H + 20, t, ls, c, dashed=(c == T.sky)))
    labels = ["EventDag", "GarageTimeline", "PlanResponse"]
    for (a, b), lab in zip(zip(ob, ob[1:]), labels):
        connect(d, [(a.x1, a.cy), (b.x0, b.cy)], kind="flow", color=T.fg2, size=8)
        label_pill(d, (a.x1 + b.x0) / 2, a.cy - 16, lab, color=T.fg2, size=10)
    # correspondences
    for a, b in zip(bb, ob):
        d.line(a.cx, a.y1 + 4, b.cx, b.y0 - 52, stroke=T.border_soft, sw=1.2, dash="3 4")
    # event edges copied into the ADG
    e, adg = ob[0], ob[2]
    yb = e.y1 + 46
    connect(d, [(e.cx, e.y1), (e.cx, yb), (adg.cx, yb), (adg.cx, adg.y1)], kind="flow", color=T.violet, size=8,
            dash="6 4")
    label_pill(d, (e.cx + adg.cx) / 2, yb, "event edges copied in (TransferEventDagDepsToActionDag)", color=T.violet,
               size=10.5)
    note(d, 0, yb + 34, 4 * W + 3 * GAP,
         "The event DAG is not an ADG. It is also a DAG of discrete changes with "
         "\"must happen before\" edges, and a few of its edges are spatial (OrderArrivalAfterPriorOccupant, path repair), "
         "but it is a task-level precedence graph made before any timing. The ADG in the standard sense is "
         "step 3, built from the planner's output, and it inherits the event edges.", color=T.muted)
    frame(d, title="Two DAGs around one motion planner",
          subtitle="Order of the pipeline is MAPF -> ADG -> executor, as in the literature. What is different is "
                   "step 1: the planner's input is a precedence graph between events of many entities, not one goal per robot.",
          badge_key="as-built",
          legend=[("box", T.violet, "task level: what, in which order"), ("box", T.amber, "motion planning: when, where"),
                  ("box", T.green, "execution graph (ADG)"), ("dashbox", T.sky, "outside the scheduler")],
          footnote="Stage 1 is Plan() and the modules task_planning/job_expansion/, task_planning/tray_assignment/ "
                   "and task_planning/agv_assignment/; stage 3 "
                   "is action_graph.cpp (BuildActionGraph); stage 2 is motion_planner "
                   "(event_trajectory_planner.cpp), called from the scheduler's PlanMotions (motion_planning.cpp). "
                   "Dispatch is in central. Checked against main at 067f83ae5.")
    return d


# --------------------------------------------------------------------------------------
# 92 — a GarageTimeline drawn as a timeline
# --------------------------------------------------------------------------------------

@figure("92_continuous_state", "What a GarageTimeline holds", DOC1)
def continuous_state():
    d = Doc("92_continuous_state", "A GarageTimeline is a timeline per entity",
            "The GarageTimelineToSchedule test drawn as swimlanes: AGV-1 drives 2132->2133->2134 in six seconds; "
            "AGV-2 waits at 2117, then drives 2117->2133->2148. Each bar is one Motion. The action DAG built from it "
            "orders AGV-2's entry into node 2133 after AGV-1 has left it.")
    X0, PX, LANE = 150, 52, 74
    T_MAX = 12
    # axis
    ay = 2 * LANE + 26
    d.line(X0, ay, X0 + T_MAX * PX, ay, stroke=T.border, sw=1.2)
    for t in range(0, T_MAX + 1, 3):
        x = X0 + t * PX
        d.line(x, -8, x, ay, stroke=T.grid, sw=1)
        d.text(x, ay + 16, f"{t} s", size=11, family="mono", fill=T.muted, anchor="middle")
    d.text(X0 + T_MAX * PX + 14, ay, "time", size=11, fill=T.muted)
    lanes = [
        ("AgvId(1)", T.green, [(0, 3, "2132 -> 2133", "edge", 0), (3, 6, "2133 -> 2134", "edge", 0)]),
        ("AgvId(2)", T.sky, [(0, 6, "wait @ 2117", "pose", 1), (6, 9, "2117 -> 2133", "edge", 1), (9, 12, "2133 -> 2148", "edge", 1)]),
    ]
    bars = {}
    for k, (name, col, ms) in enumerate(lanes):
        y = k * LANE
        d.text(0, y + 22, name, size=12.5, family="mono", weight=700, fill=col)
        d.text(0, y + 40, "Trajectory", size=10.5, family="mono", fill=T.muted)
        for (t0, t1, lab, kind, act) in ms:
            x0, x1 = X0 + t0 * PX + 2, X0 + t1 * PX - 2
            wait = kind == "pose"
            d.rect(x0, y + 6, x1 - x0, 44, rx=7, fill=T.bg if wait else T.tint(col, 0.18, T.bg), stroke=col, sw=1.3,
                   dash="4 3" if wait else None)
            d.text((x0 + x1) / 2, y + 22, lab, size=11.5, family="mono", weight=600, fill=T.fg if not wait else T.muted,
                   anchor="middle")
            d.text((x0 + x1) / 2, y + 39, f"event {act}", size=10, family="mono", fill=T.muted, anchor="middle")
            bars[(k, lab)] = BBox(x0, y + 6, x1, y + 50)
    # occupancy dependency: AGV-1 leaves 2133 (ends at 6) before AGV-2 enters 2133 (starts at 6)
    a, b = bars[(0, "2133 -> 2134")], bars[(1, "2117 -> 2133")]
    connect(d, [(a.x1 - 30, a.y1), (a.x1 - 30, (a.y1 + b.y0) / 2), (b.x0 + 30, (a.y1 + b.y0) / 2), (b.x0 + 30, b.y0)],
            kind="flow", color=T.amber, size=8)
    label_pill(d, X0 + 12.4 * PX + 120, LANE - 2, "occupancy edge in the action DAG:", color=T.amber, size=10.5,
               family="sans")
    label_pill(d, X0 + 12.4 * PX + 120, LANE + 16, "AGV-2 enters 2133 after AGV-1 left it", color=T.amber, size=10.5,
               family="sans")
    # legend-ish explanation of one Motion
    my = ay + 46
    rows = ["Motion::Traverse({entity, collision_id, event_id}, Interval(begin, length), source, target)",
            "  entity        AgvId(2)",
            "  interval      [6 s, 9 s]            GetInterval()",
            "  collision_id  AGV (bare footprint)  a tray footprint when loaded",
            "  event_id      1                     vertex of the AgvMove in ctx->event_dag",
            "  source/target 2117@90 -> 2133@90    equal for Motion::Wait (a stay)",
            "  state change  AgvPoseChanged        none for a wait: no action node"]
    d.rect(0, my, 760, 22 + 18 * len(rows), rx=10, fill="#0B1222", stroke=T.border_soft, sw=1)
    for i, r in enumerate(rows):
        d.text(14, my + 20 + i * 18, r, size=11, family="mono", fill=T.fg if i == 0 else T.fg2)
    frame(d, title="A GarageTimeline is a timeline per entity",
          subtitle="DiscreteGarageState is one snapshot. GarageTimeline is every entity's Trajectory over continuous "
                   "time: Motions in time order, each a stay at a pose or a move along an edge.",
          badge_key="as-built",
          legend=[("box", T.green, "AGV-1's motions"), ("box", T.sky, "AGV-2's motions"),
                  ("dashbox", T.sky, "wait (no state change: dropped from the action DAG)")],
          footnote="Values from TEST(SchedulerState, GarageTimelineToSchedule) in test/src/stages/scheduler_state_tests.cpp "
                   "(275_sunrise_b/two_agvs_no_trays, headings 90). Checked against main at 067f83ae5.")
    return d


# --------------------------------------------------------------------------------------
# 93 — PlanEventTrajectories step by step, and what a safe-interval table holds
# --------------------------------------------------------------------------------------

@figure("93_chugg_sequential", "PlanEventTrajectories step by step", DOC1)
def chugg_sequential():
    d = Doc("93_chugg_sequential", "PlanEventTrajectories: prioritized planning over the event DAG",
            "Setup once, then one pass over the events in topological order. AGV and tray moves are searched on the "
            "AGV's safe-interval table with every other entity resting at its last pose for that event; bay and "
            "EV-charger commands get fixed durations. A final pairwise collision check returns the GarageTimeline or "
            "an error.")
    W = 520
    # setup
    setup = ["OrderAndValidateEvents: topological order (= priority); replay checks",
             "start state = initial timeline's end state; enabled AGVs are movable",
             "BuildTraversabilityMasks: entities that never move block the graph",
             "one AgvPlanner per movable AGV; AddEventGoals: one goal per move",
             "ReserveInitialMotions: motions still running at planning start"]
    h0 = 34 + 19 * len(setup)
    d.rect(0, 0, W, h0, rx=10, fill=T.card, stroke=T.violet, sw=1.5)
    d.text(14, 18, "Setup  (EventTrajectoryPlanner constructor, start of Plan)", size=12.5, weight=600, fill=T.violet)
    for i, ln in enumerate(setup):
        d.text(14, 42 + i * 19, ln, size=11, fill=T.fg2)
    # loop
    y1 = h0 + 40
    connect(d, [(W / 2, h0), (W / 2, y1)], kind="flow", color=T.fg2, size=8)
    steps = [
        (T.amber, "for each event in the order (PlanEvents)", ["start when the entity's last motion ends"]),
        (T.amber, "WaitForDependencies", ["GetDependencyCompletionTime: latest end of a",
                                          "dependency's motions; a Motion::Wait fills the gap"]),
    ]
    y = y1
    lh = 19
    boxes = []
    for col, title, lines in steps:
        h = 30 + lh * len(lines)
        d.rect(0, y, W, h, rx=8, fill=T.card, stroke=col, sw=1.3)
        d.text(14, y + 17, title, size=12, weight=600, fill=col)
        for i, ln in enumerate(lines):
            d.text(14, y + 38 + i * lh, ln, size=11, fill=T.fg2)
        boxes.append(BBox(0, y, W, y + h))
        y += h + 26
    connect(d, [(W / 2, boxes[0].y1), (W / 2, boxes[1].y0)], kind="flow", color=T.fg2, size=8)
    # branch
    bw = (W - 20) / 2
    by = y + 10
    agv = ["1  BuildEventReservations: others'", "    motions and rests to the end of time",
           "2  AgvPlanner::PlanTrajectory: copy the", "    table, avoid them, FindSafeIntervalPath",
           "3  CommitAgvSegment: append the motions",
           "4  AvoidMotion: reserve them in every", "    other AGV's table for good"]
    bay = ["bay: close 4 s / open + wait 14 s /", "    PROCESS_RETRIEVE 60 s; a closing", "    door first waits for the area;",
           "    a BLift bay leaving idle waits", "    for its VRC to be clear",
           "EV charger: vecs_transition seconds", "VRC transition: an error"]
    hb = 34 + lh * max(len(agv), len(bay))
    d.rect(0, by, bw, hb, rx=8, fill=T.card, stroke=T.sky, sw=1.3)
    d.text(14, by + 17, "AgvMove / TrayMove", size=12, weight=600, family="mono", fill=T.sky)
    for i, ln in enumerate(agv):
        d.text(14, by + 40 + i * lh, ln, size=11, fill=T.fg2)
    d.rect(bw + 20, by, bw, hb, rx=8, fill=T.card, stroke=T.pink, sw=1.3)
    d.text(bw + 34, by + 17, "BayTransition / VecsTransition", size=12, weight=600, family="mono", fill=T.pink)
    for i, ln in enumerate(bay):
        d.text(bw + 34, by + 40 + i * lh, ln, size=11, fill=T.fg2)
    mid = boxes[1].y1 + (by - boxes[1].y1) / 2
    connect(d, [(W / 2, boxes[1].y1), (W / 2, mid), (bw / 2, mid), (bw / 2, by)], kind="flow", color=T.sky, size=8)
    connect(d, [(W / 2, mid), (bw + 20 + bw / 2, mid), (bw + 20 + bw / 2, by)], kind="flow", color=T.pink, size=8)
    # loop-back
    lx = -36
    yl = by + hb + 18
    connect(d, [(bw / 2, by + hb), (bw / 2, yl), (lx, yl), (lx, boxes[0].cy), (0, boxes[0].cy)], kind="flow",
            color=T.amber, size=8, dash="5 4")
    connect(d, [(bw + 20 + bw / 2, by + hb), (bw + 20 + bw / 2, yl), (bw / 2, yl)], kind="line", color=T.amber,
            dash="5 4")
    label_pill(d, lx, (yl + boxes[0].cy) / 2, "next event", color=T.amber, size=10, family="sans")
    # end
    ye = yl + 40
    d.rect(0, ye, W, 64, rx=8, fill=T.card, stroke=T.green, sw=1.4)
    d.text(14, ye + 18, "after the last event", size=12, weight=600, fill=T.green)
    d.text(14, ye + 40, "FindCollisions over every pair of planned motions: any hit -> error;", size=11, fill=T.fg2)
    d.text(14, ye + 57, "else initial GarageTimeline + planned motions (ExtendTimeline)", size=11, fill=T.fg2)
    gx = bw + 20 + bw / 2
    connect(d, [(gx, yl), (gx, ye)], kind="flow", color=T.green, size=8)
    label_pill(d, gx + 10, (yl + ye) / 2, "order exhausted", color=T.green, size=10, family="sans", anchor="start")

    # right: safe-interval table rows
    X0, PX = W + 150, 30
    ty = 0
    d.text(X0 - 60, ty + 10, "AGV-2's SafeIntervalTable while planning its 2117 -> 2133 -> 2148 move", size=12.5, weight=600,
           fill=T.fg)
    d.text(X0 - 60, ty + 30, "(the GarageTimeline example; key = footprint AGV + vertex of the pose at heading 90)", size=11, fill=T.muted)
    rows = [("2133", [(0, 6, "AGV-1 passes: reserved for good", "res")], "safe from 6 s on"),
            ("2134", [(3, 6, "", "res"), (6, 13, "AGV-1 rests: this event only", "tmp")], "safe until 3 s"),
            ("2148", [], "always safe (no entry)")]
    ry = ty + 66
    for name, blocks, verdict in rows:
        d.text(X0 - 80, ry + 14, name, size=11.5, family="mono", fill=T.fg2)
        d.rect(X0, ry, 13 * PX, 28, rx=4, fill=T.tint(T.green, 0.16, T.bg), stroke=T.green, sw=1)
        for (t0, t1, lab, kind) in blocks:
            col = T.red if kind == "res" else T.amber
            d.rect(X0 + t0 * PX, ry, (t1 - t0) * PX, 28, rx=4, fill=T.tint(col, 0.3, T.bg), stroke=col, sw=1.2,
                   dash="4 3" if kind == "tmp" else None)
            if lab:
                d.text(X0 + 13 * PX + 12, ry + 14, lab, size=10.5, fill=col)
        d.text(X0 + 13 * PX + 12, ry + 14 + (16 if blocks else 0), verdict, size=10.5, fill=T.green)
        ry += 58
    for t in (0, 3, 6, 9, 12):
        d.text(X0 + t * PX, ry - 10, f"{t} s", size=10, family="mono", fill=T.muted, anchor="middle")
    note(d, X0 - 60, ry + 14, 560,
         "AGV-2 may enter 2133 only after 6 s. Its goal is 2148, and reaching 2148 counts only because 2148 stays safe "
         "for ever afterwards. That rule plus the rests added for each event is why an AGV that has not yet been "
         "planned to leave a node blocks it for every event planned before its departure "
         "(OrderArrivalAfterPriorOccupant).",
         color=T.muted)
    frame(d, title="PlanEventTrajectories: prioritized planning over the event DAG",
          subtitle="One pass in topological order, never revisited. Only AGV and tray moves are searched; bays and EV "
                   "chargers get a fixed duration. Safety comes from safe-interval tables, then a final pairwise check.",
          badge_key="as-built",
          legend=[("box", T.violet, "once per call"), ("box", T.amber, "per event"), ("box", T.sky, "safe-interval search"),
                  ("box", T.pink, "fixed-duration events"), ("box", T.red, "reservation (permanent)"),
                  ("dashbox", T.amber, "sequential assumption (this event only)")],
          footnote="From event_trajectory_planner.cpp (OrderAndValidateEvents, AddEventGoals, ReserveInitialMotions, "
                   "PlanEvents, WaitForDependencies, PlanAgvSegment, BuildEventReservations, CommitAgvSegment, "
                   "PlanBayTransition) at main 067f83ae5. The table on the right is illustrative.")
    return d


# --------------------------------------------------------------------------------------
# 94 — trapezoid profiles, and three ways to time one straight run
# --------------------------------------------------------------------------------------

def _trap(d, v, a):
    import math
    return 2 * math.sqrt(d / a) if d < v * v / a else v / a + d / v


def _profile(t0, d, v, a):
    """Velocity profile points (t, v) of one rest-to-rest move."""
    import math
    if d < v * v / a:
        tp = math.sqrt(d / a)
        return [(t0, 0), (t0 + tp, a * tp), (t0 + 2 * tp, 0)]
    t1 = v / a
    T_ = _trap(d, v, a)
    return [(t0, 0), (t0 + t1, v), (t0 + T_ - t1, v), (t0 + T_, 0)]


def _segment_end_times(segs, a, v0=0.0):
    """cost::SegmentEndTimes: end time of each (length, vmax) segment of a run that ends at rest."""
    import math
    n = len(segs)
    b = [0.0] * (n + 1)
    b[0] = min(v0, segs[0][1])
    for i in range(1, n):
        b[i] = min(segs[i - 1][1], segs[i][1])
    for i in range(1, n):
        b[i] = min(b[i], math.sqrt(b[i - 1] ** 2 + 2 * a * segs[i - 1][0]))
    for i in range(n - 1, -1, -1):
        b[i] = min(b[i], math.sqrt(b[i + 1] ** 2 + 2 * a * segs[i][0]))
    out, el = [], 0.0
    for i, (length, vm) in enumerate(segs):
        vi, vo = b[i], b[i + 1]
        vp = min(vm, math.sqrt(a * length + 0.5 * (vi * vi + vo * vo)))
        cruise = max(0.0, length - (vp * vp - vi * vi) / (2 * a) - (vp * vp - vo * vo) / (2 * a))
        el += (vp - vi) / a + (vp - vo) / a + cruise / vp
        out.append(el)
    return out


@figure("94_trapezoid_runs", "Trapezoid profiles and three ways to time a run", DOC1)
def trapezoid_runs():
    import math
    d = Doc("94_trapezoid_runs", "How cost_functions times a move",
            "Left: trapezoidal and triangular velocity profiles. Right: three 2.29 m driving edges in a line with "
            "the launcher's parameters, timed by stopping at every node (20.3 s), as one run (11.9 s), edge by edge "
            "by the safe-interval search (11.9 s), and as one run whose last edge enters a bay (14.7 s).")
    # ---- left panel: the two shapes (schematic)
    LX, LY, LW, LH = 0, 0, 380, 150

    def axes(x0, y0, w, h, xl, yl):
        d.line(x0, y0 + h, x0 + w, y0 + h, stroke=T.border, sw=1.2)
        d.line(x0, y0, x0, y0 + h, stroke=T.border, sw=1.2)
        d.text(x0 + w, y0 + h + 16, xl, size=10.5, fill=T.muted, anchor="end")
        d.text(x0 - 6, y0 - 8, yl, size=10.5, fill=T.muted)

    axes(LX, LY, LW, LH, "time", "speed")
    pts = [(LX, LY + LH), (LX + 90, LY + 30), (LX + 290, LY + 30), (LX + 380, LY + LH)]
    d.polyline(pts, stroke=T.green, sw=2.2, radius=0)
    d.line(LX, LY + 30, LX + 380, LY + 30, stroke=T.border_soft, sw=1, dash="3 4")
    d.text(LX + 190, LY + 18, "cruise at v", size=11, fill=T.green, anchor="middle")
    d.text(LX + 62, LY + 104, "slope a", size=10.5, fill=T.muted)
    d.text(LX + 190, LY + LH + 36, "d >= v*v/a :  T = v/a + d/v", size=11.5, family="mono", fill=T.fg, anchor="middle")
    ty = LY + LH + 90
    axes(LX, ty, LW, LH, "time", "speed")
    tri = [(LX, ty + LH), (LX + 140, ty + 70), (LX + 280, ty + LH)]
    d.polyline(tri, stroke=T.amber, sw=2.2, radius=0)
    d.line(LX, ty + 30, LX + 380, ty + 30, stroke=T.border_soft, sw=1, dash="3 4")
    d.text(LX + 300, ty + 22, "v never reached", size=11, fill=T.amber)
    d.text(LX + 190, ty + LH + 36, "d < v*v/a :  T = 2*sqrt(d/a)", size=11.5, family="mono", fill=T.fg, anchor="middle")
    d.text(LX, ty + LH + 70, "v²/a with params.yaml: drive 5.0 m, strafe 0.8 m,", size=11, fill=T.fg2)
    d.text(LX, ty + LH + 88, "turn 0.83 rad (47°), VRC 0.32 m", size=11, fill=T.fg2)

    # ---- right panel: three edges of 2.29 m
    v, a, L = 1.0, 0.2, 2.286
    RX, RY, RW, RH = 500, 0, 720, 210
    TMAX, VMAX = 21.0, 1.1
    sx = lambda t: RX + t / TMAX * RW
    sy = lambda u: RY + RH - u / VMAX * RH
    axes(RX, RY, RW, RH, "time [s]", "speed [m/s]")
    for t in range(0, 19, 3):
        d.text(sx(t), RY + RH + 14, str(t), size=10, family="mono", fill=T.muted, anchor="middle")
    for u in (0.5, 1.0):
        d.text(RX - 8, sy(u), f"{u:.1f}", size=10, family="mono", fill=T.muted, anchor="end")
        d.line(RX, sy(u), RX + RW, sy(u), stroke=T.grid, sw=1)
    # stop at every node
    stop = []
    t0 = 0
    for _ in range(3):
        stop += _profile(t0, L, v, a)
        t0 += _trap(L, v, a)
    d.polyline([(sx(t), sy(u)) for t, u in stop], stroke=T.red, sw=1.8, radius=0, dash="6 4")
    # one run
    run = _profile(0, 3 * L, v, a)
    d.polyline([(sx(t), sy(u)) for t, u in run], stroke=T.green, sw=2.4, radius=0)
    # node crossings on the run (cost::SegmentEndTimes, as RunEdgeEndTimes calls it)
    run_ends = _segment_end_times([(L, v)] * 3, a)
    for k in (0, 1):
        t = run_ends[k]
        d.line(sx(t), sy(0), sx(t), sy(1.0) - 6, stroke=T.green, sw=1, dash="2 3")
        d.text(sx(t), sy(1.0) - 14, f"node {k + 1}: {t:.1f} s", size=10, fill=T.green, anchor="middle")
    # the search's charge, edge by edge: edge 1 from rest, then the time the run grows by from the entry speed
    search, entry = [_trap(L, v, a)], 0.0
    for _ in range(2):
        search.append(_segment_end_times([(L, v), (L, v)], a, entry)[1] - _segment_end_times([(L, v)], a, entry)[0])
        entry = min(v, math.sqrt(entry * entry + 2 * a * L))
    restricted = _segment_end_times([(L, v), (L, v), (L, 0.4 * v)], a)[-1]
    # bars: time charged by each rule
    by = RY + RH + 50
    bars = [("stop at every node: one trapezoid per edge (ComputeEdgeDurations, the heuristic)", [3 * _trap(L, v, a)], T.red),
            ("one run (ComputePathDuration: RunEdgeEndTimes)", [run_ends[-1]], T.green),
            ("safe-interval search: edge 1 from rest, then run growth", search, T.sky),
            ("one run, last edge into a bay (restricted: 0.4 m/s)", [restricted], T.violet)]
    for i, (lab, parts, col) in enumerate(bars):
        y = by + i * 34
        t0 = 0.0
        for part in parts:
            d.rect(sx(t0), y, sx(t0 + part) - sx(t0), 20, rx=4, fill=T.tint(col, 0.35, T.bg), stroke=col, sw=1.2)
            t0 += part
        txt = " + ".join(f"{p:.1f}" for p in parts) + (f" = {t0:.1f} s" if len(parts) > 1 else " s")
        d.text(sx(t0) + 8, y + 10, txt, size=11, family="mono", fill=col)
        d.text(sx(t0) + 8 + text_width(txt, 11, "mono") + 14, y + 10, lab, size=11, fill=T.fg2)
    frame(d, title="How cost_functions times a move",
          subtitle="Every edge, run and turn is a rest-to-rest trapezoid. Short moves never reach full speed, so the "
                   "way edges are grouped into runs changes the estimate a lot.",
          badge_key="as-built",
          legend=[("box", T.green, "one run (what the AGV does)"), ("box", T.red, "stop at every node"),
                  ("box", T.sky, "the search's charge per edge"), ("box", T.violet, "per-edge speed limit")],
          footnote="Formulas from cost_functions.cpp (Trapezoid, SegmentEndTimes) and motion_cost_model.cpp "
                   "(RunEdgeEndTimes, VelocityLimitsFor); parameters from launcher/params/params.yaml (locomote 1.0 m/s, "
                   "0.2 m/s², restricted x0.4); 2.29 m is the most common edge length in the Pecos layout. main 067f83ae5.")
    return d


# --------------------------------------------------------------------------------------
# 97 — prioritized planning with safe intervals, animated
# --------------------------------------------------------------------------------------

DOC3 = "06-motion-planning.html"


@figure("97_prioritized_planning", "Prioritized planning with safe intervals, step by step", DOC3)
def prioritized_planning():
    from svgkit import text_width   # noqa: F401
    d = Doc("97_prioritized_planning", "Prioritized planning with safe intervals",
            "Two AGVs cross at vertex 3. The event trajectory planner plans the first event in the order, reserves its "
            "motions in the other AGV's safe-interval table, then searches the second event, which waits until "
            "vertex 3 is safe.")
    A1, A2, RES = T.sky, T.amber, T.red
    E = 2.0                       # seconds per edge, for the example
    # ---- map ----
    P = {1: (0, 1), 2: (1, 1), 3: (2, 1), 4: (3, 1), 6: (2, 0), 5: (2, 2)}
    G = 78
    mx, my = 30, 70
    xy = {v: (mx + c * G, my + r * G) for v, (c, r) in P.items()}
    d.text(0, 0, "Map and events", size=13.5, weight=600, fill=T.fg)
    for u, v in [(1, 2), (2, 3), (3, 4), (6, 3), (3, 5)]:
        d.line(*xy[u], *xy[v], stroke=T.border, sw=2)
    for v, (x, y) in xy.items():
        d.circle(x, y, 15, fill=T.bg_deep, stroke=T.border, sw=1.5)
        d.text(x, y + 0.5, str(v), size=12, family="mono", weight=600, fill=T.fg, anchor="middle")
    # starts and goals
    for (v, col, lab) in [(1, A1, "AGV-1"), (6, A2, "AGV-2")]:
        x, y = xy[v]
        d.circle(x, y, 19, fill="none", stroke=col, sw=2.5)
        d.text(x, y - 30, lab, size=11, family="mono", weight=600, fill=col, anchor="middle")
    for (v, col) in [(4, A1), (5, A2)]:
        x, y = xy[v]
        d.circle(x, y, 19, fill="none", stroke=col, sw=1.5, dash="3 3")
    ev_y = my + 2 * G + 46
    d.text(0, ev_y, "e1  AGV-1: 1 -> 4   (job 0)", size=12, family="mono", fill=A1)
    d.text(0, ev_y + 20, "e2  AGV-2: 6 -> 5   (job 1)", size=12, family="mono", fill=A2)
    d.text(0, ev_y + 44, "no edge between them; priority order: e1, e2", size=11.5, fill=T.muted)
    # paths on the map
    def path(vs, col, k):
        with d.at(k):
            for u, v in zip(vs, vs[1:]):
                (x1, y1), (x2, y2) = xy[u], xy[v]
                dx, dy = x2 - x1, y2 - y1
                L = (dx * dx + dy * dy) ** 0.5
                ox, oy = -dy / L * 6, dx / L * 6
                connect(d, [(x1 + dx * 0.25 + ox, y1 + dy * 0.25 + oy), (x2 - dx * 0.25 + ox, y2 - dy * 0.25 + oy)],
                        kind="flow", color=col, sw=2.4, size=8)
    path([1, 2, 3, 4], A1, 1)
    path([6, 3, 5], A2, 3)
    # ---- space-time chart ----
    cx0, cy0 = 380, 40
    rows = [1, 2, 3, 4, 6, 5]
    RH = 34
    TS = 34                      # px per second
    TMAX = 12
    d.text(cx0, 0, "Space-time: which vertex is used when (each edge takes 2 s)", size=13.5, weight=600, fill=T.fg)
    for i, v in enumerate(rows):
        y = cy0 + 20 + i * RH
        d.text(cx0, y + RH / 2, f"vertex {v}", size=11.5, family="mono", fill=T.fg2)
        d.rect(cx0 + 80, y + 4, TMAX * TS, RH - 8, rx=4, fill=T.tint(T.card, 0.6, T.bg))
    for s in range(0, TMAX + 1, 2):
        x = cx0 + 80 + s * TS
        d.line(x, cy0 + 16, x, cy0 + 20 + len(rows) * RH, stroke=T.grid, sw=1, layer="under")
        d.text(x, cy0 + 34 + len(rows) * RH, f"{s} s", size=11, family="mono", fill=T.muted, anchor="middle")
    ry = {v: cy0 + 20 + i * RH for i, v in enumerate(rows)}

    def bar(v, t0, t1, col, *, alpha=0.75, label=None, dash=None, layer="main", h_in=10, open_end=False):
        y = ry[v]
        x0 = cx0 + 80 + t0 * TS
        x1 = cx0 + 80 + min(t1, TMAX) * TS
        d.rect(x0, y + h_in, x1 - x0, RH - 2 * h_in, rx=4, fill=T.tint(col, alpha, T.bg), stroke=col, sw=1.2,
               dash=dash, layer=layer)
        if open_end:
            d.text(x1 - 6, y + RH / 2, "...", size=11, family="mono", fill=T.bg, anchor="end", layer="labels")
        if label:
            d.text((x0 + x1) / 2, y + RH / 2, label, size=10.5, family="mono", weight=600, fill=T.bg, anchor="middle")

    # AGV-1's plan (vertex occupancy: from the start of the edge into it to the end of the edge out of it)
    a1 = [(1, 0, 2), (2, 0, 4), (3, 2, 6), (4, 4, TMAX)]
    with d.at(1):
        for v, t0, t1 in a1:
            bar(v, t0, t1, A1, label="AGV-1" if v == 1 else None, open_end=(v == 4))
    # reservations in AGV-2's safe-interval table
    with d.at(2):
        for v, t0, t1 in a1:
            y = ry[v]
            d.rect(cx0 + 80 + t0 * TS - 2, y + 3, (min(t1, TMAX) - t0) * TS + 4, RH - 6, rx=5, fill="none",
                   stroke=RES, sw=1.8, dash="4 3", layer="over")
        d.text(cx0 + 80, cy0 + 56 + len(rows) * RH, "red outline = unsafe for AGV-2 (AGV-1's motions; vertex 4 "
               "stays unsafe for e2: AGV-1 rests there)", size=11, fill=RES)
    # AGV-2: the naive path that would collide, then the search's answer
    with d.only(3):
        bar(6, 0, 0.4, A2, alpha=0.4)
        bar(3, 0, 4, A2, alpha=0.15, dash="4 3", h_in=13, layer="over")
        xx, yy = cx0 + 80 + 2 * TS, ry[3] + RH / 2
        d.line(xx - 7, yy - 7, xx + 7, yy + 7, stroke=RES, sw=3, layer="top")
        d.line(xx - 7, yy + 7, xx + 7, yy - 7, stroke=RES, sw=3, layer="top")
        d.text(cx0 + 80 + TMAX * TS + 10, yy, "straight on: conflict", size=11, fill=RES)
    with d.at(4):
        bar(6, 0, 8, A2, alpha=0.35, label="AGV-2 waits at 6")
        bar(3, 6, 10, A2, label="6->3->5")
        bar(5, 8, TMAX, A2, open_end=True)
    with d.at(5):
        d.text(cx0 + 80, cy0 + 76 + len(rows) * RH, "Result: e1 kept its path; e2 absorbed the whole conflict. With e2 "
               "first in the order, AGV-1 would have waited instead.", size=11, fill=T.fg)
    d.step("Two events with no edge between them. The event DAG's topological order, with job priority, puts e1 "
           "(job 0) first. Both AGVs start at t = 0.")
    d.step("Plan e1: AGV-1's safe-interval table holds nothing on its way (AGV-2 rests at 6), so "
           "FindSafeIntervalPath returns the shortest path 1 -> 2 -> 3 -> 4. The bars show when AGV-1 occupies each vertex.")
    d.step("CommitAgvSegment reserves e1's motions in every other AGV's table: for AGV-2, vertex 3 is now unsafe "
           "from 2 s to 6 s for good. For e2 only, AGV-1's rest at vertex 4 is added, so vertex 4 is unsafe from 4 s on.")
    d.step("Search e2. Driving straight on from 6 would occupy vertex 3 while AGV-1 passes, inside its unsafe "
           "interval, so that branch has no way on.")
    d.step("The search's answer: wait at 6 until vertex 3's next safe interval opens at 6 s, then 6 -> 3 -> 5. The wait "
           "is a Motion::Wait in AGV-2's trajectory, tagged with e2.")
    d.step("Both trajectories are fixed. e1 is never revisited, so the event order decides who waits: that is "
           "prioritized planning, and why the scheduler's edges and job order steer the planner.")
    frame(d, title="Prioritized planning with safe intervals",
          subtitle="PlanEventTrajectories plans events one at a time in the event DAG's order. Each finished event is "
                   "reserved in the other AGVs' safe-interval tables; the search then runs over (vertex, safe interval) "
                   "states, so a later AGV waits rather than collide.",
          badge_key="illustrative",
          legend=[("fill", A1, "AGV-1 (planned first)"), ("fill", A2, "AGV-2 (planned second)"),
                  ("dashbox", RES, "unsafe interval for AGV-2")],
          footnote="Simplified: every edge takes 2 s and a vertex counts as used from the start of the move into it "
                   "to the end of the move out of it. In the code the table is keyed by footprint and by vertex "
                   "or edge (the PlanEventTrajectories figure shows the real structure) and moves use the trapezoid "
                   "timing of the cost model.")
    return d


# --------------------------------------------------------------------------------------
# 98 — conflict-based search on the same example, animated
# --------------------------------------------------------------------------------------

@figure("98_cbs_example", "Conflict-based search on the same example", DOC3)
def cbs_example():
    d = Doc("98_cbs_example", "Conflict-based search on the same example",
            "CBS plans each AGV alone, finds the conflict at vertex 3, branches on which AGV must avoid it, and "
            "expands the cheaper branch. Here it finds a plan with a lower total time than prioritized planning.")
    A1, A2, RES = T.sky, T.amber, T.red
    # ---- constraint tree ----
    d.text(0, 0, "Constraint tree (CBS high level)", size=13.5, weight=600, fill=T.fg)
    def ct_node(x, y, title, lines, col, k_from, *, chosen_from=None):
        with d.at(k_from):
            d.rect(x, y, 250, 30 + 18 * len(lines), rx=9, fill=T.card, stroke=col, sw=1.6)
            d.text(x + 12, y + 17, title, size=12, family="mono", weight=700, fill=col)
            for i, ln in enumerate(lines):
                d.text(x + 12, y + 38 + 18 * i, ln, size=11, family="mono", fill=T.fg2)
        if chosen_from is not None:
            with d.at(chosen_from):
                d.rect(x - 4, y - 4, 258, 38 + 18 * len(lines), rx=11, fill="none", stroke=T.green, sw=2.4)
        return BBox(x, y, x + 250, y + 30 + 18 * len(lines))
    root = ct_node(130, 30, "root: no constraints", ["each AGV planned alone", "cost 6 + 4 = 10",
                                                     "conflict: vertex 3, 2-4 s"], T.fg2, 0)
    left = ct_node(0, 190, "AGV-2 avoids 3 in 2-6 s", ["AGV-2 waits at 6", "cost 6 + 10 = 16", "no conflict"], A2, 1)
    right = ct_node(270, 190, "AGV-1 avoids 3 in 0-4 s", ["AGV-1 waits at 2", "cost 8 + 4 = 12", "no conflict"], A1, 2,
                    chosen_from=3)
    with d.at(1):
        connect(d, [(root.cx - 40, root.y1), (root.cx - 40, 160), (left.cx, 160), (left.cx, left.y0)], kind="flow",
                color=T.fg2, size=7)
    with d.at(2):
        connect(d, [(root.cx + 40, root.y1), (root.cx + 40, 160), (right.cx, 160), (right.cx, right.y0)], kind="flow",
                color=T.fg2, size=7)
    with d.at(3):
        d.text(270, 310, "lowest cost, conflict-free: the solution", size=11.5, weight=600, fill=T.green)
    with d.at(4):
        d.text(0, 340, "Prioritized planning (same example, earlier figure) fixed", size=11.5, fill=T.fg)
        d.text(0, 358, "e1 first and got 16. CBS lets either AGV wait: 12.", size=11.5, fill=T.fg)
    # ---- space-time chart of the node being looked at ----
    cx0, cy0 = 600, 40
    rows = [1, 2, 3, 4, 6, 5]
    RH, TS, TMAX = 32, 30, 12
    d.text(cx0, 0, "Space-time of the node being expanded", size=13.5, weight=600, fill=T.fg)
    for i, v in enumerate(rows):
        y = cy0 + 20 + i * RH
        d.text(cx0, y + RH / 2, f"vertex {v}", size=11.5, family="mono", fill=T.fg2)
        d.rect(cx0 + 80, y + 4, TMAX * TS, RH - 8, rx=4, fill=T.tint(T.card, 0.6, T.bg))
    for s in range(0, TMAX + 1, 2):
        x = cx0 + 80 + s * TS
        d.line(x, cy0 + 16, x, cy0 + 20 + len(rows) * RH, stroke=T.grid, sw=1, layer="under")
        d.text(x, cy0 + 34 + len(rows) * RH, f"{s} s", size=11, family="mono", fill=T.muted, anchor="middle")
    ry = {v: cy0 + 20 + i * RH for i, v in enumerate(rows)}

    def bar(v, t0, t1, col, alpha=0.75, label=None):
        y = ry[v]
        x0, x1 = cx0 + 80 + t0 * TS, cx0 + 80 + min(t1, TMAX) * TS
        d.rect(x0, y + 9, x1 - x0, RH - 18, rx=4, fill=T.tint(col, alpha, T.bg), stroke=col, sw=1.2)
        if label:
            d.text((x0 + x1) / 2, y + RH / 2, label, size=10, family="mono", weight=600, fill=T.bg, anchor="middle")
    plans = {
        0: ([(1, 0, 2), (2, 0, 4), (3, 2, 6), (4, 4, TMAX)], [(6, 0, 2), (3, 0, 4), (5, 2, TMAX)]),
        1: ([(1, 0, 2), (2, 0, 4), (3, 2, 6), (4, 4, TMAX)], [(6, 0, 8), (3, 6, 10), (5, 8, TMAX)]),
        2: ([(1, 0, 2), (2, 0, 6), (3, 4, 8), (4, 6, TMAX)], [(6, 0, 2), (3, 0, 4), (5, 2, TMAX)]),
    }
    for k, node in ((0, 0), (1, 1), (2, 2), (3, 2), (4, 2)):
        p1, p2 = plans[node]
        with d.only(k):
            for v, t0, t1 in p1:
                bar(v, t0, t1, A1, label="AGV-1" if v == 1 else None)
            for v, t0, t1 in p2:
                bar(v, t0, t1, A2, alpha=0.6, label="AGV-2" if v == 6 else None)
    with d.only(0):
        y = ry[3]
        d.rect(cx0 + 80 + 2 * TS, y + 2, 2 * TS, RH - 4, rx=5, fill="none", stroke=RES, sw=2.4)
        d.text(cx0 + 80 + TMAX * TS + 10, y + RH / 2, "conflict", size=11, weight=600, fill=RES)
    d.step("Root of the constraint tree: plan each AGV alone, ignoring the other. Total cost (sum of arrival "
           "times) 6 + 4 = 10, but both use vertex 3 between 2 s and 4 s: a conflict.")
    d.step("Branch 1: forbid AGV-2 from vertex 3 while AGV-1 is there. Only AGV-2 is replanned (SIPP): it waits at "
           "6 and arrives at 10 s. Cost 16.")
    d.step("Branch 2: forbid AGV-1 from vertex 3 while AGV-2 is there. AGV-1 waits at 2 and arrives at 8 s; AGV-2 "
           "goes straight. Cost 12.")
    d.step("CBS always expands the cheapest open node. Branch 2 has the lower cost and no conflict, so it is the "
           "solution; with sum-of-costs as the objective it is optimal.")
    d.step("Same input, different answer: prioritized planning committed to e1 first and paid 16. CBS needs the "
           "same pieces, a graph, start and goal per agent, a conflict test and a single-agent planner, but searches "
           "over who yields.")
    frame(d, title="Conflict-based search on the same example",
          subtitle="CBS (Sharon et al. 2015) keeps a tree of constraint sets. Each node replans only the constrained "
                   "agent with a single-agent search, checks for the first conflict and, if there is one, branches "
                   "into two children, one per agent that could give way.",
          badge_key="illustrative",
          legend=[("fill", A1, "AGV-1"), ("fill", A2, "AGV-2"), ("box", RES, "conflict"),
                  ("box", T.green, "chosen node")],
          footnote="Same map, timing and occupancy rule as the prioritized-planning figure. Theory only: the scheduler's "
                   "motion planner (PlanEventTrajectories) is prioritized planning and has no CBS.")
    return d
