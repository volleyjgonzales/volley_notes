# PR text for SW2-1203 (PR #1099), concise version (posted 2026-11-24, replaces the long version on the PR)

Rewritten in the style of #1085 / #1097 (What with bold bullets, How to review per commit, Not in this PR, Why, Testing): 734 words, down from 1313. The posted long version stays in `pr_description.md`.

---

# What

Tray assignment's decisions move out of `Scheduler` into a new library, `scheduler_tray_assignment`, under `task_planning/tray_assignment/`. They become free functions over a read-only `GarageServices` bundle (motion graph, collision table, cost model, layout) that return plain data (tray ids, poses, planned moves) or the reason they fail. Every write to the event DAG stays in `tray_assignment.cpp`. Plans are unchanged: every recorded scheduler scenario reproduces its plan, on every commit.

- **The module, one header per topic:** `headings` (retrieval and parking headings), `masks` (immobile-tray mask, a tray's collision id, trays held in bays not ready to retrieve), `empty_tray` (`ChooseEmptyTray`), `blocking_trays` (`FindTrayParkingPlan`, `ApplyTrayMove`), `agv_eviction` (`FindParkingPlanByEvictingAgvs`, `ChooseTrayParkingPlan`) and `root_path` (`PlanRootMove`, `TraysBlockingPath`, `PlanRootPathClearing`, the blocker loop with its one-step advance and root-path fallback).
- **What the scheduler lends:** `ChooseTrayParkingPlan` takes `ParkingHooks`: the free chargers and the check that AGV moves can be ordered, which need the plan context and the event DAG, and the logger. No other module function logs.
- **DAG writes:** the two copies of the code that adds tray moves to the DAG become `EmitMoveChain` and `CommitRootMove`, members of a file-local `TrayDagWriter`, with their differences behind a `ChainKind`.
- **Shared pieces:** `utils.cpp`, `move_events.cpp` and the new `garage_nodes.hpp` (`IsParkingNode`, `IsWaypointNode`) form a static `scheduler_utils` library, so the module never links the scheduler. `Scheduler` and the tests' garage store retrieval headings through the same function.
- **Tests:** each module header has a test binary (`tray_*_tests`, 45 tests) linked against the module and a new `scheduler_initial_states` library only, on recorded initial states. Five `ResolveBlockingTrays` tests move there from the stage tests; #1084's held-bay rule is carried over unchanged.
- **One inherited bug, fixed in the last commit:** after each round of blocker moves, the rescan of the root tray's path checked poses only, while the path search also counts trays in an edge's sweep. On 275_sunrise_b a loaded tray rotating at W2048 sweeps a loaded tray at W2055 while neither end pose touches it. No recording reaches that case; a new initial state and test cover it.

Text that changes, on failure paths only: trial moves name the tray or AGV and its destination instead of a job index; a missing tray reports "t{} is not in the garage state" instead of throwing `bad_optional_access`; retried searches no longer log errors; eviction failures name the tray as `t<id>` and keep the parking search's reason.

### How to review

Six commits, each building and reproducing every recording on its own; review them in order.

1. `garage services and a tray_assignment library`: `GarageServices`, the CMake targets, `headings`, `masks`, `garage_nodes`.
2. `choose the empty tray`: small; `ChooseEmptyTray` and its two call sites.
3. `blocking-tray resolution`: read `blocking_trays.cpp` and `plan_check.hpp`, the test helper that replays a plan move by move.
4. `agv eviction search`: `agv_eviction.cpp`; the charger callback and `EvictionSearch`.
5. `main-loop decisions and move chains`: the largest. Read `root_path.cpp` in full, then `tray_assignment.cpp` as a diff: `AssignTrays` now calls `PlanRootMove` and `PlanRootPathClearing` and only emits.
6. `fix: swept edges`: `TraysBlockingPath` and `BlockersIncludeRotationSweep`.

### Not in this PR

Found while reviewing; each changes plans, so each is its own ticket linked to SW2-1203: SW2-1323 (stale state on a cheaper route; related SW2-1322), SW2-1357 (repark destinations on the root path's swept edges), SW2-1358 (empty tray already at the requested pose), SW2-1359 (parking heading applied after the reachability check), SW2-1354 (stash and heading tiers for blockers; needs a policy decision), SW2-1355 (greedy searches), SW2-1356 (collision ids recomputed per step). Edge order between events that share a pose and occupancy for recursive blocker moves stay with SW2-484; occupancy for a filled-in root destination with SW2-1290.

# Why

Tray assignment decided and wrote to the event DAG in the same member functions, so none of its decisions could be tested without a `Scheduler` and a plan. As free functions over plain data they are tested directly, and SW2-484 can build a solver on them. The library's link line keeps the module from reaching back into the scheduler.

# Testing

- [x] Each commit builds with 0 warnings and passes `prek`; `clang-tidy` passes at the tip
- [x] scheduler, scheduler_advanced_tests and planner_core pass on each commit with `SCHEDULER_CHECK_RECORDINGS=1`: no recording changes
- [x] The root tray's advance and the root-path fallback are covered by `RetrieveJob.AdvancesRootTray` and `ParksBlockerOnCriticalPath` and by module tests on the same states
- [x] `BlockersIncludeRotationSweep` fails with the pose-only scan and passes with the fix
- [ ] CI passes, including the simulated system tests

Refs: SW2-1203
