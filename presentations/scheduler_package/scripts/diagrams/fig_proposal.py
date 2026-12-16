"""Doc 02 proposal figures for tray_assignment: data flow (before PR #1153 vs main), the call tree before
(UML of the Scheduler members) and after (UML of the proposed module, Pass nested in DefaultSolver)."""
from __future__ import annotations

import math

from components import card, chip, class_size, connect, frame, label_pill, note, uml_class
from registry import figure
from svgkit import BBox, Doc, text_width
from theme import T, S

DOC2 = "02-issue-and-proposal.html"

CTX, SOLVE, PASS, PURE, WRITE, ARG = T.sky, T.amber, T.violet, T.green, T.red, T.amber
M = 12


def _lane(d: Doc, x, y, w, h, title, color):
    d.rect(x, y, w, h, rx=12, fill=T.tint(color, 0.05, T.bg), stroke=T.tint(color, 0.55, T.bg), sw=1.3,
           layer="under")
    chip(d, x + 16, y + 20, title, color, size=12)


# --------------------------------------------------------------------------------------
# 58 — data flow: how PlanContext is read and written, today vs proposed
# --------------------------------------------------------------------------------------

@figure("58_tray_dataflow", "Tray assignment data flow, before PR #1153 vs main", DOC2)
def tray_dataflow():
    # Checked against volley main at 067f83ae5 (2026-12-16): src/task_planning/tray_assignment/tray_assignment.cpp
    # (AssignTrays, MakeInput, StoreAssignedPlan) and scheduler.cpp (Plan). The upper lane is main at b9654263d.
    d = Doc("58_tray_dataflow", "How tray assignment reads and writes PlanContext",
            "Before PR #1153 AssignTrays wrote ctx throughout its loop. On main AssignTrays reads an Input, "
            "works on a private copy of the DAG and returns an AssignedPlan that Plan() checks and stores.")
    W = 1440
    ctx_lines = ["initial_state", "event_dag", "first_event_by_tray", "agv_evictions"]

    # ---- lane 1: before PR #1153 (main b9654263d) ----
    y0 = 0
    _lane(d, 0, y0, W, 230, "before PR #1153", T.muted)
    c1 = card(d, 24, y0 + 48, 230, 162, title="PlanContext", accent=CTX, lines=ctx_lines,
              sub="ctx, owned by Plan()")
    s1 = card(d, 580, y0 + 48, 340, 140, title="AssignTrays(ctx)", accent=SOLVE, sub="Scheduler member",
              lines=["loop over the DAG; decides via", "tray_assignment free functions"], mono_lines=False)
    connect(d, [(c1.x1, c1.y0 + 50), (s1.x0, c1.y0 + 50)], kind="flow", color=CTX,
            label="PlanContextSPtr (shared, mutable)", label_at=((c1.x1 + s1.x0) / 2, c1.y0 + 34))
    connect(d, [(s1.x0, c1.y0 + 104), (c1.x1, c1.y0 + 104)], kind="flow", color=WRITE,
            label="writes during the loop", label_at=((c1.x1 + s1.x0) / 2, c1.y0 + 88))
    note(d, s1.x1 + 30, y0 + 48, W - s1.x1 - 54,
         "AddEvent, AddDependency, SetTrayId / SetDestination on existing events, first_event_by_tray[...] and "
         "agv_evictions happened inside the loop and its two helpers. A failure halfway left ctx half-edited.",
         title="Writes were spread out", accent=WRITE)

    # ---- lane 2: main since PR #1153 ----
    y1 = 270
    H2 = 330
    _lane(d, 0, y1, W, H2, "main since PR #1153", SOLVE)
    c2 = card(d, 24, y1 + 52, 230, 162, title="PlanContext", accent=CTX, lines=ctx_lines,
              sub="ctx, owned by Plan()")
    # Solve box with nested Pass
    sx, sy, sw_, sh = 440, y1 + 52, 330, 232
    d.rect(sx, sy, sw_, sh, rx=10, fill=T.card, stroke=SOLVE, sw=1.5)
    d.text(sx + 16, sy + 20, "AssignTrays(services, input, logger)", size=13, family="mono", weight=600,
           fill=SOLVE)
    d.text(sx + 16, sy + 40, "free function; never writes ctx or its events", size=S.small, fill=T.muted)
    px, py = sx + 16, sy + 56
    d.rect(px, py, sw_ - 32, 98, rx=8, fill=T.tint(PASS, 0.10, T.bg), stroke=PASS, sw=1.3)
    d.text(px + 12, py + 16, "private copy  (one per call)", size=12, family="mono", weight=600, fill=PASS)
    for i, ln in enumerate(["event_dag copy, every tray move cloned", "working_state, occupancy history",
                            "the loop writes here"]):
        d.text(px + 12, py + 38 + i * 19, ln, size=11.5, family="mono", fill=T.fg2)
    d.text(sx + 16, py + 116, "calls pure functions:", size=S.small, fill=T.muted)
    cx = sx + 16
    for i, nm in enumerate(["ChooseEmptyTray", "ChooseTrayParkingPlan", "PlanRootMove", "..."]):
        if i == 2:
            cx = sx + 16
        b = chip(d, cx, py + 140 + (i // 2) * 26, nm, PURE, size=11)
        cx = b.x1 + 8
    s2 = BBox(sx, sy, sx + sw_, sy + sh)
    r2 = card(d, 900, y1 + 52, 240, 162, title="AssignedPlan", accent=SOLVE,
              lines=["event_dag", "first_event_by_tray", "agv_evictions", "last_event_by_entity",
                     "cloned_event_by_input_event"], sub="returned by value", line_size=11.5)
    a2 = card(d, 1180, y1 + 52, 236, 162, title="StoreAssignedPlan", accent=CTX,
              lines=["checks: input events and", "dependencies kept, maps point", "into the plan; then moves",
                     "it into ctx"], mono_lines=False, title_size=13)
    # arrows
    connect(d, [(c2.x1, c2.y0 + 50), (s2.x0, c2.y0 + 50)], kind="flow", color=CTX, label="MakeInput (const refs)",
            label_at=((c2.x1 + s2.x0) / 2, c2.y0 + 34))
    connect(d, [(s2.x1, r2.y0 + 50), (r2.x0, r2.y0 + 50)], kind="flow", color=SOLVE, label="Expected<AssignedPlan>",
            label_at=((s2.x1 + r2.x0) / 2, r2.y0 + 34))
    connect(d, [(r2.x1, r2.y0 + 50), (a2.x0, r2.y0 + 50)], kind="flow", color=SOLVE)
    yb = y1 + H2 - 26
    d.text(c2.x0, yb, "ctx and its events are the same before and after the call", size=S.small, fill=T.muted)
    connect(d, [(r2.cx, r2.y1), (r2.cx, r2.y1 + 44)], kind="flow", color=T.muted, dash="5 4")
    d.text(r2.cx + 8, r2.y1 + 30, "on error or a rejected plan: Plan", size=S.small, fill=T.muted)
    d.text(r2.cx + 8, r2.y1 + 46, "fails every job, ctx untouched", size=S.small, fill=T.muted)
    for n, (x, y) in enumerate([((c2.x1 + s2.x0) / 2, c2.y0 + 64), ((s2.x1 + r2.x0) / 2, r2.y0 + 64),
                                 ((r2.x1 + a2.x0) / 2, r2.y0 + 64)], 1):
        d.circle(x, y + 4, 10, fill=T.fg2, layer="top")
        d.text(x, y + 4.5, str(n), size=11, family="mono", weight=700, fill=T.bg, anchor="middle", layer="top")
    frame(d, title="How tray assignment reads and writes PlanContext",
          subtitle="Same work, on a private copy (PR #1153, main 067f83ae5). (1) MakeInput builds a read-only "
                   "Input from ctx. (2) AssignTrays copies the DAG, clones every tray move, runs the loop on the "
                   "copy and returns it. (3) StoreAssignedPlan checks the plan and moves it into ctx, as for AGV "
                   "assignment.",
          badge_key="as-built",
          legend=[("box", CTX, "PlanContext (owned by Plan)"), ("box", SOLVE, "the stage / its return value"),
                  ("box", PASS, "private mutable state"), ("box", PURE, "pure function"),
                  ("arrow", WRITE, "writes ctx")])
    return d


# --------------------------------------------------------------------------------------
# 59 — before: the tray call tree as Scheduler members, with what each one writes
# --------------------------------------------------------------------------------------

BEFORE = [
    # (signature, [(write, color)], note, indent)
    ("AssignTrays(PlanContextSPtr ctx) const : stdx::Result",
     [("ctx->event_dag", WRITE), ("ctx->first_event_by_tray", WRITE), ("TrayMove fields", WRITE)],
     "the per-event loop; these blocks are written inline:", 0),
    ("critical-path search", [], "", 1),
    ("fallback 1: advance the root tray", [("state.working_state", ARG), ("root_path_illegal_poses", ARG)], "", 1),
    ("blocker re-scan", [("blocking_trays", ARG)], "", 1),
    ("emit blocker moves  (2nd copy in AssignDestination...)", [("ctx->event_dag", WRITE),
                                                                ("first_event_by_tray", WRITE)], "", 1),
    ("root-move tail", [("ctx->event_dag", WRITE), ("state.working_state", ARG)], "", 1),
    ("ApplyBayOrChargerTransition(TrayAssignmentState& state, const ScheduleEventSPtr& event) const : stdx::Result",
     [("state.working_state", ARG), ("state.occupancy_history", ARG)], "", 0),
    ("AssignEmptyTrayToMove(TrayMove& move, const DiscreteGarageState& ws) const : stdx::Result",
     [("TrayMove tray id, dest", WRITE)], "also called by ExpandReadyForInsertJob", 0),
    ("AssignDestinationAndUnblockingMoves(PlanContextSPtr ctx, TrayAssignmentState& state,", [], "", 0),
    ("    const ScheduleEventSPtr& event) const : stdx::Result",
     [("ctx->event_dag", WRITE), ("first_event_by_tray", WRITE), ("TrayMove dest", WRITE),
      ("state.working_state", ARG), ("state.occupancy_history", ARG), ("state.last_event_by_tray", ARG)], "", 0),
    ("OrderAfterPriorOccupants(PlanContext& ctx, const TrayAssignmentState& state, pose, ...) const : stdx::Result",
     [("ctx.event_dag", WRITE)], "", 0),
    ("ResolveBlockingTrays(const DiscreteGarageState& base_state, const ResolveRequest&, job_index) const",
     [], "", 0),
    ("    : TrayDestinationPlan", [("nothing (copies base_state)", PURE)], "also called by ExpandChargePayloadJob", 0),
    ("FindDestinationForRootTray(...) const : optional<OpenSpaceSearchResult>", [("nothing", PURE)], "", 0),
    ("FindBlockingTrayResolution(...) const : optional<BlockingTrayResolution>", [("nothing", PURE)], "", 0),
    ("ResolveDestinationHeading(path_filter, tray_id, dest) const : stdx::Expected<GaragePose>",
     [("nothing", PURE)], "", 0),
    ("FindPreferredTrayHeadingForRetrieval(node_id, payload) const : optional<int16_t>", [("nothing", PURE)],
     "also ExpandAgvMoveJob, ExpandReparkTrayJob", 0),
]


# --------------------------------------------------------------------------------------
# 60 — after: proposed tray_assignment module (Pass nested inside DefaultSolver)
# --------------------------------------------------------------------------------------

def _nested_class(d: Doc, x, y, outer: dict, inner: dict, *, pad=16):
    """UML class box with a nested classifier drawn inside its lower compartment."""
    iw, ih = class_size(inner["name"], stereo=inner.get("stereo"), attrs=inner.get("attrs", ()),
                        methods=inner.get("methods", ()), size=M)
    lh = M * 1.55
    blank = math.ceil((ih + pad + 22) / lh)
    ow, _ = class_size(outer["name"], stereo=outer.get("stereo"), attrs=outer.get("attrs", ()),
                       methods=list(outer.get("methods", ())), size=M)
    w = max(ow, iw + 2 * pad)
    o = uml_class(d, x, y, outer["name"], accent=outer["accent"], stereo=outer.get("stereo"),
                  attrs=outer.get("attrs", ()), methods=list(outer.get("methods", ())) + [""] * blank, w=w, size=M)
    iy = o.y1 - 10 - ih - pad + 4
    d.text(o.x0 + pad, iy - 12, "nested:", size=S.tiny, fill=T.muted)
    i = uml_class(d, o.x0 + pad, iy, inner["name"], accent=inner["accent"], stereo=inner.get("stereo"),
                  attrs=inner.get("attrs", ()), methods=inner.get("methods", ()), w=w - 2 * pad, size=M)
    return o, i


def _package(d: Doc, x, y, w, h, name, color, sub=""):
    d.rect(x, y, w, h, rx=10, fill=T.tint(color, 0.04, T.bg), stroke=T.tint(color, 0.6, T.bg), sw=1.3,
           layer="under")
    tw = text_width(name, 12.5, "mono", 700) + 28
    d.rect(x, y, tw, 26, rx=10, fill=T.tint(color, 0.22, T.bg), layer="under")
    d.text(x + 14, y + 13, name, size=12.5, family="mono", weight=700, fill=color)
    if sub:
        d.text(x + tw + 12, y + 13, sub, size=S.small, fill=T.muted)


@figure("60_tray_tree_after", "The tray_assignment module on main (SW2-1203, SW2-484)", "11-refactor.html")
def tray_tree_after():
    d = Doc("60_tray_tree_after", "The tray_assignment module on main",
            "UML of the tray_assignment module on main: the stage, which reads a const Input and returns an "
            "AssignedPlan (SW2-484), over six headers of free functions over a read-only GarageServices bundle "
            "(SW2-1203); only StoreAssignedPlan writes PlanContext.")
    GAP = 36
    # ---- outside the module: Scheduler and PlanContext ----
    sched = uml_class(d, 0, 0, "Scheduler", accent=CTX, stereo="scheduler library · abridged", size=M,
                      attrs=["- services_: GarageServices  // copy and move deleted"],
                      methods=["+ Plan(request, now) const : PlanResponse",
                               "  // MakeInput, AssignTrays, StoreAssignedPlan in turn",
                               "+ GetServices() const : const GarageServices&"])
    ctx = uml_class(d, sched.x1 + 4 * GAP, 0, "PlanContext", accent=CTX, stereo="plan_context.hpp", size=M,
                    attrs=["+ initial_state: DiscreteGarageState", "+ event_dag: EventDag",
                           "+ first_event_by_tray, agv_evictions, last_event_by_entity"])
    top = max(sched.y1, ctx.y1) + 80

    # ---- the stage: tray_assignment.hpp / tray_assignment.cpp (SW2-484) ----
    st = uml_class(d, 24, top + 44, "tray_assignment.hpp", accent=WRITE,
                   stereo="the stage (SW2-484): reads a const Input, returns its plan", size=M,
                   attrs=["Input {initial_state, event_dag, first_event_by_tray, agv_evictions,",
                          "  last_event_by_entity, unevictable_agvs, keep_out_masks}  // const references",
                          "AssignedPlan {event_dag, first_event_by_tray, agv_evictions,",
                          "  last_event_by_entity, cloned_event_by_input_event; ResolveEvent()}"],
                   methods=["AssignTrays(services, input, logger) : stdx::Expected<AssignedPlan>",
                            "MakeInput(const PlanContext&) : Input  // temporary context deleted",
                            "StoreAssignedPlan(AssignedPlan&&, PlanContext&) : stdx::Result",
                            "  // checks the plan, then writes it into the context"])
    emit = uml_class(d, st.x1 + GAP, top + 44, "TrayDagWriter", accent=WRITE,
                     stereo="file-local in tray_assignment.cpp, writes the copied DAG", size=M,
                     attrs=["services, logger, state: TrayAssignmentState&  // holds the AssignedPlan"],
                     methods=["EmitMoveChain(moves, job_index, predecessors, ChainKind)",
                              "  : Expected<shared_ptr<TrayMove>>",
                              "CommitRootMove(event, tray_id, RootOccupancy, predecessors)",
                              "OrderAfterPriorOccupants(pose, collision_id, event)",
                              "  // in the order of the occupants' vertices"])
    d.text(emit.x0, emit.y1 + 18, "also file-local: AssignDestinationAndUnblockingMoves, RecordTransitionOccupancy, "
                                  "CopyInputPlan, ValidateAssignedPlan", size=S.small, fill=T.muted)

    # ---- package: task_planning/tray_assignment (library scheduler_tray_assignment) ----
    y1 = max(st.y1, emit.y1 + 24) + 30
    hd = uml_class(d, 24, y1, "headings.hpp", accent=PURE, stereo="free functions", size=M,
                   methods=["StoreRetrievalHeadings(motion_graph&, layout, cost_model)", "  : stdx::Result",
                            "GetPreferredRetrievalHeading(services, node_id, payload)", "  : optional<int16_t>",
                            "ResolveTrayParkingPose(services, state, tray, dest)", "  : GaragePose"])
    mk = uml_class(d, hd.x1 + GAP, y1, "masks.hpp", accent=PURE, stereo="free functions", size=M,
                   methods=["BuildImmobileTrayMask(services, collision_id, state, trays)",
                            "  : TraversabilityMask", "GetTrayCollisionId(services, state, tray_id)",
                            "CollectTraysHeldInBays(state) : set<uint16_t>",
                            "CollectTraysHeldInBaysExcept(state, root_tray_id)",
                            "ListTraysHeldInBays(state, tray_ids) : string"])
    et = uml_class(d, mk.x1 + GAP, y1, "empty_tray.hpp", accent=PURE, stereo="free functions", size=M,
                   attrs=["TrayChoice {tray_id, destination}"],
                   methods=["ChooseEmptyTray(services, state, destination)", "  : stdx::Expected<TrayChoice>",
                            "  // was AssignEmptyTrayToMove"])
    y2 = max(hd.y1, mk.y1, et.y1) + 30
    bt = uml_class(d, 24, y2, "blocking_trays.hpp", accent=PURE, stereo="free functions + plain data", size=M,
                   attrs=["PlannedTrayMove {tray_id, destination, occupied_poses}",
                          "PlannedAgvMove {agv_id, source, destination}",
                          "TrayParkingPlan {destination, route, tray_moves, agv_moves}", "ParkingRequest {tray_id, ...}"],
                   methods=["FindTrayParkingPlan(services, state, request)", "  : stdx::Expected<TrayParkingPlan>",
                            "  // was ResolveBlockingTrays",
                            "ApplyTrayMove(state&, move) : stdx::Result", "  // fails on an occupied destination"])
    ev = uml_class(d, bt.x1 + GAP, y2, "agv_eviction.hpp", accent=PURE, stereo="free functions", size=M,
                   attrs=["ChargerQuery {trial_state, agv, excluded_charger_node_ids}",
                          "FreeChargersCallback, EvictionOrderCheckCallback",
                          "ParkingHooks {free_chargers_fn, eviction_order_check_fn, logger}"],
                   methods=["FindParkingPlanByEvictingAgvs(services, state, request, free_chargers_fn)",
                            "  : stdx::Expected<TrayParkingPlan>  // was ResolveByEvictingAgvs",
                            "ChooseTrayParkingPlan(services, state, request, hooks)",
                            "  : stdx::Expected<TrayParkingPlan>",
                            "  // was the first half of AssignDestinationAndUnblockingMoves"])
    y3 = max(bt.y1, ev.y1) + 30
    rp = uml_class(d, 24, y3, "root_path.hpp", accent=PURE, stereo="free functions: the main loop's decisions",
                   size=M, attrs=["RootTrayPath {tray, destination, steps, blocking_trays, illegal_poses}",
                                  "RootPathClearing {rounds, advanced_step_count}",
                                  "ClearingFailure {message, cause}"],
                   methods=["ResolveDestinationHeading(services, mask, tray_id, dest) : Expected<GaragePose>",
                            "PlanRootMove(services, state, tray_id, requested_destination)",
                            "  : Expected<RootTrayPath>",
                            "CollectTraysBlockingPath(services, state, tray, path) : vector<uint16_t>",
                            "PlanRootPathClearing(services, state, root_path)",
                            "  : Expected<RootPathClearing, ClearingFailure>",
                            "  // were inline blocks and the blocker loop of AssignTrays"])
    right = max(et.x1, ev.x1, rp.x1 + 360, emit.x1) + 24
    bottom = max(rp.y1, ev.y1) + 24
    _package(d, 0, top, right, bottom - top, "task_planning/tray_assignment", SOLVE,
             "library scheduler_tray_assignment")
    d.text(right - 24, top + 13, "namespace volley::scheduler::task_planning::tray_assignment", size=S.small,
           fill=T.muted, anchor="end")
    note(d, rp.x1 + GAP, y3, right - rp.x1 - GAP - 24,
         "No header here includes scheduler.hpp. Only tray_assignment.hpp includes plan_context.hpp, for MakeInput "
         "and StoreAssignedPlan. The decision headers return tray ids, poses and plans, never events, and failures "
         "with their reason. The module's test binaries (tray_*_tests, with tray_assignment_plan_tests for the "
         "stage) link this library and scheduler_initial_states, not the scheduler library.",
         title="The boundary", accent=SOLVE)

    # ---- GarageServices and the shared utils library ----
    cy0 = bottom + 50
    gs = uml_class(d, 24, cy0 + 44, "GarageServices", accent=T.teal, stereo="struct · garage_services.hpp", size=M,
                   attrs=["+ motion_graph: const GarageGraph&", "+ collision_table: const CollisionTable&",
                          "+ cost_model: const cost::MotionCostModel&", "+ layout: const Layout&"])
    ut = uml_class(d, gs.x1 + GAP, cy0 + 44, "scheduler_utils", accent=T.teal, stereo="static library", size=M,
                   methods=["garage_nodes: IsParkingNode(layout, node_id),",
                            "  IsWaypointNode(layout, node_id)",
                            "agv_chargers: FindUnoccupiedChargersByTravelTime(...)",
                            "  // bound to ParkingHooks::free_chargers_fn",
                            "utils.cpp, move_events.cpp, bays.cpp, travel_duration.cpp",
                            "  // linked by the modules and the scheduler library"])
    cbottom = max(gs.y1, ut.y1) + 24
    _package(d, 0, cy0, right, cbottom - cy0, "shared by the scheduler and the module", T.teal)

    # ---- relations ----
    connect(d, [(sched.cx, sched.y1), (sched.cx, st.y0)], kind="dep", color=CTX, label="«call»",
            label_at=(sched.cx, (sched.y1 + top) / 2))
    connect(d, [(st.x1 - 40, st.y0), (st.x1 - 40, top - 30), (ctx.cx, top - 30), (ctx.cx, ctx.y1)],
            kind="dep", color=WRITE, label="«StoreAssignedPlan writes»", label_at=((st.x1 - 40 + ctx.cx) / 2, top - 30))
    connect(d, [(st.x1, st.y0 + 40), (emit.x0, st.y0 + 40)], kind="dep", color=WRITE)
    connect(d, [(gs.x1 - 20, bottom), (gs.x1 - 20, gs.y0)], kind="dep", color=T.teal, label="«read»",
            label_at=(gs.x1 + 10, (bottom + cy0) / 2))
    frame(d, title="The tray_assignment module on main (SW2-1203 PR #1099, SW2-484 PR #1153)",
          subtitle="Tray assignment's decisions are free functions over a read-only GarageServices bundle that return "
                   "plain data (SW2-1203). The stage itself, AssignTrays, copies the event DAG, turns those plans into "
                   "events on the copy through TrayDagWriter and returns an AssignedPlan; StoreAssignedPlan is the only "
                   "tray assignment code that writes PlanContext (SW2-484), as in AGV assignment since SW2-1205.",
          badge_key="as-built",
          legend=[("box", CTX, "scheduler library"), ("box", WRITE, "the stage: writes its own plan"),
                  ("box", PURE, "module: free functions"), ("box", T.teal, "shared"), ("dep", T.fg2, "dependency")],
          footnote="From the headers and tray_assignment.cpp on main at 067f83ae5 (since PR #1099, TrayParkingPlan gained "
                   "route in PR #1143; tray_assignment.hpp is from PR #1153). Signatures abridged; 'services' is a const "
                   "GarageServices&, 'Expected' is stdx::Expected. '// was' names the Scheduler member each replaces.")
    return d


# --------------------------------------------------------------------------------------
# 83 — naming and the ROS boundary: what is renamed, what is translated
# --------------------------------------------------------------------------------------

def _box(d: Doc, x, y, w, title, sub, lines, color, *, mono=True):
    lh = 19
    h = 58 + lh * len(lines) + 10
    d.rect(x, y, w, h, rx=10, fill=T.card, stroke=color, sw=1.5)
    d.text(x + 16, y + 20, title, size=13.5, family="mono", weight=700, fill=T.fg)
    d.text(x + 16, y + 40, sub, size=11.5, fill=T.muted)
    for i, ln in enumerate(lines):
        if "//" in ln:
            j = ln.index("//")
            d.rich(x + 16, y + 64 + i * lh, [(ln[:j], "mono", 400, T.fg2), (ln[j:], "mono", 400, T.faint)], size=11.5)
        else:
            d.text(x + 16, y + 64 + i * lh, ln, size=11.5, family="mono" if mono else "sans", fill=T.fg2)
    return BBox(x, y, x + w, y + h)


# --------------------------------------------------------------------------------------
# 95 — module layout: Option 1 (stage folders in scheduler) vs Option 2 (one package per stage)
# --------------------------------------------------------------------------------------

# --------------------------------------------------------------------------------------
# 99 — swappable motion planners: problem, solvers, validator
# --------------------------------------------------------------------------------------

@figure("99_motion_solver_interface", "Swappable motion planners", "11-refactor.html")
def motion_solver_interface():
    d = Doc("99_motion_solver_interface", "Swappable motion planners",
            "The scheduler's motion_planning folder turns the event DAG into a solver-neutral MotionProblem; any "
            "MotionSolver in motion_planner returns a MotionPlan; one validator checks it before the action graph "
            "is built.")
    SCH, MP, VAL, NEW = T.amber, T.sky, T.green, T.violet
    W = 1500
    # ---- scheduler lane ----
    y = 0
    a = _box(d, 24, y + 46, 330, "BuildMotionProblem", "motion_planning/ (adapter, scheduler)",
             ["event DAG + start state", "+ GarageServices", "-> MotionProblem", "events -> goals, edges -> precedence"], SCH)
    s = _box(d, 390, y + 46, 330, "SelectSolver", "configuration + capabilities",
             ["parameter: which solver", "check problem.Needs()", "  against solver.Capabilities()", "fallback: event planner"], SCH)
    v = _box(d, 756, y + 46, 330, "ValidateMotionPlan", "one checker for every solver",
             ["every goal reached", "every precedence respected", "no conflict (CollisionTable)", "else: error, job fails"], VAL)
    g = _box(d, 1122, y + 46, 354, "action_graph/", "unchanged",
             ["MotionPlan -> action DAG", "uses goal ids, as today it", "uses event vertex ids"], T.green)
    e1 = max(b.y1 for b in (a, s, v, g)) + 24
    _lane(d, 0, y, W, e1 - y, "scheduler · motion_planning/ folder (adapter, selection, validation)", SCH)
    # ---- motion_planner lane ----
    y2 = e1 + 80
    i = _box(d, 24, y2 + 46, 520, "MotionProblem / MotionPlan / MotionSolver", "neutral types + interface (new)",
             ["World: motion graph, conflict model, timing model", "Start: agents, loads, blocked places, devices",
              "Tasks: goals + precedence edges", "Settings: objective, time budget",
              "Solve(problem) -> Expected<MotionPlan>", "Capabilities(): what the solver supports"], MP)
    c = _box(d, 580, y2 + 46, 280, "EventTrajectorySolver", "wraps PlanEventTrajectories",
             ["goal sequences, precedence,", "footprints, devices: yes", "objective: first feasible"], MP)
    n = _box(d, 896, y2 + 46, 280, "CBS solver (new)", "low level: safe-interval AGV planner",
             ["CBS was deleted in PR #1071;", "it would be written again", "precedence: later step"], NEW)
    m = _box(d, 1212, y2 + 46, 264, "other solvers", "PBS, LaCAM, learned, ...",
             ["anything that implements", "MotionSolver and passes", "the validator"], NEW)
    e2 = max(b.y1 for b in (i, c, n, m)) + 24
    _lane(d, 0, y2, W, e2 - y2, "motion_planner package (solvers)", MP)
    # ---- arrows ----
    connect(d, [(a.x1, a.cy), (s.x0, s.cy)], kind="flow", color=SCH, size=8)
    connect(d, [(s.x1, s.cy), (v.x0, v.cy)], kind="flow", color=SCH, size=8)
    connect(d, [(v.x1, v.cy), (g.x0, g.cy)], kind="flow", color=VAL, size=8)
    connect(d, [(s.cx, s.y1), (s.cx, y2 + 20), (c.cx, y2 + 20), (c.cx, c.y0)], kind="flow", color=SCH, size=8,
            label="Solve(problem)", label_at=(s.cx + 8, (s.y1 + y2) / 2 + 4), label_anchor="start")
    connect(d, [(n.cx, y2 + 20), (n.cx, n.y0)], kind="flow", color=SCH, size=8)
    connect(d, [(m.cx, y2 + 20), (m.cx, m.y0)], kind="flow", color=SCH, size=8)
    d.line(c.cx, y2 + 20, m.cx, y2 + 20, stroke=SCH, sw=1.4)
    bus = c.y1 + 22
    for b in (c, n, m):
        d.line(b.cx, b.y1, b.cx, bus, stroke=MP, sw=1.4, dash="6 4")
    d.line(c.cx, bus, m.cx, bus, stroke=MP, sw=1.4, dash="6 4")
    connect(d, [(c.cx, bus), (i.x1, bus)], kind="real", color=MP, size=8, label="implements",
            label_at=((c.cx + i.x1) / 2, bus + 14))
    frame(d, title="Swappable motion planners",
          subtitle="The same Strategy pattern as the tray and AGV solvers: the scheduler builds a solver-neutral "
                   "problem, any solver behind one interface answers it, and one validator decides whether the answer "
                   "is usable. The event trajectory planner becomes one implementation among several.",
          badge_key="proposed",
          legend=[("box", SCH, "scheduler (adapter, selection)"), ("box", MP, "motion_planner (interface, event planner)"),
                  ("box", NEW, "new solvers"), ("box", VAL, "validator"), ("real", MP, "implements")],
          footnote="Proposed in the Refactor tab, Swappable motion planners. Names are proposals; the types live in "
                   "motion_planner so that solvers there can implement the interface without depending on scheduler.")
    return d
