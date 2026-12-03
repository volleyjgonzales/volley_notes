# Update 2026-12-03 hand-off: 09 Build, test and debug, and 10 Simulation

Both tabs now say "Checked against `main` at `86310aafb` (2026-12-03)". Sources: the export in the session
scratchpad, `git -C ~/volley diff 0c91dfda0 origin/main -- <path>` and `git show origin/main:<path>` for files outside
the export (`.github/workflows/*`, `.github/scripts/ci-failure-report`, `prek.toml`, `pyproject.toml`,
`docker/docker-bake*.hcl`, `docs/guides/simulation-in-cloud.md`, `docs/architecture/bay.md`).
`npm run verify -- build-test-debug` and `npm run verify -- simulation`: no problems in either tab.

## 09 Build, test and debug

### What the diff changed, and what changed in the tab

| Diff | Old statement | New statement | Code |
|---|---|---|---|
| `scheduler/CMakeLists.txt` splits the planner into libraries | `scheduler` (shared) built from the stage files plus `move_events.cpp`, `utils.cpp`; `scheduler_test_support` built from `initial_states.cpp` and `scenarios/*.cpp` | New rows: `scheduler_utils` (static: `garage_nodes.cpp`, `move_events.cpp`, `utils.cpp`), `scheduler_tray_assignment` (static: the six module files, links `scheduler_utils`, never `scheduler`), `scheduler_initial_states` (static, test only: `initial_states.cpp`); `scheduler` links the two static libraries; `scheduler_test_support` is `scenarios/*.cpp` and links `scheduler_initial_states` | `CMakeLists.txt` |
| New module test binaries | (none) | Row `tray_<name>_tests`, one per name in the CMake list `tray_assignment_tests` (same name as the stage binary, said so); link the module library and the initial-state loader only; default timeout | `CMakeLists.txt` |
| `utils/garage_nodes_tests` added to `scheduler_tests` | (none) | In the coverage table (utilities row): `IsParkingNode`, `IsWaypointNode` | `garage_nodes_tests.cpp` |
| Where a new test file goes | "into the `scheduler_tests` list" | Also: a module test's middle name into `tray_assignment_tests` | `CMakeLists.txt` |
| Module tests do not use the scenario support | — | Env-var section: the module tests use none of the three variables (no recordings, not through `SharedScheduler`, loggers not lowered). First-test section: the module tests load the collision table through `test::Garage`, once per layout per binary | `garage.hpp`, `shared_scheduler.cpp` |
| New how-to | — | New h3 **How a tray assignment module test is written** (`dv-module-tests`, section 3.5): what the module tests call and do not build; table of `garage.hpp` (`test::Garage`: layout, motion graph, `CollisionTable`, default `MotionCostModel`, `StoreRetrievalHeadings`; `GetServices`, `GetMotionGraph`; not copyable) and `plan_check.hpp` (`CheckTrayReaches`, `CheckPlanExecutes`); the `GetShared()` pattern; trimmed code of `TrayBlockingTrays.ResolvesBlockerChainRecursively`; changed state by `ApplyEvent` on a copy, own `Garage` to change the graph, lambdas for callbacks; how to add and run | `tray_*_tests.cpp`, the two headers |
| Scenario-file intro | "Every planning test of the scheduler reads its input from a scenario file" | "Every planning test that goes through `Plan()` or a stage …"; module tests read only initial states (link to 3.5). Add-a-scenario step 3 and the re-record step point at 3.5 | — |
| `tray_assignment_tests.cpp` lost five tests, `ResolveBlockingTrays` removed | Coverage row: tray assignment calls `AssignTrays`, `ResolveBlockingTrays` | Stage row calls `AssignTrays` (incl. the held-in-bay failure); new row **Tray assignment, the module** with the six binaries and the functions each calls (checked by grep) | `tray_assignment_tests.cpp`, module tests |
| Bay rebalancing tests by exact bay state | `ClassifyBay(s)` | `ClassifyBay(s)` for every exact bay state (ready, insert flow, retrieve flow, not usable) | `bay_rebalancing_tests.cpp` |
| Old test names | — | Deep-dive rows: the five moved `TrayAssignment.*` tests → `TrayBlockingTrays.*` (`KeepsTrayInHeldBay`, `MovesTrayInReadyBay`, `RootTrayLeavesHeldBay`, …); `BayRebalancing.ClassifiesBay` → four tests | test sources |
| `BayTransition::ToString()` now writes `BayStateName` and the command name (`planner_core/schedule_events.hpp`) | — | New gap: three `task_planning/agv_assignment/*.yaml` recordings (`FailsWhenBayTransitionTrapsAgv`, `UsesAgvFreedByBayTransition`, `OrdersLiftsAroundBayTransitions`) still hold `State: 2 Command: 1`; with `SCHEDULER_CHECK_RECORDINGS` they should fail until re-recorded. Inferred, not run | `schedule_events.hpp`, `print_utils.cpp`, the three files |
| `plan_viewer/records.py`: `BAY_STATES` follows the new `BayReport` values; the bay-event regex reads named state and command | — | One sentence in the viewer section: bay states shown by name (4 "awaiting insert job", 11 "awaiting insert confirmation"), bay events read from `ToString()` | `records.py`, `reader.py` |
| Reading route | Row 5: `ResolveBlockingTrays`, `FindBlockingTrayResolution` in `tray_assignment.cpp` | Row 5 (stage): `AssignTrays`, `AssignDestinationAndUnblockingMoves`, `RecordTransitionOccupancy`; `garage_services.hpp`: `GarageServices`, `Scheduler::GetServices`. New row 6 (module): `ChooseEmptyTray`, `PlanRootMove`, `PlanRootPathClearing`, `ChooseTrayParkingPlan`, `FindParkingPlanByEvictingAgvs`, `FindTrayParkingPlan`, `TrayParkingPlan`, `FindBlockingTrayResolution` (now in `blocking_trays.cpp`), `headings.hpp`, `masks.hpp`. Utilities row adds `garage_nodes.hpp`. Rows renumbered 7 to 13. `rg` example uses `FindTrayParkingPlan\(` | `tray_assignment.cpp`, module headers |
| Debug checklist | — | Tray assignment failure: reproduce as a module test on the same initial state | — |
| "Which scenarios to compare" | Stage binaries only | Adds the `tray_*_tests` binaries; they have no recordings | — |
| Scope box | — | "how a tray assignment module test is written without them" | — |

### Checked and still true

- Failure prefixes in `Scheduler::Plan` (all eight), the two `PrintDagIfEnabled` points in `Plan` and five in
  `BuildActionGraph`, the three environment variables (`recording.cpp`, `shared_scheduler.cpp`), the example
  `TrayAssignment.MovesOneBlocker` and its recording, `rg -n "Requested to transition"` (still matches in
  `job_expansion.cpp`).
- CI unit-test matrix: `scheduler`, `motion_planner`, `task_planner`, `scheduler_advanced_tests` still have their own
  jobs; `lift` was dropped from the matrix (no statement in the tab named it). The nightly image selection (PR
  #1104) and the commitlint pin (PR #1103) touch nothing tab 09 says; the CI image selection is described in tab 10.
- `pyproject.toml` adds `matplotlib` and `pandas` to the `sim-metrics` group only; the `poe` tasks are unchanged.
- The scenario support (`test/src/scenarios/`), the scenarios README and `scheduler/package.xml` did not change.
- Initial-state files: bay `state:` values renumbered (9 "vehicle inserted" → 4 "awaiting insert job"); the tab
  gives no bay state values in that section.

### Figure

- `35_test_entry_points` (`fig_code4.py`, owned by this tab): the tray assignment column now matches the module's
  functions (was `ResolveBlockingTrays`, gone), so the 47 module tests land under tray assignment instead of the last
  column; `IsParkingNode` / `IsWaypointNode` count as utilities; a fourth folder colour and legend entry for
  `test/src/task_planning/tray_assignment/`; the note says the module tests use no scenario file; footnote commit
  `86310aafb`. Rebuilt (dark and light): 1180 × 2109, 181 tests in 28 files (computed). Looked at in a browser. Caption
  updated.

## 10 Simulation

### What the diff changed, and what changed in the tab

| Diff | Old statement | New statement | Code |
|---|---|---|---|
| VRC lift bridge removed (PR #1122) | Bay nodes row: "a BLift also gets `vrc_lift_bridge`, and the launch fails if the BLift belongs to no `vrcs` entry" | A BLift or multi-floor bay gets `BliftStateMachineComponent` with `bay.vrc_id` set to the `vrcs` entry whose `nodes` hold the bay; the launch fails if there is none (now for any multi-floor bay) | `launcher/bay_nodes.py` |
| Same | "a bridge that maps `/vrc/r<id>/report` to the bay's lift interface, and the bay does not drive the lift itself (`bay.external_lift_driver`)" | The BLift machine subscribes to `/vrc/r<id>/report` (`VrcInterfaceRos`), never moves the VRC, opens doors on a floor once the VRC is stopped there (idle, or closing with no move queued); also used for any bay with more than one system floor (only BLifts on main) | `bay/vrc_interface*.hpp`, `blift_state_machine_component.cpp`, `docs/architecture/bay.md` |
| Same | Figure 134 caption "the bridge to its VRC" | "which follows its VRC's report" | — |
| `lift` package removed (PR #1121) | "no charger or lift nodes"; "charger and lift hardware" | "VRC nodes", "VRC hardware". No other mention of `lift`, `lift.launch.py`, `lift_nodes.py` or the lift parameter files was in the tab | — |
| VRC behaviour (PR #1090) | VRC row: "state machine with its mock hardware driver, which times the carriage travel and the gates" | Adds: refuses a move while not ready, polls in idle, goes to `error` on a failed poll or move and returns to idle on recovery, completes a goal only idle at the floor with the gate open (`IsMoveComplete`); the mock is always connected and ready and its poll succeeds, so only a failed move reaches `error` | `vrc/src/sm/*.cpp`, `status_checks.cpp`, `mock_hw_driver.cpp`, `vrc_ros.cpp` |
| Bay reports its exact state (PR #1081) | "following the bay state machine through its fine-grained state names (`BayReport.state_string`)" | `BayReport.state` has one value per state, `state_string` its name; the stand-in reads one or the other | `BayReport.msg`, `sim/src/bay_sim.cpp` |
| `bay_sim` tire sensor | "reads broken for a few ticks to model the wheels crossing it" | One axle in `awaiting_vehicle`, the second in `guiding_vehicle` (was gated on `STATE_PROCESSING_INSERT`) | `BaySim::Tick` |
| `bay_sim` retrieve confirmation | "confirms the retrieve once" | Gated on `STATE_AWAITING_PATRON`, once, again only after leaving that state | `BaySim::Tick`, `bay_sim_tests.cpp` |
| What the Simulator reports | `/bay/b<id>/report` carries the bay's state | … one `STATE_*` value per state of its state machine | `BayReport.msg` |
| `sim_metrics` (PRs #1116, #1123, bag reading) | Batch section: `upload`, `submit-batch-job -b <config> [-i <image>]`, `download-and-extract-results` | Rewritten as numbered steps: reachability check, inputs (`generate_sim_in_cloud_files.py` example), `upload <layout_dir> -v <N>`, `submit-batch-job -b s3://…/batch_configs/ [-i] [--yes]` (S3 URI to a config or a folder, or a local file; all checked before any submit), `list-jobs` (`cancel-jobs`, `list-job-defs`), `download-csvs` / `download-bags` (`-l -v -b -o`, `--keep_bags`). Every CLI command but `download-bags` runs without ROS (`PYTHONPATH=src/sim_metrics:src/common_py`); the bag reader reads only requested topics | `aws_batch_cli.py`, `sim_in_cloud_*.py`, `read_bag.py`, `docs/guides/simulation-in-cloud.md` |
| Image for a branch | Open question: "how a branch's sim image gets to the registry was not checked" | Answered in the batch section and removed from open questions: CI's `runtime-images` job pushes `volley:sim-pr-<n>` and `volley:sim-sha-<7>` per PR; `-i` other than `main`/`release` is used as a tag of `…/volley` (64 hex = digest) and registers one job definition, so `-i sim-pr-<n>` | `.call-docker-tags.yml`, `docker-bake.ci.hcl`, `docker-bake.hcl` (`REGISTRY`), `sim_in_cloud_submit.py` (`resolve_job_def`, `register_job_definition`), `aws_common.py` |
| Nightly selects its image (PR #1104) | Level 3: "on the latest `main` sim image; by hand for a branch" | `volley:sim-latest` on schedule; a manual run takes `image_tag` (`pr-1234`, `sha-abc1234`, `26.10-latest`) → `volley:sim-<image_tag>`; site fill-and-drain how-to step 3 adds how to run it for a PR; the run title is `Nightly Tests · sim-<tag>` and the weekly failure report skips such runs | `nightly-tests.yml`, `.call-site-scenario-tests.yml`, `.github/scripts/ci-failure-report`, `weekly-test-report.yml` |
| `params.yaml` | — | Only the `lift:` section and a comment were removed; the parameter-layer table named neither. `params_lift.yaml` and `params/lifts/` were never named | `launcher/params/` |
| System test `system_single_insert_and_retrieve` | — | Now waits for `STATE_AWAITING_INSERT_JOB` then `STATE_READY_TO_RETRIEVE`; the catalogue row is generic, no change | `system_tests/tests/` |

### Checked and still true

- Bay stand-in accepts a patron only in `STATE_READY_TO_INSERT`; insert confirmation in `awaiting_insert_confirmation`,
  external confirmation noticed at `verifying_insert` / `awaiting_insert_job` (`bay_sim.cpp`).
- `ros2 topic echo /bay/b21/report --field state_string`: `state_string` still exists.
- `BagReader.parse_topics` signature and return shape (the recipe in "Look at the plan calls a run made").
- `.call-site-scenario-tests.yml` matrix (layouts, AGV counts, factors, timeouts) as the tab gives it.
- `src/sim`, `src/scenario`, `src/config` and `launcher/sim_nodes.py` otherwise unchanged; layouts unchanged.

### Figures

- `127_sim_architecture` (`fig_sim3.py`): VRC row's middle box was `/bay/b<N>/vrc_lift_bridge`; now
  `/vrc/r<N>/manager + hardware driver`, "VRC state machine; the BLift bay follows its report".
- `134_sim_site_archetypes` (`fig_sim2.py`): the `VrcLiftBridgeComponent` line is now `bay.vrc_id = 1: the bay follows
  /vrc/r1/report`; subtitle says the BLift machine reads its VRC's report.
- Both rebuilt (dark and light) and looked at in a browser. The left label "BLift sites only" in 127 predates this
  update (VRCs also exist on `550_w21st` and `vrc_sandbox`); not changed.

## Not verified (both tabs)

- No command was run. New commands taken from `docs/guides/simulation-in-cloud.md` and checked against the click
  options in `aws_batch_cli.py`: `upload`, `submit-batch-job -b s3://…`, `download-csvs`, `download-bags`, the
  `PYTHONPATH=… python3 aws_batch_cli.py` form, `generate_sim_in_cloud_files.py` example.
- **Unconfirmed:** `submit-batch-job -i sim-pr-<n>` (deduced: the CLI appends `:<image>` to the ECR `volley`
  repository and CI pushes `sim-pr-<n>` there; whether the Batch execution role can pull PR images was not checked).
  Marked "not run" in the text.
- **Unconfirmed:** a manual `nightly-tests.yml` run with `image_tag: pr-<n>` (from the workflow inputs; not run).
- The stale-recording claim for the three `agv_assignment` scenarios (from `ToString()` and the files; not run).
- Kept from earlier notes: `devc start` / `devc attach`, `gdb` in the container, `/scheduler/debug/printdags`,
  `--gtest_repeat` reuse, the 275_sunrise_b first-run time.
- Open questions kept in tab 10: the default bay sensor box on layouts without installation parameters; bay readiness
  after a retrieve at ratio 0.

## Removed or replaced ids

None removed. New: `dv-module-tests` (tab 09).

## Requests for other tabs

- **05 Task planning:** the module's tests are described in 09 `#dv-module-tests`; link it from the module section
  ("where the tests are"). `Scheduler::ResolveBlockingTrays` no longer exists (now `FindTrayParkingPlan` in
  `blocking_trays.cpp`).
- **04 Plan call / 07 Action graph (whoever shows event strings):** `BayTransition::ToString()` now prints
  `State: STATE_<NAME> Command: <command>`; any quoted event string with numeric bay state is stale.
- **Glossary (shared):** `"tray_assignment module"` points at `pr-the-new-pieces-and-how-they-fit-together`, which is
  not a heading in `11-refactor.html` (reported by verify; not this tab's entry).
- **Upstream (not this site):** re-record the three `task_planning/agv_assignment` bay-transition scenarios; the
  cloud guide's command table omits `cancel-jobs`, which `aws_batch_cli.py` registers.

## Site requests

None.
