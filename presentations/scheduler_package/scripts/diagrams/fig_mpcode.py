"""Motion planning code structure: 100 the event trajectory planner's classes, 101 the search layer, 102 the timeline
data model (all as on main 067f83ae5). 103 (one PlanMotions call) and 104 (Trajectory storage) describe the code
before the November 2026 rename and are no longer used by any tab."""
from __future__ import annotations

from components import connect, frame, label_pill, note, uml_class
from registry import figure
from svgkit import BBox, Doc, text_width, wrap
from theme import T, S

DOC3 = "06-motion-planning.html"
M = 12          # member font size
EXT = T.muted   # classes from other packages
CBS = T.faint   # CBS-only members (present, never called)


def _pkg(d: Doc, bb: BBox, label: str, color, *, pad=18, top=30):
    """Package frame drawn under a group of classes."""
    x0, y0, x1, y1 = bb.x0 - pad, bb.y0 - top, bb.x1 + pad, bb.y1 + pad
    d.rect(x0, y0, x1 - x0, y1 - y0, rx=12, fill="none", stroke=T.tint(color, 0.55, T.bg), sw=1.2, dash="7 5",
           layer="under")
    tw = text_width(label, 11.5, "mono", 600) + 18
    d.rect(x0 + 14, y0 - 11, tw, 22, rx=6, fill=T.bg, stroke=T.tint(color, 0.55, T.bg), sw=1.2, layer="under")
    d.text(x0 + 23, y0, label, size=11.5, family="mono", weight=600, fill=color)
    return BBox(x0, y0, x1, y1)


def _union(*bs):
    return BBox(min(b.x0 for b in bs), min(b.y0 for b in bs), max(b.x1 for b in bs), max(b.y1 for b in bs))


# --------------------------------------------------------------------------------------
# 100 — the event trajectory planner and its collaborators
# --------------------------------------------------------------------------------------
@figure("100_uml_chugg_classes", "The event trajectory planner and its collaborators (UML)", DOC3)
def uml_chugg_classes():
    d = Doc("100_uml_chugg_classes", "The event trajectory planner and its collaborators",
            "UML class diagram: the scheduler's free function PlanMotions builds PlanningInputs and the initial GarageTimeline and calls "
            "PlanEventTrajectories, which runs the file-local EventTrajectoryPlanner; it owns one AgvPlanner per "
            "movable AGV, each of which searches with FindSafeIntervalPath.")
    SCH, CH, SIP, DAT = T.sky, T.amber, T.green, T.violet

    sched = uml_class(d, 0, 0, "PlanMotions", accent=SCH,
                      stereo="free function · scheduler/motion_planning.hpp", size=M,
                      methods=["(services: const GarageServices&,", " ctx: const PlanContext&,",
                               " is_cost_audit_enabled: bool, logger)",
                               "    : stdx::Expected<GarageTimeline>   [[nodiscard]]",
                               "  // called once by Scheduler::Plan with its services_"])
    R1 = sched.y1 + 120
    inp = uml_class(d, 0, R1, "PlanningInputs", accent=DAT, stereo="struct · planning_inputs.hpp", size=M,
                    attrs=["+ motion_graph: const GarageGraph*",
                           "+ collision_table: const CollisionTable*",
                           "+ edge_durations: const EdgeDurations*",
                           "+ shortest_durations: const ShortestDurations*",
                           "+ cost_params: cost::MotionCostParams"])
    fn = uml_class(d, inp.x1 + 90, R1, "PlanEventTrajectories", accent=CH,
                   stereo="free function · event_trajectory_planner.hpp", size=M,
                   methods=["(inputs: const PlanningInputs&,", " event_dag: const EventDag&,",
                            " initial_timeline: const GarageTimeline&,", " logger, audit: cost::CostVector*)",
                            "    : stdx::Expected<GarageTimeline>   [[nodiscard]]"])
    tl = uml_class(d, fn.x1 + 210, R1, "GarageTimeline", accent=DAT, stereo="garage_timeline.hpp", size=M,
                   attrs=["- trajectories_: TrajectoryMap", "- initial_state_: DiscreteGarageState"],
                   methods=["+ GetTrajectories(): TrajectoryMap&", "+ GetEndState()",
                            "    : stdx::Expected<DiscreteGarageState>"])
    R2 = max(inp.y1, fn.y1, tl.y1) + 110
    etp = uml_class(d, 0, R2, "EventTrajectoryPlanner", accent=CH,
                    stereo="file-local class · event_trajectory_planner.cpp", size=M,
                    attrs=["- inputs_: PlanningInputs",
                           "- event_dag_: const EventDag&",
                           "- initial_timeline_: const GarageTimeline&",
                           "- start_state_: DiscreteGarageState",
                           "- event_order_: vector<EventDag::Vertex>",
                           "- movable_agvs_: unordered_set<uint16_t>",
                           "- planning_start_: Timepoint",
                           "- traversability_masks_: TraversabilityMasks",
                           "- moving_entities_: unordered_set<GarageEntityId>",
                           "- garage_state_: DiscreteGarageState",
                           "- planned_trajectories_: TrajectoryMap",
                           "- agv_planners_: unordered_map<uint16_t, AgvPlanner>",
                           "- audit_: cost::CostVector*",
                           "- bay_vrc_by_bay_id_: unordered_map<uint32_t, BayVrc>"],
                    methods=["+ Plan(): stdx::Expected<GarageTimeline>",
                             "  // setup",
                             "- MakeAgvPlanners(), AddEventGoals(): Result,",
                             "  ReserveInitialMotions()",
                             "  // the loop",
                             "- PlanEvents(), PlanEvent(id, event): Result",
                             "- PlanAgvMove, PlanTrayMove, PlanBayTransition,",
                             "  PlanEvChargerTransition: Result",
                             "- WaitForDependencies(id, entity, collision_id, resting)",
                             "- PlanAgvSegment(id, agv, tray, start): optional<Trajectory>",
                             "- BuildEventReservations(agv, tray): vector<Motion>",
                             "- Commit(motion), CommitAgvSegment(segment, start, label)",
                             "- BeginTrayRest(...), EndTrayRest(tray, lift_start)"])
    agv = uml_class(d, etp.x1 + 250, R2, "AgvPlanner", accent=SIP,
                    stereo="safe_interval_path_planning · safe_interval_agv_planner.hpp", size=M,
                    attrs=["- agv_id_: uint16_t", "- inputs_: PlanningInputs",
                           "- safe_interval_table_: SafeIntervalTable",
                           "- event_goals_: unordered_map<size_t, EventGoal>",
                           "    // EventGoal = {Goal, optional<bool> is_lift_raised}",
                           "- collision_ids_: set<CollisionEntityId_t>",
                           "- bay_vrc_by_bay_id_: unordered_map<uint32_t, BayVrc>"],
                    methods=["+ AddEventGoal(AgvMove, event_id, collision_id): Result",
                             "+ AddEventGoal(TrayMove, event_id, collision_id,",
                             "      is_reciprocal): Result",
                             "+ AvoidMotion(motion)   // reserve for good",
                             "+ PlanTrajectory(event_id, start_state, start_time,",
                             "      start_wheel_mode, masks, also_avoid) const",
                             "    : optional<Trajectory>",
                             "- PathToTrajectory(path, event_id, goal): Trajectory"])
    fsp = uml_class(d, agv.x0, agv.y1 + 90, "FindSafeIntervalPath", accent=SIP,
                    stereo="free function · safe_interval_path_planning.hpp", size=M,
                    methods=["(inputs, start, start_time, goal, table, masks,", " start_wheel_mode)",
                             "    : optional<vector<State>>",
                             "  // BestFirstSearch on SafeIntervalEnvironment"])
    msk = uml_class(d, etp.x0 + 40, etp.y1 + 90, "TraversabilityMask", accent=SIP,
                    stereo="traversability_mask.hpp", size=M,
                    attrs=["- vertex_enabled_, edge_enabled_: property maps of bool"],
                    methods=["+ IsEnabled(vertex | edge): bool"])
    _pkg(d, _union(fn, tl, etp, agv, fsp, msk), "package motion_planner (namespace volley::motion_planner)", CH,
         pad=24, top=36)
    note(d, sched.x1 + 60, sched.y0, 470,
         "PlanMotions builds the initial timeline and the two duration tables as locals, points PlanningInputs at them "
         "and calls PlanEventTrajectories once. The planner holds references and pointers to all of them, so nothing "
         "it builds may outlive that call.", title="Lifetime")
    # relations
    connect(d, [(sched.cx, sched.y1), (sched.cx, inp.y0)], kind="dep", color=SCH, label="«create»",
            label_at=(sched.cx, (sched.y1 + inp.y0) / 2))
    yy = sched.y1 - 24
    connect(d, [(sched.x1, yy), (fn.cx, yy), (fn.cx, fn.y0)], kind="dep", color=SCH, label="calls once per Plan()",
            label_at=(fn.cx, (sched.y1 + fn.y0) / 2 + 10))
    connect(d, [(sched.x1, yy + 14), (tl.cx, yy + 14), (tl.cx, tl.y0)], kind="dep", color=SCH,
            label="«create» initial timeline", label_at=(tl.cx, (sched.y1 + tl.y0) / 2 + 26))
    connect(d, [(inp.x1, inp.cy), (fn.x0, inp.cy)], kind="assoc", color=DAT, label="inputs",
            label_at=((inp.x1 + fn.x0) / 2, inp.cy - 14))
    connect(d, [(fn.x1, fn.cy), (tl.x0, fn.cy)], kind="dep", color=DAT, label="«return» extended copy",
            label_at=((fn.x1 + tl.x0) / 2, fn.cy - 14))
    connect(d, [(fn.cx, fn.y1), (fn.cx, etp.y0)], kind="dep", color=CH, label="«create», Plan()",
            label_at=(fn.cx, (fn.y1 + etp.y0) / 2))
    yA = agv.y0 + 60
    connect(d, [(etp.x1, yA), (agv.x0, yA)], kind="comp", color=CH, mult_end="1 per movable AGV",
            label="agv_planners_", label_at=((etp.x1 + agv.x0) / 2 - 30, yA + 16))
    connect(d, [(etp.x1, yA + 90), (agv.x0, yA + 90)], kind="dep", color=CH,
            label="AvoidMotion, PlanTrajectory", label_at=((etp.x1 + agv.x0) / 2, yA + 76))
    connect(d, [(agv.cx, agv.y1), (agv.cx, fsp.y0)], kind="dep", color=SIP, label="calls",
            label_at=(agv.cx + 30, (agv.y1 + fsp.y0) / 2))
    connect(d, [(msk.cx, etp.y1), (msk.cx, msk.y0)], kind="comp", color=CH, mult_end="1 per footprint",
            label="traversability_masks_", label_at=(msk.cx + 90, (etp.y1 + msk.y0) / 2))
    frame(d, title="The event trajectory planner and its collaborators",
          subtitle="PlanEventTrajectories is the whole public interface. The class behind it is file-local: it orders and "
                   "replays the events, owns one AgvPlanner per movable AGV, and plans every event into its own "
                   "TrajectoryMap before appending it to a copy of the initial timeline.",
          badge_key="as-built",
          legend=[("box", SCH, "scheduler package"), ("box", CH, "event planner"),
                  ("box", SIP, "per-AGV search"), ("box", DAT, "inputs and timeline data"),
                  ("comp", CH, "composition (owns)"), ("assoc", T.fg2, "association (holds a pointer)"),
                  ("dep", T.fg2, "dependency (creates, calls, returns)")],
          footnote="Abridged from event_trajectory_planner.hpp and .cpp, planning_inputs.hpp, safe_interval_agv_planner.hpp, "
                   "safe_interval_path_planning.hpp, garage_timeline.hpp and traversability_mask.hpp, and the scheduler's "
                   "motion_planning.hpp, at main 067f83ae5.")
    return d


# --------------------------------------------------------------------------------------
# 101 — the search layer: BestFirstSearch and its environments
# --------------------------------------------------------------------------------------
@figure("101_uml_sipp_classes", "BestFirstSearch, its environments and the safe-interval search (UML)", DOC3)
def uml_sipp_classes():
    d = Doc("101_uml_sipp_classes", "The search layer",
            "UML class diagram: BestFirstSearch is one function template that calls back into a SearchEnvironment; four "
            "file-local environments implement it, one per public search function. SafeIntervalEnvironment reads a "
            "SafeIntervalTable and searches State towards a Goal.")
    SIP, GEN, DAT, ST = T.green, T.teal, T.violet, T.amber
    base = uml_class(d, 0, 0, "SearchEnvironment<State, Cost, StateHash>", accent=GEN, abstract=True,
                     stereo="abstract · best_first_search.hpp", size=M,
                     methods=["+ GetNeighbors(state): vector<pair<State, Cost>> = 0",
                              "+ GetHeuristic(state): Cost   // zero by default",
                              "+ IsGoal(state): bool   // false by default",
                              "+ OnExpansion(state)   // no-op by default"])
    search = uml_class(d, base.x1 + 120, 0, "BestFirstSearch<Environment>", accent=GEN,
                       stereo="function template · best_first_search.hpp", size=M,
                       methods=["(source: const State&, environment: Environment&)",
                                "    : SearchResult<State>",
                                "  // A*: Fibonacci-heap open set, ties to larger g;",
                                "  // goal tested when popped; no reopening;",
                                "  // stops after kMaxExpansions = 5,000,000"])
    res = uml_class(d, search.x1 + 90, 0, "SearchResult<State>", accent=GEN, stereo="struct", size=M,
                    attrs=["+ path: optional<vector<State>>", "+ stats: SearchStats",
                           "    // discovered, expanded, lowered, open"])
    ry = max(base.y1, search.y1, res.y1) + 120
    envs = []
    x = 0
    for name, st, used, mem in (
            ("SafeIntervalEnvironment", "State = safe_interval_path_planning::State", "FindSafeIntervalPath",
             ["neighbours: traverse, wait then traverse,", "  wait for a lift goal", "heuristic: shortest_durations",
              "goal: at target and safe for ever"]),
            ("StaticPathEnvironment", "State = GarageGraph::Vertex", "FindPosePath",
             ["step: edge trapezoid, unloaded", "goal: the target vertex"]),
            ("TrayPathEnvironment", "State = {vertex, blocking trays so far}", "tray_path_search::FindPath, ...",
             ["step: trapezoid + 30 s per tray crossed", "goal: a GoalTest per function", "equal by vertex only"]),
            ("PoseUnderTrayEnvironment", "State = GaragePose", "FindReachablePosesUnderTrays",
             ["step: 1 s", "no goal: OnExpansion lists poses", "  under trays"])):
        b = uml_class(d, x, ry, name, accent=SIP if name.startswith("Safe") else GEN,
                      stereo=f"file-local · {st}", size=M, methods=[f"used by {used}"] + mem)
        envs.append(b)
        x = b.x1 + 40
    sy = max(b.y1 for b in envs) + 100
    se = envs[0]
    st = uml_class(d, 0, sy, "State", accent=SIP, stereo="safe_interval_path_planning.hpp", size=M,
                   attrs=["- source_, target_: Vertex   // equal when waiting", "- interval_: Interval",
                          "- predecessor_count_: size_t", "- entry_speed_: float",
                          "- wheel_mode_: TransitionType"],
                   methods=["+ Start(vertex, time, wheel_mode)  static", "+ operator==  // all but entry_speed_"])
    goal = uml_class(d, st.x1 + 40, sy, "Goal", accent=SIP, stereo="safe_interval_path_planning.hpp", size=M,
                     attrs=["- collision_id_: CollisionEntityId_t", "- target_: optional<Vertex>",
                            "- wait_duration_: optional<Duration>"],
                     methods=["+ Arrive(collision_id, target)  static", "+ Wait(collision_id, duration)  static"])
    sit = uml_class(d, goal.x1 + 40, sy, "SafeIntervalTable", accent=DAT, stereo="safe_interval_table.hpp", size=M,
                    attrs=["- vertex_intervals_: unordered_map<", "    pair<CollisionEntityId_t, Vertex>, SafeIntervals>",
                           "- edge_intervals_: unordered_map<", "    pair<CollisionEntityId_t, Edge>, SafeIntervals>",
                           "  // SafeIntervals = vector<Interval>, sorted;", "  // no entry = safe at all times"],
                    methods=["+ BlockInterval(id, location, blocked)", "+ FindSafeInterval(id, location, earliest,",
                             "      duration): optional<Interval>", "+ IsIntervalSafe(id, location, interval): bool",
                             "+ GetSafeIntervals(id, location)"])
    itv = uml_class(d, sit.x1 + 50, sy, "Interval", accent=DAT, stereo="interval.hpp", size=M,
                    attrs=["- begin_, end_: Timepoint  (system_clock)"],
                    methods=["+ From(begin)  static   // to Timepoint::max()", "+ GetDuration(), IsBefore(o),",
                             "  IsOverlapping(o)   // touching do not overlap",
                             "SubtractInterval(intervals&, removed)  free"])
    # relations
    connect(d, [(search.x0, search.y0 + 50), (base.x1, search.y0 + 50)], kind="dep", color=GEN, label="calls back",
            label_at=((search.x0 + base.x1) / 2, search.y0 + 36))
    connect(d, [(search.x1, search.y0 + 50), (res.x0, search.y0 + 50)], kind="dep", color=GEN, label="«return»",
            label_at=((search.x1 + res.x0) / 2, search.y0 + 36))
    bus = base.y1 + 50
    d.line(min(b.cx for b in envs), bus, max(b.cx for b in envs), bus, stroke=GEN, sw=1.4, layer="edges")
    for b in envs:
        connect(d, [(b.cx, b.y0), (b.cx, bus)], kind="line", color=GEN)
    connect(d, [(base.cx, bus), (base.cx, base.y1)], kind="real", color=GEN, label="implements",
            label_at=(base.cx + 50, (bus + base.y1) / 2))
    connect(d, [(se.x0 + 60, se.y1), (se.x0 + 60, st.y0)], kind="dep", color=SIP, label="State",
            label_at=(se.x0 + 90, (se.y1 + st.y0) / 2))
    yb = (se.y1 + sy) / 2
    connect(d, [(se.cx + 40, se.y1), (se.cx + 40, yb), (goal.cx, yb), (goal.cx, goal.y0)], kind="assoc", color=SIP,
            label="goal_", label_at=(goal.cx + 30, yb - 12))
    connect(d, [(se.x1 - 20, se.y1), (se.x1 - 20, yb + 20), (sit.cx, yb + 20), (sit.cx, sit.y0)], kind="assoc",
            color=DAT, label="safe_interval_table_ (AgvPlanner's copy)", label_at=(sit.cx, yb + 8))
    connect(d, [(sit.x1, sit.y0 + 60), (itv.x0, sit.y0 + 60)], kind="comp", color=DAT, mult_end="0..* per key")
    frame(d, title="The search layer: BestFirstSearch and its environments",
          subtitle="One A* template; each public search function builds its own file-local environment, which fixes "
                   "the state type, the step cost and the goal. Only SafeIntervalEnvironment knows about time.",
          badge_key="as-built",
          legend=[("box", SIP, "safe-interval search"), ("box", GEN, "generic search and static environments"),
                  ("box", DAT, "time and safety data"), ("real", GEN, "implements"), ("comp", DAT, "composition"),
                  ("assoc", T.fg2, "holds a reference"), ("dep", T.fg2, "calls, returns")],
          footnote="Abridged from best_first_search.hpp, safe_interval_path_planning.hpp and .cpp, safe_interval_table.hpp, "
                   "interval.hpp, static_path_planning.cpp, tray_path_search.cpp and agv_arrangement_under_trays.cpp "
                   "at main 067f83ae5.")
    return d


# --------------------------------------------------------------------------------------
# 102 — the timeline data model
# --------------------------------------------------------------------------------------
@figure("102_uml_timeline_data", "GarageTimeline, Trajectory and Motion (UML)", DOC3)
def uml_timeline_data():
    d = Doc("102_uml_timeline_data", "GarageTimeline, Trajectory and Motion",
            "UML class diagram of the timeline types: a GarageTimeline maps each entity to a Trajectory, a Trajectory is "
            "a vector of Motions in time order, and a Motion pairs tags and an Interval with a source and target pose and "
            "an optional typed state change.")
    DAT, MSG, SCH = T.violet, T.muted, T.sky
    gt = uml_class(d, 0, 0, "GarageTimeline", accent=DAT, stereo="garage_timeline.hpp", size=M,
                   attrs=["- trajectories_: TrajectoryMap", "    = unordered_map<GarageEntityId, Trajectory>",
                          "- initial_state_: DiscreteGarageState"],
                   methods=["+ GarageTimeline(initial_state, layout,", "      start_time = nullopt)",
                            "+ GetTrajectories(): (const) TrajectoryMap&",
                            "+ GetEndState(): stdx::Expected<DiscreteGarageState>"])
    fr = uml_class(d, 0, gt.y1 + 50, "free functions", accent=DAT, stereo="garage_timeline.hpp", size=M,
                   methods=["FindCollisions(trajectories, table)", "    : vector<pair<Motion, Motion>>",
                            "AreMotionsColliding(left, right, table): bool",
                            "IsBayReadyToRetrieve(motion): bool", "GetBayPose(layout, bay_id): Pose"])
    tr = uml_class(d, gt.x1 + 150, 0, "Trajectory", accent=DAT, stereo="trajectory.hpp", size=M,
                   attrs=["- motions_: vector<Motion>"],
                   methods=["+ Append(motion)   // throws unless it starts", "    // after the last one ends",
                            "+ RemoveLastMotion()", "+ IsEmpty(): bool",
                            "+ GetSpan(): optional<Interval>", "+ GetLastMotion(): const Motion&",
                            "+ GetMotions(): const vector<Motion>&"])
    mo = uml_class(d, tr.x1 + 150, 0, "Motion", accent=DAT, stereo="trajectory.hpp", size=M,
                   attrs=["- tags_: MotionTags", "- interval_: Interval", "- source_, target_: Pose   // equal for a stay",
                          "- state_change_: optional<StateChange>"],
                   methods=["+ Wait(tags, interval, pose | bay)  static",
                            "+ Traverse(tags, interval, source, target)  static",
                            "+ Lift(tags, interval, pose, is_raised)  static",
                            "+ OperateBay(tags, interval, change)  static",
                            "+ OperateEvCharger(tags, interval, change)  static",
                            "+ GetEntityId(), GetCollisionId(), GetEventId()",
                            "+ GetInterval(), GetSourcePose(), GetTargetPose()",
                            "+ GetOccupiedCell(): Pose | Edge",
                            "+ GetStateChange(), FindStateChange<Change>()",
                            "+ IsIdle(): bool   // no change, or unchanged"])
    ty = mo.y1 + 70
    tags = uml_class(d, mo.x0, ty, "MotionTags", accent=DAT, stereo="struct", size=M,
                     attrs=["+ entity_id: GarageEntityId", "+ collision_id: CollisionEntityId_t   // footprint",
                            "+ event_id: size_t = kNoEventId   // 999999"])
    itv = uml_class(d, tags.x1 + 40, ty, "Interval", accent=DAT, stereo="interval.hpp", size=M,
                    attrs=["- begin_, end_: Timepoint"],
                    methods=["+ IsBefore(o): end_ <= o.begin_", "+ IsOverlapping(o)"])
    sc = uml_class(d, mo.x0, tags.y1 + 40, "StateChange", accent=MSG, stereo="using · variant of ROS messages",
                   size=M, attrs=["AgvPoseChanged | AgvLiftChanged |", "BayStateChanged | VecsStateChanged"])
    sch = uml_class(d, tr.x0 - 40, tr.y1 + 150, "ScheduledMotions", accent=SCH,
                    stereo="scheduler · action_graph.cpp", size=M,
                    attrs=["std::set<ScheduledMotion, MotionScheduleOrder>",
                           "  // start, event id, then tie-breaks"],
                    methods=["CollectAndCollapseTrajectoryMotions(timeline, layout, all)",
                             "BuildActionDagFromMotions(all, ctx, ...)"])
    connect(d, [(gt.x1, gt.y0 + 60), (tr.x0, gt.y0 + 60)], kind="comp", color=DAT, mult_end="1 per entity",
            label="trajectories_", label_at=((gt.x1 + tr.x0) / 2, gt.y0 + 78))
    connect(d, [(tr.x1, tr.y0 + 60), (mo.x0, tr.y0 + 60)], kind="comp", color=DAT, mult_end="0..* in time order",
            label="motions_", label_at=((tr.x1 + mo.x0) / 2, tr.y0 + 78))
    connect(d, [(mo.x0 + 60, mo.y1), (mo.x0 + 60, tags.y0)], kind="comp", color=DAT, mult_end="1")
    connect(d, [(mo.x1 - 60, mo.y1), (mo.x1 - 60, ty - 30), (itv.cx, ty - 30), (itv.cx, itv.y0)], kind="comp",
            color=DAT, mult_end="1")
    connect(d, [(mo.x0, mo.y1 - 20), (mo.x0 - 30, mo.y1 - 20), (mo.x0 - 30, sc.cy), (sc.x0, sc.cy)], kind="comp",
            color=MSG, mult_end="0..1", label="state_change_", label_at=(mo.x0 - 30, sc.cy - 40))
    connect(d, [(sch.x1, sch.cy), (sch.x1 + 60, sch.cy), (sch.x1 + 60, mo.y1 - 60), (mo.x0, mo.y1 - 60)], kind="dep",
            color=SCH, label="copies motions with a state change", label_at=(sch.x1 + 60, sch.y0 - 20))
    frame(d, title="GarageTimeline, Trajectory and Motion",
          subtitle="What the motion planner reads and returns. Each entity has one Trajectory; a Trajectory only grows at "
                   "the end and refuses a motion that starts too early. The scheduler then merges every trajectory "
                   "into one ordered set to build the action DAG.",
          badge_key="as-built",
          legend=[("box", DAT, "motion_planner type"), ("box", MSG, "ROS message types"),
                  ("box", SCH, "scheduler (Action graph tab)"), ("comp", DAT, "composition (owns)"),
                  ("dep", T.fg2, "dependency")],
          footnote="Abridged from garage_timeline.hpp, trajectory.hpp and interval.hpp; ScheduledMotions and "
                   "MotionScheduleOrder are in the scheduler's action_graph.cpp. main 067f83ae5.")
    return d

