# SW2-1171: splitting the change into reviewable PRs (proposal, revised 2026-11-15)

Superseded: the split that was done is in `../pr_descriptions_stacked.md`.

The branch is treated as one change: main `96e125cbe` → final tree `c52422a83` (114 files, +6965 / -10671).
The 78 commits are ignored; they were an iterative path, not a plan. Keep the final tree as
`jmg/SW2-1171/final` (the source of truth; review changes land there first). Nothing has been done yet.

## What the one big diff is made of

1. **Renames.** Almost every motion_planner file and main type has a new name, and the package moves into
   `volley::motion_planner`. Git detects 2 of ~30 file renames, so today every rewritten file shows as a
   whole file deleted and another added.
2. **Deletions.** Code with no counterpart in the final tree: CBS (`chugg_cbs.cpp`, `SolveCbs` and its
   node bookkeeping), `coalesce_trajectory`, `MotionCostModel::WheelTurnDuration`, `TimeAtDistance`,
   `motion_planner_msgs.hpp`, `safe_interval_table.cpp`, `path_search.cpp`, unused members and test-only API.
3. **Rewrites of each component, in place.** Measured old file against its final counterpart:

| Component (old → final) | header | source | tests |
|---|---|---|---|
| `interval` | +32 -79 | +42 -223 | +64 -115 |
| `trajectory` (Motion, Trajectory) | +96 -173 | +109 -174 | +66 -160 |
| `path_search` → `best_first_search` | +149 -223 | (header only) | +56 -148 |
| `safe_interval_table` | +109 -172 | (header only) | +92 -102 |
| `static_graph_filtering` → `traversability_mask` | +37 -45 | +164 -152 | +345 -351 |
| `garage_graph_pathing` → `static_path_planning` | +20 -92 | +72 -180 | +31 -105 |
| `blocking_tray_search` → `tray_path_search` | +37 -141 | +216 -167 | +194 -387 |
| `agv_hiding_search` → `agv_arrangement_under_trays` | +13 -41 | +84 -75 | ~+117 -117 |
| `safe_interval_path_planning` | +49 -216 | +255 -522 | +101 -344 |
| `sipp_agv` → `safe_interval_agv_planner` | +43 -118 | +103 -267 | +76 -182 |
| `continuous_state` → `garage_timeline` | +30 -35 | +146 -250 | +166 -135 |
| `chugg` → `event_trajectory_planner` | +14 -257 | 783 lines from `chugg_common` 535 + `chugg_sequential` 690 | +173 -142 |

   Some of those lines are names and namespace qualification, which items 1 and 2 remove from the diff.
4. **Follow-on edits outside motion_planner** (44 files, +624 / -689): mostly mechanical (namespace
   qualification, new names such as `FindKeepOutMask`, `GetStateChange`); a few real ones (scheduler
   `action_graph.cpp` serializes a motion's state change; `PlanMotions` returns `Expected`); plus the
   scheduler's clean garage → clear waypoints rename and common_ros `GarageGraph` returning ranges.
5. **Behaviour changes**, each inside one component:
   - motion planning failures carry a reason up to `Plan()`; unhandled events and VRC transitions fail
     (event trajectory planner, planner_core, scheduler);
   - a bare AGV is checked against a parked AGV as an AGV (traversability mask);
   - `AddMotion` is `[[nodiscard]]`, an overlapping motion throws, a state change that fails to serialize
     fails instead of becoming a wait (Motion, Trajectory, action graph);
   - simultaneous changes are kept in the end state (garage timeline).

## The breakdown

The order peels off the simple factors first, so that what is left is in-place rewrites, then takes those
bottom-up along the final include graph:

```
interval, collision_ids, best_first_search      (no motion_planner deps)
  → trajectory, safe_interval_table, traversability_mask
    → static_path_planning, tray_path_search, agv_arrangement_under_trays,
      safe_interval_path_planning, garage_timeline, planning_inputs
      → safe_interval_agv_planner → event_trajectory_planner → scheduler
```

| # | PR | Kind | Contents | Depends on |
|---|---|---|---|---|
| 1 | Remove dead motion planning code | deletion | Item 2 on main's code. Almost all red. | main |
| 2 | Return ranges from `GarageGraph` | small API | common_ros and its callers | main |
| 3 | Rename the clean garage job to clear waypoints | rename | scheduler, scenario files renamed, recordings otherwise identical | main |
| 4 | Rename motion_planner's files and types | mechanical | `git mv` by the old → final map above plus a sed of the type and function names that survive (`Chugg` → `EventTrajectoryPlanner`, `ContinuousState` → `GarageTimeline`, `SippAgv` → `AgvPlanner`, `GetActionId` → `GetEventId`, `GetDelta` → `GetStateChange`, `GraphFilterProperties` → `TraversabilityMask`, ...). The script goes in the PR body; a reviewer reruns it and diffs. `chugg_common.cpp` and `chugg_sequential.cpp` stay two files until #11. | 1 |
| 5 | Move motion_planner into `volley::motion_planner` | mechanical | Namespace, `interfaces::msg::X` instead of the `*Msg` aliases, scheduler call sites qualified | 4 |
| 6 | Intervals, search and collision ids | rewrite | final `interval`, `best_first_search`, `collision_ids`, cost_functions' shared run check, and their tests | 5 |
| 7 | Motion and Trajectory | rewrite + behaviour | final `trajectory` and its tests, scheduler `action_graph.cpp` serialization; the AddMotion/overlap/serialize failure paths | 6 |
| 8 | Traversability masks | rewrite + behaviour | final `traversability_mask` and tests, scheduler mask call sites; AGV-as-AGV fix | 6 |
| 9 | Static path planning and tray path search | rewrite | `static_path_planning`, `tray_path_search`, `agv_arrangement_under_trays`, their tests, scheduler `tray_assignment`/`job_expansion` call sites | 8 |
| 10 | Safe interval path planning | rewrite | `safe_interval_table`, `safe_interval_path_planning`, `planning_inputs`, `safe_interval_agv_planner`, tests | 7, 8 |
| 11 | Garage timeline and event trajectory planner; report why motion planning failed | rewrite + behaviour | `garage_timeline`, `event_trajectory_planner` (the two chugg sources become one file), planner_core `ApplyTo`, scheduler `PlanMotions`/`Plan()` and the new `motion_planning_tests`; failure reasons, unhandled and VRC events fail, simultaneous changes kept. This is the PR the ticket is named after. | 7, 9, 10 |

1, 2 and 3 are independent and can be open together; 8 can go alongside 7; 9 and 10 alongside each other.

Notes on the shape:

- **Read the new file, not the diff, where the rewrite is most of the file.** `event_trajectory_planner.cpp`,
  `safe_interval_path_planning.cpp` and `tray_path_search.cpp` change more than half their lines; the PR
  body should say so. #4 still helps there: the file keeps its name, its history and its tests beside it.
- **Behaviour changes ride with their component** and are listed first in that PR's body, each with its
  test. Pulling them out ahead would mean writing them again against the old code.
- **Each PR is the final version of its files.** Built by `git checkout jmg/SW2-1171/final -- <paths>`, then
  only the edits the layers above need to compile. Those adapter edits are the one thing written fresh; if
  one grows large, merge that PR with the one above it rather than write the adapter (the likely candidates
  are #10 with #11, and #6 with #7).
- **Every PR passes the parity check** (`SCHEDULER_CHECK_RECORDINGS=1`, nothing changes under
  `test/scenarios/`) except for the behaviour each lists; the branch's recordings are already identical to
  main's, so all eleven should pass it.

## How to run it: one PR at a time

The stack is always `[the PR in review][everything else]`, and the second commit is never edited by hand:
it is regenerated as `git restore --source=jmg/SW2-1171/final .` and committed. Review changes go into
`final` first (one commit there), then into the PR. After a merge, the next PR is carved off the same way.
Building all eleven now would put eleven sets of adapters in front of reviewers before anyone has agreed on
the names they adapt to. The table above is still worth having now: it is the roadmap for PR 1's body.

## Open questions for Jon

1. Start with #1 (pure deletion) or #4 (renames, which every later PR's readability depends on)?
2. One Jira key for all eleven (`jmg/SW2-1171/<slug>`), or sub-tickets under SW2-482?
3. Merge #10 into #11 up front (one large event-planning PR) or try them apart and merge only if the
   adapter is big?

## As built (2026-11-15)

Ten commits on `jmg/SW2-1171/split`, tree identical to `c52422a83`. Differences from the table above: the
planner_core state change rename is its own commit (7); best-first search, static and tray path planning and the
AGV arrangement are one commit (8, the old safe interval search adapted to the new search); cost_functions' run
check is its own commit (9); intervals, the safe interval layer, Motion/Trajectory, the timeline and the event
planner with the failure reasons are one commit (10), because each needs the others' final form. Details in
`notes.md`.
