# 05 Task planning: update to `main` at `86310aafb` (2026-12-03)

Diff read in full: `git diff 0c91dfda0 origin/main -- src/planner/scheduler ':!…/test/scenarios'` (8 commits), plus
`planner_core/schedule_events.*` and `interfaces/msg/BayReport.msg` (bay state rename). New code read in the export:
`task_planning/tray_assignment/*.{hpp,cpp}`, `garage_services.hpp`, `garage_nodes.{hpp,cpp}`, `tray_assignment.cpp`,
`scheduler.{hpp,cpp}`, the module tests and `test/include/scheduler/test/task_planning/{garage,plan_check}.hpp`.
Author's notes (`tickets/SW2-482…/SW2-1203_tray_assignment/`) read for intent.

## Summary of changes

Words (tags stripped): 11 654 before, 12 578 after (+8 %). The growth is the new "Who decides and who writes"
subsection (module, `GarageServices` declaration, decision table) and the `FindTrayParkingPlan` declarations; the
rest of the tray section was rewritten in place, not appended to. Scope box: checked against `86310aafb`.

## Facts corrected (old claim → what the code says, where)

Tray assignment (section 4), rewritten from the new code:
- All decisions were `Scheduler` methods in `tray_assignment.cpp` → free functions in namespace
  `volley::scheduler::task_planning::tray_assignment` (library `scheduler_tray_assignment`, does not link the scheduler):
  `ChooseEmptyTray` (empty_tray), `FindTrayParkingPlan` (blocking_trays, was `ResolveBlockingTrays`),
  `ChooseTrayParkingPlan`/`FindParkingPlanByEvictingAgvs` (agv_eviction, was `ResolveByEvictingAgvs`),
  `PlanRootMove`/`CollectTraysBlockingPath`/`PlanRootPathClearing`/`ResolveDestinationHeading` (root_path),
  masks and headings helpers. `AssignTrays` keeps the walk and every DAG write through the file-local
  `TrayDagWriter::{EmitMoveChain, CommitRootMove, OrderAfterPriorOccupants}`. New subsection
  `tp-who-decides-and-who-writes` with the real `GarageServices` declaration and a decision/function/returns/caller table.
- `GarageServices` (garage_services.hpp): owned by `Scheduler` as `services_`, built in its constructor;
  `GetServices()`; `Scheduler` is now non-copyable and non-movable.
- Blocking-tray loop now six steps: plan on a copy (`PlanRootMove`, `PlanRootPathClearing`), then emit per round.
  Rescan after a round and the advance fallback's next-step check count the edge swept to reach each step
  (`1a904c450`, `CollectTraysBlockingPath`). Advance fallback only when the next step (pose + swept edge) is clear.
  Advance move: now applied to `working_state` when emitted (old deep dive said "not applied again").
  `TODO(any)` → `TODO(SW2-1355)`. Rounds emitted once by `EmitMoveChain` (`1ef0d72a7`).
- `FindTrayParkingPlan` returns `stdx::Expected<TrayParkingPlan>` with a reason (old: empty plan); cycle bound now
  fails with "Blocking trays of t… cycle: …". Real declarations of `PlannedTrayMove`, `TrayParkingPlan`,
  `ParkingRequest`, `FindTrayParkingPlan` shown.
- Evictions: `FreeChargersCallback` bound to `Scheduler::FindUnoccupiedChargersByTravelTime`, order check is the
  `eviction_order_check_fn` hook; plans carry `PlannedAgvMove`s, the Scheduler makes the `AgvMove`s.
- **Occupancy gap (review item):** still true on `main`. `AssignDestinationAndUnblockingMoves` calls
  `CommitRootMove(event, tray_id, std::nullopt, predecessors)`: the move whose destination tray assignment fills is
  neither ordered after earlier occupants nor recorded at any pose. Stated in the open-destination subsection and
  in a new occupancy table (what each event kind queries and records). Recursive blocker moves: no occupied
  poses; in a root-path clearing ordered only after their destination's occupants, only the source recorded.
- `ChooseEmptyTray` returns `TrayChoice`; the caller writes it. Heading turn only when the destination is a layout node.

Elsewhere in the tab:
- Searches table: `FindPath` called by `PlanRootMove`; `FindPathToOpenSpace` through `FindTrayParkingPlan`;
  `FindNearestEmptyTray` by `ChooseEmptyTray`; `StorePreferredPayloadHeadingsForRetrieval` → `StoreRetrievalHeadings`.
- Stage table row 2 names the module.
- REPARK heading: `ResolveTrayParkingPose` (headings.cpp, shared with tray assignment) replaces
  `IsParkingWithoutBayOrCharger` + `FindPreferredTrayHeadingForRetrieval` (now `GetPreferredRetrievalHeading`).
- CHARGE_PAYLOAD: `FindTrayParkingPlan`, new failure text. READY_FOR_INSERT: `ChooseEmptyTray`.
- Bay state `VEHICLE_INSERTED` → `AWAITING_INSERT_JOB` (PR #1081) in RETRIEVE, INSERT, TRANSITION_BAY_TO_RETRIEVE.
- `ClassifyBay` table: `PROCESSING_INSERT/RETRIEVE` no longer exist; the five insert-flow and five retrieve-flow
  states classify as in progress; `AWAITING_INSERT_JOB` and the rest are `NOT_USABLE` (bay_rebalancing.cpp).
- Put-away check: `FindTrayParkingPlan` through `GetServices()`.
- Deep dive dataflow: `services_` added to the members `const` protects.
- Where the tests are: new row for `test/src/task_planning/tray_assignment/tray_*_tests.cpp`, `test::Garage`,
  `CheckPlanExecutes`, `garage_nodes_tests.cpp`. What to remember: one bullet replaced/added on who decides and the gap.

Checked and still true: job-type templates other than the above, edge helpers, AGV assignment (agv_assignment.cpp
unchanged), validation (validation.cpp unchanged), VECS and VRC sections, failure table.

## Not verified

- Figure 28's edge e0 → e4 (the blocker move claims B21, where the bay transition is recorded) is read from the code
  (`EmitMoveChain` queries every occupied pose with the blocker's footprint), not from a run.
- The gloss of `AWAITING_INSERT_JOB` ("a car stands on the tray and the bay waits for an INSERT job") is from the
  state name and its use as the replacement of `VEHICLE_INSERTED`, not from the bay state machine.
- Figures 41–50 checked by the build's overlap check only, not viewed.

## Removed or replaced ids

None. New id: `tp-who-decides-and-who-writes`. Kept ids with new titles: `bg-filling-a-blank-tray-id-assigntrayidforemptymove`
(now "Filling an open tray: ChooseEmptyTray"), `bg-inside-resolveblockingtrays` ("Inside FindTrayParkingPlan").

## Requests for other tabs

- **11 Refactor:** glossary entry "tray_assignment module" lists `ChooseEmptyTray`, `FindTrayParkingPlan`,
  `ChooseTrayParkingPlan`, `FindParkingPlanByEvictingAgvs`, `PlanRootMove`, `PlanRootPathClearing`, `EmitMoveChain`,
  `CommitRootMove`, `TrayDagWriter`. Being later in the file, it wins, so these names link to the refactor tab from
  every tab, including 05's own description of the code. Please drop them or point the entry at
  `tp-who-decides-and-who-writes`. Old names still in 11: `AssignEmptyTrayToMove`, `ComputeTrayCollisionId`,
  `FindPreferredTrayHeadingForRetrieval`, `IsParkingWithoutBayOrCharger`, `ResolveBlockingTrays`, `ResolveByEvictingAgvs`.
- **01 Overview:** `ResolveBlockingTrays` (2×) → `FindTrayParkingPlan`.
- **02, 03, 04, 06:** `StorePreferredPayloadHeadingsForRetrieval` → `StoreRetrievalHeadings` (headings.cpp, called
  from the Scheduler constructor); 04: `FindPreferredTrayHeadingForRetrieval` → `GetPreferredRetrievalHeading`;
  06: `AssignEmptyTrayToMove` → `ChooseEmptyTray`.
- **08 Dispatch:** `VEHICLE_INSERTED` (2×) → `AWAITING_INSERT_JOB`.
- **09 Build, test and debug:** `ResolveBlockingTrays` (4×) → `FindTrayParkingPlan`; the eviction search is now
  `FindParkingPlanByEvictingAgvs` in `agv_eviction.cpp`. Figure 35 (`fig_code4.py`, `ENTRY`) still lists
  `ResolveBlockingTrays` under "tray assignment"; the module tests are a new entry point.

## Figures

Rebuilt: 24, 27, 28, 33, 37, 41, 42, 43, 44, 46, 49, 50, 55, 56 (`fig_code.py`, `fig_code3.py`, `fig_code4.py`,
`fig_jobs.py`, `fig_trayassign.py`).
- 27 redrawn: module free functions (teal) versus Scheduler writes (amber); `PlanRootMove`, `PlanRootPathClearing`
  frame, `CollectTraysBlockingPath` with swept edges, `EmitMoveChain` per round, `CommitRootMove`.
- 28 rewritten: e1 (destination filled by tray assignment) records nothing; e4 claims the root path; e2 queries only
  destination and source; e1 → e2 comes from job expansion. The old figure showed e1 recorded at B21 and on its path,
  which the code never did.
- 55, 56: step tables rewritten to `ChooseEmptyTray` → `TrayChoice`, and `ChooseTrayParkingPlan` →
  `FindTrayParkingPlan` → `EmitMoveChain` / `CommitRootMove` (no occupancy for the root move).
- 37: columns `FindTrayParkingPlan`, `ChooseEmptyTray`, `ResolveTrayParkingPose` replace `ResolveBlockingTrays`,
  `FindPreferredTrayHeadingForRetrieval` (computed from the snapshot).
- 33: `AWAITING_INSERT_JOB`, `TRANSITIONING_TO_PROCESSING_RETRIEVE`, `AWAITING_VEHICLE`, flow-state rows in the
  ClassifyBay table.
- 24, 41–50: renamed functions and bay state.

## Site requests

None. `npm run verify -- task-planning`: OK.
