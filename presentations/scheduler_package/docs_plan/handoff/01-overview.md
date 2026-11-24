# Stage 2 hand-off: 01 Overview

Done on 2026-11-24 against `main` at `0c91dfda0` (export in the session scratchpad). `npm run verify -- overview`:
no problems in `01-overview.html` or in the shared data files (two problems remain in `09-build-test-debug.html`,
not mine).

## Summary of changes

Words of prose (tags and comments stripped): **5,918 before, 5,536 after** (target 5k).

- **New:** intro and scope box; a stage table (stage, entry point and file, what it produces) under the pipeline
  figure; a paragraph on what `Plan()` does around the stages; package map by stage (two tables: packages with
  what they own, then `scheduler` files and library calls per stage); "Known limitations" rewritten from the code;
  "Where to go next", a reading guide by goal into the twelve tabs; a short conventions note.
- **Rewritten:** "What the scheduler does" (tightened, current names); "A request is not a plan" (why
  `base_schedule` is empty, which request fields the scheduler ignores); "Four representations" (current names);
  "How to think about the scheduler" (current names, links to tabs instead of old section numbers); the node
  section (three layers as on `main`, required and optional parameters, side channels; code snippet removed);
  "The whole journey of one job" (one paragraph per stage, current function names, one figure for stages 1–3, a
  ref to the action-graph figure for stage 5); the glossary (checked term by term, new "Declared in" and
  "Explained in" columns, renamed-from notes, new terms).
- **Cut:** the old eight-tab reading table and the four-part plan; the snippet-names table (folded into the
  conventions note); "Where the code is" with hand-counted line totals (rule 4) and its figure 96; "A map of the
  study pack by stage" (merged into the package map); the class table and UML figure 11 (objects and ownership are
  tab 04's); the "mental model" sentence; the acronym list cut to plain abbreviations (research terms and venues
  live in tab 12); the PR #1018 "fixed" paragraph (history, tab 11); the reading-checkpoint questions (tab 12 has
  review questions).

## Facts corrected

| Old claim | What the code says | Where |
|---|---|---|
| CHUGG `volley::Chugg`, `SolveSequential` / `SolveCbs` (unfinished) | `motion_planner::PlanEventTrajectories`; class `EventTrajectoryPlanner` is internal to the `.cpp`; CBS deleted | `event_trajectory_planner.hpp/.cpp` |
| SIPP, `SippAgv` | `safe_interval_path_planning::AgvPlanner`. There is **no class `SafeIntervalAgvPlanner`** (PLAN.md section 1 says there is); only the file is `safe_interval_agv_planner.*` | `safe_interval_agv_planner.hpp` |
| `ContinuousState` | `GarageTimeline` | `garage_timeline.hpp` |
| `ScheduleEventDag` | `EventDag` (topological order: lowest job index, then lowest vertex) | `planner_core/event_dag.hpp/.cpp` |
| `SchedulerComponent` reads parameters, missing ones "exit the process", stays in namespace `volley` | `using SchedulerComponent = rclcppx::Component<SchedulerRos>` in `volley::scheduler`; `SchedulerRos::LoadParameters` reads them; a missing required one makes the `SchedulerRos` constructor throw | `scheduler_component.cpp`, `scheduler_ros.cpp` |
| `clean_garage_request_fn_` | `clear_waypoints_request_fn_` (service name still `/central/clean_garage`) | `scheduler.hpp` |
| Stage 3 = AssignAgvs, reduce, ValidateEventSequence | `CheckRetrievedTraysCanLeaveBays` runs between `AssignAgvs` and `RemoveRedundantEdges` | `scheduler.cpp` `Plan` |
| "When does `Plan()` return `success == false`?" (implied for failed jobs) | Only for an invalid base state; when a later stage fails, every job is failed and `success` stays `true` | `scheduler.cpp` `Plan` (`fail_all_jobs`) |
| "Twelve job types" | Thirteen on `SchedulerJob.msg`; `MOVE_TRAY` and `REPARK_TRAY` share one expansion; `CLEAN_GARAGE` → `ExpandClearWaypointsJob` | `SchedulerJob.msg`, `scheduler.cpp` `ExpandJob` |
| Limitation "three places disagree on wheel-turn time" | One parameter, `agv.wheel_turn_time` (`MotionCostModel::WheelTurnDuration`); dropped | `motion_cost_model.hpp` |
| Limitation "CHUGG plans loaded moves at unloaded speed" | Still true: every stage-4 and tray-search call passes `is_agv_loaded = false`; loaded speeds reach only `ComputeTravelDuration` in AGV assignment | `safe_interval_path_planning.cpp`, `tray_path_search.cpp`, `static_path_planning.cpp`, `agv_assignment.cpp` |
| `base_schedule` "empty today" (no reason given) | Dispatch plans only when `jobs_active_` is empty (`enable_overlapping_planning_ = false`, no parameter); and the scheduler does not copy base actions into its response, which Dispatch would require | `central/src/dispatch.cpp` (`ShouldCallPlanner`, `PlanClientCallback`), `scheduler.cpp` |
| `PlanContext` has `keep_out_filter_by_footprint`, `FindKeepOutFilter` | `keep_out_masks`, `FindKeepOutMask`; plus `agv_evictions`, `unassignable_agvs`, `unevictable_agvs` | `plan_context.hpp` |
| AGV assignment "wraps every TrayMove in move → lift → carry → lower" | Approach `AgvMove`, lift, the `TrayMove` itself (the carry), lower; an AGV already on the tray's node is matched first (`AssignAgvsOnTrayNodes`) | `agv_assignment.cpp` |
| Glossary ODP: "retractable part at the front of a tray" (glossary.yaml) vs "sliding plate at the edge of a bay" (old tab) | Code comment: "The ODP is the barrier at the bay entrance." Both texts now say that | `scheduler.hpp` (`IsBayOdpAreaClear`) |
| `DiscreteGarageState::OnEvent` | `ApplyEvent`, returns `stdx::Result` | `discrete_garage_state.hpp` |
| Static filters, `GraphFilterProperties`; `SingleSourceSearch`; search environments; `FindAgvUnderTrayAssignment` | `TraversabilityMask`; `BestFirstSearch` (engine of every search, including the safe-interval one); `tray_path_search::FindPath/FindPathToOpenSpace/FindNearestEmptyTray`; `FindAgvArrangementUnderTrays` | `motion_planner/*` |

## Not verified

- "`central` checks the VRC gates before an AGV drives on or off": taken from comments in
  `central/src/execution_state.cpp`; not traced into `GarageSafetyChecker`.
- What Dispatch does when `/central/rebalance_garage` or `/central/clean_garage` is called (worded as "calls", not
  "creates job X").
- Figure 26's scenario (bay B21 chosen, destinations P19/P23): illustrative, as its caption says; with Pecos bay
  order now `[7, 21]`, `FindBayForRetrieve` might pick another bay on the real layout.
- Whether an uncaught exception in the `plan` callback ends the process (stated only as "nothing in the
  scheduler catches them").

## Removed or replaced ids

| Id | Now |
|---|---|
| `bg-a-map-of-this-guide-by-stage` | deleted (merged into the package map, `bg-package-anatomy-files-and-classes`); no links found |
| `bg-where-the-code-is` | heading removed; empty anchor kept at the top of `bg-package-anatomy-files-and-classes` (tab 11 linked it) |
| `bg-fig-96_code_by_stage` | removed from this tab (no links found) |
| `bg-fig-11_uml_existing_core` | removed from this tab (no links found) |
| `bg-how-to-use-this-guide` | same id, now "Where to go next" (reading guide) |
| `bg-how-to-read-the-code-snippets` | same id, now "Conventions on this site" |
| `bg-known-limitations-and-reading-checkpoint` | same id, now "Known limitations" (no checkpoint questions) |
| `bg-vocabulary` | same id, now "Glossary" |

## Requests for other tabs

- **Glossary aliases (tabs 05, 06, stage 3).** I added entries `EventTrajectoryPlanner`, `GarageTimeline`,
  `TraversabilityMask` and `VRC gate`, all pointing at `bg-vocabulary`, because their explaining sections are
  being rewritten in parallel. When tab 06 settles, retarget the first three to its sections (or fold their
  spellings into the existing `CHUGG`, `ContinuousState` and `motion_planner toolbox` entries and delete mine);
  retarget `VRC gate` to tab 02's "VRCs end to end". The old entries `CHUGG`, `SIPP`, `ContinuousState`,
  `motion_planner toolbox` still carry only the old names in their `def`.
- **Tab 11:** still shows figure `96_code_by_stage`, which has hand-counted line totals at `a468657f` and names CBS,
  CHUGG and SIPP. Tab 01 owned it and dropped it; tab 11 should drop it too or ask for a script-computed version.
- **Tab 04:** "the scheduler does not read `planned_jobs` and `active_jobs`" and "`success` stays `true` when a
  later stage fails" belong in its message tables and failure section, if not there already.
- **Tab 08 / tab 11:** the scheduler does not copy `base_schedule` actions into its response, while
  `Dispatch::PlanClientCallback` rejects a response that lacks them. Harmless today (Dispatch never sends a non-empty
  `base_schedule`), but a blocker for overlapping planning. Listed in my "Known limitations".
- **PLAN.md section 1** says "SIPP is `SafeIntervalAgvPlanner`": the class is
  `safe_interval_path_planning::AgvPlanner`; only the file carries the longer name.

## Figures

- `01_pipeline` (`fig_flow.py`): CHUGG / SIPP / `ContinuousState` → `PlanEventTrajectories`, safe-interval AGV
  planner, `GarageTimeline`; subtitle names `0c91dfda0`. Rebuilt, no overlaps.
- `20_system_context` (`fig_code.py`): plugin name `volley::scheduler::SchedulerComponent`,
  `clear_waypoints_request_fn_`, subtitle says `SchedulerRos` reads the parameters. Rebuilt.
- `26_retrieve_walkthrough` (`fig_code2.py`): "OpenSpaceSearch" → `FindPathToOpenSpace`. Rebuilt.
- Removed from this tab: `96_code_by_stage` (still used by tab 11, stale, see above) and `11_uml_existing_core`
  (stale: `OnEvent`, `ScheduleEventDag`; now used by no tab, so stage 3 can delete it from `fig_uml.py` and the
  figures folder).
- Light copies were written by `build.py` for the three rebuilt figures; `figures/viewer.html` not rebuilt.

## Site requests

None.
