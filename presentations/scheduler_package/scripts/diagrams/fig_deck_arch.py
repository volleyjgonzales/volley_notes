"""Architecture figures of the stakeholder deck (deck/figures/a*.svg), in the card style of the SW2-1350 design
document (docstyle.py): no title block, no legend frame; the slide carries the title.

Facts are those of the scheduler on volley main at 067f83ae5 (2026-12-16: PR #1153, tray assignment as a module
that returns its plan, merged; checked on 2026-12-16) unless a figure says otherwise. a03 compares the class with
main a468657f (2026-11-05); a07 compares tray assignment before PR #1153 (main b9654263d) with main.

Run:  python3 scripts/diagrams/fig_deck_arch.py   (writes deck/figures/a*.svg, then the light-theme map)
"""
from __future__ import annotations

from pathlib import Path

from components import legend_block, num_badge
from docstyle import arrow, box, box_height, group, heading, soft
from svgkit import BBox, Doc
from theme import T

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "deck" / "figures"

C_DONE = T.green        # already a free function / merged
C_FOCUS = T.sky         # in scope of the next tickets, or proposed; the stage still in the class
C_CTX = T.violet        # the per-call plan
C_BAD = T.red           # a problem: an undeclared write
C_OLD = T.faint         # the earlier state
C_LATER = T.amber       # enabled for later


# --------------------------------------------------------------------------------------------------------------
# a01: system context
# --------------------------------------------------------------------------------------------------------------
def a01_system_context() -> Doc:
    d = Doc("a01_system_context", "System context", "Dispatch requests a plan, the scheduler returns an action "
            "graph, Dispatch executes it on the garage.")
    y = 30
    users = box(d, 20, y + 10, 190, "Customers, operators", "kiosk, app, maintenance", accent=T.border)
    disp = box(d, 330, y, 250, "Dispatch", "Queues the jobs, holds the garage state and executes the schedule.",
               accent=T.fg2, code=["central package"])
    sched = box(d, 700, y, 300, "Scheduler", "Turns a garage snapshot and a set of jobs into an action graph. "
                "The scope of this refactor.", accent=C_FOCUS, fill=soft(C_FOCUS), code=["Scheduler::Plan()"])
    arrow(d, [(users.x1, users.cy), (disp.x0, users.cy)], label="jobs", label_at=((users.x1 + disp.x0) / 2,
                                                                                 users.cy - 12))
    d.text((users.x1 + disp.x0) / 2, users.cy + 16, "e.g. retrieve the", size=11, fill=T.muted, anchor="middle")
    d.text((users.x1 + disp.x0) / 2, users.cy + 31, "vehicle on tray T17", size=11, fill=T.muted, anchor="middle")
    arrow(d, [(disp.x1, disp.y0 + 34), (sched.x0, disp.y0 + 34)], color=C_FOCUS, label="PlanRequest",
          label_at=((disp.x1 + sched.x0) / 2, disp.y0 + 20))
    arrow(d, [(sched.x0, disp.y0 + 78), (disp.x1, disp.y0 + 78)], color=C_FOCUS, label="PlanResponse",
          label_at=((disp.x1 + sched.x0) / 2, disp.y0 + 94))
    garage = box(d, 330, disp.y1 + 110, 250, "The garage", "AGVs, bays, chargers, lifts", accent=C_DONE)
    arrow(d, [(disp.cx - 50, disp.y1), (disp.cx - 50, garage.y0)])
    arrow(d, [(disp.cx + 50, garage.y0), (disp.cx + 50, disp.y1)])
    d.text(disp.cx - 62, disp.y1 + 48, "commands, each released when", size=11.5, fill=T.fg2, anchor="end")
    d.text(disp.cx - 62, disp.y1 + 64, "its predecessors complete", size=11.5, fill=T.fg2, anchor="end")
    d.text(disp.cx + 62, disp.y1 + 48, "completion events update", size=11.5, fill=T.fg2)
    d.text(disp.cx + 62, disp.y1 + 64, "the garage state", size=11.5, fill=T.fg2)
    req = box(d, 700, sched.y1 + 40, 300, "PlanRequest carries", None, accent=T.border,
              code=["base_state      the garage snapshot", "pending_jobs    the jobs to plan",
                    "base_schedule   the schedule in progress"])
    box(d, 700, req.y1 + 16, 300, "PlanResponse carries", None, accent=T.border,
        code=["schedule        the action graph", "scheduled_jobs  each job's outcome"])
    d.text((disp.x1 + sched.x0) / 2, disp.y0 + 56, "/scheduler/plan", size=10.5, family="mono", fill=T.muted,
           anchor="middle")
    return d


# --------------------------------------------------------------------------------------------------------------
# a02: what is still in the class
# --------------------------------------------------------------------------------------------------------------
def a02_current_structure() -> Doc:
    d = Doc("a02_current_structure", "Only the action graph still shares the class",
            "The three task planning stages are free functions that return a plan; Plan() stores it, after "
            "checking the assignment stages' plans. BuildActionGraph is the last stage that is a Scheduler member.")
    x, w = 40, 330
    plan = box(d, x, 52, w, "Plan()", "143 lines. Builds the context, runs the stages in order and stores "
               "each assigned plan.", accent=T.fg2, title_family="mono")
    agb = box(d, x, plan.y1 + 16, w, "BuildActionGraph(ctx, ...)", "Stage 5, the only stage that is still a "
              "member. It reads the plan and builds the response.", accent=C_FOCUS, fill=soft(C_FOCUS),
              title_family="mono")
    mem = box(d, x, agb.y1 + 16, w, "Long-lived members", None, accent=T.border,
              code=["layout_, motion_graph_,", "collision_table_, cost_model_"])
    group(d, x - 20, 20, w + 40, mem.y1 + 18 - 20, "class Scheduler")

    cx_, cw = 520, 380
    out = box(d, cx_, 20, cw, "Outside the class", "Job expansion, tray assignment, AGV assignment, validation, "
              "motion planning and the shared helpers are free functions over GarageServices (tray assignment "
              "since PR #1153).", accent=C_DONE, fill=soft(C_DONE))
    ctx = box(d, cx_, out.y1 + 24, cw, "PlanContext", "One per Plan() call, owned by Plan().",
              accent=C_CTX, title_family="mono",
              code=["event_dag and its events", "first_event_by_tray", "agv_evictions",
                    "last_event_by_entity", "scheduled_jobs"])
    mid = (x + w + cx_) / 2
    arrow(d, [(plan.x1, plan.cy), (ctx.x0, plan.cy)], color=C_DONE)
    d.text(mid + 10, plan.y0 - 12, "StoreAssignedPlan", size=11.5, family="mono", fill=C_DONE, anchor="middle")
    arrow(d, [(agb.x1, agb.cy), (ctx.x0, agb.cy)], color=T.fg2)
    d.text(mid, agb.y1 + 16, "shared pointer", size=11.5, family="mono", fill=T.muted, anchor="middle")
    box(d, cx_, ctx.y1 + 16, cw, "Stated in the signatures", "ExpandJob takes a const context and returns the "
        "expanded one. Each assignment stage reads a const Input built by MakeInput and returns an "
        "AssignedPlan, which StoreAssignedPlan checks and writes into the context. A failure leaves it untouched.",
        accent=C_DONE, fill=soft(C_DONE, 0.07))
    return d


# --------------------------------------------------------------------------------------------------------------
# a03: the class, a month ago and now
# --------------------------------------------------------------------------------------------------------------
def a03_scheduler_today() -> Doc:
    d = Doc("a03_scheduler_today", "Scheduler member functions by responsibility",
            "main a468657f (2026-11-05) against main 067f83ae5 (2026-12-16).")
    rows = [("Job expansion", 20, 0, "moved out: free functions"),
            ("Tray assignment", 12, 0, "moved out: free functions"),
            ("AGV assignment", 22, 0, "moved out: free functions"),
            ("Orchestration, checks", 6, 2, "Plan, PrintDagIfEnabled"),
            ("Motion planning, response", 2, 1, "BuildActionGraph"),
            ("Services, config, accessors", 12, 9, "")]
    x0, width, vmax = 230, 330, 24
    y = 40

    def xs(v):
        return x0 + v / vmax * width

    for k in range(0, vmax + 1, 4):
        d.line(xs(k), y - 6, xs(k), y + len(rows) * 48, stroke=T.grid, sw=1, layer="bg")
        d.text(xs(k), y + len(rows) * 48 + 14, str(k), size=11, family="mono", fill=T.muted, anchor="middle")
    for name, before, now, what in rows:
        focus = name == "Motion planning, response"
        d.text(x0 - 14, y + 18, name, size=12.5, weight=600 if focus else 400, fill=T.fg if focus else T.fg2,
               anchor="end")
        for j, (v, col) in enumerate([(before, C_OLD), (now, C_FOCUS if focus else T.muted)]):
            by = y + 4 + j * 15
            if v:
                d.rect(x0, by, xs(v) - x0, 11, rx=3, fill=col)
            d.text(xs(v) + 8, by + 5.5, str(v), size=11, family="mono", fill=T.fg2)
        if what:
            d.text(xs(max(before, now)) + 34, y + 25, what, size=11, fill=T.muted)
        y += 48
    d.line(x0, 34, x0, y, stroke=T.border, sw=1)
    d.text(x0 - 14, y + 14, "member functions", size=11, fill=T.muted, anchor="end")
    legend_block(d, 20, y + 40, x0 + width + 40 - 20,
                 [("fill", C_OLD, "main a468657f, 2026-11-05: 74"),
                  ("fill", C_FOCUS, "main 067f83ae5, 2026-12-16: 12 (accent: the stage still in the class)")], title=None)

    mx, mw = 710, 300
    a = box(d, mx, 30, mw, "Fixed per site, built once", None, accent=T.border,
            code=["layout_, motion_graph_,", "collision_table_, cost_model_,", "services_   (refers to those)"])
    b = box(d, mx, a.y1 + 12, mw, "Runtime configuration", None, accent=T.border,
            code=["target_insert_ready_bay_fraction_", "is_cost_audit_enabled_", "is_dag_printing_enabled_"])
    c = box(d, mx, b.y1 + 12, mw, "Infrastructure", None, accent=T.border,
            code=["logger_, garage_request_callbacks_"])
    box(d, mx, c.y1 + 12, mw, "Per-call state is not a member", "One PlanContext per Plan(). The task planning "
        "stages read it as const input and return a plan that Plan() stores; only the action graph still "
        "receives it as a shared pointer.", accent=C_CTX, fill=soft(C_CTX, 0.08))
    heading(d, mx, 16, "The ten members, by lifetime")
    return d


# --------------------------------------------------------------------------------------------------------------
# a04: Plan() as a pipeline of values
# --------------------------------------------------------------------------------------------------------------
def a04_target_pipeline() -> Doc:
    d = Doc("a04_target_pipeline", "Plan() as an orchestrator of replaceable stages",
            "Each stage reads its arguments and returns a value; Plan() passes it on.")
    x0, w, gap = 20, 168, 26
    stages = [("ExpandJob", "A const plan and a job in, the expanded plan out.", C_DONE, "main · PR #1130"),
              ("AssignTrays", "An input in, an assigned plan out: trays and destinations chosen.", C_DONE,
               "main · PR #1153"),
              ("AssignAgvs", "An input in, an assigned plan out: an AGV on every tray move.", C_DONE,
               "main · PR #1143"),
              ("PlanMotions", "A const plan in, timed trajectories out.", C_DONE, "main · PR #1130"),
              ("BuildActionGraph", "The plan and trajectories in, the actions out.", T.fg2,
               "Scheduler member")]
    total = len(stages) * w + (len(stages) - 1) * gap
    top = box(d, x0 + total / 2 - 190, 20, 380, "Scheduler::Plan()", "Runs the stages in order and hands each "
              "one's result to the next.", accent=T.fg2, title_family="mono")
    sy = top.y1 + 44
    hh = max(box_height(w, t, b, num=1, title_family="mono", title_size=12.5) for t, b, _, _ in stages)
    boxes = []
    for i, (title, body, color, tag) in enumerate(stages):
        bx = box(d, x0 + i * (w + gap), sy, w, title, body, accent=color, num=i + 1, title_family="mono",
                 title_size=12.5, h=hh, fill=soft(color) if color != T.fg2 else None)
        d.text(bx.cx, bx.y1 + 14, tag, size=11, family="mono", fill=color if color != T.fg2 else T.muted,
               anchor="middle")
        boxes.append(bx)
    bus = top.y1 + 20
    d.line(top.cx, top.y1, top.cx, bus, stroke=T.muted, sw=1.5, layer="edges")
    d.line(boxes[0].cx, bus, boxes[-1].cx, bus, stroke=T.muted, sw=1.5, layer="edges")
    for bx in boxes:
        arrow(d, [(bx.cx, bus), (bx.cx, bx.y0)])
    for a, b in zip(boxes, boxes[1:]):
        arrow(d, [(a.x1, a.cy), (b.x0, b.cy)], color=T.fg2)

    ly = sy + hh + 44
    later = box(d, boxes[1].x0, ly, boxes[2].x1 - boxes[1].x0, "Next: a solver interface",
                "Solvers with the same signature, chosen at construction (SW2-1461, in progress on a branch, "
                "not merged). Substitute one, run the benchmark set, compare.", accent=C_LATER, dash="6 4")
    for bx in boxes[1:3]:
        d.line(bx.cx, bx.y1 + 24, bx.cx, later.y0, stroke=C_LATER, sw=1.4, dash="6 4", layer="edges")
    box(d, x0, ly, w, "GarageServices", "Layout, motion graph, collision table, cost model. Long-lived and "
        "read-only; passed to every stage.", accent=T.border, title_family="mono", title_size=12.5)
    box(d, boxes[3].x0, ly, boxes[4].x1 - boxes[3].x0, "PlanContext", "One per Plan() call: initial state, "
        "event DAG, scheduled jobs. A stage reads it and returns the next version.", accent=C_CTX,
        title_family="mono", title_size=12.5)
    return d


# --------------------------------------------------------------------------------------------------------------
# a05: layers
# --------------------------------------------------------------------------------------------------------------
def a05_dependencies() -> Doc:
    d = Doc("a05_dependencies", "Dependencies point one way", "A layer may use the layers below it.")
    x0, total = 20, 660
    ros = box(d, x0, 20, total, "ros/", "The ROS node and service; messages to and from internal types.",
              accent=T.border, title_family="mono")
    plan = box(d, x0, ros.y1 + 30, total, "Scheduler::Plan()", "The orchestrator: sequences the stages.",
               accent=C_FOCUS, fill=soft(C_FOCUS), title_family="mono")
    names = ["job_expansion", "tray_assignment", "agv_assignment", "motion_planning", "action_graph"]
    gap = 10
    w = (total - gap * (len(names) - 1)) / len(names)
    sy = plan.y1 + 44
    stage = []
    for i, name in enumerate(names):
        focus = name == "action_graph"
        stage.append(box(d, x0 + i * (w + gap), sy, w, name, None, accent=C_FOCUS if focus else T.border,
                         title_family="mono", title_size=11, fill=soft(C_FOCUS) if focus else None))
    d.text(x0 + total, sy - 12, "no stage includes another stage's headers", size=11, fill=T.muted, anchor="end")
    core = box(d, x0, stage[0].y1 + 30, total, "core/", "GarageServices, shared types and helpers; common_ros "
               "names translated in one header.", accent=T.border, title_family="mono")
    ext = box(d, x0, core.y1 + 30, total, "planner_core · motion_planner · common_ros · interfaces",
              "External packages.", accent=T.border_soft, title_family="mono", title_size=12, dash="6 4")
    arrow(d, [(ros.cx, ros.y1), (ros.cx, plan.y0)])
    arrow(d, [(plan.cx, plan.y1), (plan.cx, sy)])
    for bx in stage:
        arrow(d, [(bx.cx, bx.y1), (bx.cx, core.y0)])
    arrow(d, [(core.cx, core.y1), (core.cx, ext.y0)])
    return d


# --------------------------------------------------------------------------------------------------------------
# a06: parity check
# --------------------------------------------------------------------------------------------------------------
def a06_parity() -> Doc:
    d = Doc("a06_parity", "Verifying behavioural parity", "Each scenario file holds a recorded output; the "
            "refactored code must reproduce it.")
    src = box(d, 20, 70, 220, "Scenario files", "A garage state and a request, in YAML: 106 scenarios over 105 initial states.",
              accent=T.fg2, num=1)
    rec = box(d, 330, 20, 250, "Recorded output", "Stored in each scenario file.", accent=T.border, num=2)
    new = box(d, 330, rec.y1 + 40, 250, "Refactored branch", "The same test, through the new functions.",
              accent=C_FOCUS, fill=soft(C_FOCUS), num=3)
    same = box(d, 670, 44, 280, "Must be identical", None, accent=C_DONE, fill=soft(C_DONE),
               code=["tray and AGV assignments", "event DAG before and after a stage", "error texts",
                     "the response, in canonical form"])
    arrow(d, [(src.x1, src.cy - 12), (285, src.cy - 12), (285, rec.cy), (rec.x0, rec.cy)])
    arrow(d, [(src.x1, src.cy + 12), (285, src.cy + 12), (285, new.cy), (new.x0, new.cy)], color=C_FOCUS)
    arrow(d, [(rec.x1, rec.cy), (625, rec.cy), (625, same.cy - 12), (same.x0, same.cy - 12)], color=C_DONE)
    arrow(d, [(new.x1, new.cy), (625, new.cy), (625, same.cy + 12), (same.x0, same.cy + 12)], color=C_DONE)
    d.text(same.cx, same.y1 + 16, "SCHEDULER_CHECK_RECORDINGS=1", size=11, family="mono", fill=T.muted,
           anchor="middle")
    return d


# --------------------------------------------------------------------------------------------------------------
# a07: tray assignment data flow, before PR #1153 and on main
# --------------------------------------------------------------------------------------------------------------
def a07_tray_dataflow() -> Doc:
    d = Doc("a07_tray_dataflow", "Tray assignment data flow, before PR #1153 and on main",
            "Before, AssignTrays wrote the context throughout its loop. On main it works on a private copy, "
            "returns it, and Plan() checks it before storing it.")
    ctx_code = ["initial_state", "event_dag", "first_event_by_tray", "agv_evictions",
                "last_event_by_entity"]
    # before
    y0 = 20
    c1 = box(d, 40, y0 + 34, 220, "PlanContext", "Owned by Plan().", accent=C_CTX, title_family="mono",
             code=ctx_code)
    s1 = box(d, 420, y0 + 34, 280, "AssignTrays(ctx)", "A Scheduler member. Its loop walked the DAG and decided "
             "through the module's pure functions.", accent=C_OLD, title_family="mono")
    arrow(d, [(c1.x1, c1.y0 + 30), (s1.x0, c1.y0 + 30)], color=C_CTX, label="shared pointer",
          label_at=((c1.x1 + s1.x0) / 2, c1.y0 + 16))
    arrow(d, [(s1.x0, c1.y0 + 70), (c1.x1, c1.y0 + 70)], color=C_BAD, label="writes during the loop",
          label_at=((c1.x1 + s1.x0) / 2, c1.y0 + 86))
    n1 = box(d, 760, y0 + 34, 250, "Writes were spread out", "New events and edges, the tray and destination of "
             "existing moves, and three context maps. A failure halfway left the context half-edited.",
             accent=C_BAD, fill=soft(C_BAD, 0.07))
    g1 = group(d, 20, y0, 1010, max(c1.y1, s1.y1, n1.y1) + 18 - y0, "before PR #1153 (main b9654263d)")

    # on main
    y1 = g1.y1 + 26
    c2 = box(d, 40, y1 + 34, 220, "PlanContext", "Owned by Plan(). The same before and after the call.",
             accent=C_CTX, title_family="mono", code=ctx_code)
    s2 = box(d, 350, y1 + 34, 300, "AssignTrays(services, input, logger)", "A free function in the "
             "tray_assignment library. It copies the DAG, clones every tray move, and runs the loop on that "
             "private copy.", accent=C_DONE, fill=soft(C_DONE), title_family="mono", num=2,
             code=["ChooseEmptyTray, PlanRootMove,", "ChooseTrayParkingPlan, ..."])
    r2 = box(d, 730, y1 + 34, 280, "AssignedPlan", "Returned by value.", accent=C_DONE, fill=soft(C_DONE),
             title_family="mono", num=3, code=["event_dag", "first_event_by_tray", "agv_evictions",
                                               "last_event_by_entity", "cloned_event_by_input_event"])
    arrow(d, [(c2.x1, c2.y0 + 40), (s2.x0, c2.y0 + 40)], color=C_CTX, label="Input",
          label_at=((c2.x1 + s2.x0) / 2, c2.y0 + 26))
    d.text((c2.x1 + s2.x0) / 2, c2.y0 + 56, "const", size=11, fill=T.muted, anchor="middle")
    arrow(d, [(s2.x1, r2.y0 + 40), (r2.x0, r2.y0 + 40)], color=C_DONE)
    nxt = box(d, 730, max(r2.y1, s2.y1) + 22, 280, "StoreAssignedPlan checks, then stores",
              "Every input event and dependency must still be there, and the maps must point into the plan. "
              "On an error every job fails, and the context is untouched.", accent=T.border, num=4)
    arrow(d, [(r2.cx, r2.y1), (r2.cx, nxt.y0)], color=C_DONE)
    d.text(c2.x0, nxt.cy, "1  MakeInput builds a read-only Input from the context.", size=11.5, fill=T.fg2)
    group(d, 20, y1, 1010, nxt.y1 + 18 - y1, "on main since PR #1153", color=T.tint(C_DONE, 0.5, T.bg))
    return d


# --------------------------------------------------------------------------------------------------------------
# a08: a solver interface for motion planning (future work)
# --------------------------------------------------------------------------------------------------------------
def a08_motion_interface() -> Doc:
    d = Doc("a08_motion_interface", "Swappable motion planners", "The scheduler builds a solver-neutral problem; "
            "any solver behind one interface answers it; one validator checks the answer.")
    w, gap, x0 = 232, 24, 40
    row1 = [("BuildMotionProblem", "The event DAG, the start state and the garage services become a "
             "MotionProblem: events are goals, edges are precedence.", C_LATER),
            ("SelectSolver", "A parameter names the solver. What the problem needs is checked against what the "
             "solver supports; the event planner is the fallback.", C_LATER),
            ("ValidateMotionPlan", "One checker for every solver: every goal reached, every precedence "
             "respected, no collision. Otherwise the job fails.", C_DONE),
            ("BuildActionGraph", "Unchanged. It reads goal ids where it reads event vertex ids today.", T.fg2)]
    y = 54
    h1 = max(box_height(w, t, b, num=1, title_family="mono", title_size=12.5) for t, b, _ in row1)
    top = [box(d, x0 + i * (w + gap), y, w, t, b, accent=c, num=i + 1, title_family="mono", title_size=12.5,
               h=h1) for i, (t, b, c) in enumerate(row1)]
    g1 = group(d, 20, 20, 4 * w + 3 * gap + 40, top[0].y1 + 18 - 20, "scheduler · motion_planning/")
    for a, b in zip(top, top[1:]):
        arrow(d, [(a.x1, a.cy), (b.x0, b.cy)])

    y2 = g1.y1 + 64
    row2 = [("MotionProblem · MotionPlan · MotionSolver", "Neutral types and the interface: the world, the "
             "start, the goals with their precedence, and Solve(problem).", C_FOCUS, None),
            ("EventTrajectorySolver", "Wraps today's PlanEventTrajectories: the event planner becomes one "
             "implementation.", C_FOCUS, None),
            ("Other solvers", "Conflict-based search, priority-based search, others: anything that implements "
             "the interface and passes the validator.", C_CTX, "6 4")]
    widths = [w * 1.5 + gap / 2, w, w * 1.5 + gap / 2]
    h2 = max(box_height(ww, t, b, title_family="mono", title_size=12.5) for (t, b, _, _), ww in zip(row2, widths))
    bottom, bx = [], x0
    for (t, b, c, dash), ww in zip(row2, widths):
        bottom.append(box(d, bx, y2 + 34, ww, t, b, accent=c, title_family="mono", title_size=12.5, h=h2,
                          dash=dash))
        bx += ww + gap
    group(d, 20, y2, 4 * w + 3 * gap + 40, bottom[0].y1 + 18 - y2, "motion_planner package")
    bus = g1.y1 + 34
    arrow(d, [(top[1].cx, top[1].y1), (top[1].cx, bus), (bottom[1].cx, bus), (bottom[1].cx, bottom[1].y0)],
          color=C_LATER, label="Solve(problem)", label_at=(top[1].cx + 10, g1.y1 + 16), label_anchor="start")
    arrow(d, [(bottom[1].cx, bus), (bottom[2].cx, bus), (bottom[2].cx, bottom[2].y0)], color=C_LATER, dash="6 4")
    return d


FIGURES = [a01_system_context, a02_current_structure, a03_scheduler_today, a04_target_pipeline,
           a05_dependencies, a06_parity, a07_tray_dataflow, a08_motion_interface]


# --------------------------------------------------------------------------------------------------------------
# Part 1: the small diagrams of the pipeline and action-graph slides
# --------------------------------------------------------------------------------------------------------------
A1_C, A2_C = T.green, T.violet      # AGV-1 and AGV-2, as on the pipeline slide's map
WAIT_C = T.pink                      # one machine waits for another


def _step(d: Doc, x, y, w, text, *, accent=T.border, h=34, fill=None) -> BBox:
    d.rect(x, y, w, h, rx=7, fill=fill or T.card, stroke=accent, sw=1.3)
    d.text(x + w / 2, y + h / 2, text, size=12, family="mono", fill=T.fg, anchor="middle")
    return BBox(x, y, x + w, y + h)


def a09_event_dag() -> Doc:
    d = Doc("a09_event_dag", "The event DAG of the retrieve job", "Four events in order: the bay changes mode, "
            "the empty tray leaves, the vehicle's tray enters, the bay hands over.")
    w, gap = 128, 18
    events = [("bay B21", "retrieve mode", None), ("tray T21", "B21 -> P23", "AGV-1"),
              ("tray T17", "P19 -> B21", "AGV-2"), ("bay B21", "hand over car", None)]
    boxes = []
    for i, (title, body, agv) in enumerate(events):
        b = box(d, i * (w + gap), 20, w, title, None, accent=C_FOCUS, num=i + 1, code=[body], title_size=13)
        if agv:
            d.text(b.cx, b.y1 + 14, agv, size=11, family="mono", fill=A1_C if agv == "AGV-1" else A2_C,
                   anchor="middle")
        boxes.append(b)
    for a, b in zip(boxes, boxes[1:]):
        arrow(d, [(a.x1, a.cy), (b.x0, b.cy)], color=C_FOCUS)
    y = boxes[0].y1 + 44
    d.text(0, y, "2 before 3: bay B21 must be empty before tray T17 enters it.", size=12, fill=T.fg2)
    d.text(0, y + 19, "The order is known; the times are not.", size=12, fill=T.fg2)
    return d


def a10_action_dag() -> Doc:
    d = Doc("a10_action_dag", "The action DAG of the retrieve job", "Each machine's actions in order, and the "
            "three places where one machine waits for another.")
    x0, w, gap, h = 90, 100, 12, 34

    def col(k):
        return x0 + k * (w + gap)

    rows = {"Bay": 16, "AGV-1": 82, "AGV-2": 148}
    for name, y in rows.items():
        d.text(0, y + h / 2, name, size=12.5, family="mono", weight=600,
               fill={"Bay": T.fg2, "AGV-1": A1_C, "AGV-2": A2_C}[name])
    bay0 = _step(d, col(0), rows["Bay"], w, "retrieve mode")
    bay1 = _step(d, col(8), rows["Bay"], w, "hand over")
    a1 = [_step(d, col(k), rows["AGV-1"], w, t, accent=A1_C) for k, t in
          enumerate(["W26->B21 (4)", "lift T21", "B21->W41", "W41->W22", "W22->P23", "lower T21"])]
    a2 = [_step(d, col(k), rows["AGV-2"], w, t, accent=A2_C) for k, t in
          [(0, "W13->P19 (2)"), (1, "lift T17"), (2, "P19->W18"), (5, "W18->W22"), (6, "W22->W41"),
           (7, "W41->B21"), (8, "lower T17")]]
    for seq in (a1, a2):
        for a, b in zip(seq, seq[1:]):
            arrow(d, [(a.x1, a.cy), (b.x0, b.cy)])
    arrow(d, [(bay0.cx, bay0.y1), (bay0.cx, bay0.y1 + 16), (a1[1].cx, bay0.y1 + 16), (a1[1].cx, a1[1].y0)],
          color=WAIT_C, sw=1.8)
    arrow(d, [(a1[4].cx, a1[4].y1), (a1[4].cx, a1[4].y1 + 16), (a2[3].cx, a1[4].y1 + 16), (a2[3].cx, a2[3].y0)],
          color=WAIT_C, sw=1.8, label="W22 free", label_at=((a1[4].cx + a2[3].cx) / 2, a1[4].y1 + 6))
    arrow(d, [(a2[6].cx, a2[6].y0), (bay1.cx, bay1.y1)], color=WAIT_C, sw=1.8)
    y = rows["AGV-2"] + h + 22
    d.text(0, y, "Grey: each machine's own order. Pink: a machine waits for another. AGV-2 also needs W41 and B21 "
           "after AGV-1; the W22 edge implies those, so they are removed as redundant.", size=11.5, fill=T.muted)
    return d


def a11_wait_for_arrow() -> Doc:
    d = Doc("a11_wait_for_arrow", "AGV-2 waits for the arrow", "D->B may start only after B->C has finished.")
    w, h = 120, 38
    d.text(0, 20 + h / 2, "AGV-1", size=12.5, family="mono", weight=600, fill=A1_C)
    d.text(0, 110 + h / 2, "AGV-2", size=12.5, family="mono", weight=600, fill=A2_C)
    ab = _step(d, 70, 20, w, "A -> B", accent=A1_C, h=h)
    bc = _step(d, 230, 20, w, "B -> C", accent=A1_C, h=h)
    db = _step(d, 230, 110, w, "D -> B", accent=A2_C, h=h)
    be = _step(d, 390, 110, w, "B -> E", accent=A2_C, h=h)
    arrow(d, [(ab.x1, ab.cy), (bc.x0, bc.cy)])
    arrow(d, [(db.x1, db.cy), (be.x0, be.cy)])
    arrow(d, [(bc.cx, bc.y1), (db.cx, db.y0)], color=WAIT_C, sw=1.8)
    d.text(bc.cx + 12, (bc.y1 + db.y0) / 2, "AGV-1 has left cell B", size=12, fill=WAIT_C)
    return d


def a12_timed_plan() -> Doc:
    d = Doc("a12_timed_plan", "Why a timed plan is not enough", "Two AGVs cross cell B: the plan, execution by the "
            "clock after a delay (both in B), and execution by dependencies (AGV-2 waits).")
    x0, px, lane, bh = 78, 78, 34, 24
    panels = [("The plan", [(A1_C, "AGV-1", [(0, 1, "A->B"), (1, 2, "B->C")]),
                            (A2_C, "AGV-2", [(2, 3, "D->B"), (3, 4, "B->E")])], None, None),
              ("By the clock: AGV-1's first move takes 2.5 s instead of 1 s",
               [(A1_C, "AGV-1", [(0, 2.5, "A->B (slow)"), (2.5, 3.5, "B->C")]),
                (A2_C, "AGV-2", [(2, 3, "D->B"), (3, 4, "B->E")])], (2.5, 3.0), None),
              ("By dependencies: D->B starts only after B->C has finished",
               [(A1_C, "AGV-1", [(0, 2.5, "A->B (slow)"), (2.5, 3.5, "B->C")]),
                (A2_C, "AGV-2", [(3.5, 4.5, "D->B"), (4.5, 5.5, "B->E")])], None, (3.5, 2.0))]
    y = 0
    for n, (title, rows, conflict, wait) in enumerate(panels, 1):
        num_badge(d, 10, y + 10, n, T.fg2, r=10)
        d.text(28, y + 10, title, size=13, weight=600, fill=T.fg)
        ry = y + 46
        for i, (col, name, bars) in enumerate(rows):
            yy = ry + i * lane
            d.text(0, yy, name, size=12, family="mono", weight=600, fill=col)
            d.line(x0, yy, x0 + 6 * px, yy, stroke=T.grid, sw=1, layer="bg")
            for t0, t1, lab in bars:
                d.rect(x0 + t0 * px, yy - bh / 2, (t1 - t0) * px, bh, rx=5, fill=soft(col, 0.22), stroke=col,
                       sw=1.3)
                d.text(x0 + (t0 + t1) / 2 * px, yy, lab, size=11, family="mono", fill=T.fg, anchor="middle")
        if conflict:
            cx0, cx1 = x0 + conflict[0] * px, x0 + conflict[1] * px
            d.rect(cx0, ry - 18, cx1 - cx0, lane + 36, rx=4, fill="none", stroke=C_BAD, sw=1.6, dash="4 3",
                   layer="over")
            d.text(x0 + 4.15 * px, ry + lane - 8, "both AGVs", size=11.5, fill=C_BAD)
            d.text(x0 + 4.15 * px, ry + lane + 8, "in cell B", size=11.5, fill=C_BAD)
        if wait:
            t_end, t_plan = wait
            d.line(x0 + t_plan * px, ry + lane, x0 + t_end * px, ry + lane, stroke=WAIT_C, sw=2, dash="4 3")
            d.text(x0 + (t_plan + t_end) / 2 * px, ry + lane - 14, "waits 1.5 s", size=11, fill=WAIT_C,
                   anchor="middle")
        ay = ry + lane + 26
        d.line(x0, ay, x0 + 6 * px, ay, stroke=T.border, sw=1)
        for t in range(7):
            d.line(x0 + t * px, ay, x0 + t * px, ay + 4, stroke=T.border, sw=1)
            d.text(x0 + t * px, ay + 14, str(t), size=10.5, family="mono", fill=T.muted, anchor="middle")
        d.text(x0 + 6 * px + 12, ay + 14, "s", size=10.5, family="mono", fill=T.muted)
        y = ay + 44
    # the five-cell map, beside panel 1
    mx, my, s = x0 + 4.75 * px, 30, 38
    pos = {"A": (0, 1), "B": (1, 1), "C": (2, 1), "D": (1, 0), "E": (1, 2)}
    for k, (gx, gy) in pos.items():
        for k2, (hx, hy) in pos.items():
            if k < k2 and abs(gx - hx) + abs(gy - hy) == 1:
                d.line(mx + gx * s, my + gy * s, mx + hx * s, my + hy * s, stroke=T.border, sw=2, layer="bg")
    for k, (gx, gy) in pos.items():
        d.circle(mx + gx * s, my + gy * s, 13, fill=T.card, stroke=C_BAD if k == "B" else T.fg2, sw=1.5)
        d.text(mx + gx * s, my + gy * s + 0.5, k, size=11.5, family="mono", weight=700, fill=T.fg, anchor="middle")
    return d


def a13_prioritized_planning() -> Doc:
    d = Doc("a13_prioritized_planning", "Prioritized planning with safe intervals", "Two AGVs cross at vertex 3. "
            "The first event keeps its path; the second waits until vertex 3 is safe.")
    c1, c2 = T.sky, T.amber
    pos = {1: (0, 1), 2: (1, 1), 3: (2, 1), 4: (3, 1), 6: (2, 0), 5: (2, 2)}
    g, mx, my = 70, 30, 62
    xy = {v: (mx + c * g, my + r * g) for v, (c, r) in pos.items()}
    heading(d, 0, 6, "Map and events")
    for u, v in [(1, 2), (2, 3), (3, 4), (6, 3), (3, 5)]:
        d.line(*xy[u], *xy[v], stroke=T.border, sw=2, layer="bg")
    for v, (x, y) in xy.items():
        d.circle(x, y, 14, fill=T.card, stroke=T.border, sw=1.5)
        d.text(x, y + 0.5, str(v), size=12, family="mono", weight=600, fill=T.fg, anchor="middle")
    for v, col, lab in [(1, c1, "AGV-1"), (6, c2, "AGV-2")]:
        x, y = xy[v]
        d.circle(x, y, 18, fill="none", stroke=col, sw=2.4)
        d.text(x, y - 29, lab, size=11, family="mono", weight=600, fill=col, anchor="middle")
    for v, col in [(4, c1), (5, c2)]:
        d.circle(*xy[v], 18, fill="none", stroke=col, sw=1.5, dash="3 3")
    ey = my + 2 * g + 40
    d.text(0, ey, "1  AGV-1: 1 -> 4, planned first", size=12, family="mono", fill=c1)
    d.text(0, ey + 19, "2  AGV-2: 6 -> 5, planned second", size=12, family="mono", fill=c2)

    cx0, cy0, rh, ts, tmax = 330, 24, 30, 42, 12
    rows = [1, 2, 3, 4, 6, 5]
    heading(d, cx0, 6, "Which vertex is used when (each edge takes 2 s)")
    ry = {v: cy0 + i * rh for i, v in enumerate(rows)}
    bx = cx0 + 78
    for v in rows:
        d.text(cx0, ry[v] + rh / 2, f"vertex {v}", size=11.5, family="mono", fill=T.fg2)
        d.rect(bx, ry[v] + 4, tmax * ts, rh - 8, rx=4, fill=T.bg_deep, layer="bg")
    for sec in range(0, tmax + 1, 2):
        d.line(bx + sec * ts, cy0, bx + sec * ts, cy0 + len(rows) * rh, stroke=T.grid, sw=1, layer="bg")
        d.text(bx + sec * ts, cy0 + len(rows) * rh + 12, f"{sec} s", size=10.5, family="mono", fill=T.muted,
               anchor="middle")

    def bar(v, t0, t1, col, alpha, label=None):
        d.rect(bx + t0 * ts, ry[v] + 8, (t1 - t0) * ts, rh - 16, rx=4, fill=T.tint(col, alpha, T.bg), stroke=col,
               sw=1.2)
        if label:
            d.text(bx + (t0 + t1) / 2 * ts, ry[v] + rh / 2, label, size=10.5, family="mono", weight=600,
                   fill=T.fg, anchor="middle")

    first = [(1, 0, 2), (2, 0, 4), (3, 2, 6), (4, 4, tmax)]
    for v, t0, t1 in first:
        bar(v, t0, t1, c1, 0.45, "AGV-1" if v == 2 else None)
        d.rect(bx + t0 * ts - 2, ry[v] + 3, (t1 - t0) * ts + 4, rh - 6, rx=5, fill="none", stroke=C_BAD, sw=1.6,
               dash="4 3", layer="over")
    bar(6, 0, 8, c2, 0.22, "AGV-2 waits at 6")
    bar(3, 6, 10, c2, 0.5, "6->3->5")
    bar(5, 8, tmax, c2, 0.5)
    ny = cy0 + len(rows) * rh + 34
    d.text(cx0, ny, "Red outline: unsafe for AGV-2, reserved by AGV-1's finished path.", size=11.5, fill=C_BAD)
    d.text(cx0, ny + 18, "The first event is never revisited, so the event order decides who waits.", size=11.5,
           fill=T.fg2)
    return d


FIGURES += [a09_event_dag, a10_action_dag, a11_wait_for_arrow, a12_timed_plan, a13_prioritized_planning]


def main() -> int:
    import lightmode

    OUT.mkdir(exist_ok=True)
    failed = False
    for make in FIGURES:
        d = make()
        (OUT / f"{d.name}.svg").write_text(d.render(pad=18, interactive=False), encoding="utf-8")
        overlaps = d.text_overlaps()
        failed |= bool(overlaps)
        print(f"{d.name}.svg  {d.canvas.w:.0f} x {d.canvas.h:.0f}"
              + (f"  !! overlaps: {overlaps[:6]}" if overlaps else ""))
    lightmode.write_map_and_css()
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
