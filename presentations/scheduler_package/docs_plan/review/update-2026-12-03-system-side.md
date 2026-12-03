# Review of the 2026-12-03 update, system side (tabs 02, 03, 06, 07, 08, 09, 10, 12)

Independent review of the update from `main` at `0c91dfda0` to `main` at `86310aafb`. Code read from the export
(`scratchpad/volley-main/src`) and, for CI, guides, docker and `central_api`, with `git -C ~/volley show origin/main:…`.
The writers' hand-off notes were read only after this pass, to compare.

## Errors found and fixed

### Tab 06 (`06-motion-planning.html`), 1 fixed

- Tray search, "State and step cost": "The scheduler's mask (`BuildImmobileTrayMask`) ignores AGVs and every tray
  except those held in bays". The mask keeps whatever trays the caller passes as immobile, and the callers pass more
  than the trays held in bays: `ChooseEmptyTray` adds every tray in another bay (`empty_tray.cpp`), and the recursive
  parking search and the root-path clearing add the tray whose blockers are being parked (`blocking_trays.cpp`,
  `immobile_trays_with_root`; `root_path.cpp`, `.immobile_trays = {tray_id}`). Reworded to say so
  (`masks.cpp`, `BuildImmobileTrayMask`).

### Tab 08 (`08-dispatch.html`), 2 fixed

- `PruneToLayout` paragraph: "(an unlocalised AGV is kept)" → "kept, unless the tray it carries is dropped"
  (`garage_state_pruning.cpp`: AGVs are erased when their `tray_id` is not kept; test
  `UnlocalizedAgvCarryingATrayIsDroppedWithItsTray`).
- `BayCommandMatchesBayEvent` paragraph: "Any other state is -1" is true only for the three commands in the table; the
  `default` branch returns 0 for any other command type (`execution_state_util.cpp`). Added the clause.

### Tab 09 (`09-build-test-debug.html`), 1 fixed

- "A test file you add goes into the `scheduler_tests` list … (as `stages/<file>`)": the list holds `stages/`, `jobs/`
  and `utils/` entries (`planner/scheduler/CMakeLists.txt`). Now "(as `<folder>/<file>`, for example
  `stages/agv_assignment_tests`)".

### Tab 10 (`10-simulation.html`), 1 fixed (figure)

- Figure 127 (`fig_sim3.py`, `sim_architecture`), VRC row: the left label said "BLift sites only" and the middle
  column "/vrc/r<N>/manager + hardware driver". With the bridge gone the row describes the VRC node, which the
  launcher starts for every `vrcs` entry (`launcher/vrc_nodes.py`), including `550_w21st`, which has a VRC and no
  BLift; and `VrcRos` always builds a `MockHWDriver`, so there is no other hardware driver on `main`
  (`vrc_ros.cpp`). Now "sites with VRCs" and "/vrc/r<N>/manager", "a BLift bay follows its report". Rebuilt
  `python3 scripts/diagrams/build.py 127`.

### Tabs 02, 03, 07, 12: nothing to fix

## Problems found and not fixed (most serious first)

1. **A skipped VRC move may never complete in Dispatch (behaviour question, not a text error).** `IdleState` drops a
   move to the floor where the carriage already stands with its gate open, without a state change, and
   `VrcRos::UpdateCallback` succeeds the goal. Dispatch completes a VRC action only on a `VrcStateChanged` to IDLE at
   the requested floor (`VrcCommandMatchesVrcEvent`, `ExecutionState`, VRC branch); with no state change no event is
   emitted. Whether the action graph can ever send a move to the current floor was not traced. The tabs do not claim
   either way; worth a sentence in tab 08 if someone confirms it.
2. **Figures were not viewed as images.** No SVG renderer is installed (`rsvg-convert`, `inkscape`, `cairosvg`
   missing). Figures 127, 134, 175, 176, 35, 75, 105 and 143 were checked by their text only; overlaps or clipped
   labels would not have been seen.
3. Tab 10, "The same machine runs on any bay with more than one system floor; on `main` only the BLift nodes have
   one": `_is_multi_floor_bay` also fires when `system_floors[0] != insert_floor`. Only three layouts set
   `system_floors`, all on BLift nodes; the defaults for plain bays were not traced through `common_py.layout`.
   Probably true; not proven.
4. Other tabs (not edited): the 08 hand-off already asks 04 (`BayTransition` text) and 05 (`PROCESSING_INSERT` /
   `PROCESSING_RETRIEVE` in the `ClassifyBay` table) to move to the exact bay states; not rechecked here.

## Statements and commands not verified

- Every command in tab 10's cloud how-to is taken from `docs/guides/simulation-in-cloud.md` and matches the click
  options in `aws_batch_cli.py` and the argparse options in `generate_sim_in_cloud_files.py`; none was run. The tab's
  scope box says "The recipes were checked against the code and scripts, not run".
- `submit-batch-job -i sim-pr-<number>`: the CLI builds `<registry>/volley:<image>` (`sim_in_cloud_submit.py`,
  `register_job_definition`), CI's `runtime-images` job pushes `volley:sim-pr-<n>` and `volley:sim-sha-<7>`
  (`.call-docker-tags.yml`, `docker-bake.ci.hcl`, `docker-bake.hcl` `COMMIT_SHORT_SHA = substr(COMMIT_SHA, 0, 7)`,
  `REGISTRY = …/volley`). Whether the Batch role may pull PR images was not checked; the text says "not run".
- The three `agv_assignment` recordings holding `State: 2 Command: 1`: confirmed in the files (they are the only
  scenario files with the numeric form) and `BayTransition::ToString` now writes `BayStateName` and
  `to_string(BayCommand)` (`schedule_events.hpp`, `print_utils.cpp`). That `SCHEDULER_CHECK_RECORDINGS` then fails
  is inferred, not run; the text says so.
- Manual `nightly-tests.yml` run with `image_tag`: read from the workflow (`inputs.image_tag`, `run-name`) and
  `ci-failure-report` (skips `· sim-` titles other than `· sim-latest`; run by `weekly-test-report.yml`, Fridays).

## Coverage

Line by line, against the code on `main`:
- Tab 02, "VRCs end to end": every reject, poll, skip, complete and error rule (`manager.cpp`, `idle_state.cpp`,
  `error_state.cpp`, `status_checks.{hpp,cpp}`, `timing.hpp`, `vrc_ros.cpp`, `msg_conversions.hpp`, `root` transitions);
  the bay's reading of the report (`vrc_interface.{hpp,cpp}`, `vrc_interface_ros.hpp`, `blift_state_machine_component.cpp`,
  `door_lift_sequence.cpp`); `bay.vrc_id` (`launcher/bay_nodes.py`); `SendVrcCommand` and the retry
  (`dispatch_ros.cpp`, `ExecutionState::SendReadyVrcCommand` path); header staleness (`dispatch.cpp`,
  `IsGarageInfoReportStale`, `garage_tracker.cpp` header stamp); the BLift safety rule (`garage_safety_checker.cpp`);
  the services/retrieval-heading constructor passage; the new test rows.
- Tab 08, every changed passage: staleness and its limits, PR #1124 `/api/layout`, `PruneToLayout` callers (`git grep`
  over the whole repository), the no-show path (`CreateJobsFromEvents`, `FailRetrieveOnPatronNoShow`, order before
  `ApplyEvent`), the bay-command table (`BayCommandMatchesBayEvent`, `IsInsertInProgress`, `IsRetrieveInProgress`),
  insert trigger, completion per machine (`ExecutionState`, VECS and VRC branches), VRC refusal and retry, BLift
  handling, the `BayReport.msg` numbering (old and new files), test names.
- Tab 09: the CMake targets, lists, link libraries and timeouts; `garage.hpp` and `plan_check.hpp` against the headers;
  the code excerpt against `tray_blocking_trays_tests.cpp`; every function in the module coverage row (grep per name);
  renamed tests (old and new test files); `BAY_STATES` in `records.py`; route table names (`RecordTransitionOccupancy`,
  `GetServices`, module headers).
- Tab 10: every command and option of the cloud how-to (`aws_batch_cli.py`, `generate_sim_in_cloud_files.py`,
  `sim_in_cloud_download.py`, `read_bag.py`, imports of the generator and the reachability check), the image tags
  (CI and docker files), the nightly input; the bay and VRC rows (`bay_nodes.py`, `vrc_nodes.py`, `bay_sim.cpp` diff,
  `mock_hw_driver.cpp`, `vrc_ros.cpp`).
- Tab 06: the callers table, every row, by grep over `planner/scheduler/src` with the enclosing function of each
  call; the mask passage; the tray-search passage against `tray_path_search.cpp` and `masks.cpp`; the clear-waypoints
  sentence (`ExpandClearWaypointsJob`); the 2.29 m edge length recomputed from the layout (15 of 37 edges, so the
  removed count was right but the "short" qualifier is needed).
- Tabs 03, 07, 12: the changed sentences (`garage_state_pruning.cpp` and tests, `rest_api.py`, `layout_document.py`,
  `TrayDagWriter` helpers in `tray_assignment.cpp`).

Pass 2: read the diff of `src/vrc`, `src/bay` (stat and the lift/bridge commits), `src/central` (dispatch, tracker,
charge_agvs, agv_monitor, execution_state_util), `src/common_ros` (safety checker, print utils), `src/interfaces`,
`src/launcher`, `src/sim/src/bay_sim.cpp`, `src/system_tests`, and `.github`; grepped all eight tabs and the shared
data files for removed names (`LiftReport`, `lift_nodes`, `lift.launch`, `external_lift_driver`, `vrc_lift_bridge`,
`ContinuousGarage*Info`, `PROCESSING_*`, `VEHICLE_INSERTED`, `DOOR_VALIDATION`, numeric bay states). None left except
the deliberate "renamed from" notes.

Sampled only: the unchanged parts of the tabs (read where they touch VRCs, bays or staleness, not end to end);
`bay_guidance` changes (no tab describes them); `garage_monitor.cpp` and `metrics_recorder.cpp` (not described in
these tabs beyond names).

`npm run verify` passed for `motion-planning`, `dispatch`, `build-test-debug` and `simulation`.
