# Update 2026-12-03: 01 Overview and 04 Plan call and data

Diffed `0c91dfda0..origin/main` (`86310aafb`) for `src/planner/scheduler` (headers, `scheduler.cpp`,
`scheduler_ros.*`, `plan_context.hpp`, `job_expansion.cpp`, `bay_rebalancing.cpp`, `tray_assignment.cpp`,
`CMakeLists.txt`, the new `task_planning/tray_assignment/*`, `garage_services.hpp`, `garage_nodes.*`),
`src/planner/planner_core` and `src/interfaces/interfaces/{msg,include}`. Both tabs now say "Checked against
`main` at `86310aafb` (2026-12-03)".

## 04 Plan call and data

What the diff changed, and what changed in the tab:

- `Scheduler` owns `GarageServices services_` (`garage_services.hpp`), is no longer copyable or movable,
  and has `GetServices()`. Objects-and-ownership intro and Figure 21 caption name it. New h3
  `pc-garage-services` ("`GarageServices`: the static model, by reference") with the struct, who takes it
  (the module's free functions; `CheckRetrievedTraysCanLeaveBays` via `GetServices()`), and the lifetime
  consequence.
- Constructor: `StorePreferredPayloadHeadingsForRetrieval()` (member) became
  `tray_assignment::StoreRetrievalHeadings(motion_graph_, *layout_, cost_model_)` (headings.cpp), whose error
  the constructor only logs; `FindPreferredTrayHeadingForRetrieval` became `GetPreferredRetrievalHeading`.
  Code block replaced with the `main` constructor; paragraph rewritten; old names in a "renamed from" note.
- Keep-out masks: `BuildImmobileTrayMask` and `ComputeTrayCollisionId` (now `GetTrayCollisionId`) moved to
  `task_planning/tray_assignment/masks.cpp`; the eviction search builds masks in `agv_eviction.cpp`. One
  sentence added after the two-questions table. `BuildKeepOutMasks` and `Plan()` itself are unchanged.
- "Where the flags are read": tray-assignment row now names `FindParkingPlanByEvictingAgvs`
  (`agv_eviction.cpp`), which skips `agv.disabled` (checked).
- `BayReport.msg`: states renumbered and renamed (`STATE_VEHICLE_INSERTED` -> `STATE_AWAITING_INSERT_JOB`,
  processing states split into exact states), `internal_state*` fields removed. `DiscreteBayState` row and
  the `BayTransition` row (TRANSITION_TO_RETRIEVE only from READY_TO_INSERT or AWAITING_INSERT_JOB;
  `ToString` now prints `BayStateName`) updated. That is the whole `schedule_events.{hpp,cpp}` diff.
- DAG-growth table: `OrderAfterPriorOccupants` is now `TrayDagWriter::OrderAfterPriorOccupants`
  (file-local in `tray_assignment.cpp`); move chains emitted once by `EmitMoveChain`; eviction edges come
  from each tray's last move so far.
- Checked and still true: the `Plan()` step list (13 steps, same functions, same order, same failure
  prefixes) and Figure 22's numbering; `plan_context.hpp` (unchanged, so the `PlanContext` table and
  Figures 61, 62 stand); `scheduler_ros.*` (unchanged: same services, clients, topics); `job_failure.hpp`;
  retryable failures only in `ExpandRetrieveJob`. The tab names no Continuous message, `LiftReport`, lift
  service or lift topic, so the removals in `services.hpp`, `topics.hpp` and the Continuous messages needed
  no change here.

## 01 Overview

- Node section: the package now builds static `scheduler_utils` (`utils.cpp`, `move_events.cpp`,
  `garage_nodes.cpp`) and `scheduler_tray_assignment` (the module; does not link `scheduler`), both linked
  into the shared `scheduler` (CMakeLists.txt).
- Walk-through, stage 2: names `ChooseTrayParkingPlan`, `PlanRootMove`, `PlanRootPathClearing` instead of
  describing `AssignTrays` as doing the searches itself.
- File map: request row adds `garage_services.hpp`; stage 1 adds `garage_nodes.cpp` and the module functions
  job expansion now calls (`FindTrayParkingPlan`, `ChooseEmptyTray`, heading helpers); stage 2 replaces
  `ResolveBlockingTrays` with `AssignDestinationAndUnblockingMoves` and the six module files.
- Glossary: new row `GarageServices`; "blocking tray" now points at `PlanRootPathClearing` /
  `FindTrayParkingPlan` (renamed from `ResolveBlockingTrays`), declared in `root_path.hpp`,
  `blocking_trays.hpp`; "bay" row: "vehicle inserted" -> "awaiting insert job", exact state in
  `BayReport.state`.
- Reading guide: "Change tray assignment" row points at Task planning section 4, the module folder and its
  tests.
- Package table had no `lift` package or bay lift bridge to remove. Known limitations: each checked against
  the diff; none touches changed code (`agv_assignment.cpp`, `motion_planner`, `Plan()` unchanged), none
  removed or added.

## Shared files

- `glossary.yaml`: new entry `GarageServices` (to `pc-garage-services`; code `GarageServices`, `services_`,
  `GetServices`). Removed `GarageServices` from the `code` list of the "tray_assignment module" entry (owned by
  the Refactor tab; it still says "not on main").
- `definitions.yaml`: new unscoped `GarageServices` entry from `repomix-scheduler.xml`
  (`include/scheduler/garage_services.hpp`). The older `from: content` entry for `pr-` sections stays; the
  new one is listed first, so it wins everywhere.

## Figures

- `21_runtime_objects`: `services_: GarageServices` attribute, `GetServices()`, construction strip now
  six steps (adds `GarageServices{...}`, step 6 `tray_assignment::StoreRetrievalHeadings` in the constructor
  body), "not copyable or movable". Rebuilt.
- `20_system_context`, `01_pipeline`: only the "main at" commit in the subtitle (contents checked: unchanged
  services and stages). Rebuilt.
- Checked, not changed: 22, 61, 62, 12, 13, 116, 117, 119, 122.

## Not verified

- Nothing left unchecked in the two tabs.

## Requests for other tabs

- 05 Task planning: the glossary entries "Blocking trays" (code `ResolveBlockingTrays`, …) and
  "AssignEmptyTrayToMove" still name removed members; add the new names (`FindTrayParkingPlan`,
  `ChooseEmptyTray`, `PlanRootMove`, `PlanRootPathClearing`).
- 11 Refactor: the "tray_assignment module" glossary entry and the `GarageServices` / module-types
  `definitions.yaml` entries still say "SW2-1203 branch, not on main"; it merged in PR #1099.
- `npm run verify` reports one problem in 09-build-test-debug.html (not mine).
