# PR text for SW2-1203 (PR #1099, draft)

Opened as a draft on 2026-11-24, no reviewers: https://github.com/VolleyAutomation/volley/pull/1099. Head
`jmg/SW2-1203/tray-assignment-module` at `92de6b818` (seven commits, `2117491c2` .. `92de6b818`) on `main`
`b19de26a6` (#1084 merged), with the API cleanup (`api_cleanup_proposal.md`) and #1084's held-bay rule folded in; force-pushed
by Jon 2026-11-24. Rebased onto main `0c91dfda0` by the parent session: tip `d5cbb4eb7` (`286bc2575` ..
`d5cbb4eb7`), patches identical; the posted body names no sha. First posted at `7aee35a37` on `e63b9195b`. The body below is updated for
`92de6b818` and posted 2026-11-24. Before marking ready: rebase over SW2-1190 if it has merged, rerun the checks.

**2026-11-24, skills review applied (`skills_review.md`):** six commits on local branch `jmg/SW2-1203/six-commits`,
`41120463e` .. `1ebf4e93f` on `0c91dfda0` (old 5 and 6 merged), posted 2026-11-24 after Jon pushed `1ebf4e93f`.
Review 2 (`skills_review_2.md`) folded: tip `55dc2deb0` (`0f3ab6970` .. `55dc2deb0`), pushed by Jon; body updated
and posted for it.

---

Title: `[SW2-1203] Extract tray assignment's decisions into a tray_assignment module`

# What

Tray assignment's decisions move out of `Scheduler` into a new library, `scheduler_tray_assignment`, under `task_planning/tray_assignment/`. They become free functions that take a read-only `GarageServices` bundle and return their result as plain data (tray ids and poses) instead of events. Every write to the event DAG stays in `tray_assignment.cpp`. Planning is unchanged: every recorded scheduler scenario gives the same plan as on `main`, on every commit.

The module, one header per topic:

- `headings`: storing the retrieval headings, the retrieval heading, and the parking heading
- `masks`: the traversability mask with immobile trays, a tray's collision id, and the trays held in bays that are not ready to retrieve
- `empty_tray`: `ChooseEmptyTray`, which picks the empty tray for a move without one
- `blocking_trays`: `FindTrayParkingPlan` and its two searches, returning a parking plan (destination and planned tray moves) or the reason there is none; `ApplyTrayMove`, which refuses a destination another tray stands on
- `agv_eviction`: `FindParkingPlanByEvictingAgvs`, which adds planned AGV moves, and `ChooseTrayParkingPlan`, the parking plan for a move without a destination; the caller lends `ChooseTrayParkingPlan` a `ParkingHooks`: the free chargers (`FreeChargersCallback` over a `ChargerQuery`), since finding them needs the plan context and AGV travel costs, which stay in `Scheduler`; the check that the AGV moves can be ordered (`EvictionOrderCheckCallback`), since it reads the event DAG; and the logger. A failed eviction keeps the parking search's reason
- `root_path`: the main loop's decisions: `PlanRootMove` (the held-bay mask, the destination heading, the root tray's path and the trays blocking it, in one call) and `PlanRootPathClearing`, the rounds of moves that clear the path, advancing the root tray a step or parking a blocker on the path when a blocker has no room elsewhere

Other changes:

- `GarageServices` (motion graph, collision table, cost model, layout) is owned by `Scheduler`, which can therefore no longer be copied or moved (it already could not, because of its atomic member). The module does not log on its own: functions return the reason they fail, and `ChooseTrayParkingPlan`, the one that logs, uses the caller's logger.
- `Scheduler` and the module tests' garage store the retrieval headings through the same function.
- `IsParkingNode` and `IsWaypointNode` read only the layout, so they live in `scheduler/garage_nodes.hpp` in `scheduler_utils`, for the later stage modules too; job expansion's waypoint scan uses `IsWaypointNode`.
- The two copies of the code that adds tray moves to the DAG become `EmitMoveChain` and `CommitRootMove`, members of a file-local `TrayDagWriter` that borrows the plan context and assignment state. Their differences stay, behind a `ChainKind` and an optional root-occupancy argument. `AssignTrays` emits the rounds `PlanRootPathClearing` returns, in the same order of DAG writes as before.
- `utils.cpp` and `move_events.cpp` move into a static `scheduler_utils` library, so the module does not link the scheduler library.
- Each module header has its own test binary (`tray_*_tests`), linked against the module and a new `scheduler_initial_states` library only. They load the recorded initial states and need no `Scheduler`.
- Five `ResolveBlockingTrays` tests move from `stages/tray_assignment_tests.cpp` to the module tests and call `FindTrayParkingPlan`, three of them from #1084. #1084's `AssignTrays` test stays in the stage tests.
- #1084's rule, that trays in bays not ready to retrieve stay where they are, is carried into the module unchanged: `ChooseEmptyTray`, `FindTrayParkingPlan` and the main loop's mask treat them as immobile, and the failure texts list them.

One inherited bug is fixed in the last commit: after each round of blocker moves, tray assignment re-scanned the root tray's remaining path against poses only, while the path search also counts trays that block an edge's sweep (a rotation). The rescan and the advance check now use both. On 275_sunrise_b a loaded tray rotating at W2048 or W2064 sweeps a loaded tray at W2055 or W2060 while neither end pose touches it; no recorded scenario reaches that case, so no recording changes, and a new initial state and test cover it.

Text that changes, on failure paths only:

- a trial tray or AGV move that fails to apply inside a search names the tray or AGV and its destination instead of the event's job index, which the searches no longer have;
- a tray move whose tray is not in the garage state fails with "t{} is not in the garage state" instead of throwing `bad_optional_access`, in the main loop and in the parking-plan searches;
- searches that a caller retries no longer log errors; when no parking plan is found for a move without a destination, the reason is logged once;
- the eviction search's failure texts name the tray as `t<id>` and end with the parking search's reason; a tray missing from the state is reported as such instead of as "no stall".

### Scope

Apart from that fix, this PR moves code; it does not change what tray assignment decides. The blocker loop's extraction and the plain error results, first planned for SW2-484, are done here. Known quirks stay as they are and are fixed in SW2-484, which puts tray assignment behind a solver interface built on these functions:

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

- [x] Each commit builds with 0 warnings and passes `prek`; `clang-tidy` passes at the tip
- [x] scheduler, scheduler_advanced_tests and planner_core tests pass on each commit with `SCHEDULER_CHECK_RECORDINGS=1`, and at the tip without it; no recording changes
- [x] 45 unit tests in 6 module binaries and 3 in `garage_nodes_tests`, on the recorded initial states of `275_sunrise_b`, `5675_pecos_combined`, `5675_pecos_all` and `tiny_lot`; a test helper replays a parking plan move by move, checking each destination is free and reachable first, and a test shows it rejects a reversed plan
- [x] The root tray's advance and the root-path fallback are reached by `RetrieveJob.AdvancesRootTray` and `ParksBlockerOnCriticalPath` (recordings unchanged) and by module tests on the same states
- [x] `BlockersIncludeRotationSweep` fails with the pose-only scan and passes with the fix
- [x] Follow-up tickets created, keys filled in above and linked to SW2-1203
- [ ] CI passes, including the simulated system tests

Refs: SW2-1203
