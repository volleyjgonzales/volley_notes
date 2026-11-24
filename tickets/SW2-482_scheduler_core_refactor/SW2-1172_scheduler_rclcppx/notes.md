# SW2-1172: scheduler on rclcppx (first group: node, component, parameters)

Branch `jmg/SW2-1172/scheduler-rclcppx` from `origin/main` `c34d2778b` (2026-11-16), upstream unset so a
bare `git push` cannot target main. Second group of the ticket (AssetId, ScheduledJob, timepoint in
`PlanContext`, `ExcludeCommittedResources` rename) is out of scope here: it overlaps the motion planner stack
(PRs #1071 and up).

## Log

- 2026-11-16: ticket read; survey below; parameter table written before any change.

## common_ros ROS wrappers the scheduler package uses

`rg common_ros src/planner/scheduler` lists 35 includes. Only two are ROS wrappers; the rest are domain types
or helpers (layout, discrete garage state, garage graph, collision geometry, pose/print/ros utils, occupancy
checker), which the ticket puts out of scope.

| Wrapper | Where | rclcppx replacement |
|---|---|---|
| `common_ros/component.hpp` (`volley::Component`, `SetNode`) | `src/scheduler_component.cpp` | `rclcppx/component.hpp` (`rclcppx::Component<App>`) |
| `common_ros/node.hpp` (`volley::Node`, `NodeSPtr`, `Node::Param<T>`) | `scheduler_ros.hpp`, `scheduler_component.cpp` (via the header), `scheduler_ros.cpp` (`printdags`) | `rclcpp::Node::SharedPtr` + `rclcppx/parameter.hpp` |

`scheduler_ros.hpp` is included only by the component's two sources; no other package (scheduler_advanced_tests,
agvhito_tools) includes it. Nothing in the package calls `set_parameter`/`get_parameter` directly.

Pattern to follow: bay's `LoadCellDriverApp` / `VehicleEstimator` components (an app class with `kNodeName`,
constructed from `rclcpp::Node::SharedPtr`, `DeclareRequiredParameter` + `stdx::AllHaveValues`), and vrc's
`VrcRos` (reads the same `vrc.performance_limits.*` / `vrc.door.*` keys as Required). The launch's plugin name
`volley::SchedulerComponent` (`launcher/central_nodes.py`, CMake `PLUGIN`) must stay.

## Parameter table (before)

All read through `volley::Node::Param<T>(name, default = T{})`: declares the parameter with the type only (no
value), not read-only; when unset, logs `WARN "Parameter <name> hasn't been set so using default..."` and
returns the default. A wrong-typed override throws; the component catches, `LOG_ERROR` and `exit(EXIT_FAILURE)`.
`printdags` is read in `SchedulerRos` outside that try block (an exception there propagates from the ctor).
Float params are declared as `PARAMETER_DOUBLE` and cast to `float`.

| # | Name | Type (C++ / ROS) | Default when unset | Read in | params.yaml |
|---|---|---|---|---|---|
| 1 | `layout` | string / STRING | `""` (then GetLayoutPathByName fails, exit) | component | launcher utils.py sets it |
| 2 | `scheduler.cost_audit` | bool / BOOL | `true` | component | false |
| 3 | `scheduler.bay_readiness_ratio` | float / DOUBLE | 0.0 | component | 0.5 |
| 4 | `agv.performance_limits.locomote.speed` | float / DOUBLE | 0.0 | ReadMotionCostParams | 1.0 |
| 5 | `agv.performance_limits.locomote.loaded_speed` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.8 |
| 6 | `agv.performance_limits.locomote.accel` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.2 |
| 7 | `agv.performance_limits.strafe.speed` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.6 |
| 8 | `agv.performance_limits.strafe.loaded_speed` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.32 |
| 9 | `agv.performance_limits.strafe.accel` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.2 |
| 10 | `agv.performance_limits.rotate.speed` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.17 |
| 11 | `agv.performance_limits.rotate.loaded_speed` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.136 |
| 12 | `agv.performance_limits.rotate.accel` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.035 |
| 13 | `vrc.performance_limits.transit.speed` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.254 |
| 14 | `vrc.performance_limits.transit.accel` | float / DOUBLE | 0.0 | ReadMotionCostParams | 0.2 |
| 15 | `agv.lift.up_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 6.0 |
| 16 | `agv.lift.down_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 6.0 |
| 17 | `bay.door.open_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 4.0 |
| 18 | `bay.door.close_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 4.0 |
| 19 | `bay.door.wait_to_open_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 10.0 |
| 20 | `vecs.transition_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 120.0 |
| 21 | `vrc.door.open_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 5.0 |
| 22 | `vrc.door.close_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 5.0 |
| 23 | `agv.wheel_turn_time` | float / DOUBLE | 0.0 | ReadMotionCostParams | 1.75 |
| 24 | `printdags` | bool / BOOL | `false` | SchedulerRos ctor | not in params.yaml; only the sim launch sets it (`sim_nodes.py:489`), so hardware launches hit the WARN today |

## rclcppx vs common_ros: differences found

1. **Missing parameter, no explicit default (rows 1, 3-23).** common_ros warns and returns `T{}` (0.0, `""`).
   rclcppx has no warn-and-default: `DeclareOptionalParameter` returns the default silently,
   `DeclareRequiredParameter` returns an error. This is the gap the task says to stop on. All of them are set
   in `params.yaml`, so only a misconfigured launch reaches the path; a 0.0 speed or accel would give nonsense
   costs.
2. **Read-only.** rclcppx declares every parameter read-only. common_ros instead disables the node's parameter
   services and parameter event publisher (`SetPreferredNodeOptions` in `common_ros/src/node.cpp`), so nothing
   could change them at runtime either way.
3. **Node options.** `rclcppx::CreateNode` only turns on intra-process comms. With it the scheduler node gains
   the standard parameter services (`/scheduler/scheduler/get_parameters`, ...) and publishes
   `/parameter_events`; sets are rejected (read-only). Same as every bay/vrc/sim component already on rclcppx.
4. **Declaration.** common_ros declares an unset parameter with a type and no value; rclcppx declares
   Optional ones with the default value (a `ros2 param get` would show it).
5. **Failure path.** The bay pattern throws `std::runtime_error` from the app ctor (the container refuses to
   load the component); the scheduler today logs and `exit(EXIT_FAILURE)` (takes the central container down).
6. **Logging.** The missing-parameter WARN (from `roslog` `WARNS`) disappears with either rclcppx call.

## Decisions (Jon, 2026-11-16, in this session)

- Rows 1, 3-23: `DeclareOptionalParameter` with today's `T{}` default (same values; the WARN goes). Required
  was the alternative (would change missing-parameter handling, the DoD says unchanged).
- Failure path: throw like the bay apps (no more `exit(EXIT_FAILURE)`); a wrong-typed parameter or unknown
  layout now fails loading this component only. Behaviour change to list in the PR.

## Commits (prepared, not committed)

Split by file, so each can be staged by name:
1. node handle: `scheduler_ros.hpp`, `scheduler_ros.cpp` (`rclcpp::Node::SharedPtr`, `printdags` via
   `DeclareOptionalParameter<bool>(..., false)`). Builds alone with 0 warnings (component still passes a
   `volley::Node`, which upcasts). Ordered first so commit 2 removes `volley::Node` in one go.
2. component and parameters: `scheduler_component.cpp` (`SchedulerApp` with `kNodeName = "scheduler"`,
   `volley::SchedulerComponent = rclcppx::Component<scheduler::SchedulerApp>`, plugin name unchanged).
   Floats read as `double` and `static_cast<float>` (rclcpp's float path returns a double, as before).
package.xml and CMakeLists.txt need no change: `rclcppx`, `stdx`, `rclcpp_components` were already depends,
`common_ros` stays for the domain types.

## Parameter table (after): check

Same 24 names, same C++ types, same ROS types (DOUBLE for the floats), same defaults (0.0, `""`, `true` for
`scheduler.cost_audit`, `false` for `printdags`). Differences: read-only, declared with the default value
instead of uninitialised, no WARN when unset, wrong type throws out of the ctor instead of exit.

## Verification (2026-11-16)

- `volley-in-container build scheduler scheduler_advanced_tests agvhito_tools`: 0 warnings (commit-1 state alone
  also builds with 0 warnings).
- `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test ...`: scheduler 220, scheduler_advanced_tests 15,
  agvhito_tools 15, all pass; `git status` shows no recording changed.
- Parameter check: a sed/diff of the `Param<T>("name", default)` calls on origin/main against the new
  `Declare*Parameter` calls: same 24 names, types and defaults (only `""` / `false` now written out).
- Smoke run in the container (`ros2 run scheduler scheduler_node --params-file` of params.yaml + layout
  275_sunrise_b, ROS_DOMAIN_ID 87): node starts; `ros2 param get` gives 0.5, 0.136, False; `ros2 param set
  printdags true` is rejected as read-only; `/plan` and `/set_bay_readiness_ratio` are advertised. No WARN for
  the unset `printdags` (expected). Full simulation run (ticket DoD) not done.
- Tidy: after the commits (it lints committed changes only).

## Draft commit messages

1. `refactor(scheduler): take an rclcpp node in SchedulerRos and read printdags through rclcppx`
   Body: SchedulerRos no longer depends on the common_ros Node wrapper. printdags is declared read-only with
   its default false; an unset value no longer logs a warning.
2. `refactor(scheduler): build the scheduler component and its parameters on rclcppx`
   Body: The component is rclcppx::Component<SchedulerApp>, registered under the same plugin name. Parameters
   keep their names, types and defaults and are now read-only. An unset parameter no longer logs a warning,
   the node offers the standard parameter services, and a wrong-typed parameter or an unknown layout throws
   from the constructor, so the container refuses to load the component instead of exiting.

## Left of SW2-1172

- Second group (AssetId/AssetType + ros/convert.hpp, ScheduledJob in PlanContext, PlanContext from a
  timepoint, ExcludeCommittedResources rename): after the motion planner stack lands.
- DoD check in simulation (node starts, answers plan and set_bay_readiness_ratio) and CI's system tests.

## Review from the parent session (2026-11-16) and what was done

- **Launch behaviour on a throw (checked).** `launch/central.launch.py` and `sim_nodes.py` load the scheduler
  into a `component_container` with no exit or load-failure handler. Container test (ROS_DOMAIN_ID 88,
  `ros2 component load ... -p layout:=no_such_layout`, then `-p scheduler.bay_readiness_ratio:=1`): each load
  fails with one `[ERROR] [ComponentManager]: Component constructor threw an exception: <reason>` line (the
  layout's missing file path; the rclcpp wrong-type text), the container keeps running, and no `/scheduler`
  node exists. So an operator sees the garage up without a scheduler and one ERROR line, where before the
  whole central container exited. Jon chose this ("throw like the bay apps"); stated here and for the PR.
- Applied: `SchedulerRos` ctor moves the node into `node_` and uses only `node_` (three `node->` left over).
- Applied: `DeclareFloatParameter` -> `DeclareOptionalFloatParameter(node, name, default)`, `0.0F` written at
  each of the 21 call sites so "unset means 0.0" is visible.
- Applied: the ctor doc reads "Throws if a parameter has the wrong type or the layout is unknown." (rclcpp
  throws its own types for a wrong type; only the unknown layout is `std::runtime_error`).
- Rebuilt: 0 warnings.

## For the PR text (behaviour changes)

- A wrong-typed parameter or unknown layout fails loading the scheduler component only (one ERROR line from
  ComponentManager); the central container keeps running. Before: LOG_ERROR and exit of the container.
- An unset parameter gets its old default (0.0 for the motion-cost values) silently; before, with a WARN. A
  zero speed or accel is divided by in the cost model; all are in params.yaml. Follow-up proposal:
  `DeclareRequiredParameter` for the motion-cost parameters and `layout`, as vrc does for the same keys.
- The node now runs the standard parameter services and publishes `/parameter_events` (common_ros turned both
  off); sets are rejected because every parameter is read-only.

## Restructure like vrc, motion params required (Jon, 2026-11-16)

Jon: "require the motion params" and make it look like vrc, same namespace. Done:
- `SchedulerRos` is the app itself, like `VrcRos`: `kNodeName = "scheduler"`, `explicit SchedulerRos(rclcpp::Node::SharedPtr)`,
  a private `Params` struct and `stdx::Expected<Params> LoadParameters()`; the ctor throws
  `std::runtime_error("Failed to load scheduler parameters: ...")` like vrc. `SchedulerApp` is gone.
- `scheduler_component.cpp` is only `using SchedulerComponent = rclcppx::Component<SchedulerRos>;` in
  `volley::scheduler`, as `vrc_component.cpp`.
- **Plugin renamed** `volley::SchedulerComponent` -> `volley::scheduler::SchedulerComponent` (same pattern as
  `volley::vrc::VrcComponent`). Followed in `CMakeLists.txt` PLUGIN, `launcher/central_nodes.py` (used by
  central.launch.py and the sim launch), `docs/deprecated/ros-nodes.md`. Also the MotionCostParams comment in
  `cost_functions/motion_cost_model.hpp` now names SchedulerRos. Outside src/planner/scheduler, flag in PR.
  Any launch file outside this repo that names the old plugin breaks (none known).
- The 20 motion-cost parameters use `DeclareRequiredParameter<double>` (mapped to float), collected with
  `stdx::AllHaveValues` so one error names every missing key. `layout`, `scheduler.bay_readiness_ratio`,
  `scheduler.cost_audit`, `printdags` stay optional with today's defaults (unset layout still fails via
  GetLayoutPathByName).
- Not changed to vrc style: publishers/timers/clients still use `node_->create_*` (vrc uses
  `rclcppx::CreateTimer/CreatePublisher` with topic descriptors from its interfaces package; the scheduler
  has no such descriptors, and moving would touch topic names/QoS). No parameter descriptions (vrc adds them).
- Build 0 warnings (scheduler, scheduler_advanced_tests, agvhito_tools, launcher).
- Container smoke (ROS_DOMAIN_ID 89/90): old plugin name -> "Failed to find class"; new name with no params ->
  refused, error lists all 20 keys; standalone with up_time and transition_time removed -> terminate with
  "Failed to load scheduler parameters: Required parameter 'agv.lift.up_time' is not set; ... 'vecs.transition_time'";
  full params.yaml -> starts, loads collision table, params 6.0 / 0.5 / False, /plan and
  /set_bay_readiness_ratio advertised.

Proposed commits (prepared at commit time; intermediate built before committing):
1. `refactor(scheduler): run the scheduler as an rclcppx component like vrc` — SchedulerRos as app, all
   parameters optional with today's defaults, plugin rename + launcher/CMake/docs.
2. `feat(scheduler): require the motion cost parameters` — the 20 keys required; start-up fails when unset.

## Second review from the parent session (2026-11-16)

Applied:
1. The float helper sits in an anonymous namespace inside `volley::scheduler`; no `volley::` qualifiers.
2. `DeclareOptionalFloatParameter` (one caller) removed; `bay_readiness_ratio` reads
   `static_cast<float>(rclcppx::DeclareOptionalParameter<double>(node_, ..., 0.0))` inline.
3. `Params::is_dag_printing_enabled = false`.
4. Ctor doc: "Throws if the parameters fail to load." (optional params still throw rclcpp's own types).
5. `docs/architecture/sim.md:66` now names `volley::scheduler::SchedulerComponent`.

Check 6, every launch path has the 20 required keys: `launcher.utils.load_params` merges params.yaml,
params_<device>.yaml, params_<layout>.yaml (installations/), params_<device letter><id>.yaml. In the container,
`load_params(dev, layout=L, installation_id=1)` for dev in {central, sim} and L in every
`params/installations/params_*.yaml` plus 275_sunrise_b, 38_gramercy, tiny_lot (42 combinations): all 20 keys
present and floats, none dropped or nulled (vrc.* included on sites without a VRC). Only central_nodes.py
loads the scheduler. Not done: a real hardware launch (the production path differs only in reading layout and
installation id from the environment and requiring the installation file).

Check 7, how commit 1 is produced (working tree holds the final state):
1. Copy the final `scheduler_ros.cpp` to the scratchpad.
2. In the tree, read the 20 motion-cost keys optional with default 0.0 inline in the designated initializer
   (no required helper, no AllHaveValues): today's behaviour. Build 0 warnings, tests with
   SCHEDULER_CHECK_RECORDINGS=1, stage the 8 files by name, commit 1 (includes the plugin rename).
3. Restore the final `scheduler_ros.cpp`, build, test, stage it, commit 2 (parameter behaviour only).
4. `volley-in-container tidy` on the tip.

Open for Jon: make `layout` required in commit 2 too (reviewer would; it was kept optional by his earlier
decision for non-motion params).

PR text items: plugin name change (custom launch files must update); a bad or missing parameter fails only the
scheduler component with one ERROR line while the container keeps running; required motion-cost parameters;
read-only parameters and the parameter services now on.

## layout required (Jon, 2026-11-16)

- `layout` is `DeclareRequiredParameter<std::string>` and joins the AllHaveValues check, so a missing layout and
  missing motion-cost keys are reported in one error. Goes in commit 2 with the motion-cost keys.
- The launcher always sets it: `utils.load_params` adds `layout` to the common params of every device;
  checked `load_params("central"|"sim", layout="38_gramercy")` returns it at the top level.
- Smoke (ROS_DOMAIN_ID 91): params.yaml without layout -> "Failed to load scheduler parameters: Required
  parameter 'layout' is not set"; with 275_sunrise_b -> starts, loads the collision table.
- Build 0 warnings; SCHEDULER_CHECK_RECORDINGS=1 tests 220+15+15 pass, no recording changed.
- Optional parameters now: `scheduler.bay_readiness_ratio` (0.0), `scheduler.cost_audit` (true),
  `printdags` (false). Commit 2 title: `feat(scheduler): require the layout and motion cost parameters`.

## Committed (Jon approved "Commit both", 2026-11-16)

- `a5278c6fe` refactor(scheduler): run the scheduler as an rclcppx component like vrc (8 files; all
  parameters optional with today's defaults; plugin rename). Its tree was built (0 warnings, incl. launcher)
  and tested (SCHEDULER_CHECK_RECORDINGS=1, 220+15+15 pass) before committing; parity check: same 24 names,
  optional defaults "" / 0.0 / true / false.
- `7ea1285c1` feat(scheduler): require the layout and motion cost parameters (scheduler_ros.cpp only); built
  (recompiled checked in the log), tested the same way, all pass.
- Hooks (prek, commitlint) passed on both. `volley-in-container tidy`: 0 findings.
- Not pushed, no PR. Tree clean. Still open for SW2-1172: the second group (after the motion planner stack),
  the simulation DoD check and CI system tests.

- 2026-11-16: PR text drafted in `pr_description.md` (this folder). Not pushed, no PR.
- 2026-11-16: pushed `jmg/SW2-1172/scheduler-rclcppx`; draft PR #1074 https://github.com/VolleyAutomation/volley/pull/1074 opened from `pr_description.md` (body from "# What" on, no stamp), no reviewers.
- 2026-11-16: PR #1074 What and Why rewritten in plain language, in the style of #1065/#1066 (Jon: "too technical"); updated with gh api PATCH; still draft, no reviewers.

## Assessment of PR #1074 by the parent session (2026-11-16)

Verified: #1074 is not a draft (Jon marked it ready), reviewers requested: volleydambrosio, volleyjabel,
volleyjlessner. CI: 41 passed, 3 skipped, system tests included. Greptile 4/5, one P2 thread on
scheduler_ros.cpp:184 "Startup checks lack automated tests" (unresolved).

Proposed, waiting for Jon:
- Test: one gtest target linking `scheduler_component`, building SchedulerRos from a node with
  `NodeOptions().parameter_overrides(...)`: two required keys missing (throws, names both), wrong-typed required
  value (throws), unknown layout (throws). A valid start only if cheap (`tiny_lot`, measure; SW2-1222 is about
  slow collision-table loads in CI), else left to the system tests. Fold into commit 2 (force-push).
- Commit trailers: both carry Co-Authored-By Claude; the motion planner stack has none. Remove? (rewrite)
- Title: `[SW2-1172] Run the scheduler on rclcppx and require its startup parameters`.
- Text: layout comes from the launcher, not params.yaml; the second bullet says the failure is quieter (garage
  comes up without a scheduler, look for the error line); fourth bullet adds parameter services and
  `/parameter_events`, and that unset optional parameters no longer warn; "(for example vrc)".
- Testing trimmed to six one-line checks in the style of #1065/#1066, CI box ticked; commands stay here.
- A reply for Jon to post on the Greptile thread once the test exists.

## Fix round for #1074 paused (2026-11-16, ~16:30)

Jon approved: add the start-up test, fold it into commit 2, drop the Claude trailers, fix the PR text, one
force-push. Started the test, then found the shared checkout had been switched to
`jmg/SW2-1249/planner-cleanup` at 16:01 by another session (reflog). My test file and 3-line CMake addition
had landed on that tree and one failed `build scheduler` ran against it; both edits are saved in the session
scratchpad (`scheduler_ros_tests.cpp`, `sw2-1172_test_cmake.diff`) and removed, so that tree is clean again.
`jmg/SW2-1172/scheduler-rclcppx` is untouched at `7ea1285c1` (= origin). Waiting for the checkout before going on.

Test as written (4 cases, suite SchedulerRos, own main with rclcpp::init like rclcppx's tests, target
`scheduler_ros_tests` linking `scheduler_component`): NamesEveryMissingParameter (layout + agv.lift.up_time),
RejectsWrongParameterType (integer up_time), RejectsUnknownLayout, StartsWithValidParameters (tiny_lot; time
still to measure). First compile issues to fix: `std::string::contains` unavailable (use `find`/HasSubstr).

## Fix round resumed (Jon: "Yes, switch back", 2026-11-16 16:30)

- Switched the checkout back to `jmg/SW2-1172/scheduler-rclcppx`, removed build/scenario and build/launcher.
- Test restored (`contains` -> `find`), build 0 warnings, `scheduler_ros_tests` 4/4 pass in 69 ms; the valid
  start on tiny_lot takes 179 ms with an empty collision-table cache (HOME/XDG_CACHE_HOME set to a temp dir),
  so it stays.
- Committed as `2fe82b42b fixup! feat(scheduler): require the layout and motion cost parameters` (hooks pass).
  Local only. Backup branch `jmg/SW2-1172/backup-7ea1285c1` at the pushed tip.
- **Blocked:** `volley-in-container` refuses rebase, reset, cherry-pick, --amend and --no-verify, so the
  autosquash and the trailer removal cannot run through it. Host git is limited to read-only, add and switch.
  Asked Jon how to proceed (he runs the rebase, or allows it on the host, or the test stays its own commit).

## History rewritten by Jon and PR text updated (2026-11-16)

- Jon ran the autosquash rebase and force-push: `358a9a94d` (refactor, tree identical to `a5278c6fe`) and
  `ba8b1ef18` (feat + `scheduler_ros_tests`), base `c34d2778b`, no Claude trailers; origin matches.
- On the new tip: build 0 warnings (scheduler, scheduler_advanced_tests, agvhito_tools, launcher, scenario);
  SCHEDULER_CHECK_RECORDINGS=1 tests scheduler 225, scheduler_advanced_tests 15, agvhito_tools 15, all pass,
  no recording changed; tidy 0 findings.
- PR #1074 title `[SW2-1172] Run the scheduler on rclcppx and require its startup parameters`; body updated
  with review items 8-12 (layout from the launcher, quieter failure stated, parameter services and
  /parameter_events, no warning for unset optional parameters, "(for example vrc)") and the six-line Testing
  plus the new test line. CI box unticked until the rerun on the new commits passes.
- Draft reply for Jon to post on Greptile's thread (scheduler_ros.cpp:184):

  > Good point, added `scheduler_ros_tests` (links `scheduler_component`): two missing required parameters are
  > both named in the error, a wrong-typed parameter and an unknown layout stop the start, and valid parameters
  > start on `tiny_lot` (about 0.2 s with an empty collision table cache).

## Review comments on #1074 (checked 2026-11-16, all threads listed)

- Local backup branch `jmg/SW2-1172/backup-7ea1285c1` deleted (Jon). Never on origin.
- Greptile scheduler_ros.cpp:184 (tests): resolved.
- dambrosio scheduler_ros.cpp:200, unresolved: trailing comma after the last designated initializer of each
  braced list, so clang-format puts one member per line. Agree: cosmetic, the nested Params initializer reads
  better. Applies to the initializer in both commits (commit 1 has the optional version).
  Draft reply: "Done, trailing commas on every initializer list; clang-format now puts one field per line."
- dambrosio scheduler_ros.cpp:32, unresolved: check that the double fits a float (min/max). Assessment: a cast
  of an out-of-range double to float is undefined behaviour, so a check is right; values in params.yaml are
  0.035 to 120. Proposal, as vrc does for its z positions: give the 20 required parameters a descriptor with
  `floating_point_range` [0, numeric_limits<float>::max()]. rclcpp then rejects a value outside the range at
  declaration, the error names the parameter, and negatives are rejected too. A zero speed or accel would
  still pass (the range is inclusive); requiring > 0 would be a further behaviour change, not proposed here.
  Add a test case (an out-of-range value names the parameter).
  Draft reply: "Yes: the motion cost parameters now declare a range of 0 to the float maximum, as vrc does for
  its floor positions, so a negative or too-large value stops the start with the parameter's name. Added a
  test."

## dambrosio's two comments applied as fixups of commit 2 (Jon: "Apply both as fix ups", 2026-11-16)

- Both target `ba8b1ef18`: the comma fixup cannot go into commit 1 without a rebase conflict, because commit 2
  rewrites every line of that initializer (adds `.value()`); commit 1 keeps the earlier formatting.
- `e84ddd62b` fixup: trailing comma on every list of the `Params` initializer; clang-format now puts one field
  per line (each nested `{` on its own line, the team's config).
- `febdf79a7` fixup: `DeclareRequiredFloatParameter` declares a `floating_point_range` [0, float max] (as vrc's
  z positions), so a negative or too-large value fails the start naming the parameter; `<depend>rcl_interfaces`
  added (now included directly); test `RejectsOutOfRangeParameter` (-1.0 and 1e39 on agv.lift.up_time).
  Zero still passes (inclusive range).
- Build 0 warnings; SCHEDULER_CHECK_RECORDINGS=1 tests scheduler 226, scheduler_advanced_tests 15,
  agvhito_tools 15 pass, no recording changed; tidy 0 findings.
- For Jon to run (no trailers left, so no --exec needed), then push:
  `GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash c34d2778b` and
  `git push --force-with-lease origin jmg/SW2-1172/scheduler-rclcppx`.
- pr_description.md updated (range sentence in the first bullet, test line); PATCH the PR after the push.
- Replies to post: see the drafts in the previous section.
- 2026-11-16: Jon rebased and pushed: `358a9a94d`, `ab142d4cb` (fixups folded, final tree = `febdf79a7`). PR body PATCHed with the range sentence and test line.
- 2026-11-16: posted the two replies to dambrosio at Jon's explicit request ("ok, post"): discussion_r4593377953 (commas), discussion_r4593378257 (float range). Threads left unresolved for the reviewer.
- 2026-11-16: CI on head `2e81572f8` (Jon pushed `ca9765d8d`, `2e81572f8`): agvhito and scheduler unit-test jobs lost to runner shutdowns; rerun of the failed jobs (Jon) passed. PR checks: 41 passed, 3 skipped.
