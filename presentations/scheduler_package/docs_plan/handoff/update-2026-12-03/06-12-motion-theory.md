# Update 2026-12-03: tabs 06 Motion planning and 12 Theory and design notes

Delta from `main` at `0c91dfda0` to `86310aafb`. Both tabs' "Checked against" lines now read `86310aafb`
(2026-12-03). `npm run verify -- motion-planning` and `-- theory`: no problems.

## How the unchanged packages were confirmed

- `git -C ~/volley diff --stat 0c91dfda0 origin/main -- src/planner/motion_planner src/planner/cost_functions`
  prints nothing: both packages are byte-identical. Every statement in tab 06 about planner internals,
  the cost model, the search engine and the four environments therefore stands from the last review; the
  static-search section was re-read line by line anyway (below).
- `scheduler.cpp`: the diff touches only the constructor (retrieval headings now from
  `tray_assignment::StoreRetrievalHeadings`, new `services_` member) and removes
  `IsParkingWithoutBayOrCharger`. `Scheduler::PlanMotions` and the failure path in `Plan()`
  (`fail_all_jobs("Motion planning failed: …")`, `MakeFailedJob` with `retain_job = false`) are unchanged;
  tab 06's code block, input table and "Where the reason ends up" still match.
- No diff in `agv_assignment.cpp`, `validation.cpp`, `action_graph.cpp`, `plan_context.hpp`,
  `motion_planning_tests.cpp`, `scheduler_state_tests.cpp`. `planner_core`: only `schedule_events`
  (`BayTransition::ToString`, a bay state renamed to `STATE_AWAITING_INSERT_JOB`); `EventDag` ordering
  unchanged, so tab 12's topological-order statements stand.
- `params.yaml`: the only change is the removed `lift:` block and its mention in the VRC comment. Every row of
  tab 06's parameter table re-checked against `params.yaml` on `main`, `MotionCostParams` defaults
  (`motion_cost_model.hpp`) and `SchedulerRos::LoadParameters`: all values, names and units still right,
  including the four struct-default differences (lift down 5.5 s, wheel turn 1.5 s, VRC gates 3.0 s, and
  `scheduler.cost_audit` default `true`). No installation file sets these parameters.
- VRC (PR #1090): tab 06 describes only the cost model (gate close + open once per ride, `VRC_TRANSITION`
  edges, VRC commands added to the action DAG). It says nothing about the `vrc` node's states, so nothing
  changed. Tab 12 likewise.

## Tab 06: changes caused by the diff

| Old statement | New statement | Code |
|---|---|---|
| `FindPosePath` path-only callers include `IsTrayDestinationReachable`, `StorePreferredPayloadHeadingsForRetrieval` | ... in `tray_assignment`, `IsTrayDestinationReachable` (`agv_eviction.cpp`) and `StoreRetrievalHeadings` (`headings.cpp`, from the constructor) | `task_planning/tray_assignment/` |
| `FindPath` called from `AssignTrays` (the blocking-tray loop) | `tray_assignment::PlanRootMove` (`root_path.cpp`) from `AssignTrays`; `PlanRootPathClearing` clears the trays on it | `root_path.cpp`, `tray_assignment.cpp` |
| `FindPathToOpenSpace` called from `FindDestinationForRootTray`, `FindBlockingTrayResolution` | those two, now file-local in `blocking_trays.cpp` under `FindTrayParkingPlan`, which is called by `ChooseTrayParkingPlan`, `PlanRootPathClearing`, `FindParkingPlanByEvictingAgvs`, `ExpandChargePayloadJob`, `CheckRetrievedTraysCanLeaveBays` | `blocking_trays.cpp`, `agv_eviction.cpp`, `job_expansion.cpp` |
| `FindNearestEmptyTray` called from `AssignEmptyTrayToMove` | `tray_assignment::ChooseEmptyTray`, from `AssignTrays` and `AssignTraysToBayFillMoves` | `empty_tray.cpp` |
| (none) | New paragraph after the callers table: the callers are free functions taking `GarageServices`; renamed-from list `ResolveBlockingTrays` → `FindTrayParkingPlan`, `AssignEmptyTrayToMove` → `ChooseEmptyTray`, `StorePreferredPayloadHeadingsForRetrieval` → `StoreRetrievalHeadings`, `ResolveByEvictingAgvs` → `FindParkingPlanByEvictingAgvs` (commit `830372210` message), and the former members `FindDestinationForRootTray`, `FindBlockingTrayResolution`, `IsTrayDestinationReachable`, `BuildImmobileTrayMask` | `scheduler.hpp` diff |
| "`BuildImmobileTrayMask` in tray assignment" | `tray_assignment::BuildImmobileTrayMask` (`masks.cpp`), which ignores every AGV and every tray except the immobile ones | `masks.cpp` |
| Renamed-from table: `BuildImmobileTrayMask` listed under `traversability_mask.hpp` | adds that the last three names are scheduler code (`plan_context.hpp`; `BuildImmobileTrayMask` in `task_planning/tray_assignment/masks.hpp`) | |

## Tab 06: fixes not caused by the diff

- **Hand-counted edge total removed.** "The most common edge in the Pecos layout is 2.29 m long (15 of its 37
  edges), so a single driving edge never reaches full speed" → "The most common edge length in the Pecos
  layout is 2.29 m, so a single short driving edge never reaches full speed". The count is gone; 2.29 m being
  the most common length was recomputed from `sources/5675_pecos_combined.yaml` (2.29 m ×15, then 6.30 and
  5.79 m). The old sentence was also wrong as stated: 5.79 m and 6.30 m edges exceed the 5.0 m threshold and
  do reach full speed (the tab's own example table has 5.79 m at 10.8 s = 5 + 5.79).
- **Static-search section, read line by line** against `best_first_search.hpp`, `traversability_mask.cpp`,
  `static_path_planning.cpp`, `tray_path_search.cpp`, `agv_arrangement_under_trays.cpp`. Fixed:
  - Callers table, mask row: "all of the above" was wrong. `FindPosePath` gets no mask from
    `OrderAfterTraysOnPath`, `StoreRetrievalHeadings` and three of the `ComputeTravelDuration` calls
    (`agv_assignment.cpp`), which search the bare graph. Row now says which searches use masks.
  - Mask pass 4: "how the running schedule's reservations reach every search" → "every search that uses a
    mask" (same reason).
  - Tray search step: added that the mask is checked on the edge only, not its target vertex
    (`TrayPathEnvironment::GetNeighbors`; `StaticPathEnvironment` and `PoseUnderTrayEnvironment` check
    both), and that the scheduler's mask ignores AGVs and every tray except those held in bays.
  - `FindPathToOpenSpace` goal test: the retrieval heading applies only when the tray carries a payload and
    the node has a retrieval heading, and is reversed for a payload reciprocal to its tray
    (`GetPayloadRules`, `IsRetrievalHeadingMet`).
  - `FindAgvArrangementUnderTrays` intro: the clear-waypoints job does not "end by" moving AGVs under trays;
    it does so only when it is job index 0, and then reparks waypoint-stashed trays
    (`ExpandClearWaypointsJob`).
  - Checked and still true: `BestFirstSearch` (Fibonacci heap, tie-break towards larger g, goal test on pop,
    `OnExpansion` before the goal test, no reopening, 5,000,000 cap, `SearchStats`), the four file-local
    environments, the five mask passes and `BuildKeepOutMasks`, `IsEnabled` without bounds check,
    `FindPosePath` / `ComputePathDuration`, the tray search's state equality, 30 s cost, open state keeping
    the first tray set, `FindNearestEmptyTray` paying its own 30 s, the AGV arrangement search (1 s steps,
    no goal, reciprocal heading, backtracking over an `unordered_set`).

## Tab 12: changes

- Edge-kinds table, path-dependent row: `OrderAfterPriorOccupants` is now a method of the file-local
  `TrayDagWriter` in `tray_assignment.cpp` (was a `Scheduler` member; removed from `scheduler.hpp`). Added
  that location.
- Complexity deep dive, "One mutable DAG": added that since SW2-1203 (PR #1099) tray assignment's decisions
  (empty tray, root path and clearing, blocker parking, AGV eviction) are free functions in
  `task_planning/tray_assignment/` returning plain plans, and only `tray_assignment.cpp` writes events and
  edges.
- "Edges come from many places": the tray-assignment helpers are now `AssignTrays`,
  `AssignDestinationAndUnblockingMoves`, `ChainTrayEvent` and `TrayDagWriter` (`EmitMoveChain`,
  `CommitRootMove`, `OrderAfterPriorOccupants`); checked each calls `AddDependency`.
- "What would make it easier to follow": "narrow input and output, which is what the solver interfaces in
  Refactor start to do" → the tray assignment module, merged on 2026-11-30, does it for tray assignment's
  decisions (DAG writing stays in `tray_assignment.cpp`); Refactor's solver interfaces propose it for the
  other passes.
- No link in tab 12 called SW2-1203 "in progress" or "proposed"; the remaining Refactor links are about the
  motion-solver interface, which is still a proposal.
- Checked and still true: the action-DAG mapping table (`action_graph.cpp` unchanged), `EventDag` ordering,
  the description of `PlanEventTrajectories`, the input table, the edge-kind creators other than the one
  above, Dispatch's 850 ms period (`kPlannerPeriod`) and `enable_overlapping_planning_ = false`
  (`central` changed but not these), the Open-RMF note, the class-hierarchy note.

## Figures

- `143_blocking_tray_search` (`fig_searches.py`): "see AssignEmptyTrayToMove (Task planning tab)" →
  "ChooseEmptyTray".
- `91_planning_pipeline` (`fig_motion.py`): footnote adds the `task_planning/tray_assignment/` module to the
  stage 1 files.
- Commit stamps `0c91dfda0` → `86310aafb` in the footnotes of 91, 92, 93, 94 (`fig_motion.py`) and 100, 101,
  102 (`fig_mpcode.py`); the code they describe is unchanged.
- Rebuilt: `build.py 91_ 92_ 93_ 94_ 97_ 100_ 101_ 102_ 143_`. 142 and 144 unchanged (still true; 144's
  "Used by MoveAgvsUnderTrays in the clear-waypoints job" holds). Tab 12 figures not touched (theory, or
  `125` illustrative).
- `fig_motion.py`'s `98_cbs_example` and the module docstrings of `fig_searches.py` / `fig_mpcode.py` still
  name `0c91dfda0`; docstrings are not rendered.

## Not verified

- Whether the `plan` service wrapper catches exceptions (unchanged "not checked" note in tab 06).
- The PR #1080 fuzzing claim about run growth (unchanged "not checked" note).

## Removed or replaced ids

None.

## Requests for other tabs

- **05 Task planning:** tab 06 now links there for how `ChooseEmptyTray`, `PlanRootMove`,
  `PlanRootPathClearing`, `FindTrayParkingPlan`, `ChooseTrayParkingPlan` and `FindParkingPlanByEvictingAgvs`
  fit together; please make sure those names appear there. Hover cards (`definitions.yaml`) for the new
  module functions belong to 05.
- **11 Refactor:** tab 12 now says the tray assignment module merged on 2026-11-30 (PR #1099) and that
  Refactor's solver interfaces cover the other passes; keep Refactor consistent with that.
- **Glossary:** the entry at `glossary.yaml` line 228 still lists `ResolveBlockingTrays` and
  `TrayDestinationPlan` (both gone); its owner (05) may want them as aliases only.
