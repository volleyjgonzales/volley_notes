# Update to `86310aafb`: 02 Garage model, 03 Layout file, 07 Action graph

Diffs read: `git -C ~/volley diff 0c91dfda0 origin/main -- src/common_ros src/vrc src/bay src/interfaces src/launcher`
(full), the VRC, staleness and pruning parts of `src/central`, `src/central_api` (PR #1124, merge `3a094edb6`),
the scheduler files of the tray assignment module that touch the garage model (`garage_services.hpp`,
`garage_nodes.*`, `task_planning/tray_assignment/{headings,masks,root_path,agv_eviction}.cpp`, `scheduler.{hpp,cpp}`),
`planner_core/schedule_events.*`. Code read from the export at `86310aafb`.
`npm run verify -- garage-model | layout-file | action-graph`: no problems. All three "Checked against" lines now
say `main` at `86310aafb` (2026-12-03).

## 02 Garage model

What the diff changed and what I changed:

| Old statement | New statement | Code |
|---|---|---|
| Constructor snippet ends with `StorePreferredPayloadHeadingsForRetrieval();` | Snippet shows `cost_model_`, `services_ {…}` and `task_planning::tray_assignment::StoreRetrievalHeadings(motion_graph_, *layout_, cost_model_)`; paragraph explains `GarageServices` (const refs, why `Scheduler` is not copyable/movable) | `scheduler.cpp` `Scheduler::Scheduler`, `scheduler.hpp`, `garage_services.hpp`, `tray_assignment/headings.cpp` |
| Direct `Query` calls "in tray assignment (does another tray block the root tray's next pose?)" | In the module: `CollectTraysBlockingPath` (pose or swept edge on the moving tray's path) and `FindParkingPlanByEvictingAgvs` (chargers' AGVs overlapping the destination); also added the safe-interval AGV planner, which was missing before (not caused by the diff; verified in `safe_interval_agv_planner.cpp` at both commits) | `root_path.cpp`, `agv_eviction.cpp` |
| "Which structure answers which question": no node-type helpers | New row: `IsWaypointNode` / `IsParkingNode` (`garage_nodes.hpp`) | `garage_nodes.cpp` |
| "Who holds a copy": `working_state` row | Adds that the module's free functions read it by `const&` and the AGV eviction search copies it per candidate move | `tray_assignment.cpp`, `agv_eviction.cpp` |
| VRC node: states IDLE…ERROR, "only driver is simulated" | Adds `INITIALIZING`, names `MockHWDriver`; new list: rejects moves unless idle, floor has a gate, nothing pending and `ready_to_move`; idle polls every 100 ms and a failed poll goes to ERROR; skips a move only when stopped at the floor with the gate open; goal completes only on `IsMoveComplete` (idle, floor, gate open), aborted on ERROR; ErrorState drops the request, stays ≥1 s, returns to IDLE when connected and ready. Then: shared checks/timing files; Dispatch waits only for acceptance, a rejected goal is not marked received and is retried; a BLift bay reads `/vrc/r<id>/report` through `VrcInterfaceRos` (`bay.vrc_id` from the launcher) and `StoppedFloor` | PR #1090 (`manager.cpp`, `sm/idle_state.cpp`, `sm/error_state.cpp`, `sm/opening_state.cpp`, `status_checks.*`, `sm/timing.hpp`, `vrc_ros.cpp`); PRs #1121/#1122 (`bay/vrc_interface*.{hpp,cpp}`, `blift_state_machine_component.cpp`, `launcher/bay_nodes.py`); `central/dispatch_ros.cpp`, `execution_state.cpp` |
| Section intro: central tracks / stops / gates | Adds: central sends every VRC move straight to the VRC; a BLift bay never moves the carriage | as above |
| Stage table, Dispatch row: "stops when a VRC's report is older than 10 s" | Stale = report stamped > 10 s before the continuous garage info that carries it (header vs header, not the clock); Dispatch sends VrcMove goals directly for free-standing VRCs and BLifts | PR #1107/#1114, `Dispatch::IsGarageInfoReportStale` |
| Safety row: "blocked while a BLift bay on that VRC is not idle" | Names idle: `STATE_READY_TO_RETRIEVE` or `STATE_AWAITING_INSERT_JOB` (was `STATE_VEHICLE_INSERTED`) | `garage_safety_checker.cpp`, PR #1081 |
| Gap: `MOVE_LIFT_TO_FLOOR` not used, nothing sends it, bay rejects it | Still true on `main` (only `BayCommand.msg`, `print_utils.cpp`, and the reject branch in `bay_state_machine.cpp` mention it); added that the bay no longer has any way to move a lift | grep over the export |
| Tests table | New row: `vrc/test/test_manager.cpp`, `test_status_checks.cpp`, `sm/test_idle_state.cpp`, `sm/test_error_state.cpp`, `bay/test/vrc_interface_tests.cpp` | |
| What to remember (VRC bullet) | Adds the VRC node's reject/complete guarantees and that a BLift bay only reads the report | |

Checked and still true: `DiscreteGarageState` (only tests changed: bay-state names), the event table, `Set`,
`GarageGraph`, `PoseGraph`, `Layout`, `CollisionTable` (no source change in `common_ros` except
`garage_safety_checker.cpp` and `print_utils`), the VRC ride cost and the `vrc.*` parameters (0.254 m/s, 0.2 m/s²,
5 s / 5 s still in `params.yaml`; only the `lift:` block and its comment went), Task planning, Motion planning and
Action graph rows of the stage table, `CollectTraysHeldInBays` (tray held until ready to retrieve), the Figure 16
caption (`READY_TO_RETRIEVE` still exists). The tab names no other bay state, so `BayReport.msg`'s renumbering and
`print_utils::BayStateName` need no text.

## 03 Layout file

The parser (`common_ros/src/layout.cpp`, `layout.hpp`), `common_py/layout.py`, `tape_layout.cpp`, vis and every
layout file are unchanged (empty diff). Changes:

- "Two parsers" section: launcher row now says it passes `bay.vrc_id` to multi-floor bays. New short list of
  two newer readers: `volley::central::PruneToLayout` / `PruneDocumentToLayout` (what it drops; only its tests
  call it on `main`, pruning a combined Pecos state to the eng or qa half) and `GET /api/layout` (PR #1124:
  `central_api/rest_api.py`, `layout_document.py`; the file re-serialised as JSON with `yaml.safe_load`, not
  through either parser, `X-Layout-Name` header).
- Floor-spec paragraph: the launcher also passes `bay.vrc_id` (the VRC whose `nodes` contain the bay) and fails if
  none; the bay follows that VRC's reports.
- `StorePreferredPayloadHeadingsForRetrieval` → `StoreRetrievalHeadings` (node-type table and bay-order bullet, with
  one "renamed from" note).
- Layouts table: `5675_pecos_sandbox_eng/_qa` also used by the layout-pruning tests.
- Tests table: pruning tests and `central_api/test/test_layout_document.py`.

Checked and still true: `insert_floor` readers (launcher `_is_multi_floor_bay`, `bay_sim.cpp`; nothing in the
scheduler or central), `root_node` (only `GarageTracker::CorrectVrcTrayPoses`; the plan viewer's Python reads it
too, not new and not mentioned), md5 (scheduler, dispatch, `ConsistencyMonitor` unchanged), every parser check and
known issue.

## 07 Action graph

`action_graph.cpp`, `ActionNode.msg`, `Schedule.msg`, `PlanRequest/Response.msg`, `vrc_interfaces` unchanged.
`BuildActionGraph`'s signature, `ExcludeCommittedResources`, the "Failed to build the action graph" path and
`FindPayloadDeliveryAction` in `scheduler.cpp` unchanged. In `dispatch.cpp` the hunks are staleness, job creation
and logging only: `ShouldCallPlanner`, `enable_overlapping_planning_` (false, no setter), the commented-out
`SplitSchedule`, the base-schedule fill and the "Not every node in the base schedule…" check are as described.
Change: the VRC-command paragraph now says the VRC node rejects a move unless idle and ready, completes it only idle
at the floor with the gate open (link to `gm-vrc-floors-gates-and-the-ride`), and that Dispatch sends every VRC
command to the VRC node, a BLift's included. The "send it to a floor it is already at and wait forever" sentence
still holds: Dispatch completes a VRC action on a `VrcStateChanged` (`VrcCommandMatchesVrcEvent`), and a move to the
current floor changes no state.

## Figures

- **51** (`fig_concepts.py`): constructor note now `tray_assignment::StoreRetrievalHeadings(…)`. Rebuilt.
- **52** (`fig_concepts.py`): "Who uses it" row `collision_table_.Query(...) in AssignTrays` →
  `services.collision_table.Query(...) in CollectTraysBlockingPath`. Rebuilt.
- **75** (`fig_garagemodel.py`): build-chain note names `StoreRetrievalHeadings`. Rebuilt.
- **105** (`fig_layout.py`, tab 03): task-planning card names `StoreRetrievalHeadings` and
  `GetPreferredRetrievalHeading`; central card has a `PruneToLayout` line. Rebuilt.
- Built with `python3 scripts/diagrams/build.py 51_ 52_ 75_ 105_`.

## Not verified

- That a rejected VRC goal is retried: read from `ExecutionState` (`MarkActionReceived` only on a successful
  `sendVrcCommand`), not run.
- `MockHWDriver` as the only VRC driver: only file under `vrc/src/drivers/` on `main`.

## Removed or replaced ids

None. No new ids.

## Requests for other tabs

- **04 Plan call** (`04-plan-call.html`, the constructor snippet and its paragraph) and **05 Task planning**,
  **06 Motion planning** (tables naming `StorePreferredPayloadHeadingsForRetrieval`): the function is now
  `task_planning::tray_assignment::StoreRetrievalHeadings` (`headings.cpp`); `FindPreferredTrayHeadingForRetrieval`
  (named in tab 04) no longer exists; the reader is `GetPreferredRetrievalHeading`.
- **11 Refactor / owner of the glossary term "tray_assignment module"**: its `def` still says "draft PR #1099, not on
  main"; the module merged (PR #1099). Same for the `definitions.yaml` "GarageServices (SW2-1203 branch, not on
  main)" proposed-code card, if 11 keeps it.
- **08 Dispatch**: VRC staleness is now header-to-header (`IsGarageInfoReportStale`); `FindAgvGarageInfo` →
  `FindAgvReport`; tab 02's stage table links to you for the detail.
- **10 Simulation**: a BLift bay now follows the VRC report (`VrcInterfaceRos`, `bay.vrc_id`); no lift node or VRC
  lift bridge is launched any more (`lift.launch.py`, `lift_nodes.py`, `vrc_lift_bridge_component.cpp` removed).
