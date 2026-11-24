# Stage 2 hand-off: 09 Build, test and debug

Checked against `main` at `0c91dfda0` (export in the session scratchpad), plus `git -C ~/volley show origin/main:`
for files outside the export (`pyproject.toml`, `.colcon/`, `.envrc`, `.devcontainer/devcontainer.json`,
`.github/workflows/.call-unit-test-matrix.yml`, `src/infrastructure/volley_cmake/cmake/volley_add_gtest.cmake`,
`src/core/stdx/include/stdx/expected.hpp`, `src/core/rclcppx/include/rclcppx/component.hpp`,
`docs/guides/getting-started.md`). `npm run verify -- build-test-debug`: no problems.

## Summary of changes

Words (text without tags and comments): **7,967 before, 7,355 after** (about 400 of them in code blocks and 215 in
one deep dive). Over the 6k target by about 20%; the coverage table and the idioms table carry most of it.

- Replaced the placeholder intro, the scope box and the old Verification intro.
- New how-to order: build (where commands run, steps, targets); run the tests (all, one binary, one test,
  environment variables, why the first test is slow, other planner packages); scenario-file tests (where the
  files are, format, recorded part, how a test is declared, add a scenario, re-record); the plan viewer (render,
  open, step through, share a step); what the tests cover (figure 35 plus a table by stage and test file, gaps,
  old test names in a deep dive); debugging (failure table from `Scheduler::Plan`, logs, DAG printing, two
  checklists); comparing behaviour before and after a change (with a short "timing a change"); idioms specific to
  this codebase (six rows); reading route by file and symbol.
- Cut: the source index, "Two separate goals", "Tests most relevant to the two solvers" (solver-specific), the
  benchmark dataset matrix, the benchmark method and CSV schema, the proposed solver parity sketch, the test-layer
  table, computing a baseline, testing without the simulator, where the simulator fits, the acceptance checklist,
  evidence limits, the generic C++ idioms (optional, variant, lambdas, overloads, atomics, templates, IDL types),
  the `scheduler.cpp` line-range table, the call-trace figures and their reading guide.
- Glossary: added `scenario recording` (`SCHEDULER_CHECK_RECORDINGS`, `RECORD_REFERENCE_OUTPUT`,
  `SCHEDULER_TEST_LOG`, `scenarios::Plan`, …, to `dv-test-environment-variables`) and `plan viewer`
  (`view_scheduler_tests`, `plan_viewer`, …, to `dv-plan-viewer`). Code spellings only, so "scenario files" in the
  Simulation tab (which means simulation scenarios) is not linked here.

How the build and tests are run (from files, not from the old text): inside the devcontainer, through `poe`
(`pyproject.toml`) over colcon with `.colcon/defaults.yaml` (set by `COLCON_DEFAULTS_FILE` in
`devcontainer.json`). `volley-in-container` is the author's personal host-side wrapper (`~/.local/bin`, installed
by his Claude setup, not in the repository); the tab mentions it in one small-print line and writes every command
for a container shell. Note that `poe test-pkg <pkg>` is `colcon test --packages-up-to`, so it tests every
dependency too; CI uses `--packages-select` per package.

## Facts corrected

| Old claim | What the code says | Where |
|---|---|---|
| 19 test binaries, 99 tests | The `scheduler_tests` list now also has `stages/motion_planning_tests` and `jobs/clear_waypoints_job_tests` (was `clean_garage_job_tests`), plus `scheduler_ros_tests` linked to `scheduler_component` outside the loop. No totals are stated now | `planner/scheduler/CMakeLists.txt` |
| `CleanGarageJob.*`, `InsertJob.WithCleanGarage`, `RetrieveJob.WithCleanGarage`, `SchedulerState.ContinuousStateToSchedule`, `ChokepointPathing.CleanGarage` | `ClearWaypointsJob.*`, `…WithClearWaypoints`, `GarageTimelineToSchedule`, `ChokepointPathing.ClearWaypoints` | test sources |
| Scenario layouts are 275_sunrise_b, 5675_pecos_combined, 38_gramercy, tiny_lot; 63 files | Initial states also exist for `175_e82nd`, `5675_pecos_all`, `5675_pecos_showcase`; counts dropped | `test/scenarios/initial_states/` |
| Request keys are `jobs` and `base_schedule` | Also `unassignable_agvs`, `unevictable_agvs` (the README's table does not list them yet) | `test/src/scenarios/yaml.cpp` (`kRequestKeys`) |
| Setting the variables to 1 turns them on | Only presence is checked: `SCHEDULER_CHECK_RECORDINGS=0` also turns the comparison on | `recording.cpp`, `shared_scheduler.cpp` |
| `stdx::Expected` is `std::expected`-style | It is an alias of `tl::expected`; single-argument `Unexpected` is not formatted | `stdx/expected.hpp`, notes `subsystems/03-stdx.md` |
| `BoolStringPair` still returned by `ScheduleEvent::ApplyTo` and `DiscreteGarageState::OnEvent` | `ApplyTo` returns `stdx::Result`; `OnEvent` is gone; `BoolStringPair` only in parts of `common_ros` | `schedule_events.hpp` |
| `debug/printdags` / `printdags` call `PrintDags` | `Scheduler::ToggleDagPrinting`; prints through `PrintDagIfEnabled` at two points in `Plan` and five in `BuildActionGraph`; the DOT file is written to `/tmp/<request>_<stage>.dot` | `scheduler.hpp`, `scheduler.cpp`, `action_graph.cpp`, `common_ros/src/print_graph.cpp` |
| CHUGG logs the events it plans | `EventTrajectoryPlanner` logs "Planning event …" at INFO on the scheduler's logger | `event_trajectory_planner.cpp` |
| A failed plan has `success: false` | Only an invalid base state does; stage failures return `success: true` with every expanded job in `STATE_ERROR` | `Scheduler::Plan` |
| `TrayMove::SetDest` in the test example | `SetDestination` | `tray_assignment_tests.cpp` |
| Motion-planner test files (blocking-tray, static filters, CHUGG, AGV hiding, coalescing) | Renamed: `tray_path_search_tests`, `traversability_mask_tests`, `event_trajectory_planner_tests`, `agv_arrangement_under_trays_tests`, `best_first_search_tests`, `garage_timeline_tests`, `interval_tests`, … | `motion_planner/test/`, its `CMakeLists.txt` |
| `scheduler_advanced_tests` has 3 tests | `VrcInsertionCycle` gained `ParallelRoutesUseCarriageInMotionOrder` (no count stated now) | `vrc_insertion_cycle_tests.cpp` |
| A recording differs only on a behaviour change | Added: `ExpectDeterministic` plans every file in the suite folder, so a file matching no test is planned but never recorded or checked | `test/src/scenarios/plan.cpp` |

## Not verified

- `devc start` / `devc attach` (from `docs/guides/mac-setup.md` on main and the author's notes; `attach` not in a
  repo file).
- `gdb` being installed in the devcontainer.
- The service name `/scheduler/debug/printdags`: the launcher (`central_nodes.py`) starts the component in
  namespace `scheduler`, but a launch file may push another namespace; the tab says to check with
  `ros2 service list`.
- `colcon test --ctest-args -R <binary>` and `--test-result-base build/scheduler` are standard colcon usage, not
  run here.
- `--gtest_repeat` reusing the shared scheduler (follows from the static map in `SharedScheduler`; not run).
- That `poe build-pkg scheduler_advanced_tests` builds `scheduler` (it is a `test_depend`; colcon's up-to includes
  test dependencies by default, not run).
- The first-run cost of building the 275_sunrise_b collision table ("more than a minute") comes from the author's
  CI investigation (`investigations/scheduler_ci_test_time/README.md`, median 97 s on CI), not from a run.
- PR #1043 as the step-review PR of the viewer: the commit is `0601488ef` ("review the test viewer's solutions
  step by step"); the PR number is from the task brief.

## Removed or replaced ids

No other tab or data file linked to any of these, except where noted.

| Removed id | Now |
|---|---|
| `bg-source-index` | removed (reading route covers it) |
| `bg-how-to-read-the-call-trace-figures` | removed with figure 39 |
| `bg-fig-39_call_trace_plan`, `bg-fig-39_call_trace_assignment` | removed (figure deleted) |
| `vr-two-separate-goals` | removed |
| `vr-tests-most-relevant-to-the-two-solvers` | removed (solver material, tab 11) |
| `vr-system-level-checks-in-simulation` | removed; tab 10 `sm-checking-the-refactor` |
| `vr-test-layers-and-baselines`, `vr-computing-a-baseline`, `vr-testing-without-the-simulator`, `vr-where-the-simulator-fits`, `vr-acceptance-checklist`, `vr-evidence-limits` | removed (proposal or history; see requests) |

Kept with a new title (ids are permanent): `bg-packages-build-system-and-dependencies` (Build the planner
packages), `vr-build-and-run-commands` (Run the tests), `vr-where-results-are-stored` (Where the files are),
`vr-compare-meaning-not-pointers-or-guids` (What the recorded part holds, now an h3), `vr-how-a-stage-level-test-is-built`
(How a test is declared), `vr-updating-a-golden-file` (Re-record after an intended change),
`vr-what-the-existing-tests-cover`, `vr-gaps`, `vr-where-the-old-tests-went` (inside a deep dive),
`bg-debugging-and-testing` (Debug a failed or surprising plan), `bg-c-concepts-and-idioms-in-context` (Idioms
specific to this codebase), `bg-reading-the-c-code-a-call-trace-and-a-route-through-the-source` (A reading route
through the source), `bg-where-to-start-a-reading-route`, `bg-following-the-calls-yourself`.

Kept because tabs 10 and 11 link to them with `class="ref"` (a span anchor would fail their build), now on short
sections that are not proposals:
- `vr-proposed-benchmark-dataset-requirements-not-completed-scenarios` is now "Which scenarios to compare" (h3
  under section 7). Tab 10 links it as "section 3" for the benchmark dataset; that sentence should point at tab 11
  instead once tab 11 holds the dataset.
- `vr-benchmark-method` is now "Timing a change" (h3 under section 7). Tabs 10 and 11 link it for the benchmark
  method; same request.

## Requests for other tabs

**Tab 11 Refactor** (proposal material removed from here; the old text is in `git show HEAD:presentations/scheduler_package/site/src/content/08-verification.html`, sections "Proposed benchmark dataset", "Benchmark method", "Test layers…", "Computing a baseline", "Testing the algorithm without the simulator", "Acceptance checklist", and the `tray_solver_tests.cpp` sketch in "Compare meaning…"):
- The benchmark dataset requirement (at least 10 real-site scenarios per solver, the coverage matrix, provenance
  fields: layout hash, code SHA, anonymisation).
- The benchmark method (time the solver call alone, median and p95, runtime ratio `q_k`, CSV schema with
  `semantic_hash`, work/span/width of the action DAG).
- The four test layers (assertions, recordings, replay, closed-loop) and the replay proposal.
- The baseline history: PR #1007 recorded the baseline (`28f69008`, viewer `6d4ae5b5`); PR #1018 kept it except two
  reworded messages; not done: tagging the baseline commit and recording the SHA in the files.
- The proposed solver parity test (two independently built contexts, `Solve` deterministic and leaves its input
  unchanged) and property tests on generated inputs.
- The acceptance checklist of the refactor.
- The CI test-time findings (`investigations/scheduler_ci_test_time/`, Jira SW2-1222): load each collision table
  once per process, fold binaries, a binary table format, download the cache on pushes to main. A line in tab 11's
  future work.
- Gaps that a refactor should close: no direct tests for `OrderAgvMovesAfterBlockingAgvs`,
  `OrderAllTransitionsAroundAgvLifts`, `InsertVrcActionsIntoDag`, `ValidateMoveDestinationAndPath`,
  `CheckRetrievedTraysCanLeaveBays`; plan scenarios do not record the event DAG; the advanced tests have no
  recordings.

**Tab 10 Simulation:** retarget the `vr-proposed-benchmark-dataset-…` and `vr-benchmark-method` refs (see above)
to tab 11. Its "Verification tab, section 4" wording around `vr-compare-meaning-not-pointers-or-guids` should say
"Build, test and debug".

**Tab 01 Overview:** its "Part IV (sections 16–19)" sentence links `bg-packages-build-system-and-dependencies` to
`bg-reading-the-c-code-…`; these are now the first and last of nine sections of this tab.

**Tab 04 Plan call / tab 06 Motion planning:** this tab's failure table (`dv-read-the-failure`) lists the
`Plan()` failure prefixes; tab 04's "how a failure travels back" can link it rather than repeat it. Tab 06 owns
the list of motion-planning failure reasons; this tab links `#doc-motion-planning` for it.

**Glossary (stage 3):** `stdx::Expected` and `BoolStringPair` point at `pr-errors-stdxexpected-instead-of-boolstringpair`
in tab 11. If tab 11 drops that section, retarget both to `bg-c-concepts-and-idioms-in-context`. The
`BoolStringPair` definition ("return convention of … planner_core (OnEvent, ScheduleEvent::ApplyTo)") is stale:
`ApplyTo` returns `stdx::Result` and `OnEvent` is gone.

**Upstream (not this site):** the scenario README's key table lacks `unassignable_agvs` / `unevictable_agvs`, and
its "layouts in use" paragraph does not mention `175_e82nd`, `5675_pecos_all`, `5675_pecos_showcase`.

## Figures

- **Removed figure 39** (`39_call_trace_plan`, `39_call_trace_assignment`): deleted `scripts/diagrams/fig_trace.py`,
  removed `fig_trace` from the import line of `scripts/diagrams/build.py`, deleted `figures/39_*.svg` and
  `figures/light/39_*.svg`. Reason: it carried file:line and looked functions up by old names, and the reading
  route by symbol plus tab 04's `Plan()` steps cover the same ground. `site/public/figures/39_*.svg` were left
  for the build's sync step. Checked: importing `build.py` registers 147 figures and every figure function renders
  in memory without error, so the full figure build no longer stops at 39 (not run, since it rewrites every
  figure). The package `README.md` still lists `fig_trace.py` (line 71); stage 3 updates that README.
- **Kept figure 35** (`35_test_entry_points`, `fig_code4.py`, rebuilt by stage 1 from `main`). Caption updated: the
  `SchedulerRos` tests call none of its entry points and land in the last column. Its `doc` argument still names
  the old file (`DOC3`); nothing reads it.

## Site requests

None.
