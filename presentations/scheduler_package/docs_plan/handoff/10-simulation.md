# Stage 2 hand-off: 10 Simulation

Checked against `main` at `0c91dfda0` (export in the session scratchpad; `src/system_tests`, `src/sim_metrics`,
`src/agvhito/src/sim`, `src/bay`, `src/central_api`, `.github/workflows` and `docs/` read with
`git -C ~/volley show origin/main:<path>`). `npm run verify -- simulation`: no problems in this tab.

## Summary of changes

- Words: 11,056 before, 9,551 after (tags and comments stripped).
- Scope box and intro written. "Evidence limits" section cut (replaced by the "Checked against" line).
- Terms table: dropped the generic ROS 2 rows (node, topic, service, parameter, process, launch file); the
  reader knows ROS 2. Added "scenario clock" and "system test".
- "Where the layouts are" (id kept) is now "Which layouts exist, and what simulates them": one table of every
  layout in `site_config/layouts/` on `main`, its kind, bays/floors/VRCs and what runs on it. The street-address
  geography, the public-source links and figure 132 are gone (they did not help someone changing the scheduler,
  and half the layouts named were deleted).
- Pecos section: six layout files, not three (bench, sandbox_eng, sandbox_qa, combined, showcase, all).
- Site kinds: Pecos showcase is a BLift site; `550_w21st` has a plain bay and a VRC that carries AGVs.
- Explanation sections tightened; "real and simulated" no longer repeats the stand-ins table.
- Scenario family section: lists the families that exist, the named scenarios that run on their own, and the
  files that no longer run.
- Batch configurations: now says what runs them (`sim_metrics/aws_batch_cli.py`, AWS Batch, S3).
- Recipes: kept as numbered how-tos with expected results; the "running example" proposal became recipe 7.5
  ("Reproduce one case: a retrieve behind a blocking tray", id `sm-a-scenario-for-the-running-example` kept,
  patron part dropped, T21-in-bay dropped). Added the bay's own `confirm_insert` service and the battery topic.
- "Testing with scenarios" (id kept) is "What a simulated run can tell you"; the proposed "scenario catalogue
  for the refactor" (id kept) is now "Which cases the simulated tests cover", a table of the system tests.
- "Checking the refactor with the simulator" (id `sm-checking-the-refactor` kept) is "Checking a scheduler change
  in simulation": a four-level table (scheduler tests, system tests on every PR, nightly site fill/drain,
  cloud sweeps), how-tos to run a system test and a site fill/drain locally, a how-to to read the recorded plan
  calls (no replay tool exists), a closed-loop comparison how-to, and "Which check for which change" (replaces
  the staged-plan table A to I, which belonged to the refactor).
- "Gaps and proposed improvements" (id kept) is "Proposed improvements", a short list.
- "Open questions": seven of ten answered from the code and removed; three remain.

## Facts corrected

| Old claim | What the code says | Where |
|---|---|---|
| Actions due in the same update run in reverse order (newest first) | `ScenarioRunner` keeps a `std::multimap<double, Event>`; due actions come out in time order, equal times in insertion order (already so at `a468657f`, commit `925d7913a`) | `sim/scenario_runner.hpp`, `ScenarioRunner::GetNextEvents` |
| Most calls are asynchronous; Simulator never learns the result | Mode, start, stop, pause and the auto-planner switch block until Dispatch answers (`CallAndWait`, commit `7c3764a8e`); the rest are async | `sim/src/sim_clients.cpp` |
| `set_auto_planner` "turns the timer on or off" (service unnamed) | Calls `/central/start_auto_planner` or `/central/stop_auto_planner` | `sim_clients.cpp`, `central/src/dispatch_ros.cpp` |
| The Simulator ignores `agvs[].garage_pose` | `ParseScenarioFile` reads it into the `AddAgv` request (the tracker call only sends the id) | `scenario_runner.cpp` |
| `obstructions[].z_len` has no default | Default `kHeightDefault + kTrayHeight` | `scenario_runner.cpp` |
| Battery is not simulated | The simulated AGV drains (0.10/h moving) and charges (0.268/h); it takes a new value on `/agv/a<id>/batteryfraction`; only the scenario field and the Simulator action are unimplemented | `agvhito/sim/battery_charge_model.hpp`, `sim_agv_ros.cpp`; scenario `5675_pecos_sandbox_eng_critical_agv_in_bay.yaml` |
| Bay stand-in confirms the insert at `VEHICLE_INSERTED` | Confirms in state `awaiting_insert_confirmation` (new yasmin bay state machine, `04f23c740`, `6dcdce048`); external confirmation noticed at `verifying_insert` / `awaiting_insert_job`; retrieve confirmed in `awaiting_patron` | `sim/src/bay_sim.cpp`, `bay/sm/state_strings.hpp` |
| "The Simulator by itself fails only on a collision; only the exerciser gives an exit status" (as the whole story) | `src/system_tests` (`launch_test`, ~40 tests in 12 groups) run the full simulation with assertions on every PR and push to main; release branches add tiny_lot / triple_pick_lot fill and drain; nightly site fill/drain | `.github/workflows/.call-system-tests.yml`, `.call-site-scenario-tests.yml`, `nightly-tests.yml` |
| Batch runner unknown, not in snapshots | `sim_metrics/aws_batch_cli.py` (`upload`, `submit-batch-job`, `download-and-extract-results`); `scripts/run_batch_job.sh` runs in AWS Batch with inputs from S3 | `src/sim_metrics` |
| Standardized batches refer to a missing file (broken) | Cloud jobs read events from S3; the file is just not in the repository | `run_batch_job.sh` |
| `-e <events file>` | `-e` takes a name without `.yaml`, resolved in the installed scenarios folder (`common_py.scenario.load_scenario_by_name`); an absolute path without `.yaml` works through `os.path.join` | `scenario/exercise_sim_events.py` |
| Exerciser patron mass default (not stated; implied 1800 kg) | 1500 kg in the exerciser; 1800 kg in the Simulator | `events/patron_arrival_event.py`, `scenario_runner.cpp` |
| Sites table: `1355_fulton`, six `576_eccles_*` variants, `multisize` | Removed (`4a9213290`); `5675_pecos_sandbox_combined` removed (`a985c9376`); new on main or not listed before: `175_e82nd`, `5675_pecos_showcase`, `5675_pecos_all`, `vrc_sandbox`, `triple_pick_lot`, `corridors_3_10`, `multisize_height`, `varheight_parking`, `minimum_spaced_node_maze`, `HQ_ev_test`, `CambridgesideV8` | `site_config/layouts/` |
| BLift layouts not in the snapshots; no BLift scenario readable | `38_gramercy`, `360_w_broadway`, `5675_pecos_showcase` layouts and families exist; `system_blift_*` run every PR | layouts, scenarios, system tests |
| Pecos is a single floor | Showcase and all have two floors, BLift 148, VRCs 1 and 2 | `5675_pecos_showcase.yaml`, `params_5675_pecos_showcase.yaml` |
| `/vrc/r<id>/manager` is a stand-in "sim driver" | It is the `vrc` package's state machine (`Manager`) with `MockHWDriver`, the only driver the package has | `vrc/src/vrc_ros.cpp` |
| `move_each_node` events files exist but cannot run | Removed with their generator (`04c7c9344`); reachability is checked offline by `check_pose_reachability.py` | |
| Plan request/response topic names unknown | `/central/plan_request`, `/central/plan_response` (`TopicCentralPlanRequest/Response`, relative names under `/central`) | `common/src/topics_central.cpp`, `dispatch_ros.cpp` |
| GUID byte order unknown | `ParseGuid` writes the bytes in the order of the written GUID | `common_ros/src/ros_utils.cpp` |
| Which id a REST-confirmed insert gets: open | The confirmation's `payload_id` (`BayStateMachine::RequestConfirmInsert`) | `bay/src/bay_state_machine.cpp` |
| Simulated AGV uses `params.yaml` timing: open | Yes: `SimAgvComponent` reads `agv.performance_limits.*` (incl. restricted multiplier), `agv.lift.*`, `agv.wheel_turn_time`, with built-in defaults; scheduler declares the same keys as required (`SchedulerRos::LoadParameters`) | `agvhito/src/sim/sim_agv_component.cpp`, `agvhito/param_utils.hpp`, `scheduler_ros.cpp` |
| Strafe speed 0.6 m/s (implicit in old figures? not in text) | 0.4 m/s in `params.yaml` and `MotionCostParams` (`ff69af442`) | not stated in the tab; for tab 06 |
| `bagfile:=~/.ros/...` | `~` is not expanded after `bagfile:=`; recipe uses `$HOME` | shell behaviour |
| `confirm_insert` only through REST | Bay service `/bay/<b>/confirm_insert` (`interfaces::kBayConfirmInsertService`, `SetPayloadInfo`) | `interfaces/services.hpp` |
| System-test stall limits (docs/architecture/system-tests.md says AGVs 600 s, dispatch 60 s) | `TrialNode`: Dispatch stopped 600 s, no AGV movement 6000 s, wall time | `system_tests/trial_node.py` |
| docs say `wait_for_job_completion` defaults to true for patrons and retrieves | Defaults to false (`EventBase.execute`) | `events/event_base.py` |

## Not verified

- No recipe was run (brief: do not run the simulator). Commands and file names were checked against the code.
- Recipe 7.5's expected plan (T15 or T20 moved before T17): inferred from the QA sandbox's edges, not planned.
- The `ros2 topic echo /bay/b21/report --field state_string` command assumes the bay state machine's report is
  the only `report` topic in `/bay/b21`; not checked against the other bay nodes.
- REST confirm-insert in simulation: the route and port exist; whether the REST API's patron database works in a
  plain sim launch was not checked (the bay service route is given first for that reason).
- Open question kept: sensor box on layouts without installation parameters; bay readiness after a retrieve
  with ratio 0; how a branch's sim image reaches the registry for `submit-batch-job -i`.
- `garage/deploy_and_test.md` mentions `aws_batch_cli.py build-and-submit-batch-job`; that command is not on
  `main` (only `submit-batch-job`, `list-jobs`, `cancel-jobs`, `list-job-defs`, `download-and-extract-results`,
  `upload`). Not used in the tab.
- The swap of the patron light mapping (`a84be45f4`) is in `params_b21.yaml`, a per-device file for the bay
  computer that the simulation does not load (`load_params("sim", …)` loads `params_s<DEVICE_ID>.yaml`); no effect
  on simulation, not mentioned beyond that.

## Removed or replaced ids

| Id | Status |
|---|---|
| `sm-evidence-limits` | removed (no links to it anywhere) |
| `sm-fig-130_sim_verification_loop` | removed with the figure (described a replay tool that does not exist) |
| `sm-fig-132_sim_sites` | removed with the figure |
| New ids | `sm-run-the-system-tests`, `sm-run-a-site-fill-and-drain` |

All other ids kept, including the three linked from other tabs (`sm-checking-the-refactor`,
`sm-determinism-and-what-to-compare` from 09; `sm-where-the-layouts-are` from 11). Titles changed for
`sm-where-the-layouts-are`, `sm-the-pecos-test-facility`, `sm-batch-configurations`, `sm-testing-scenarios`,
`sm-what-a-run-can-tell-you`, `sm-a-scenario-catalogue-for-the-refactor`, `sm-a-scenario-for-the-running-example`,
`sm-checking-the-refactor`, `sm-replay-recorded-plan-calls`, `sm-closed-loop-runs`, `sm-when-to-run-what`,
`sm-gaps-and-improvements`, `sm-insert-a-car-automatically`, `sm-insert-a-car-by-hand`.

## Requests for other tabs

- **11 Refactor:** the old tab's refactor-specific material is gone from here and may belong there: the
  offline replay test sketch (old/new `Scheduler::Plan` on recorded requests, `Canonical` comparison, gate p = 1;
  it needs a converter from a recorded `PlanRequest` to the scenario-file format: `base_state` as an initial
  state, job GUIDs, planning time), and the staged-plan table that assigned simulation work to stages A to I
  (record baseline at A; replay every PR at B2 to H; closed loop before merging D, E, F). The link from 11 to
  `#sm-where-the-layouts-are` now lands on a layouts table without street-address evidence; if 11 cites it for
  site locations, reword.
- **09 Build, test and debug:** the link to `#sm-checking-the-refactor` now lands on "Checking a scheduler change
  in simulation", whose level 1 points back to 09. 09 could link `#sm-run-the-system-tests` where it mentions
  system tests, and drop any statement that the simulator has no pass/fail. `docs/architecture/system-tests.md`
  in volley is the upstream guide to adding a system test.
- **06 Motion planning:** strafe speed default is 0.4 m/s on main (`ff69af442`), in both `params.yaml` and
  `MotionCostParams`.
- **03 Layout file / 02 Garage model:** layouts on main are listed in section 2.1 here; Pecos has six layout
  files (bench ⊂ sandbox_eng ⊂ combined ⊃ sandbox_qa; showcase; all = combined + showcase).
- **Glossary (stage 3):** candidates "system test" (→ `sm-run-the-system-tests`), "scenario file"
  (→ `sm-the-scenario-file`), "stand-in" (→ `sm-what-runs-during-a-simulation`). Not added, to keep shared-file
  edits small.

## Figures

- `fig_sim2.py`: removed `132_sim_sites` (function and its `SITES`/`UNPLACED`/`EVID` data). `133` retitled "The
  Pecos sandboxes and the combined layout", subtitle names the six Pecos files. `134` titles, subtitle, rows and
  footnote updated (Pecos showcase is a BLift site; VRC node is the state machine with a mock driver; 550_w21st
  noted; "not in the snapshots" removed). `137` dropped the `move_each_node` row, the single-AGV and no-op rows now
  say "driven by hand" / "start of a system test", the batch note no longer says the file is broken, subtitle
  lists the sites with families. `138` step 7 is "Check" (system tests, CSV comparison, bagplay); notes name
  `aws_batch_cli.py`. Module `DOC` set to `10-simulation.html`.
- `fig_sim.py`: removed `130_sim_verification_loop` (badge PROPOSED; described a replay pipeline that does not
  exist); docstring updated.
- `fig_sim3.py`: `127` VRC row says "VRC state machine with a mock driver".
- Rebuilt with `build.py`: 127, 128, 129, 131, 133, 134, 135, 136, 137, 138, 139 (dark and light). Deleted
  `figures/130_sim_verification_loop.svg`, `figures/132_sim_sites.svg` and their `figures/light/` copies.
  `site/public/figures/` and `figures/viewer.html` still hold old copies until stage 3's full build.
- Not looked at in a browser; the build reported no label overlaps.

## Site requests

None.
