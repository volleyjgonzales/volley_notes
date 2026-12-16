"""Tray-assignment helpers drawn the same way as the job figures: ChooseEmptyTray (empty_tray.cpp) and
AssignDestinationAndUnblockingMoves (tray_assignment.cpp) with ChooseTrayParkingPlan and FindTrayParkingPlan
(src/task_planning/tray_assignment/)."""
from __future__ import annotations

import fig_jobs as J
from components import label_pill, num_badge
from facility import STALL_L, STALL_W
from fig_jobs import (GENERAL, TRAY, BAYC, _EV_STEP, _intent, bay_pill, ghost, job_figure)
from registry import figure
from theme import T

DOC1 = "01-software-background.html"

LEGEND = [("box", TRAY, "TrayMove"), ("dashbox", TRAY, "event before the call (blank shown as ?)"),
          ("arrow", TRAY, "edge added by the call"), ("ring", T.fg2, "? = blank field")]


def ring(d, m, nid, color, *, w=None, h=None, dx=0, dy=0):
    """Transient highlight ring around a node / stall."""
    x, y = m.P(nid)
    w = w or STALL_L * m.s - 2
    h = h or STALL_W * m.s - 2
    d.rect(x + dx - w / 2, y + dy - h / 2, w, h, rx=8, fill="none", stroke=color, sw=2.4, dash="4 3", layer="top")


def xmark(d, m, nid, color=T.red, *, dx=0, dy=0):
    x, y = m.P(nid)
    x, y = x + dx, y + dy
    d.circle(x, y, 9, fill=T.bg_deep, stroke=color, sw=1.6, layer="top")
    d.line(x - 4, y - 4, x + 4, y + 4, stroke=color, sw=2, layer="top")
    d.line(x - 4, y + 4, x + 4, y - 4, stroke=color, sw=2, layer="top")


def wave(d, m, nid, n, *, dx=0, dy=-18, color=T.sky):
    x, y = m.P(nid)
    d.circle(x + dx, y + dy, 9, fill=T.bg_deep, stroke=color, sw=1.4, layer="top")
    d.text(x + dx, y + dy + 0.5, str(n), size=10, family="mono", weight=700, fill=color, anchor="middle",
           layer="top")


# --------------------------------------------------------------------------------------
@figure("55_assign_tray_id_empty", "ChooseEmptyTray", DOC1)
def assign_tray_id():
    GENERAL["55_assign_tray_id_empty"] = [
        "AssignTrays meets a move with no tray. It must at least say where the tray should go (without a "
        "destination there is nothing to search from); AssignTrays then asks the free function ChooseEmptyTray.",
        "The destination must be a vertex of the motion graph. The search starts there and grows outward, because "
        "the question is 'which empty tray is closest to where it is needed?'.",
        "Build the traversability mask for a tray footprint that lets the search pass every AGV and every mobile "
        "tray. Trays held in bays that are not ready to retrieve, and trays standing in any other bay, are immobile: "
        "the search neither passes nor takes them.",
        "Run the search. The environment's goal is a node that holds a tray with no payload. Each edge costs its "
        "trapezoid time plus 30 s for every tray it crosses, so a near tray behind blockers can lose to a farther one.",
        "If no empty tray is reachable, the whole tray assignment fails with this message.",
        "Take the tray on the node the search reached. ChooseEmptyTray changes nothing: it only reads the state.",
        "Avoid a pointless rotation: if the tray already sits on the same axis as the destination heading, the "
        "chosen destination keeps the tray's heading.",
        "Return the choice as a plain TrayChoice. AssignTrays writes it into its copy of the event (made by "
        "CopyInputPlan on entry; no event or edge is added) and runs the blocking-tray loop for it like any other "
        "complete move.",
    ]

    def draw(d, m, sc):
        # steps: 0 start, 1 dest check + call, 2 start vertex, 3 filter, 4 search, 5 fail check (skipped),
        # 6 tray chosen, 7 heading check, 8 return + written by the caller; then the playback steps
        PE = J._PLAN_END
        _EV_STEP[2] = 8                       # the "after" box appears when AssignTrays writes the choice
        bay_pill(d, m, 21, "B21 READY_TO_RETRIEVE (empty)")
        sc.tray("T23 (empty)", 23, emphasis=True, chip_pos="bl")
        sc.tray("T15 (empty)", 15, chip_pos="bl")
        sc.tray("T17", 17, payload=True, chip_pos="bl")
        sc.tray("T19", 19, payload=True, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        sc.tray("T24", 24, payload=True, chip_pos="bl")
        sc.agv("AGV-1", 27, heading=90, label_side="above")   # invented: the helper assigns no AGV
        bx, by = m.P(21)
        with d.at(0, 7):                      # the blank: which tray? (written by AssignTrays at step 8)
            d.circle(bx + 40, by + 34, 12, fill=T.bg_deep, stroke=TRAY, sw=2, layer="top")
            d.text(bx + 40, by + 34.5, "?", size=14, family="mono", weight=700, fill=TRAY, anchor="middle",
                   layer="top")
            label_pill(d, bx + 58, by + 34, "tray_id ? -> B21", color=TRAY, size=10, anchor="start", bg=T.bg_deep,
                       border=TRAY)
        with d.only(1):                       # dest is set
            ring(d, m, 21, T.green, w=STALL_L * m.s - 20, h=STALL_W * m.s - 14)
            label_pill(d, bx + 58, by - 30, "dest {node_id: 21, heading: -90}", color=T.green, size=10,
                       anchor="start", bg=T.bg_deep, border=T.green)
        with d.at(2, PE):                     # start vertex
            wave(d, m, 21, 0, dx=40)
        with d.only(2):
            label_pill(d, bx + 58, by - 30, "start = B21 (dest pose)", color=T.sky, size=10, anchor="start",
                       bg=T.bg_deep, border=T.sky)
        with d.only(3):                       # filter: trays and AGVs are not obstacles
            for nid in (23, 15, 17, 19, 20, 24):
                ring(d, m, nid, T.sky)
            x, y = m.P(19)
            label_pill(d, x, y, "trays + AGVs left out: not obstacles", color=T.sky, size=10, bg=T.bg_deep,
                       border=T.sky)
        with d.at(4, PE):                     # search: order the nodes are reached
            wave(d, m, 41, 1)
            wave(d, m, 22, 2, dx=18)
            wave(d, m, 25, 3, dx=18)
            wave(d, m, 18, 3, dx=18)
            wave(d, m, 23, 3, dx=-40, dy=-26, color=T.green)
            x, y = m.P(23)
            label_pill(d, x + 20, y - 66, "goal: tray without payload", color=T.green, size=10, anchor="middle",
                       bg=T.bg_deep, border=T.green)
        with d.only(4):                       # candidates considered
            ring(d, m, 23, T.green)
            x, y = m.P(15)
            label_pill(d, x, y - 14, "also empty, farther: not reached", color=T.muted, size=10, bg=T.bg_deep,
                       border=T.faint)
        with d.at(6, PE):                     # tray id written: T23 -> B21
            _intent(d, m, 23, 21, 1, TRAY, bend=0.3, dst_off=(40, 0), num_t=0.55)
        with d.only(6):
            ring(d, m, 23, TRAY)
        with d.only(7):                       # heading check
            ring(d, m, 23, T.fg2)
            x, y = m.P(23)
            label_pill(d, x, y + 16, "T23 faces 90 = dest axis: keep", color=T.fg2, size=10, bg=T.bg_deep,
                       border=T.fg2)
        with d.at(8, PE):                     # next: blocking-tray loop on T23's path
            m.route([23, 22, 41, 21], T.sky, sw=2, dash="2 4", offset=(0, 12), head=True)
            x, y = m.P(41)
            label_pill(d, x - 20, y + 30, "next: blocking-tray loop on this path", color=T.sky, size=10,
                       bg=T.bg_deep, border=T.sky)

    return job_figure(
        "55_assign_tray_id_empty", code_header="code (tray assignment)", heading="ChooseEmptyTray: which empty tray?",
        subtitle="A READY_FOR_INSERT job asked for 'an empty tray into bay B21' without saying which. This free "
                 "function searches outward from the bay for the nearest tray without a payload and returns it; "
                 "the caller writes it into the event.",
        req=[("call", "ChooseEmptyTray(services, state.working_state,\n  move->GetDestination().value())"),
             ("services", "const GarageServices&: graph, collisions, costs, layout"),
             ("state", "const DiscreteGarageState&: the garage after all earlier events"),
             ("destination", "GaragePose {node_id: 21, heading: -90}, from the TrayMove"),
             ("", "  created by ExpandReadyForInsertJob (job 0)"),
             ("called from", "AssignTrays, AssignTraysToBayFillMoves"),
             ("returns", "stdx::Expected<TrayChoice>: {tray_id, destination}")],
        request_title="Input", region="qa", draw_map=draw,
        map_caption="search from B21 outward; numbers = order the nodes are reached (illustrative)",
        events=[("TrayMove", "tray_id ? -> {node_id: 21, heading: -90}", 0, "optional", "before: tray id blank"),
                ("TrayMove", "tray_id 23: P23 -> {node_id: 21, heading: 90}", 0, "solid", "after: the plan's copy of the event, tray id and heading set")],
        edges=[],
        events_title="The event, before and after", events_sub="no events or edges are added by this helper",
        steps=[
            ("// AssignTrays\nif(!move->GetDestination()) return Unexpected(\n  \"Can't resolve a tray move with no tray id or dest\");\n"
             "choice_or = ChooseEmptyTray(services, ..., dest)",
             "dest = {node_id: 21, heading: -90}, the bay's inbound pose (heading 90, faces_reciprocal: true).", "call", "call"),
            ("motion_graph.GetVertexFromPose(dest)\n  else Unexpected(\"Tray pose does not\n  exist in garage graph\")",
             "The vertex for {node_id: 21, heading: -90} exists.", "start = B21", "ok"),
            ("immobile = CollectTraysHeldInBays(working_state)\n  + trays in bays other than dest;\n"
             "mask = BuildImmobileTrayMask(TRAY,\n  working_state, immobile)",
             "No tray stands in a bay here, so every tray and every AGV is passable.", "mask",
             "ok"),
            ("tray_to_use_opt = tray_path_search::\n  FindNearestEmptyTray(inputs, dest)\n"
             "  // BestFirstSearch from dest outward",
             "Reached in order: W41, W22, then W25, W18 and P23. P23 holds T23, which carries no car.",
             "found P23", "ok"),
            ("if(!tray_to_use_opt)\n  return stdx::Unexpected(\"Failed to find empty tray ...\")", "A tray was found.",
             "skipped", "skip"),
            ("tray_to_use = tray_to_use_opt.value();\nchosen_destination = destination",
             "T23 is the choice. Nothing is written yet.", "tray = 23", "ok"),
            ("if IsSameOrOppositeHeading(tray.heading, dest.heading)\n  && the destination is a layout node:\n"
             "  chosen_destination.heading = tray.heading",
             "T23 faces 90, the reverse of the destination's -90: the destination takes 90, saving a rotation.",
             "heading = 90", "ok"),
            ("return TrayChoice{.tray_id = 23,\n  .destination = chosen_destination};\n"
             "// AssignTrays: move->SetTrayId(...); move->SetDestination(...)",
             "The event now reads T23: P23 -> B21. Next: the blocking-tray loop for T23's path to B21.",
             "tray, dest set", "event"),
        ],
        notes=[("Why the destination is the start", "The job knows where a tray is needed but not which tray is "
                "best. Searching from the destination finds the closest candidate, so the AGV carries an empty tray "
                "as short a way as possible.", T.sky),
               ("Not reserved", "Nothing marks T23 as taken. Later moves see it in B21 because AssignTrays "
                "applies each move to working_state before the next event.", T.amber),
               ("Same function, two callers", "ExpandReadyForInsertJob calls it early through AssignTraysToBayFillMoves "
                "(best effort: a failure defers the move); AssignTrays calls it for every move still blank, with the "
                "full picture of all jobs.",
                T.border)],
        legend_override=LEGEND, bw=330)


# --------------------------------------------------------------------------------------
@figure("56_assign_dest_untargeted", "AssignDestinationAndUnblockingMoves", DOC1)
def assign_dest():
    GENERAL["56_assign_dest_untargeted"] = [
        "A move without a destination names its tray (a move without one got it from ChooseEmptyTray first), "
        "and that tray must exist in the current garage.",
        "Build the ParkingRequest: a tray with a car must end at a heading that allows a fast retrieve later; AGVs "
        "with moves still ahead in the DAG may not be evicted. The hooks lend the free-charger search and the "
        "eviction-order check, which need the stage's input (the AGV keep-out mask) and its plan's DAG.",
        "Ask the free function ChooseTrayParkingPlan for a plan. It calls FindTrayParkingPlan; steps 4 to 7 happen "
        "inside that, on a private copy of the garage.",
        "Search outward from the tray for the cheapest free parking node. The search may path through other "
        "trays; it returns the spot and the trays in the way. The nodes on that path (except the spot itself) "
        "become off-limits for blockers.",
        "Find a new spot for the first blocker that can be resolved. If that spot is blocked too, recurse into "
        "FindTrayParkingPlan with the root tray marked immobile. If no parking is reachable, try a waypoint "
        "stash (tier 2).",
        "Record the blocker's move as a PlannedTrayMove and apply it to the private copy, so the next search sees "
        "the new layout.",
        "Search again for the root tray. Repeat until a spot with nothing in the way is found, or fail. A waypoint "
        "destination would make ChooseTrayParkingPlan try to evict parked AGVs, and so would a stall that parked AGVs "
        "keep out of reach; P23 is a stall reachable past every AGV, so neither applies.",
        "ChooseTrayParkingPlan sets the parking heading (ResolveTrayParkingPose: an empty tray keeps its axis, a "
        "loaded tray takes the retrieval heading) and returns the plain plan. The caller writes the destination "
        "into the plan's copy of the event.",
        "TrayDagWriter::EmitMoveChain turns the planned moves into events: apply each, add it to the plan's DAG, chain "
        "them in order and per tray, order each after earlier occupants of its occupied poses and record them "
        "and its source in occupancy_history.",
        "CommitRootMove orders the root move after the earlier occupants of its destination and source, records "
        "its source and the plan's route in occupancy_history, applies it, makes it wait for the last planned move "
        "and chains it per tray.",
        "Return. AssignTrays skips its main blocking-tray loop for this event (continue), because its "
        "blockers were handled here.",
    ]

    def draw(d, m, sc):
        # steps: 0 start, 1 tray check, 2 request, 3 call ChooseTrayParkingPlan, 4 1st search, 5 blocker resolution,
        # 6 record + apply to private copy, 7 search again, 8 dest set, 9 blocker events, 10 root move, 11 return;
        # then the playback steps
        PE = J._PLAN_END
        _EV_STEP.clear()
        _EV_STEP.update({2: 9, 3: 10})        # event 2 at row 9; the 'after' event and its edge at row 10
        sc.tray("T21 (empty)", 21, emphasis=True, chip_pos="tr")
        with d.at(0, PE):
            bay_pill(d, m, 21, "B21: tray must leave")
        sc.tray("T23 (empty)", 23, chip_pos="bl")
        sc.tray("T9 stash", 25, chip_pos="bl")
        sc.tray("T19", 19, payload=True, chip_pos="bl")
        sc.tray("T15", 15, chip_pos="bl")
        sc.tray("T17", 17, payload=True, chip_pos="bl")
        sc.tray("T20", 20, payload=True, chip_pos="bl")
        sc.agv("AGV-1", 26, heading=90, label_side="below")   # invented: the helper assigns no AGV
        bx, by = m.P(21)
        with d.at(0, 7):                      # the blank destination
            _intent(d, m, 21, None, 1, TRAY, src_off=(40, 10), q_off=(70, 60), num_t=0.5)
        with d.only(1):
            ring(d, m, 21, T.green, w=STALL_L * m.s - 20, h=STALL_W * m.s - 14)
        with d.only(2):
            label_pill(d, bx - 30, by + 40, "T21 empty: any heading", color=T.green, size=10, anchor="start",
                       bg=T.bg_deep, border=T.green)
        b = m.box
        with d.at(3, 7):                      # FindTrayParkingPlan works on a private copy
            d.rect(b.x0 + 4, b.y0 + 4, b.w - 8, b.h - 8, rx=9, fill="none", stroke=T.teal, sw=2, dash="8 5",
                   layer="top")
            label_pill(d, b.x1 - 14, b.y1 - 18, "inside FindTrayParkingPlan: private copy of the garage",
                       color=T.teal, size=10, anchor="end", bg=T.bg_deep, border=T.teal)
        with d.at(4, PE):                     # tier-1 search: P24, T23 in the way
            m.route([21, 41, 22, 23, 24], T.red, sw=2.5, dash="3 4", offset=(0, -10), num=1, num_at=1)
            x, y = m.P(24)
            label_pill(d, x, y - 30, "1st search: P24, T23 in the way", color=T.red, size=10, bg=T.bg_deep,
                       border=T.red)
        with d.only(4):
            ring(d, m, 23, T.red)
            ring(d, m, 25, T.amber, w=STALL_L * m.s - 30)
        with d.at(5, 6):                      # off-limits for the blocker
            for nid, dx in ((41, 0), (22, 0), (23, -60)):
                xmark(d, m, nid, dx=dx, dy=18)
            x, y = m.P(22)
            label_pill(d, x - 12, y + 40, "off-limits for T23", color=T.red, size=10, anchor="end", bg=T.bg_deep,
                       border=T.red)
        with d.at(5, PE):                     # blocker pushed one stall deeper
            _intent(d, m, 23, 24, 2, TRAY, bend=0.35, num_t=0.5, src_off=(20, 8), dst_off=(-20, 8))
        with d.at(6, 8):                      # applied to the private copy only
            ghost(d, m, 24, "")
            gx, gy = m.P(24)
            d.text(gx + 22, gy + 26, "T23 (private copy)", size=10.5, family="mono", fill=TRAY, anchor="middle", halo=T.bg_deep,
                   halo_w=3)
        with d.at(9, PE):                     # applied to working_state as event 2
            ghost(d, m, 24, "")
            gx, gy = m.P(24)
            d.text(gx + 22, gy + 26, "T23 after event 2", size=10.5, family="mono", fill=TRAY, anchor="middle", halo=T.bg_deep,
                   halo_w=3)
        with d.only(7):                       # second search: P23, nothing in the way
            m.route([21, 41, 22, 23], T.green, sw=2.5, dash="3 4", offset=(0, 10))
            ring(d, m, 23, T.green)
            x, y = m.P(23)
            label_pill(d, x, y - 30, "2nd search: P23 free", color=T.green, size=10, bg=T.bg_deep,
                       border=T.green)
        with d.at(8, PE):                     # destination written
            _intent(d, m, 21, 23, 3, T.green, bend=-0.22, src_off=(40, 10), dst_off=(-30, 12), num_t=0.6,
                    dash=None)
        with d.only(8):
            x, y = m.P(23)
            label_pill(d, x - 85, y - 30, "dest {node_id: 23, heading: 90}", color=T.green, size=10, anchor="start",
                       bg=T.bg_deep,
                       border=T.green)
        with d.only(11):
            label_pill(d, bx - 30, by + 40, "main blocking-tray loop skipped", color=T.fg2, size=10, anchor="start",
                       bg=T.bg_deep, border=T.fg2)

    return job_figure(
        "56_assign_dest_untargeted", code_header="code (tray assignment)", heading="AssignDestinationAndUnblockingMoves: where should this tray go?",
        subtitle="A RETRIEVE job planned 'empty tray T21 out of bay B21' without saying where. This file-local "
                 "function of tray_assignment.cpp asks the module for a parking plan, which may first move other "
                 "trays out of the way, then turns the plan into events in the stage's copy of the DAG.",
        req=[("call", "AssignDestinationAndUnblockingMoves(services, input,\n  state, move, logger)"),
             ("move", "const std::shared_ptr<TrayMove>&: the plan's copy,\n  tray 21, dest ?"),
             ("", "  (created by ExpandRetrieveJob)"),
             ("input", "const Input&: unevictable_agvs, keep_out_masks"),
             ("state", "TrayAssignmentState&: CHANGED"),
             ("", "  .plan: event_dag, first_event_by_tray,\n  agv_evictions, last_event_by_entity"),
             ("", "  .working_state: moves are applied"),
             ("", "  .occupancy_history: who used which pose"),
             ("", "  .last_event_by_tray: per-tray chain"),
             ("returns", "stdx::Result")],
        request_title="Input", region="qa", draw_map=draw,
        map_caption="1 = first search result, 2 = blocker pushed deeper, 3 = final destination (illustrative)",
        events=[("TrayMove", "T21: B21 -> ?", 0, "optional", "before: destination blank"),
                ("TrayMove", "T23: P23 -> P24", 0, "solid", "NEW: blocker move, job_index 0"),
                ("TrayMove", "tray_id 21: B21 -> {node_id: 23, heading: 90}", 0, "solid", "after: same event as 1, dest set")],
        edges=[(2, 3, "chain", "tray", "AddDependency(last_move, event)")],
        events_title="The DAG, before and after",
        events_sub="one new event and one new edge (plus any occupancy edges)",
        steps=[
            ("tray_id = move->GetTrayId().value();\ntray_opt = state.working_state.GetTray(tray_id)",
             "T21 is in B21.", "passes", "ok"),
            ("request = ParkingRequest{.tray_id = 21,\n  .unevictable_agvs = AGVs with pending moves,\n"
             "  .is_retrieval_heading_enforced = has payload};\nhooks = {free_chargers_fn, eviction_order_check_fn}",
             "T21 is empty, so the retrieval heading is not enforced. is_waypoint_stash_allowed keeps its default, "
             "true.", "request", "ok"),
            ("parking_plan_or = ChooseTrayParkingPlan(services,\n  state.working_state, request, hooks)\n"
             "  -> FindTrayParkingPlan(services, state, request)",
             "Both are free functions in the tray_assignment module.", "call", "call"),
            ("FindDestinationForRootTray(services, working_state,\n  request, collision_id)   // tier 1 first",
             "Every free spot near B21 is boxed in. Suppose the search returns P24 via P23, with T23 in the way "
             "(T9 sits on the W25 route).", "P24, 1 blocker", "ok"),
            ("FindBlockingTrayResolution(services, working_state,\n  request, T23, illegal_poses)",
             "W41, W22 and P23 are now off-limits for T23, but the target P24 is allowed: T23 can move one step "
             "deeper.", "T23 -> P24", "ok"),
            ("blocker_move = PlannedTrayMove{23, P24,\n  .occupied_poses = T23's path};\n"
             "ApplyTrayMove(private copy, blocker_move);\nrequired_moves.push_back(blocker_move)",
             "P23 is free in the private copy.", "recorded", "ok"),
            ("loop: FindDestinationForRootTray(...) again\n  no blocking trays -> return TrayParkingPlan{\n"
             "  P23, route, required_moves}; not a waypoint and\n  reachable (AreTrayMovesReachable): no eviction",
             "The best spot is now P23, with nothing in the way. The plan carries the route the search found.",
             "dest = P23", "ok"),
            ("plan.destination = ResolveTrayParkingPose(...);\n// AssignDestinationAndUnblockingMoves:\n"
             "move->SetDestination(parking_plan.destination)",
             "T21 is empty: it keeps its axis. T21 faces 90 and so does P23.", "dest set", "event"),
            ("writer.EmitMoveChain(parking_plan.tray_moves, job_index,\n  agv_moves, ChainKind::PARKING_PLAN)\n"
             "  // apply, AddEvent, chain, ChainTrayEvent,\n  // OrderAfterPriorOccupants + AddOccupant",
             "Adds event 2, T23: P23 -> P24. plan.first_event_by_tray[23] = event 2.", "adds 1 event", "event"),
            ("writer.CommitRootMove(event, 21, root_occupancy,\n  {last planned move})\n"
             "  // occupancy edges and records, apply,\n  // AddDependency, ChainTrayEvent",
             "Edge event 2 -> event 3: T23 must be gone before T21 arrives. Event 3 also waits for earlier "
             "occupants of P23 and B21, and records B21 and its route to P23.",
             "adds edges", "event"),
            ("return {};   // AssignTrays: continue", "The main blocking-tray loop is skipped "
             "for this event.", "success", "ok"),
        ],
        notes=[("Why 'push deeper'", "The code comment in FindTrayParkingPlan: 'One blocker at a time, then "
                "re-search: pushes blockers deeper instead of across the garage.' Here the blocker moves one stall "
                "and the root tray takes its place.", T.green),
               ("Plan, then write", "Steps 3 to 7 only read: FindTrayParkingPlan works on its own copy and returns "
                "plain data. Step 8 writes the destination into the event; steps 9 and 10 apply the same moves to "
                "the stage's working_state and write the stage's copy of the DAG.",
                T.sky),
               ("Waypoint stash", "If no parking spot is reachable at all, tier 2 may return a waypoint (T9 on W25 "
                "is such a leftover); ChooseTrayParkingPlan then tries to evict parked AGVs to chargers first. A "
                "later CLEAN_GARAGE job puts stashed trays back.", T.amber)],
        legend_override=LEGEND, bw=330)
