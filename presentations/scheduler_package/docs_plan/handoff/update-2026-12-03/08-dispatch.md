# Update 2026-12-03 hand-off: 08 Dispatch

Tab `site/src/content/08-dispatch.html` (key `dispatch`), brought from `main` at `0c91dfda0` to `86310aafb`.
Read: `git diff 0c91dfda0 origin/main -- src/central src/interfaces src/common_ros/src/garage_safety_checker.cpp
src/common_ros/include` in full (source and tests), the 12 central commits, and the current code in the export
(`dispatch.cpp`, `execution_state.cpp`, `execution_state_util.cpp`, `dispatch_ros.cpp`, `garage_tracker.cpp`,
`garage_safety_checker.cpp`, `central_timing.hpp`, `scheduler_ros.cpp`, `scheduler.cpp`, `job_expansion.cpp`).
"Checked against" updated to `86310aafb` (2026-12-03). `npm run verify -- dispatch`: no problems.
`check_definitions.py`: 0 problems.

## What the diff changed, and what changed in the tab

| Diff | Old statement | New statement | Code |
|---|---|---|---|
| PR #1114: `ContinuousGarage{Agv,Bay,Vecs}Info` deleted; `ContinuousGarageInfo` carries the reports | tracker publishes `ContinuousGarageInfo` "(latest reports and their age)" | "(the latest report of each AGV, bay, VECS and VRC, under one header stamp)" | `ContinuousGarageInfo.msg`, `GarageTracker::GetContinuousGarageInfo` |
| PR #1114 / #1107: staleness = report header vs garage-info header | constants row "Report age that stops Dispatch"; stop list "AGV silent for 90 s … any VRC silent for 10 s" | age measured when the tracker published the garage info (`IsGarageInfoReportStale`, `GetDt`); stop list reworded to "report older than …"; added: queued reports no longer count as stale, and if the tracker goes quiet the 60 s garage-info check (still against `now`) stops Dispatch; `kVecsUpdateStaleness` holds a start but does not stop | `Dispatch::MainTimerCallback`, `IsGarageInfoReportStale`, `IsContinuousGarageInfoStale`, `ActOnStarting` |
| same, VRC section | intro "stops when a VRC has not reported for 10 s"; Freshness bullet | "latest report more than 10 s old"; Freshness bullet says the age is taken against the garage-info header (PR #1107) | `IsVrcGarageInfoStale` |
| PR #1081: exact bay states | INSERT created on PROCESSING_INSERT → VEHICLE_INSERTED | INSERT created on any transition into AWAITING_INSERT_JOB with a payload on the bay's tray; "renamed from" note for VEHICLE_INSERTED | `Dispatch::CreateJobsFromEvents` |
| `1b7a93e9b`: retrieve no-show | (not described) | new paragraph in `ds-what-the-response-does-to-a-job`: AWAITING_PATRON or ABORTING_RETRIEVE → AWAITING_INSERT_JOB errors the matching active RETRIEVE ("Patron did not arrive") before the INSERT is queued; runs before the event is applied; no match → warning, INSERT still queued; PROCESS_RETRIEVE still completes | `CreateJobsFromEvents`, `FailRetrieveOnPatronNoShow` |
| PR #1081 in `BayCommandMatchesBayEvent` | event row only said "1 completes, 0 on the way, -1 diverges" | added a short table of completing and in-progress bay states per bay command, with the two in-progress state groups | `execution_state_util.cpp` (`IsInsertInProgress`, `IsRetrieveInProgress`) |
| PR #1081 in `GetUnassignableAgvs` | exception "under an inserted car" | "under a car in a bay in AWAITING_INSERT_JOB" | `Dispatch::GetUnassignableAgvs` |
| PR #1081 in the safety checker | BLift VRC moves only while bay READY_TO_RETRIEVE or VEHICLE_INSERTED | … or AWAITING_INSERT_JOB (`GarageSafetyChecker::IsSafe`) | `garage_safety_checker.cpp` |
| PRs #1121, #1122: `lift` package and bay VRC lift bridge removed | (BLift bullet did not say who moves the carriage) | Dispatch's `VrcMove` goal is the only command that moves a BLift carriage; the bay reads the VRC report | bay commits `2d370b5b0`, `59d6f8460`, `aead9e0af` |
| PR #1090 (VRC rejects moves while not ready) | "waits only for acceptance" | adds: a refused goal leaves the node unsent, retried next tick | `DispatchRos::SendVrcCommand` returns false on rejection |
| PR #1110: `PruneToLayout` | (absent) | one paragraph after the component table: what it drops; only its tests call it on `main`, so nothing changes in what Dispatch tracks or puts in a `PlanRequest` | `garage_state_pruning.cpp`; grep over `src/` finds no caller |
| PR #1124: `/api/layout` | (absent) | one clause in the `central_api` row | `central_api/rest_api.py` (not in `central`, does not touch Dispatch) |
| PR #1081 numbering, contract | `base_state` bullet | adds: bay states are numbered as in `BayReport.msg`; a car waiting is AWAITING_INSERT_JOB (4), was VEHICLE_INSERTED (9) | `BayReport.msg`; scheduler scenario YAMLs changed `state: 9` → `state: 4` |
| tests | `dispatch_tests.cpp` row | adds `RetrieveNoShowErrorsAndReparks`, `ConfirmedRetrieveSucceeds` | |
| What to remember | "a report older than 10 s stops Dispatch" | "a report more than 10 s older than the garage info carrying it" | |

PR #1106 (size-class rank fix) is `central_api/patron_migrations.py` only: nothing in this tab.

## Checked and still true

- Plan triggers (`ShouldCallPlanner`, 5 conditions in order), `GetPlannerServiceRequest` field by field, request
  strategy and `UpdateAgvsNotBusyCount` overwriting with zero, `ShouldPendingJobBePlanned`: unchanged.
- Future state (`ExecutionGarageState::Apply`, bay commands still to READY_TO_INSERT / READY_TO_RETRIEVE): unchanged.
- The 14 response checks in code order and their wording (tab table and figure 177): `PlanClientCallback`,
  `CreateExecutionStatePtr`, `Schedule::Append` unchanged; count still 14. What each rejection does
  (`RejectPlanResponse`): unchanged.
- Very-low-battery lists: only the AWAITING_INSERT_JOB exception and the report type changed (`AgvReportMsg`
  directly; `ChargeAgvs` now takes `std::vector<AgvReportMsg>`).
- Scheduler callbacks into central: `scheduler_ros.cpp` (`clear_waypoints_request_fn_`, `rebalance_garage_request_fn_`,
  `reset_bay_state_request_fn_`) and their call sites (`Scheduler::Plan`, `ExpandInsertJob`) unchanged. The Plan
  service messages (`Plan.srv`, `PlanRequest`, `PlanResponse`, `ScheduledJobData`, `SchedulerJob`, `ActionNode`)
  have no diff, and the scheduler diff does not touch `retain_job`, `needs_bay_in_retrieve`, `success`,
  `node_indices` or `bay_arrival_node_guid`. The tray assignment module (SW2-1203) does not change the interface.
- Contract tables (`ds-what-dispatch-assumes`, `ds-changes-that-matter`, `ds-known-gaps`): still true.
- Stop / start / STARTING / STOPPING lists, `AreAllBaysStopped` (READY_TO_RETRIEVE), job sources other than the bay event.

## Fixes not caused by the diff (execution, event and VRC sections)

- "Completing an action … applies the node to the latest state and frees its space in the safety checker":
  true for AGV and bay actions only. A VECS completion applies the node but does not call
  `safety_checker_->CompleteAction`; a VRC completion applies the event itself, not the node, and does not call
  it either (`ExecutionState::UpdateInternal`). Reworded.
- VRC completion: "ERROR diverges" was incomplete. `VrcCommandMatchesVrcEvent` returns -1 for every state other
  than IDLE at the requested floor and CLOSING / MOVING / OPENING (IDLE at another floor, INITIALIZING, DISABLED,
  UNKNOWN), and a state change with no leading action diverges. Reworded.
- Bay row: "1 completes" holds only when the leading action is ready (otherwise nothing happens). Reworded.
- Everything else in "From action node to command", "How events complete actions", "Failures, divergence and stops"
  and the VRC section was checked line by line against `execution_state.cpp`, `send_ready_agv_adaptor.cpp`,
  `garage_tracker.cpp` (`VrcReportCallback`, `CorrectVrcTrayPoses` on a state change to IDLE),
  `garage_safety_checker.cpp` (`IsVrcAccessSafe`) and `dispatch_ros.cpp` (100 s acceptance timeout) and found true.

## Not verified

- Run-time behaviour of the no-show path (read from code and `RetrieveNoShowErrorsAndReparks`, not observed).
- That a refused VRC goal is harmless for the safety checker: `SendReadyVrcCommand` calls
  `safety_checker_->Apply` before `sendVrcCommand`, so a refused goal is applied again next tick. Not traced; the
  tab does not claim either way.

## Removed or replaced ids

None. No new headings.

## Requests for other tabs

- **04 Plan call** (`04-plan-call.html` line ~545, `BayTransition`) and **05 Task planning** (lines ~566, 569
  list PROCESSING_INSERT / PROCESSING_RETRIEVE): bay states are now the exact states of `BayReport.msg`
  (PR #1081); see `bay_rebalancing.cpp` on `main`.
- Any tab that describes `ContinuousGarageInfo` or report staleness: the per-entity `Continuous*Info` wrappers
  are gone (PR #1114).

## Figures

- `175_dispatch_status`: stop-conditions note reworded (report age against the garage-info header; "silent" →
  "report older than"). Rebuilt.
- `176_dispatch_job_lifecycle`: source label `VEHICLE_INSERTED` → `AWAITING_INSERT_JOB`; new solid pink edge
  active → completed: ERROR, "RETRIEVE, patron no-show: bay -> AWAITING_INSERT_JOB (FailRetrieveOnPatronNoShow)".
  Tab caption extended. Rebuilt, checked visually.
- `123`, `124`, `177`, `178`: checked, nothing untrue; not rebuilt. Module docstring now cites `86310aafb`.
