# Stage 2 hand-off: 06 Motion planning

Done on 2026-11-24 against `main` at `0c91dfda0` (export in the session scratchpad; history read with
`git -C ~/volley log a468657f..origin/main -- src/planner/motion_planner src/planner/cost_functions`).
`npm run verify -- motion-planning` and `npm run verify` (all tabs) pass; `docs_plan/tools/check_definitions.py` reports 0
problems.

## Summary of changes

Words (content, tags and comments excluded): **12,008 before, 9,744 after**.

The tab was rewritten from the code, not edited: the old text described the package before PRs #1071, #1076, #1083,
#1085 and #1097. New order, following PLAN.md 4.2:

1. Where motion planning sits (`bg-motion-planning-and-the-response`), short.
2. What goes in and what comes out (`mp-the-interface`, new): `Scheduler::PlanMotions`, `PlanningInputs`, the inputs
   table, the output, the library-not-node note (folded in from the old packaging section), and one "renamed from"
   table (`mp-renamed-from`, old name, current name, file).
3. The event trajectory planner (`bg-chugg-the-motion-planner`): setup in six steps, the loop by event type
   (`bg-inside-solvesequential`), the two kinds of reservation (permanent vs per-event rests), consequences.
4. `AgvPlanner` and the safe-interval table (`mp-safe-interval-planning`, new) with `mp-agv-planner`,
   `mp-safe-interval-table`, the search (`bg-sipp-the-single-agv-search`, moved here as an h3) and a worked example
   (`mp-worked-example`, figure 97 with the real call sequence and the search cost worked out).
5. `GarageTimeline` and `Trajectory` (`bg-continuousstate-the-timeline`): named `Motion` constructors, collisions,
   life in one call; "why a std::set" cut to a short note on the append-only vector (`mp-why-trajectory-is-a-set`).
6. Timing (`bg-timing-parameters-and-the-cost-model`): parameter table checked against `SchedulerRos::LoadParameters`,
   `MotionCostParams` and `launcher/params/params.yaml` (both default columns), fixed constants, trapezoid, per-edge speed
   limits, restricted edges, runs (`SegmentEndTimes`), example durations recomputed, wheel turns / lifts / VRC gates /
   bays / EV chargers (`mp-wheel-turns-lifts-and-gates`), and where durations are computed (`mp-where-durations-are-computed`).
7. Static searches (`mp-single-agent-searches`), from about 4k words to about 1.6k: callers table, `BestFirstSearch`,
   `TraversabilityMask`, `FindPosePath` / `ComputePathDuration`, `tray_path_search`, `FindAgvArrangementUnderTrays`.
8. Failure reasons (`mp-failure-reasons`, new): returned reasons with their messages, thrown exceptions, where the reason
   ends up in the response (links `#doc-plan-call`), known gaps (follow-up tickets SW2-1343/1344/1346/1348/1317).
9. What to remember, Where the tests are.

Cut: conflict-based search everywhere (code deleted in PR #1071; theory stays in tab 12), the class/sequence "code
structure" section, the refactor-advice lists, the `std::set` vs vector analysis and recommendation (landed in #1097), the
search-environment class-design essay, the "About the name" paragraph of `SingleSourceSearch` (renamed as it suggested).

## Facts corrected

| Old claim | What the code on `main` says | Where |
|---|---|---|
| `PlanMotions` builds a `Chugg` and calls `SolveSequential`, returning `optional<ContinuousState>`; failure reported as "CHUGG failed to find a solution…" | `PlanEventTrajectories(PlanningInputs, EventDag, GarageTimeline, logger, audit)` returns `stdx::Expected<GarageTimeline>`; `Plan()` reports "Motion planning failed: Failed to plan event <event>: <reason>" | `scheduler.cpp`, `event_trajectory_planner.cpp` |
| `SolveCbs` exists, unfinished; `Chugg::Node` is a CBS node used by the sequential solver | Removed (PR #1071, `3f78b17b8`) | — |
| Static obstacles from `BuildStaticObstacleFilters`; per event `SetEventSafeIntervals` copies the AGV's table, freezes others, copies it back | `BuildTraversabilityMasks` once; per event `BuildEventReservations` lists others' motions and rests and `AgvPlanner::PlanTrajectory` carves them into a copy of the table; committed motions are reserved with `AvoidMotion` | `event_trajectory_planner.cpp`, `safe_interval_agv_planner.cpp` |
| VRC transition events have an overload but no branch (silently skipped) | They fail the plan: "VRC transitions are not supported by the motion planner"; unknown types fail too | `PlanEvent` |
| A move to a pose outside the graph planned as success | Fails: "Destination … is not in the motion graph" (`17bc8b282`) | `AgvPlanner::AddEventGoal` |
| SIPP run extension charges `length / speed` (cruise only), "exact only if the first edge reached full speed"; three-edge example 11.3 s | Run growth from the entry speed via `RunEdgeEndTimes` with per-edge limits; example 6.8 + 2.8 + 2.3 = 11.9 s, equal to the run | `safe_interval_path_planning.cpp` |
| Three different wheel-turn rules (SIPP any change; cost model only to/from locomote, unused; assignment never) | One rule, `IsWheelTurnRequired` (to or from locomote), used by the search and `ComputePathDuration`; the wheel mode is part of the search state and carries through waits, lifts and VRC rides | `motion_cost_model.cpp` |
| `ConvertPosePathToTrajectory` / `TimeAtDistance` time assignment paths; `ComputeEdgeMarginalDurations` exists | `ComputePathDuration` (runs, wheel turns, VRC gates); the other two removed | `static_path_planning.cpp` |
| No restricted-edge speeds; strafe default 0.6 m/s; VRC gate time not in ride costs | `restricted_speed_multiplier` 0.4 on edges touching bay, AGV charger, lift, blift (`IsRestrictedNode`); strafe 0.4 m/s; gates close + open once per ride (5 s + 5 s in `params.yaml`) | `motion_cost_model.cpp`, `params.yaml` |
| Parameter defaults are the struct's initialisers, `params.yaml` "not in the snapshots" | Parameters are required; `params.yaml` values differ from the struct for lift down (6.0 vs 5.5), wheel turn (1.75 vs 1.5), VRC gates (5 vs 3); `cost_audit` is `false` in `params.yaml`, `true` as code default | `scheduler_ros.cpp`, `launcher/params/params.yaml` |
| `Trajectory` is a `std::set`; `AddMotion` return value ignored, overlapping motion silently dropped | Append-only `std::vector`; `Append` throws on a motion that starts too early | `trajectory.cpp` |
| `GetEndState` keeps one change per end time | Stable sort, every change applied (`304277290`) | `garage_timeline.cpp` |
| `SingleSourceSearch`: `OnExpansion` returns true to stop; optional hooks `OnDiscovery` etc.; `SearchSolution::GetPath` | `BestFirstSearch`: `IsGoal` and `OnExpansion` separate, `SearchResult{path, stats}`, no other hooks | `best_first_search.hpp` |
| Tray search drops neighbours over `max_blocking_trays` | No such option | `tray_path_search.cpp` |
| Static filter: AGV footprint checks parked AGVs as TRAY | A bare AGV is checked as AGV; only payload footprints as TRAY (`8e64ad886`) | `traversability_mask.cpp` |
| `FindAgvUnderTrayAssignment` used by `ExpandCleanGarageJob` | `FindAgvArrangementUnderTrays` from `MoveAgvsUnderTrays` in `ExpandClearWaypointsJob`, excluding `ctx->unassignable_agvs` | `job_expansion.cpp` |

## Not verified

- Whether `rclcppx::CreateService` catches an exception thrown from `Plan()` (rclcppx is not in the export). The text says
  so ("not checked").
- The `RemoveRedundantEdges()` explanation (a dependency with no motion throws) is a reading of the code, marked as such.
- "The search's edge-by-edge charge can be higher than the run's time, never lower" relies on the PR #1080 review's fuzzing;
  marked "not checked here".
- The worked example's geometry is the figure's simplification (stated in the text); the calls and costs follow the code.

## Removed or replaced ids

No removed id had an inbound link (checked across `content/` and `data/`), so no empty anchors were needed.

| Removed id | Replaced by |
|---|---|
| `mp-how-the-motion-planner-is-used` | `mp-the-interface` |
| `mp-code-structure`, `mp-where-the-classes-live`, `mp-chugg-and-its-collaborators`, `mp-one-planmotions-call`, `mp-what-the-structure-means` | `bg-chugg-the-motion-planner` (figure 100), `mp-renamed-from` |
| `mp-the-search-classes`, `mp-search-class-design`, `mp-search-callers` | `mp-single-source-search` (figure 101), the callers table in `mp-single-agent-searches` |
| figure ids `mp-fig-113_…`, `bg-fig-72_…`, `mp-fig-103_…`, `mp-fig-104_…`, `mp-fig-140_…`, `mp-fig-141_…`, `mp-fig-145_…`, `mp-fig-146_…`, `mp-fig-147_…` | — (figures removed from the tab) |

Kept ids whose titles changed: `bg-chugg-the-motion-planner`, `bg-inside-solvesequential`, `bg-sipp-the-single-agv-search`
(now an h3 under `mp-safe-interval-planning`), `bg-continuousstate-the-timeline`, `mp-why-trajectory-is-a-set` (now a
short note on the vector), `mp-single-source-search` (BestFirstSearch), `mp-static-filters` (TraversabilityMask),
`mp-tray-searches`, `mp-pose-path`, `mp-hide-agvs`.

Glossary (`glossary.yaml`, my entries only): CHUGG entry renamed "CHUGG (event trajectory planner)", now old spellings only
(`Chugg`, `SolveSequential`); new "Motion planning interface" (`PlanMotions`, `PlanningInputs`, the duration tables →
`mp-the-interface`); the ContinuousState entry now "ContinuousState, Trajectory and Motion" with `motion_planner::` spellings
and `TrajectoryMap`, `MotionTags`; the SIPP entry is now "Safe interval path planning" (`FindSafeIntervalPath`, …); new
entries `AgvPlanner` (→ `mp-agv-planner`), Safe-interval table (→ `mp-safe-interval-table`), `BestFirstSearch`
(→ `mp-single-source-search`), "Building traversability masks" (`IgnoredObstacles`, `BuildImmobileTrayMask`, text
"traversability mask" → `mp-static-filters`), `tray_path_search` (→ `mp-tray-searches`), `FindAgvArrangementUnderTrays`
(→ `mp-hide-agvs`), `ComputePathDuration` (→ `mp-pose-path`), Motion failure reason (→ `mp-failure-reasons`); Motion
cost parameters and Trapezoid profile gained the new cost-function names.

## Requests for other tabs

- **Stage 3 / 01 Overview (glossary):** tab 01 added entries `EventTrajectoryPlanner`, `GarageTimeline` and
  `TraversabilityMask` that point at `bg-vocabulary` and claim the spellings `PlanEventTrajectories`, `EventTrajectoryPlanner`,
  `GarageTimeline`, `TraversabilityMask(s)`, `BuildTraversabilityMask(s)`. I removed those spellings from my entries to avoid
  duplicates. Suggest they link to the sections that explain them: `bg-chugg-the-motion-planner`,
  `bg-continuousstate-the-timeline`, `mp-static-filters`.
- **05 Task planning:** the glossary entry "motion_planner toolbox" (→ `bg-the-motion-planner-toolbox`) lists only old names
  and its definition says "CHUGG"; the current names now have their own entries pointing here. Its links to
  `mp-single-source-search`, `mp-static-filters`, `mp-tray-searches`, `mp-pose-path`, `mp-hide-agvs` still resolve.
- **11 Refactor:** its link to `mp-why-trajectory-is-a-set` now lands on a note that the vector storage has landed (PR #1097);
  if its text still proposes the change, it is done. CBS and the "solver interface" proposals there should not cite this
  tab for CBS code (there is none).
- **12 Theory:** the section `mp-solver-inputs-and-outputs` still calls the planner CHUGG and describes `SolveCbs`; this tab
  links to it for the MAPF comparison. Figure 98's caption refers to figure 97, which now uses current names.
- **04 Plan call:** this tab states the failure path (`fail_all_jobs`, `response.success = true`, empty schedule, job
  `STATE_ERROR`, `note`, `retain_job = false`); please keep tab 04 consistent.
- **09 Build, test and debug:** the "Where the tests are" table here lists the motion_planner and cost_functions test files;
  the debugging section there could link `mp-failure-reasons` and the `scheduler.cost_audit` CSV.

## Figures

Rebuilt with `python3 scripts/diagrams/build.py 91_ 92_ 93_ 94_ 97_ 100_ 101_ 102_ 142_ 143_ 144_` (dark and `light/`
copies); no text overlaps reported; checked by eye in the browser pane for 93, 94, 100, 101, 102.

| Figure | Module | Change |
|---|---|---|
| 91 planning pipeline | `fig_motion.py` | names (EventDag, PlanEventTrajectories, GarageTimeline), footnote |
| 92 timeline swimlanes | `fig_motion.py` | test renamed `GarageTimelineToSchedule`; `Motion::Traverse` tags, event id |
| 93 planner step by step | `fig_motion.py` | setup and loop rewritten to the current functions; table shows permanent vs per-event reservations |
| 94 trapezoid runs | `fig_motion.py` | recomputed with `SegmentEndTimes` and `params.yaml` values; bars: heuristic 20.3, run 11.9, search 6.8+2.8+2.3, run into a bay 14.7 |
| 97 prioritized planning | `fig_motion.py` | wording (no CHUGG/SIPP class names; reservations as on `main`) |
| 100 planner classes (UML) | `fig_mpcode.py` | redrawn from the headers: Scheduler, PlanningInputs, PlanEventTrajectories, EventTrajectoryPlanner, AgvPlanner, FindSafeIntervalPath, GarageTimeline, TraversabilityMask |
| 101 search layer (UML) | `fig_mpcode.py` | redrawn: BestFirstSearch, SearchEnvironment, SearchResult, the four file-local environments, State, Goal, SafeIntervalTable, Interval |
| 102 timeline types (UML) | `fig_mpcode.py` | redrawn: GarageTimeline, free functions, Trajectory, Motion, MotionTags, Interval, StateChange, ScheduledMotions |
| 142 mask pass by pass | `fig_searches.py` | BuildTraversabilityMask / MaskBuilder names and code panel |
| 143 tray path search | `fig_searches.py` | tray_path_search functions, goal tests, current GetNeighbors code (no `max_blocking_trays`) |
| 144 AGVs under trays | `fig_searches.py` | FindAgvArrangementUnderTrays / FindReachablePosesUnderTrays, clear-waypoints job, current code |

Removed from the tab and still stale (functions left in place; no tab uses them now — stage 3 can delete the functions
and SVGs, or they will keep building with old names): `72_chugg_io` (`fig_context.py`), `103_seq_plan_motions`,
`104_trajectory_storage` (`fig_mpcode.py`), `113_motion_planner_deployment` (`fig_vrc.py`), `140_search_toolbox`,
`141_single_source_search`, `145_uml_search_environments`, `146_uml_static_filters`, `147_state_and_cost`
(`fig_searches.py`). `98_cbs_example` (tab 12) is untouched and still says CHUGG/SIPP in places, which may be fine in a
theory figure.

The `doc` argument of the figures I edited now names `06-motion-planning.html`.

## Site requests

None.
