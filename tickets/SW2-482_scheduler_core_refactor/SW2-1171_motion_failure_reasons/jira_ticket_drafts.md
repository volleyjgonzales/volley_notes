# Jira tickets for the five stacked SW2-1171 PRs (drafted 2026-11-16)

Created 2026-11-16 as SW2-1249 to SW2-1252 with the shorter texts in `jira/SW2-1249.md` to `jira/SW2-1252.md` (the live Jira tickets are
the source of truth); links created and read back. The SW2-1171 rewrite at the end is NOT applied yet.

The twelve commits at `37cfa8635` split into five stacked PRs (`pr_descriptions_stacked.md`). Recommendation:
keep **SW2-1171** for the last PR (its objective is the failure reporting) and create **four new Tasks** for the
first four. No open ticket matches their scope (checked with acli on 2026-11-16, below).

Placeholders: `SW2-1249`, `SW2-1250`, `SW2-1251`, `SW2-1252`. Replace them here, in
`pr_descriptions_stacked.md` and in the branch names once the tickets exist.

## What was checked (read-only)

- `acli jira workitem view SW2-1171 --fields summary,status,parent,issuelinks,description --json`: Task, In
  Progress, parent SW2-482; one link, "relates to" SW2-1209 (CHUGG proposes a colliding plan on
  5675_pecos_showcase). Its description covers failure reasons plus the CHUGG clean-up "in the same PR, one
  commit per theme".
- `acli jira workitem search --jql 'parent = SW2-482 ORDER BY key' ...`: siblings SW2-484, 487, 1126, 1135,
  1170, 1172, 1190, 1191, 1203, 1204, 1205. None covers motion_planner dead code, renames, masks or search.
- `acli jira workitem search --jql 'project = SW2 AND statusCategory != Done AND (text ~ "motion planner" OR
  text ~ "CHUGG" OR text ~ "traversability" OR text ~ "path search" OR text ~ "clean garage" OR text ~
  "waypoints" OR text ~ "dead code" OR text ~ "SIPP" OR text ~ "safe interval")' ...`: the near matches are
  bugs this stack does not fix: SW2-1248 (tray search ignores parked AGVs on its route; parent SW2-1067),
  SW2-1209 and SW2-1207 (pecos retrieve failures), SW2-397 and SW2-427 (clean garage job behaviour in
  dispatch and sim). None can be adapted without changing what it asks for.

## Recommendation per PR

| PR | Ticket | Why |
|---|---|---|
| Remove dead code, `GarageGraph` ranges, clear waypoints | new `SW2-1249` | no existing ticket |
| motion_planner renames and namespace | new `SW2-1250` | no existing ticket |
| Traversability mask builder, bare-AGV fix, state change name | new `SW2-1251` | SW2-1248 is nearby (masks for tray searches) but asks for a behaviour this PR does not add; link "relates to" |
| One best-first search, tray path functions | new `SW2-1252` | no existing ticket |
| Failure reasons, end-state fix, cost_functions helpers | **SW2-1171**, adapted | its objective is exactly this PR |

Adapting SW2-1171: change the Summary to "Report why motion planning failed" (the clean-up moves to the four new
tickets), and replace the description with the one at the end of this file. Its old scope names
(`Chugg::SolveSequential`, `ContinuousState`, `PlanNodeSequential`) no longer exist after the renames.

## Links (all tickets)

Read each link back after creating it (`acli jira workitem view <K> --fields issuelinks --json`); `--out X --in Y
--type Blocks` makes **X read "is blocked by" Y**, so "AAAA blocks BBBB" is `--out SW2-1250 --in SW2-1249`.

- Parent of all four: SW2-482 (Scheduler Core Refactor). Task, label `Scheduler_and_Dispatcher`, priority
  Medium, assignee Jon M Gonzales.
- Along the stack: SW2-1249 blocks SW2-1250; SW2-1250 blocks SW2-1251; SW2-1251 blocks SW2-1252; SW2-1252
  blocks SW2-1171.
- SW2-1251 relates to SW2-1248. SW2-1171 keeps "relates to" SW2-1209.

---

## SW2-1249: Remove dead motion planner code and call the clean garage planning clear waypoints

Branch: `jmg/SW2-1249/planner-cleanup` (at `53bb93426`).

### Description

#### Objective

The motion planner carries code nothing calls (conflict-based search and helpers left behind by it), and the
scheduler's "clean garage" expansion does not say what it plans. Remove the dead code and name the planning
for what it does, so the motion planner rewrites that follow are smaller.

#### Scope

- `motion_planner`: remove conflict-based search (`SolveCbs`, `chugg_cbs.cpp` and its helpers), which nothing
  calls, and the code with no production caller (`CoalesceTrajectory`, `Motion::WithInterval`,
  `MotionCostModel::WheelTurnDuration`, `ComputeEdgeMarginalDurations`) with its tests.
- `common_ros`: `GarageGraph` returns ranges for its vertices and edges and gains `GetSource` and `GetTarget`.
- `scheduler`: `ExpandCleanGarageJob` becomes `ExpandClearWaypointsJob`; its AGV step moves into
  `MoveAgvsUnderTrays` beside `ReparkWaypointStashedTrays`. Tests, scenario files and the plan viewer use the
  same words.

#### Definition of Done

- No behaviour change: the recorded scenarios are identical (`SCHEDULER_CHECK_RECORDINGS=1`).
- `common_ros`, `cost_functions`, `motion_planner`, `planner_core`, `scheduler`, `scheduler_advanced_tests`
  and `agvhito_tools` tests pass; build with 0 warnings.

#### Out of scope

- Renaming the `CLEAN_GARAGE` job type and the `/central/clean_garage` service: API, needs the central and API
  owners.

---

## SW2-1250: Rename motion_planner's files and types and move it into volley::motion_planner

Branch: `jmg/SW2-1250/motion-planner-renames` (at `3ad22f198`).

### Description

#### Objective

motion_planner's file and type names need comments to explain them (`chugg`, `continuous_state`,
`static_graph_filtering`, `sipp_agv`), and it lives in the top-level `volley` namespace. Rename everything in
one scripted commit and move the package into `volley::motion_planner`, so the rewrites after it carry no
rename noise.

#### Scope

- Rename the files and types by a script (`git mv` plus sed), for example `chugg` → `event_trajectory_planner`,
  `continuous_state` → `garage_timeline`, `static_graph_filtering` → `traversability_mask`, `path_search` →
  `best_first_search`. The script is attached to the PR so a reviewer can rerun it.
- Move motion_planner into `volley::motion_planner` (tests into `volley::motion_planner::test`); the scheduler
  and the advanced tests write `motion_planner::X`. `motion_planner_msgs.hpp` goes in favour of
  `interfaces::msg::X`.

#### Definition of Done

- No behaviour change: the recorded scenarios are identical.
- Rerunning the script on the base commit and formatting gives the rename commit except for the hand-written
  parts its message lists.
- The same packages pass as in SW2-1249.

#### Out of scope

- Any rewrite of the renamed code (the following tickets).

---

## SW2-1251: Build traversability masks with one builder, and check a bare AGV against a parked AGV as an AGV

Branch: `jmg/SW2-1251/traversability-mask-builder` (at `5b102052b`).

### Description

#### Objective

The static obstacle filter builders take the obstacles to ignore as three positional sets and build filters
that callers then change. Build masks with one builder that takes the obstacles to ignore by name and returns
masks that cannot change. While doing so, fix one rule: a bare AGV is checked against a parked AGV as a TRAY.

#### Scope

- `motion_planner`: `BuildTraversabilityMask`, `BuildTraversabilityMasks` and `BuildKeepOutMasks` replace the
  filter builders and take an `IgnoredObstacles` struct; `collision_ids.hpp` names the footprints;
  `AddStaticPoseConstraints` (unused) goes. Scheduler call sites follow.
- Fix, in its own commit: a bare AGV footprint is checked against a parked AGV as an AGV (as the AGV planner
  already does for moving AGVs); payload footprints stay checked as a TRAY.
- `planner_core`: `AgvMove::GetDiscreteChange` becomes `GetStateChange`, the name the VECS and VRC transitions
  use.

#### Definition of Done

- The refactor commit passes on its own; the fix commit adds its test
  (`TraversabilityMaskTest.AgvChecksParkedAgvAsAgv`).
- The recorded scenarios are identical: in every production layout's collision table the two checks block the
  same poses.
- The same packages pass as in SW2-1249.

#### Out of scope

- Treating parked AGVs as obstacles on a tray's route (SW2-1248).

---

## SW2-1252: Search paths with one best-first search and tray path functions

Branch: `jmg/SW2-1252/best-first-search` (at `e23211285`).

### Description

#### Objective

`SingleSourceSearch` asks one callback both whether a state is a goal and whether to stop, returns a solution
the caller walks itself, and the tray searches are classes with many constructor arguments. Replace it with a
`BestFirstSearch` whose environment says `IsGoal` and `OnExpansion` separately and whose result carries the path
and search statistics, and make the tray searches functions over named inputs.

#### Scope

- `motion_planner`: `BestFirstSearch` replaces `SingleSourceSearch`; the tray path search, the static path
  search, the AGV arrangement under trays and the safe interval search use it. Tray searches become
  `FindPath`, `FindPathToOpenSpace` and `FindNearestEmptyTray`; static path planning gains
  `ComputeShortestDurations` and `ComputePathDuration`. `planning_inputs.hpp` names what planning reads.
- `scheduler`: tray assignment, AGV assignment, validation and job expansion call the new functions.
- Unit tests for the search on small hand-built graphs: a cost lowered while a state is open, a consistent
  heuristic, an unreachable goal.

#### Definition of Done

- No behaviour change: nodes are ordered and updated as before, and the recorded scenarios are identical.
- The same packages pass as in SW2-1249.

#### Out of scope

- A search termination reason (goal, exhausted, expansion limit) in the failure text.
- Tray path search treating two states as equal when their vertices are equal.

---

## SW2-1171 (adapt): Report why motion planning failed

Branch: `jmg/SW2-1171/motion-failure-reasons` (pushed). Proposed name if it is ever recreated:
`jmg/SW2-1171/report-motion-planning-failures`.

### Description (replaces the current one)

#### Objective

When motion planning fails, `Plan()` reports "CHUGG failed to find a solution, event dag may be infeasible" for
every job. The real reason (an AGV move with no trajectory, a tray move that could not be planned, an event
the planner does not handle) is only logged inside `motion_planner`. Carry it to the plan response, so
operators and tests see why.

#### Scope

- `motion_planner`: `PlanEventTrajectories` returns `stdx::Expected<GarageTimeline>`; a per-event failure names
  the event and the reason. An unhandled event type and a VRC transition fail with a reason instead of
  planning as a success.
- Carrying errors up needs the planner's layers to return them, so the core is rebuilt bottom-up: intervals,
  motions and append-only trajectories, the garage timeline, the safe interval table and search, the AGV
  planner and the event planner.
- `scheduler`: `PlanMotions` returns the reason and `Plan()` reports `Motion planning failed: <reason>`.
- `cost_functions`: expose the run check and the velocity limits so the safe interval search shares them.
- Fix, in its own commit: `GarageTimeline::GetEndState` keeps every change that ends at the same instant, and
  `AddMotion` reports a motion it did not insert.

#### Definition of Done

- A failed plan's message names the event that failed and why (`MotionPlanning.PreservesEventFailureReason`).
- Successful plans are unchanged: the recorded scenarios are identical.
- The same packages pass as in SW2-1249; clang-tidy on the changed lines finds nothing.

#### Out of scope

- Removing the repeated carving of other AGVs' committed motions in each event's reservations.
- Rechecking the traversal interval after the cruise speed and wheel-turn adjustment.
- `RestAnywhere` used when an event's destination is unknown.
- Making `PlanningInputs` members required.
