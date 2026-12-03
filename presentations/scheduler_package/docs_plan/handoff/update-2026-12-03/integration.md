# Update 2026-12-03: integration

Integration of the seven hand-off notes of the delta update from `main` at `0c91dfda0` to `main` at `86310aafb`
(brief: `docs_plan/UPDATE-2026-12-03.md`). Code read from the export in the session scratchpad and with
`git -C ~/volley show/diff` (read-only). No tab was restructured; every change below is a small integration edit.

Final state: `npm run verify` OK (all tabs), `npm run check` 0 errors / 0 warnings, `npm run build` OK,
`node scripts/check-dist.mjs` OK (12 panels, 5 group labels, 614 ids), `python3 docs_plan/tools/check_definitions.py`
0 problems, `python3 scripts/diagrams/build.py` (full build, dark and light, `theme-map.json`,
`site/src/styles/figures-light.css`, `figures/viewer.html`) with no overlap warnings. Every tab's scope box says
"Checked against: `main` at `86310aafb` (2026-12-03)".

## What changed, per tab and file

| Tab / file | Change | Why (code) |
|---|---|---|
| 01 Overview | Walk-through, stage 2: "Wherever two events use the same space, `OrderAfterPriorOccupants` adds an edge" → "Where a move uses space that an earlier recorded event used, … (a move whose destination tray assignment fills in is not recorded)" | `tray_assignment.cpp`: `AssignDestinationAndUnblockingMoves` calls `writer.CommitRootMove(event, tray_id, std::nullopt, predecessors)`; agrees with tab 05's occupancy table |
| 02 Garage model | `GarageGraph` code block comment `// StorePreferredPayloadHeadingsForRetrieval()` → `// filled by tray_assignment::StoreRetrievalHeadings()` | `garage_graph.hpp` `SetRetrievalHeading`; `headings.cpp` |
| 02 Garage model | VRC "rejects a move it cannot start": adds that `VrcRos::HandleMoveGoal` also rejects a goal while another goal is still active | `vrc/src/vrc_ros.cpp` (`active_move_handle_` check before `Manager::RequestMove`) |
| 05 Task planning | "Where the tests are", module row: link to the module-test how-to (`#dv-module-tests`, tab 09) | request from 09-10 |
| 11 Refactor | Figure 60 caption: `TrayDagWriter` was "the only code that writes `PlanContext`" → the writer, `AssignTrays` and `AssignDestinationAndUnblockingMoves`, all in `tray_assignment.cpp`, are the only tray assignment code that writes it | see disagreement 1 |
| 11 Refactor | "`FindRootTrayPath` became `PlanRootMove`" → the planned public `FindRootTrayPath` became `PlanRootMove`; a file-local `FindRootTrayPath` in `root_path.cpp` still runs the path search | `root_path.cpp` (anonymous namespace) |
| 03, 04, 06, 07, 08, 09, 10, 12 | No content change; their old-name mentions are deliberate "renamed from" notes or history (checked one by one, list below) | |
| `glossary.yaml` | See section "Glossary and hover cards" | |
| `definitions.yaml` | Section comment for `motion_planner`: "main at 0c91dfda0" → "main at 86310aafb (unchanged since 0c91dfda0)" | `git diff --stat` of `motion_planner` is empty |
| `fig_proposal.py` | 60: subtitle says the same as the corrected caption. 58 (deck only): the proposed solver's list of pure functions `ChooseEmptyTray, ResolveBlockingTrays, FindCriticalPath` → `ChooseEmptyTray, FindTrayParkingPlan, PlanRootMove`; the "today" card's hand count "~280-line loop + 11 helpers" → "loop over the DAG; decides via tray_assignment free functions" | `tray_assignment.cpp`, module headers; PLAN.md rule 4 (no hand counts) |
| Figure scripts | Commit stamps `0c91dfda0` → `86310aafb` in `fig_actiondag.py`, `fig_eventdag.py`, `fig_layout.py` (two rendered footnotes), `fig_layout2.py` (three rendered footnotes and the docstring), `fig_mpcode.py`, `fig_reserve.py`, `fig_searches.py`, `fig_context.py`, `fig_sim2.py` (docstring) | every file those notes cite (`layout.*`, `pose_graph.cpp`, `pose_utils.cpp`, `collision_geometry.cpp`, `discrete_garage_state.cpp`, `action_graph.cpp`, `plan_context.hpp`, `common/math_utils.hpp`, `vis`, `motion_planner`) has no diff between the two commits; `planner_core` changed only `BayTransition::ToString` and the bay state rename, which no `fig_eventdag` figure shows |
| `README.md` | Opening paragraph and Sources: `86310aafb` (2026-12-03); handoff paragraph names this update's brief and folder; figure-module table: 55 `ChooseEmptyTray` (was `AssignEmptyTrayToMove`), 60 "on `main`" (was "branch") | |
| `site/README.md` | One sentence after the intro: the commit the tabs describe, pointing at `../README.md` "Sources" (the file had no evidence paragraph) | |
| `docs_plan/PLAN.md` | One note under the title: updated to `86310aafb` on 2026-12-03, see `UPDATE-2026-12-03.md` | |
| `site/src/data/docs.ts` | No change; all twelve summaries still fit (tab 11's "what is in progress" still holds: SW2-1324, SW2-1350, SW2-1287/1288) | |

## Old names (task A)

Grepped `site/src/content/`, `site/src/data/`, `scripts/diagrams/` and the built SVGs; each name checked against the
export. Also grepped every identifier the diff removed from the scheduler headers, `tray_assignment.cpp`,
`job_expansion.cpp`, `scheduler.cpp`, `bay_rebalancing.cpp`, `plan_context.hpp`, `planner_core`, `interfaces` and
`common_ros/include` and that no longer occurs in the export.

| Name | On `main`? | Remaining mentions and their status |
|---|---|---|
| `ResolveBlockingTrays` | gone (one comment in `system_tests/.../system_clean_garage_unstashes_waypoint.py`) | renamed-from notes in 01, 05, 06, 09 (old test name in the renamed-tests table), 11 (Replaces column); glossary alias of the new `FindTrayParkingPlan` entry; figure 60 "// was"; `fig_proposal.py` `BEFORE` (dead data of the unregistered figure 59, left as history) |
| `TrayDestinationPlan` | gone (now `TrayParkingPlan`) | glossary alias only; `BEFORE` |
| `StorePreferredPayloadHeadingsForRetrieval`, `FindPreferredTrayHeadingForRetrieval` | gone | renamed-from notes in 03, 04, 06, 11; 02's code comment fixed |
| `AssignEmptyTrayToMove`, `ResolveByEvictingAgvs`, `ComputeTrayCollisionId` | gone | renamed-from notes in 04, 05, 06, 11; glossary aliases; figure 60 "// was" |
| `IsParkingWithoutBayOrCharger`, `AgvEvictionPlan`, `ResolveRequest`, `PlannedTrayMoves` | gone | none (only `BEFORE` for `ResolveRequest`) |
| `FindRootTrayPath` | **still exists**, file-local in `root_path.cpp` | kept; 11 corrected (above); glossary spelling under "Blocking trays" |
| `FindDestinationForRootTray`, `FindBlockingTrayResolution`, `PlanAgvEvictionsToChargers`, `AreTrayMovesReachable`, `ChargerQuery`, `ClearingFailure`, `agv_evictions` | still exist (file-local or new) | current mentions stay |
| `STATE_VEHICLE_INSERTED`, `STATE_PROCESSING_INSERT`, `STATE_PROCESSING_RETRIEVE`, `STATE_DOOR_VALIDATION` | gone (`BayReport.msg` renumbered, PR #1081) | renamed-from notes only (04 ×2, 05, 08 ×2); no figure. `PROCESS_RETRIEVE` (a `BayCommand`) and `TRANSITIONING_TO_PROCESSING_RETRIEVE` (a state) are current |
| `LiftReport`, lift services and topics, `vrc_lift_bridge`, `ContinuousGarage{Agv,Bay,Vecs}Info`, `FindAgvGarageInfo`, `external_lift_driver` | gone | none |
| `BayTransition` event strings | `ToString` prints `State: <BayStateName> Command: <to_string(BayCommand)>` | only quoted in 09 (the stale-recording gap, correct); 04 says `ToString` names the state; no figure quotes one |
| `0c91dfda0` | — | none left in figure scripts or SVG text; only in history (PLAN.md body, README Sources sentence, the old notes) |

## Disagreements and how the code settled them

1. **Who writes the plan in tray assignment.** Tab 11 (figure 60 caption) and `fig_proposal.py` (figure 60 subtitle):
   `TrayDagWriter` is "the only code that writes `PlanContext`". Tab 05: the `Scheduler` makes every change in
   `tray_assignment.cpp`. Code: besides `TrayDagWriter::{EmitMoveChain, CommitRootMove, OrderAfterPriorOccupants}`,
   `Scheduler::AssignTrays` adds the round's-last-move → root edge (`ctx->event_dag.AddDependency`),
   `Scheduler::AssignDestinationAndUnblockingMoves` adds the eviction `AgvMove`s (`ctx->AddChainedEvent`,
   `ctx->agv_evictions.insert`, `AddDependency`) and the file-local `ChainTrayEvent` adds chain edges. Tab 05 and
   tab 12 ("only `tray_assignment.cpp` writes events and edges") are right; tab 11 and figure 60 fixed.
2. **`FindRootTrayPath`.** Tab 11 said it "became `PlanRootMove`"; it survives as a file-local helper in
   `root_path.cpp` that `PlanRootMove` calls. Tab 11 fixed.
3. **Occupancy of a move whose destination tray assignment fills.** Tab 01 ("wherever two events use the same space")
   overstated; tabs 05 and 11 (risk 8) are right (`CommitRootMove(event, tray_id, std::nullopt, predecessors)`).
   Tabs 04 (DAG-growth table) and 12 (edge kinds) do not contradict it. Tab 01 fixed.
4. **Glossary targets of the module's functions.** The "tray_assignment module" entry (tab 11) captured
   `ChooseEmptyTray`, `FindTrayParkingPlan`, `ChooseTrayParkingPlan`, `FindParkingPlanByEvictingAgvs`, `PlanRootMove`,
   `PlanRootPathClearing`, `FindRootTrayPath`, `EmitMoveChain`, `CommitRootMove`, `TrayDagWriter`, so they linked to
   Refactor from every tab (built page before the fix: all `ChooseEmptyTray` links went to
   `pr-in-progress-tray-assignment-module`). Settled by where the mechanism is explained (tab 05). See below.
5. **VRC node's reject rule.** Tabs 02, 07, 10 each list a subset; none is wrong. Tab 02, the reference account,
   missed the `VrcRos::HandleMoveGoal` active-goal rejection; added. Complete-only-idle-at-floor-with-gate-open
   (`IsMoveComplete`), error recovery to idle, "Dispatch sends every VRC goal", "the lift package and the lift bridge
   are gone", header-to-header staleness (`Dispatch::IsGarageInfoReportStale`) and its limit (the 60 s garage-info
   check still uses `now`) agree across 02, 07, 08, 10.
6. **`PruneToLayout`.** 03 and 08 agree that only `central/test/garage_state_pruning_tests.cpp` calls it (grep of
   the export). 03's list of what it drops is the precise one (bays without an inbound heading, VECS not on an
   `EvCharge` node, unknown VRCs, disabled nodes); 08's one-line summary is compatible. No change.
7. **Bay states.** 02, 04, 05, 08, 09, 10 all use the exact `BayReport.msg` names; 05's gloss of
   `AWAITING_INSERT_JOB` (car on the tray, bay waits for an INSERT job), listed "not verified" by 05, matches
   `docs/architecture/bay.md` on `main` (`verifying_insert --> awaiting_insert_job: insert_verified`,
   `aborting_retrieve --> awaiting_insert_job: retrieve_reset`).
8. **Libraries and test binaries.** 01 and 09 agree with `scheduler/CMakeLists.txt`: static `scheduler_utils`
   (`garage_nodes.cpp`, `move_events.cpp`, `utils.cpp`) and `scheduler_tray_assignment` (six files, links only
   `scheduler_utils`), both linked into shared `scheduler`; test-only `scheduler_initial_states`; one
   `tray_<name>_tests` binary per name in `tray_assignment_tests`; `utils/garage_nodes_tests` in `scheduler_tests`.
9. **`GarageServices`.** 01, 02, 04, 05, 09, 11 and the glossary agree with `garage_services.hpp` (four const
   references, copy and move assignment deleted) and `scheduler.hpp` (`services_`, `GetServices()`, copy and move
   deleted). File attributions of every module function cited in 01–12 checked against the export; all right.
10. **SW2-1203 status.** No tab, glossary entry, hover card or figure calls it in progress, draft or "not on main";
    the definitions section header says "on main since PR #1099".

## Glossary and hover cards

`glossary.yaml` (no spelling in two entries, checked by script):
- **tray_assignment module**: `to` `pr-in-progress-tray-assignment-module` → `tp-who-decides-and-who-writes` (tab 05);
  code now `scheduler_tray_assignment`, `task_planning/tray_assignment(/)`, `TrayDagWriter`, `EmitMoveChain`,
  `CommitRootMove` and their qualified spellings; new text phrase "tray assignment module"; def rewritten (decisions
  in the module, the `Scheduler` writes in `tray_assignment.cpp`; merged in SW2-1203, PR #1099, 2026-11-30).
- **New entry `FindTrayParkingPlan`** → `bg-inside-resolveblockingtrays` ("Inside `FindTrayParkingPlan`"): code
  `FindTrayParkingPlan`, `TrayParkingPlan`, `PlannedTrayMove`, `ParkingRequest`, `ApplyTrayMove`,
  `FindBlockingTrayResolution`, `FindDestinationForRootTray`, aliases `ResolveBlockingTrays`,
  `Scheduler::ResolveBlockingTrays`, `TrayDestinationPlan`.
- **Blocking trays** (→ `bg-the-blocking-tray-loop`): code now `PlanRootMove`, `PlanRootPathClearing`,
  `FindRootTrayPath`, `CollectTraysBlockingPath`, `ResolveDestinationHeading`, `RootTrayPath`, `RootPathClearing`,
  `ClearingFailure`; def names them.
- **ChooseEmptyTray**: `ChooseEmptyTray` itself added to `code` (it was missing, so it linked to Refactor), plus
  `Scheduler::AssignEmptyTrayToMove`.
- **AssignDestinationAndUnblockingMoves**: adds `ChooseTrayParkingPlan`, `ResolveTrayParkingPose`; def rewritten.
- **AGV eviction**: adds `FindParkingPlanByEvictingAgvs`.
- **occupancy_history**: adds `TrayDagWriter::OrderAfterPriorOccupants` (the spelling tab 04 uses).
- `GarageServices` → `pc-garage-services` (tab 04) was already right.

Checked in the built page: `ChooseEmptyTray` → 05 `bg-filling-a-blank-tray-id-…`, `FindTrayParkingPlan` → 05
`bg-inside-resolveblockingtrays`, `PlanRootMove` → 05 `bg-the-blocking-tray-loop`, `EmitMoveChain` → 05
`tp-who-decides-and-who-writes`, `FindParkingPlanByEvictingAgvs` → 05 `tp-parked-agvs-and-evictions`,
`ChooseTrayParkingPlan` → 05 `bg-filling-a-blank-destination-…`, `GarageServices` → 04 `pc-garage-services`.

`definitions.yaml`: no entry names a removed symbol (grepped against the removed-identifier list); the
`from: content` proposed-code entries for SW2-1203 are gone (tab 11 replaced them with snapshot entries
`TrayChoice`, the parking-plan types, `RootTrayPath`/`RootPathClearing`); `GarageServices` reads
`include/scheduler/garage_services.hpp` from the snapshot. `check_definitions.py`: 0 problems.

## Still open

- `fig_proposal.py` keeps the `BEFORE` table (old member names, `ResolveRequest`, `TrayDestinationPlan`) of figure 59,
  which is unregistered and used only by `md/07-issue-and-proposal.md`; left as history, not rendered by the site.
- Figure 58 (deck only) was edited in place; the deck itself was not rebuilt or looked at. Its "today" lane still
  describes `AssignTrays` writing `ctx` during its loop, which stays true.
- Figures were checked by the build's overlap check and by grep of their text, not looked at; 27, 28, 35, 60, 127,
  134 and 176 were looked at by their owners.
- Figure 127's left label "BLift sites only" predates this update (VRCs also exist on `550_w21st`, `vrc_sandbox`);
  reported by 09-10, not changed.
- The empty anchor `pr-the-new-pieces-and-how-they-fit-together` in tab 11 has no remaining link; kept (ids are
  permanent).
- `md/` is untouched and contradicts the site, as before.
- Tab 10's two open questions (default bay sensor box without installation parameters; bay readiness after a
  retrieve at ratio 0) remain open.

## Not verified (consolidated from the seven notes, plus integration)

- 01-04: none reported.
- 02-03-07: that a rejected VRC goal is retried (read from `ExecutionState`, `MarkActionReceived` only on a successful
  `sendVrcCommand`; not run); `MockHWDriver` as the only VRC driver (only file under `vrc/src/drivers/`).
- 05: figure 28's edge e0 → e4 (from `EmitMoveChain`'s queries, not from a run); figures 41–50 checked only by the
  overlap check. (The `AWAITING_INSERT_JOB` gloss is now verified, disagreement 7.)
- 06-12: whether the `plan` service wrapper catches exceptions; the PR #1080 fuzzing claim about run growth (both
  marked "not checked" in tab 06).
- 08: run-time behaviour of the retrieve no-show path (`FailRetrieveOnPatronNoShow`, from code and
  `RetrieveNoShowErrorsAndReparks`); whether a refused VRC goal is harmless for the safety checker.
- 09-10: no command was run; `submit-batch-job -i sim-pr-<n>` (deduced; Batch role pulling PR images not checked); a
  manual `nightly-tests.yml` run with `image_tag: pr-<n>`; the stale-recording claim (integration confirmed the three
  files hold `State: 2 Command: 1`, `State: 2 Command: 2`, `State: 3 Command: 3`, no recording holds the new form, and
  `recording.cpp` compares the recorded `input` and `output` when `SCHEDULER_CHECK_RECORDINGS` is set; not run);
  kept from earlier notes: `devc start` / `devc attach`, `gdb` in the container, `/scheduler/debug/printdags`,
  `--gtest_repeat` reuse, the `275_sunrise_b` first-run time.
- 11: that the local SW2-1287 and SW2-1288 commits are the author's current intent; no claim depending on running
  tests beyond what commit messages state.
- Integration: nothing in volley was built or run; the site checks above were run.

## Possible code issues found while documenting

For the owner of the volley code, not for the site. Each is read from `main` at `86310aafb`; none was run.

| # | File | Symbol | Why it may be a problem |
|---|---|---|---|
| 1 | `planner/scheduler/test/scenarios/task_planning/agv_assignment/{FailsWhenBayTransitionTrapsAgv,UsesAgvFreedByBayTransition,OrdersLiftsAroundBayTransitions}.yaml` | `BayTransition::ToString` (`planner_core/schedule_events.hpp`) | The recordings still hold the numeric `State: N Command: N` text, while `ToString` now prints `BayStateName` and `to_string(BayCommand)`; with `SCHEDULER_CHECK_RECORDINGS` set they should fail until re-recorded. |
| 2 | `central/src/garage_state_pruning.cpp` | `PruneToLayout`, `PruneDocumentToLayout` | No caller outside `garage_state_pruning_tests.cpp`; the pruning (PR #1110) has no effect on a running system yet. |
| 3 | `central/src/execution_state.cpp` | `ExecutionState::SendReadyVrcCommand` | `safety_checker_->Apply` runs before `sendVrcCommand`; a refused goal is not marked received and is retried next tick, so the same node may be applied (`GarageSafetyChecker::Apply` → `AddOccupant`) twice. |
| 4 | `central/src/execution_state.cpp` | `ExecutionState::UpdateInternal` | A VECS or VRC completion does not call `safety_checker_->CompleteAction` (only AGV and bay completions do), so space those actions claimed may never be freed in the safety checker (08's finding; whether they claim any space was not traced). |
| 5 | `planner/scheduler/src/tray_assignment.cpp` | `Scheduler::AssignDestinationAndUnblockingMoves` → `TrayDagWriter::CommitRootMove(event, tray_id, std::nullopt, …)` | A move whose destination tray assignment fills is neither ordered after earlier occupants nor recorded at any pose, so later moves into its source or destination are not ordered after it (Refactor risk 8; planned for SW2-484). |
| 6 | `planner/scheduler/src/tray_assignment.cpp` | `TrayAssignmentState::occupancy_history` | Occupants of one pose come back in the order of an unordered set of shared pointers, so edge order can depend on addresses (Refactor risk 7). |
| 7 | `planner/scheduler/src/agv_assignment.cpp` | `AssignAgvs` and helpers | Still throws in four places instead of returning a failure (Refactor risk 9; SW2-1205). |
| 8 | `planner/planner_core/src/schedule_events.cpp` | `TrayMove::ApplyTo` | Moves a tray standing on the destination to node 0 instead of failing; only the module's new `ApplyTrayMove` guards against it (Refactor risk 4). |
| 9 | `interfaces/msg/BayCommand.msg`, `bay/.../bay_state_machine.cpp` | `COMMAND_TYPE_MOVE_LIFT_TO_FLOOR` | Nothing sends it, the bay rejects it, and the bay can no longer move a lift since PRs #1121/#1122: a dead command type. |
| 10 | `vrc/src/drivers/mock_hw_driver.cpp` | `MockHWDriver` | Always connected and ready, and its poll never fails, so the new idle-poll → `ERROR` path (PR #1090) is never exercised in simulation. |
| 11 | `docs/guides/simulation-in-cloud.md` | command table vs `sim_metrics/aws_batch_cli.py` | The guide omits `cancel-jobs`, which the CLI registers. |
| 12 | `system_tests/tests/system_clean_garage_unstashes_waypoint.py` | docstring | Still names `ResolveBlockingTrays`, which no longer exists (now `FindTrayParkingPlan`). |
