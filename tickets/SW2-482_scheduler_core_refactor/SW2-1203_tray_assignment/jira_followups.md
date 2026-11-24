# SW2-1203 follow-up tickets (created 2026-11-23)

Follow-ups from the two Codex reviews of SW2-1203, checked against Jira first (open SW2 issues, text
search on the topics). Created in Jira on Jon's word, 2026-11-23: draft 1 = SW2-1357, 2 = SW2-1358, 3 = SW2-1359 (Bugs, parent
SW2-1067, Time of Occurrence 2026-11-23 21:30 PT), 4 = SW2-1354 (parent SW2-1067), 5 = SW2-1355, 6 = SW2-1356
(parent SW2-482). All label Scheduler_and_Dispatcher, priority Medium, unassigned, "relates to" SW2-1203;
also SW2-1354 relates to SW2-905, SW2-1355 to SW2-484 and SW2-487, SW2-1356 to SW2-1333 (read back).
Comment drafts A and B are on hold (Jon, 2026-11-24: not sure they are needed). Code references are to `main` once SW2-1203
merges (`task_planning/tray_assignment/` and `tray_assignment.cpp` in `src/planner/scheduler`).

## Mapping of the PR placeholders

| Placeholder | Ticket | Note |
|---|---|---|
| `SW2-TBD-1` | **SW2-1323** (exists, To Do) | Same bug. Related: SW2-1322 (one route per position). Comment draft A below: its "other searches unchanged" claim does not hold for SIPP |
| `SW2-TBD-2` | **SW2-1357** (created), draft 1 | |
| `SW2-TBD-3` | **SW2-1358** (created), draft 2 | |
| `SW2-TBD-4` | **SW2-1359** (created), draft 3 | |
| `SW2-TBD-5` | **SW2-1354** (created), draft 4 | Needs a policy decision |
| `SW2-TBD-6` | **SW2-1355** (created), draft 5 | Or fold into SW2-487 (solver benchmarks) |
| `SW2-TBD-7` | **SW2-1356** (created), draft 6 | Related: SW2-1333 (the same per-edge recomputation in the route search) |
| SW2-484 | exists | Comment draft B: the recursive-blocker occupancy case. The open-space root case is **SW2-1290** (exists) |

Suggested parent: SW2-1067 ([NRI] Scheduler/Dispatcher Improvements) for drafts 1 to 4, which change
plans; SW2-482 for drafts 5 and 6. Each draft: type, then the description in the style of SW2-1290 and
SW2-1323. Link each one "relates to" SW2-1203.

---

## Draft 1: Scheduler: a blocking tray can be reparked into the sweep of the root tray's path

Type: Bug. Links: relates to SW2-1203.

**Issue**

When tray assignment moves the trays blocking a root tray's route, it keeps their destinations off the
poses of that route (the root path's illegal poses in `AssignTrays`). It does not keep them off the
edges the root tray sweeps between those poses, for example the area a rotation covers. A blocker can
therefore be parked where it still blocks the route. Since SW2-1203's last commit the rescan after each
round sees such a blocker and moves it again, so the plan holds two moves for that tray where one would
do; before it, the blocker was not seen at all.

Found by Codex reviewing SW2-1203 on a small layout with two parking spots beside a rotation: the
blocker went to `4@0`, still in the sweep, then to `5@0`. On `275_sunrise_b`, a loaded tray rotating at
W2048 or W2064 sweeps W2055 or W2060 while neither end pose touches it, so the case exists in a real
layout; no recorded scenario reaches it.

**Proposed fix**

Reserve the root path's swept edges as well as its poses when searching for a blocker's destination:
pass them to the open-space search (`tray_path_search::OpenSpaceOptions`) and reject a destination
whose footprint collides with any of them.

**Scope**

Scheduler (`task_planning/tray_assignment/`, `tray_assignment.cpp`) and the open-space search in the
motion planner (`tray_path_search.cpp`).

**Tests**

A module test on the rotation fixture `275_sunrise_b/xl_car_at_w2048_midsize_car_at_w2055` with free
stalls inside and outside the sweep: the blocker goes straight to the stall outside it, one move.
Recorded scenarios unchanged or reviewed (`SCHEDULER_CHECK_RECORDINGS=1`).

---

## Draft 2: Scheduler: a move for "any empty tray" fails when the chosen tray already stands at the destination

Type: Bug. Links: relates to SW2-1203.

**Issue**

A tray move with a destination and no tray asks tray assignment for the nearest empty tray
(`ChooseEmptyTray`). When an empty tray already stands at the destination, the search picks it, and
the move then fails to apply with `t<id> moving in-place at <pose>`, which fails the whole plan.
Reproduced by Codex on `275_sunrise_b/empty_trays_at_p2066_p2067_p2077` with a blank-tray move to
`2066@90` through `AssignTrays`. Bay-fill moves target a bay, where this is unlikely; any other blank-tray
move can hit it.

**Proposed fix**

Treat a chosen tray that already stands at the destination as a satisfied request: keep the move in
the plan as a no-op for the events that depend on it (or remove it and move its edges to its
predecessors), and do not apply it. Alternatively, exclude trays already at the destination from the
search when another empty tray can serve.

**Scope**

Scheduler: `tray_assignment.cpp` (`AssignTrays`) and possibly `empty_tray.cpp`; event application in
`planner_core` if a no-op move is the chosen form.

**Tests**

A stage-level test through `AssignTrays` on the fixture above: the plan succeeds and later events keep
their ordering. A module test that selection from another node works (the search follows outgoing edges
from the destination; check that the chosen tray can travel to it).

---

## Draft 3: Scheduler: the parking heading can change a destination after the route to it was checked

Type: Bug. Links: relates to SW2-1203.

**Issue**

When tray assignment chooses a parking spot itself, it searches for the spot, checks (for an AGV
eviction) that the tray can reach it, and only then turns the destination to the parking heading
(`WithParkingHeading`: the retrieval heading for a loaded tray, the tray's own heading for an empty one
when equivalent). The turned pose is not checked: it may be a different graph vertex, disabled, or not
reachable from where the tray is. Found reading the code (Codex review of SW2-1203); not seen in a
recorded scenario.

**Proposed fix**

Choose the heading as part of the destination search, or validate the final pose (vertex exists,
enabled, reachable after the prerequisite moves) and fall back to the searched heading when it fails.

**Scope**

Scheduler: `task_planning/tray_assignment/root_path.cpp` (`ChooseParkingSpot`), `headings.cpp`,
`agv_eviction.cpp`.

**Tests**

A module test where the retrieval heading of the chosen stall is not reachable but the searched heading
is: the plan parks at a reachable heading. Recorded scenarios unchanged or reviewed.

---

## Draft 4: Scheduler: decide whether blockers may stash on a waypoint when the root tray may not

Type: Task (needs a decision). Links: relates to SW2-1203, SW2-905.

**Issue**

`ResolveRequest::is_waypoint_stash_allowed` (added by SW2-905 for the AGV-eviction search) applies to
the root tray only. The search for a blocker's destination always falls back to a waypoint, and the
recursive request for a blocker's own blockers is rebuilt with the default (`true`). Also, the root
tray's second tier drops the retrieval-heading constraint while still accepting stalls, so a request
that asked for the retrieval heading can get a stall at another heading. Found reading the code (Codex
review of SW2-1203).

**Decision needed**

Should "no waypoint stash" and "retrieval heading required" apply to every tray the search moves, or to
the root tray only (today's behaviour)? And should the waypoint tier accept stalls at a relaxed heading?

**Proposed fix (once decided)**

Make the allowed destination kinds and heading rules explicit fields of the request and pass them to
blockers and recursion as decided.

**Scope**

Scheduler: `task_planning/tray_assignment/blocking_trays.cpp`.

**Tests**

Module tests for each rule, including a case where the root tray gets a stall only if a blocker stashes
on a waypoint. Recorded scenarios unchanged or reviewed.

---

## Draft 5: Scheduler: blocking-tray resolution and AGV eviction cannot revisit an early choice

Type: Task. Links: relates to SW2-1203, SW2-484, SW2-487.

**Issue**

Both searches commit to their first choices. Blocking-tray resolution tries one destination for the
root tray, takes the first blocker that can move (in tray-id order), and gives up when an arrangement
repeats. AGV eviction picks one stall, considers only the AGVs overlapping it, and walks them in AGV-id
order. Either can fail, or produce a longer plan, where a different first choice would succeed. Found
reading the code (Codex review of SW2-1203); SW2-1207 may be one symptom.

**Proposed fix**

Start from small cases that separate the failures (a different first blocker, a different goal, the
reverse AGV order), then add bounded backtracking over goals and blockers. Fits the solver interface
(SW2-484) and its benchmarks (SW2-487).

**Scope**

Scheduler: `blocking_trays.cpp`, `agv_eviction.cpp`.

**Tests**

The small cases above as module tests; benchmark runs per SW2-487.

---

## Draft 6: Scheduler: the blocker scans in tray assignment recompute every tray's footprint at every step

Type: Task. Links: relates to SW2-1203, SW2-1333.

**Issue**

After each round of blocker moves, tray assignment rescans the root tray's remaining path
(`TraysBlockingPath`): for every step it loops over every tray and works out that tray's collision id
again, although the state does not change during a scan. The advance check runs the same scan on one
step. SW2-1333 is the same pattern in the route search.

**Proposed fix**

Compute the other trays' footprints and poses once per scan; give the advance check an early exit.
After SW2-1350 the per-query copy of the collision set is gone, so measure before and after.

**Scope**

Scheduler: `task_planning/tray_assignment/root_path.cpp`.

**Tests**

No change in results: module tests pass and recorded scenarios are unchanged.

---

## Comment draft A, for SW2-1323

> Note from the SW2-1203 review: the proposed fix ("for the other searches the stored state is the same
> either way") does not hold for the SIPP search. `safe_interval_path_planning.hpp`'s `State::operator==`
> leaves out `entry_speed_` on purpose, so replacing the stored state on a cheaper way also changes the
> entry speed SIPP keeps, and with it motion timing. Either fix it in the tray search only (the
> volleyjabel alternative: blocking trays worked out after the search), or review the motion recordings
> as part of this ticket.

## Comment draft B, for SW2-484

> From the SW2-1203 review, for the occupancy fix: there are two cases. The root move whose destination
> tray assignment fills in registers no occupancy (SW2-1290 covers it). Blocker moves produced by
> recursion in `ResolveBlockingTrays` carry no occupied poses either (`BlockingTrayResolution` returns
> empty `occupied_poses` for them), so only their source is registered. Cover both in the solver output
> and DAG tests.
