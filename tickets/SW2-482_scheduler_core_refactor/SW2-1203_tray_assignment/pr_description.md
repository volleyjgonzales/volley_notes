# PR text for SW2-1203 (PR #1099, draft)

Opened as a draft on 2026-11-24, no reviewers: https://github.com/VolleyAutomation/volley/pull/1099. Head
`jmg/SW2-1203/tray-assignment-module` at `92de6b818` locally (seven commits, `2117491c2` .. `92de6b818`) on `main`
`b19de26a6` (#1084 merged), with the API cleanup (`api_cleanup_proposal.md`) and #1084's held-bay rule folded in; origin
still at `30abf03ae` until Jon force-pushes. First posted at `7aee35a37` on `e63b9195b`. The body below is updated for
`92de6b818` and not yet posted. Before marking ready: rebase over SW2-1190 if it has merged, rerun the checks.

---

Title: `[SW2-1203] Extract tray assignment's decisions into a tray_assignment module`

# What

Tray assignment's decisions move out of `Scheduler` into a new library, `scheduler_tray_assignment`, under `task_planning/tray_assignment/`. They become free functions that take a read-only `GarageServices` bundle and return their result as plain data (tray ids and poses) instead of events. Every write to the event DAG stays in `tray_assignment.cpp`. Planning is unchanged: every recorded scheduler scenario gives the same plan as on `main`, on every commit.

The module, one header per topic:

- `headings`: the retrieval heading, the parking heading, and node checks (parking, waypoint)
- `masks`: the traversability mask with immobile trays, a tray's collision footprint, and the trays held in bays that are not ready to retrieve
- `empty_tray`: `ChooseEmptyTray`, which picks the empty tray for a move without one
- `blocking_trays`: `FindTrayParkingPlan` and its two searches, returning a parking plan (destination and planned tray moves)
- `agv_eviction`: `FindParkingPlanByEvictingAgvs`, which adds planned AGV moves, and `ChooseTrayParkingPlan`, the parking plan for a move without a destination; the free chargers come from a callback (`FindChargersCallback` over a `ChargerQuery`), since finding them needs the plan context and AGV travel costs, which stay in `Scheduler`
- `root_path`: the main loop's decisions: the destination heading, the root tray's path and the trays blocking it

Other changes:

- `GarageServices` (motion graph, collision table, cost model, layout, logger) is owned by `Scheduler`, which can therefore no longer be copied or moved (it already could not, because of its atomic member).
- The two copies of the code that adds tray moves to the DAG become `EmitMoveChain` and `CommitRootMove`. Their differences stay, behind two options and an optional root-occupancy argument.
- `utils.cpp` and `move_events.cpp` move into a static `scheduler_utils` library, so the module does not link the scheduler library.
- Each module header has its own test binary (`tray_*_tests`), linked against the module and a new `scheduler_initial_states` library only. They load the recorded initial states and need no `Scheduler`.
- Five `ResolveBlockingTrays` tests move from `stages/tray_assignment_tests.cpp` to the module tests and call `FindTrayParkingPlan`, three of them from #1084. #1084's `AssignTrays` test stays in the stage tests.
- #1084's rule, that trays in bays not ready to retrieve stay where they are, is carried into the module unchanged: `ChooseEmptyTray`, `FindTrayParkingPlan` and the main loop's mask treat them as immobile, and the failure texts list them.

One inherited bug is fixed in the last commit: after each round of blocker moves, tray assignment re-scanned the root tray's remaining path against poses only, while the path search also counts trays that block an edge's sweep (a rotation). The rescan and the advance check now use both. On 275_sunrise_b a loaded tray rotating at W2048 or W2064 sweeps a loaded tray at W2055 or W2060 while neither end pose touches it; no recorded scenario reaches that case, so no recording changes, and a new initial state and test cover it.

Text that changes, on failure paths only: a trial tray or AGV move that fails to apply inside a search now names the tray or AGV and its destination instead of the event's job index, which the searches no longer have; a tray move whose tray is not in the garage state fails with "t{} is not in the garage state" instead of throwing `bad_optional_access`.

### Scope

Apart from that fix, this PR moves code; it does not change what tray assignment decides. Known quirks stay as they are and are fixed in SW2-484, which puts tray assignment behind a solver interface built on these functions:

- the order of ordering edges between events that occupy the same pose depends on pointer hashes;
- a tray move without a destination does not register its source and destination as occupied.

### Follow-up tickets

Found while reviewing this PR and left out of it, because each one changes plans. Each has its own ticket, linked to SW2-1203, and gets its own recording diff.

- SW2-1323 (exists): the best-first search keeps a stale state when it finds a cheaper route to a vertex: the tray path search keeps the old route's blocking trays (SIPP keeps the old entry speed the same way). Related: SW2-1322.
- SW2-1357: repark destinations are kept off the root tray's remaining path poses but not off its swept edges, so a blocker can be moved twice.
- SW2-1358: a blank-tray request whose chosen empty tray already stands at the requested pose fails with "moving in-place".
- SW2-1359: the parking heading can change a destination after its reachability was checked.
- SW2-1354: the waypoint-stash permission and the retrieval-heading tier apply to the root tray only, not to blockers or recursion (needs a policy decision).
- SW2-1355: the blocking-tray and AGV-eviction searches are greedy and cannot revisit an early choice (goal, blocker order, AGV order).
- SW2-1356: the blocker scans recompute footprints for every step and tray (after #1098, which removes the per-query copy).
- SW2-484 (exists): edge order between events that share a pose, and occupancy for blocker moves produced by recursion. SW2-1290 (exists): occupancy for a root move whose destination was filled in.

# Why

Tray assignment decided and wrote to the event DAG in the same member functions, so none of its decisions could be tested without a `Scheduler` and a plan. As free functions over plain data they are tested directly, and SW2-484 can build a solver on them. The library and its test link line keep the module from reaching back into the scheduler.

# Testing

- [x] Each commit builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] scheduler, scheduler_advanced_tests and planner_core tests pass on each commit with `SCHEDULER_CHECK_RECORDINGS=1`, and at the tip without it; no recording changes
- [x] Every public function of the module has a unit test (35 tests in 6 binaries), on the recorded initial states of `275_sunrise_b`, `5675_pecos_combined` and `5675_pecos_all`
- [x] `BlockersIncludeRotationSweep` fails with the pose-only scan and passes with the fix
- [x] Follow-up tickets created, keys filled in above and linked to SW2-1203
- [ ] CI passes, including the simulated system tests

Refs: SW2-1203
