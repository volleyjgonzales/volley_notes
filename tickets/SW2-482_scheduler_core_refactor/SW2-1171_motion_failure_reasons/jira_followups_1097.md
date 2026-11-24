# Follow-up tickets for #1097 (drafted 2026-11-20, revised after the Codex review)

Created 2026-11-20 after a Jira search found no existing ticket for any of them: F = SW2-1343, G = SW2-1344, I = SW2-1345, K = SW2-1346 (summary widened to its three gaps), L = SW2-1347, M = SW2-1348. All Task, parent SW2-482, assignee Jon, label Scheduler_and_Dispatcher, Relates SW2-1171; plus 1343 Relates 1209/1309/1318, 1344 Relates 1219/1332, 1345 Relates 1252, 1346 Relates 1343/1309, 1348 Relates 1343. H fixed in #1097; J held.

The six items dropped from the #1097 description's "Not in this PR". All tickets: Task, parent SW2-482, assignee Jon, label `Scheduler_and_Dispatcher`.

Evidence: Jon/Claude read the code on `0b38f4f25` (#1097 head). The Codex review reproduced F, G, H and K with scratch tests in the dev container (not in the repo) and passed the eight existing event-planner tests; scheduler recordings and hardware were not run. F, G, H and K are also on `main` (`932080264`), but #1097 rewrites the files they touch, so each fix goes on top of #1097.

## Plan

| Draft | Recommendation | Links (all "Relates") | Overlap to note in the ticket |
|---|---|---|---|
| F wheel turn not checked or reserved | File | SW2-1171; SW2-1209 (possible cause, not confirmed) | SW2-1309, SW2-1318 change the same search functions |
| G tray moves timed at unloaded speeds | File | SW2-1171, SW2-1219 (#1080 cost tuning), SW2-1332 | Re-recording plans; SW2-1332 passes edge durations to the static search |
| H destination outside the graph succeeds | Fixed in #1097 (proposed 4th commit); not filed | — | — |
| I planning inputs nullable | File, low priority | SW2-1252, SW2-1171 | None |
| J repeated reservations | Hold; do not file now | (SW2-1340, SW2-1338 if filed later) | SW2-1340 adds a per-VRC reservation input next to `BuildEventReservations`; decide with that design |
| K wait step misses windows that work (exact fit, VRC gate time, arrival blocked) | File (extended with the #1097 review) | SW2-1171 | Same function as F and SW2-1309 |
| L setup errors throw instead of naming the event | File | SW2-1171 | None |
| M final collision check ignores initial motions | File, low priority | SW2-1171 | Reservation of initial motions is fixed in #1097 (4th commit) |

Other open work checked (2026-11-20):
- Jira (open SW2 tickets on the motion planner, reservations, wheel turns, loaded speeds, SIPP): none already covers F to K. SW2-1309 (flat step cost), SW2-1317 (search stop reason) and SW2-1318 (dominance) touch the same search but other rules. SW2-1338 to SW2-1341 (VRC carriage reservations) touch the event planner's reservations.
- Branches: `jmg/SW2-1309/sipp-flat-step-cost` (local only, not pushed; the same commit is on the `test/arkona-*` branches) edits `AddTraversalNeighbors` and `AddWaitForTraversalNeighbors` on the old search, so it must be ported onto #1097 and will meet F and K there. No other branch or open PR touches these files.
- Order: #1085, then #1097, then SW2-1309's port; F and K after or together with it.

---

## Draft F

Summary: Motion planner: the time an AGV spends turning its wheels is neither checked nor reserved

**Issue**
When an AGV changes wheel mode before a move (between driving and strafing, or between driving and rotating, either way), the timed route search adds a wheel turn of 1.75 s (`params.yaml`). It checks that the edge and the next position are free as if the move started at once (`FindEarliestTraversal`), then shifts the move later by the turn without checking again (`AddTraversalNeighbors` in `safe_interval_path_planning.cpp`). Nothing checks that the AGV may stay where it is during the turn, or that the edge and the next position are free for the shifted move. The turn is also not recorded as a motion: it is a gap between two motions, so other AGVs' searches do not reserve the position for it, and the planner's final collision check (`FindCollisions` in `EventTrajectoryPlanner::Plan`) has nothing to check. A shifted move that overlaps another AGV's motion is rejected by that final check as "Proposed solution contains collision", which fails the whole plan. This may explain SW2-1209 (same message), but that is not confirmed. The same gap exists on main.

**Reproduction**
One drive edge allowed, the AGV starting in strafe mode. Reserve the start pose from 0.5 s after the start, and the edge from the arrival time the move would have without a turn. The search still returns the move, shifted by 1.75 s: the turn overlaps the start pose's reservation and the move overlaps the edge's.

**Proposed fix**
Require the start position to be free through the turn, check the edge and the arrival for the shifted interval, and record the turn as a motion so later searches reserve it and the final check sees it.

**Scope**
Motion planner (`src/planner/motion_planner`): `safe_interval_path_planning.cpp` (`FindEarliestTraversal`, `AddTraversalNeighbors`), and the conversion of a found path to a trajectory (`safe_interval_agv_planner.cpp`). Builds on #1097 (SW2-1171). SW2-1309 (flat step cost) and SW2-1318 change the same functions; whichever lands second adapts.

**Tests**
Search test with the reproduction above: the search waits or takes another route. Event planner test: two AGVs, one turning its wheels where the other passes; the plan has no overlap. Recorded scenarios with `SCHEDULER_CHECK_RECORDINGS=1`: changed plans are reviewed and re-recorded.

---

## Draft G

Summary: Motion planner: a tray move is planned at the speeds of an AGV without a tray

**Issue**
The timed route search times every move as if the AGV carried nothing: edge durations are computed unloaded (`ComputeEdgeDurations` in `static_path_planning.cpp`) and runs are timed with `is_agv_loaded=false` (`safe_interval_path_planning.cpp`). An AGV carrying a tray drives slower (`MotionCostParams`: 0.8 m/s instead of 1.0 when driving, 0.32 instead of 0.4 when strafing, 0.136 instead of 0.17 rad/s when rotating), and the AGV's orders apply that lower limit when it is lifted (`order.cpp` in agvhito). So a tray move's planned motions end before the AGV finishes them, and the reservations other AGVs plan around end too early. AGV assignment already times loaded moves (`ComputePathDuration` takes `is_agv_loaded`). The difference is smaller on restricted edges and short, acceleration-limited moves, where both limits can give the same time. The same code is on main; SW2-1219 (#1080) tuned the speeds but did not change this.

**Reproduction**
One unrestricted drive edge, with a tray on the AGV: the search plans 9.695 s, the unloaded time; the cost model gives 9.875 s loaded.

**Proposed fix**
Tell the search whether the AGV carries a tray, and time its edges and runs with the loaded limits (a loaded edge duration table, or timing the edge in the search).

**Scope**
Motion planner (`src/planner/motion_planner`): `safe_interval_path_planning.cpp`, `static_path_planning.cpp` (edge durations) and the event planner, which knows whether the AGV is loaded. Builds on #1097 (SW2-1171). SW2-1332 passes the precomputed edge durations to the static route search, so it should use the same loaded/unloaded choice.

**Tests**
A loaded move on a speed-limited edge and on a continuous run of several edges matches the cost model's loaded time. Tray moves get longer, so recorded scenarios change: review and re-record them with `SCHEDULER_CHECK_RECORDINGS=1`.

---

## Draft H

Summary: Motion planner: a move to a pose that is not in the motion graph succeeds without moving

**Issue**
When an AGV move's or tray move's destination is not in the motion graph, the AGV planner (`ArriveGoal` in `safe_interval_agv_planner.cpp`) plans to a goal that any position where the AGV can stay satisfies (`Goal::RestAnywhere`). That includes where it already is, so the plan succeeds and the event's change is applied to the planned state, while the planned motions never reach the destination. The old planner did the same. The scheduler is not expected to create such an event; if it does, the plan and what the AGV does disagree.

**Reproduction**
`triple_pick_lot` fixture: AGV 1 from `6@0` to `6@45`, which has no graph vertex. The plan succeeds and the AGV's trajectory ends at `6@0`.

**Proposed fix**
Fail the event with a reason that names the event and the missing pose, the way #1097 reports other events the planner cannot plan, and remove `Goal::RestAnywhere`. For a tray move the pose to name is the AGV pose derived from the tray's destination.

**Scope**
Motion planner (`src/planner/motion_planner`): `safe_interval_agv_planner.cpp`, `Goal` in `safe_interval_path_planning.hpp`, and the event planner's error path. Builds on #1097 (SW2-1171).

**Tests**
Event planner tests: an AGV move and a tray move to a pose outside the graph each fail the plan with the event and the pose in the reason. Recorded scenarios unchanged with `SCHEDULER_CHECK_RECORDINGS=1`.

---

## Draft I

Summary: Motion planner: planning inputs can be left empty and fail only when first used

**Issue**
`PlanningInputs` (`planning_inputs.hpp`, added in #1085) holds the motion graph, collision table and the two duration tables as pointers that default to null. Nothing checks them when planning starts, so a caller that leaves one out fails deep in the search on first use. The scheduler fills all four today, so this is about the interface, not a current failure. The timed route search's own callers (tests) use the graph and duration tables but not the collision table.

**Proposed fix**
Require the inputs at the planner's entry points: references with deleted copy and move assignment, as `tray_path_search::Inputs` does in #1085, or one check at entry that names the missing input. Keep direct callers of the timed route search from having to supply a collision table they do not use.

**Scope**
Motion planner (`planning_inputs.hpp` and its users) and the scheduler's call in `Scheduler::PlanMotions`. Builds on #1085 (SW2-1252) and #1097 (SW2-1171).

**Tests**
Compile-time with references, or a test that a missing input fails with its name. No change in results: recorded scenarios unchanged with `SCHEDULER_CHECK_RECORDINGS=1`.

---

## Draft J (hold; not to file now)

Summary: Motion planner: each AGV event re-reserves motions already reserved for the whole plan

**Finding**
`Commit` reserves each committed motion for the other AGVs for the rest of planning. Before each AGV event, `BuildEventReservations` copies the other entities' planned motions again (bays contribute only their final rest) into a per-event table, so much of that work repeats. The per-event copy is still what handles tray rests: an open-ended tray rest can later be shortened (`EndTrayRest`) and an event can leave out its own tray, which permanent reservations cannot do. Committing the tray rest instead made `TwoAgvsThreeTrayMoves` fail when AGV 1 picks up tray 7 again at `13@0`. Run time not measured.

**Why hold**
The obvious fix changes behaviour, and the gain is unmeasured. SW2-1340 adds a per-VRC reservation input next to `BuildEventReservations`; decide how reservations are split between `Commit` and the per-event table in that design, and benchmark the planning time first. If filed later: Relates SW2-1340, SW2-1338.

---

## Draft K

Summary: Motion planner: the timed route search does not wait for a free window on an edge that fits the move exactly

**Issue**
When an edge is blocked now, the timed route search can wait for a later free window on it (`AddWaitForTraversalNeighbors` in `safe_interval_path_planning.cpp`). It skips a window as too short when the move would end at or after the window's end (`>=`), while the safe interval lookup accepts a move that ends exactly at the window's end (`FindSafeInterval` in `safe_interval_table.hpp`). So a window that fits the move exactly is never waited for, and the search can report no path where one exists. The wait step also uses the edge's duration without the VRC gate time that the traversal check adds, so for a VRC ride it can wait for a window the ride does not fit. The same code is on main.

**Reproduction**
Only the drive edge `2@-90` → `3@-90` allowed, start and target free. Block the edge until 1 s after the start, and again from exactly one traversal duration after it opens. The search reports no path; with the window 1 ms longer it waits and traverses.

A third gap in the same step: when the edge is free now but the target position is reserved for a while, the traversal check would delay the departure, but the wait step only waits for later windows on the edge itself, so no wait is generated and the search can end with no path. With one legal edge, a free start and a target reserved for 2 s, the search found nothing although waiting 2 s works.

**Proposed fix**
Use the same fit rule and the same duration in the wait step as in the traversal check (`FindEarliestTraversal`), and also generate a wait until the departure time that check computes, checking that the start position stays free. Motions whose intervals only touch keep counting as not overlapping.

**Scope**
Motion planner (`src/planner/motion_planner/src/safe_interval_path_planning.cpp`). Builds on #1097 (SW2-1171). Same function as F and SW2-1309.

**Tests**
Search tests: the exact-fit reproduction finds the path; a VRC ride whose window fits the ride without its gate time does not wait for it. Recorded scenarios with `SCHEDULER_CHECK_RECORDINGS=1`: changed plans are reviewed.

---

## Draft L

Summary: Motion planner: invalid events stop planning with an exception instead of a reason

**Issue**
#1097 makes a failed plan name the event and the reason. Events that are invalid before planning starts still throw `std::logic_error` from the event planner instead: an AGV drive while carrying a tray, a tray move without a tray, AGV or destination, an AGV not under its tray, a lift with no tray under the AGV (`GetLiftedTray`), events that cannot be applied in order, and an event graph without a topological order. The scheduler does not catch these, so the plan request fails without the reason. The scheduler is not expected to produce such events; the same throws exist on main.

**Proposed fix**
Validate the events in a step that returns `stdx::Expected`, before the planner is built (today it is in the constructor's initialiser list), and return "Failed to plan event <event>: <reason>" like other failures.

**Scope**
Motion planner (`src/planner/motion_planner/src/event_trajectory_planner.cpp`). Builds on #1097 (SW2-1171).

**Tests**
Event planner tests: a lift with no tray, and a tray move whose AGV is not under the tray, each fail the plan with the event and the reason.

---

## Draft M (low priority)

Summary: Motion planner: the final collision check does not compare new motions with the initial ones

**Issue**
The event planner's last step (`FindCollisions` in `EventTrajectoryPlanner::Plan`) checks the newly planned motions against each other only. An initial motion still under way when planning starts is now reserved for the other AGVs (#1097), but if a search still overlaps it (for example through the wheel-turn gap in F), the final check does not catch it. The scheduler's initial timeline is a snapshot that ends when planning starts, so it has no such motions today.

**Proposed fix**
Also check the new motions against the initial motions that end after planning starts.

**Scope**
Motion planner (`event_trajectory_planner.cpp`, `garage_timeline.cpp`). Builds on #1097 (SW2-1171).

**Tests**
Event planner test with an initial motion that a planned motion overlaps: the plan fails with the collision.
