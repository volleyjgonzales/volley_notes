# Stage 2 hand-off: 07 Action graph

Checked against `main` at `0c91dfda0` (export in the session scratchpad), plus `git -C ~/volley log
a468657f..origin/main -- src/planner/scheduler` and the notes in `tickets/vrc_access_order/`.
`npm run verify -- action-graph`: no problems in this tab (the remaining problems are in `definitions.yaml`
entries for `11-refactor.html` and in `09-build-test-debug.html`).

## Summary of changes

Words (prose, tags stripped, from `<h1>`): 3,799 before, about 6,100 after (code blocks included; the
moved-in text was a 2-section excerpt, so the tab grew to cover what the brief asks for).

- New intro and scope box. "Why a timed plan is not enough" cut to three paragraphs and figure 84, linking
  to tab 12 for the theory.
- New "What stage 5 takes and produces": signature, inputs table (`GarageTimeline`, `Trajectory`, `Motion`,
  `EventDag`, `scheduled_jobs`, Scheduler members), one "renamed from" line. "Two DAGs, two jobs" kept and
  updated.
- "How BuildActionGraph builds the action DAG" rewritten from `action_graph.cpp` on `main`: the real (trimmed)
  call sequence, then five subsections: collecting and ordering motions (`ScheduledMotion`, `HashMotion`,
  `MotionScheduleOrder`, ride collapse, waits, trays), `ToActionNode` as a table, entity chains and occupancy
  edges (with the ignored-location policy), event edges (lift/lower are their own `AgvMove` events),
  serialising (re-added chain edge and why Dispatch needs it, VECS empty key, `WriteJobActionIndices`).
  Deep dive on what the collapsed ride motion carries.
- New "How a failure comes back": the `stdx::Expected` pattern, every error message by step, what `Plan()`
  does with it, silent errors, `is_dag_printing_enabled` stage labels.
- "VRC commands and the access order" rewritten: the walk, approach, ride replaced in place, exit as previous
  access, durations (transit + gate close + open), no gate command, Dispatch gate checks (link), and a
  subsection on PR #1095 (motion-order walk, every access ordered, cycle fails the plan), plus limits.
- "What goes over the wire": field table of what stage 5 sets; `Plan()` post-processing; what Dispatch checks
  (link to tab 08). The unverified "questions for the dispatcher owners" paragraph is gone (central is in
  the export now).
- "Persistent planning" rewritten to what the code does on both sides (see Facts corrected).
- "Our edges versus Type 1 and Type 2" cut to a four-row table and two sentences; the set-builder maths moved
  out (tab 12 has the theory).
- "What this means for the refactor" became "What a change to stage 5 must keep true" (nine invariants and
  how to compare versions); new "What to remember" and "Where the tests are".
- Removed: the five-data-structure table and the long prose walk-through of the loop (now steps in 3.3),
  all "before PR #1018" history, the naming-catalogue bullet (tab 11's), the `ExcludeCommittedResources`
  full listing (summarised in prose; tab 04 owns the base schedule).

## Facts corrected

| Old claim | What the code says | Where |
|---|---|---|
| Built from `ContinuousState` returned by CHUGG; parameter `final_state` | `BuildActionGraph(ctx, const motion_planner::GarageTimeline& planned_timeline)`; planner is `PlanEventTrajectories` | `scheduler.hpp`, `scheduler.cpp` |
| `ToActionNode` handles `VrcStateChanged` → VRC move; errors include "lift motion not at a pose", "delta does not deserialise", "unknown delta type" | `Motion::StateChange` is a variant of four types (no VRC); errors are: no state change, bay change not from a `BayTransition`, charger state with no command. A motion's "delta" is now its "state change" | `trajectory.hpp`, `ToActionNode` |
| Set of `Motion` ordered by `MotionScheduleOrder` | Set of `ScheduledMotion` (motion + serialized state change + `HashMotion`), so the hash is computed once; `MotionHasher` is gone | `action_graph.cpp` |
| VRC insertion walks a topological order and orders an access after the previous one only when it moves the carriage, skipping cycle-closing edges | Walks `GetTopologicalOrderingByMotionStart` (Kahn's with lowest vertex first = motion order); every access gets an edge from the previous access (a ride's exit, or a same-floor visit); a cycle fails the plan "Cannot order VRC … access" (PR #1095, `6c1d363f0`) | `InsertVrcActionsIntoDag` |
| "VECS and VRC command ids are set from" the guid | VECS: `std::to_string(guid)`. VRC: the literal `"VrcCommand"` | `ToActionNode`, `InsertVrcActionsIntoDag` |
| The dispatcher is not in the snapshots; its enqueue rule cannot be confirmed | `central` is in the export: readiness, trailing-parent check in `Schedule::Append`, AGV-start check in `CreateExecutionStatePtr` (tab 08 owns the detail) | `central/src/schedule.cpp`, `execution_state.cpp` |
| Persistent planning: Dispatch fills `base_schedule` with every incomplete action; the new plan fits around it | `base_schedule` is filled only when jobs are active, and `ShouldCallPlanner` never plans then (`enable_overlapping_planning_ = false`, no setter), so it is always empty in practice. The scheduler returns only new nodes, while `PlanClientCallback` rejects a response missing any base node. So the mechanism would reject any response to a non-empty base schedule today | `scheduler.cpp` `Plan`, `central/src/dispatch.cpp` |
| Figure 87: lift and lower are motions of the `TrayMove` event | Lift and lower are separate `AgvMove` events (`AgvLiftChanged`) added by AGV assignment (`ScheduleAgvLiftChange`) | `agv_assignment.cpp`; figure fixed |
| A tray on the ground conflicts with an AGV only through its legs, so an empty AGV may pass under it (in stage 5) | Stage 5 passes `lifted = IsLiftedMotion` (true for every non-AGV collision id) and trays only have waits, so the `TRAY_LEGS` case of `GarageOccupancyChecker` never applies in stage 5; the lower records the full tray footprint | `BuildActionDagFromMotions`, `garage_occupancy_checker.hpp` |
| Timeline entities: AGVs, bays, VECS | VRCs also have a trajectory (one rest) | `GarageTimeline` constructor |

## Not verified

- Whether `CollisionTable::Query(tray, AGV, pose)` actually marks an AGV blocked under a lowered tray (I
  reasoned from the checker's code; the text says "conservative, not unsafe", not what the table returns).
- The collapsed ride motion takes its tags from the following motion; a following wait with `kNoEventId` would
  make `GetEvent` throw, and a trajectory ending on a ride would lose it. Stated in a deep dive as not shown
  reachable; not tested.
- Whether the VECS empty-key chaining can ever fail Dispatch's per-VECS trailing-parent check with two
  chargers interleaved (`A(v1)`, `B(v2)`, `C(v1)` with `A → C` removed by the reduction). Flagged in the
  invariants as not checked. Worth a test or a fix (key by `VecsId`).
- `IsVrcAccessSafe` and `HoldVrcForBliftBay` were only read by name and comment; tab 08 should confirm.

## Removed or replaced ids

- `bg-fig-14_vrc_floors` removed (figure 14 no longer used by this tab; no inbound links). Figure 14 is now
  unused by any tab; stage 3 may delete it or another tab (02 "VRCs end to end") may use it.
- All other ids kept. `ad-the-adg-in-our-software` is now the h2 "What stage 5 takes and produces";
  `ad-the-construction-step-by-step` is now "Entity chains and occupancy edges";
  `ad-what-this-means-for-the-refactor` is now "What a change to stage 5 must keep true" (tab 09 links it from
  a sentence about recordings, which still fits).
- New: `ag-collecting-and-ordering-motions`, `ag-deep-dive-ride-collapse`, `ag-one-action-per-motion`,
  `ag-event-edges`, `ag-serialising`, `ag-how-a-failure-comes-back`, `ag-the-access-order`,
  `ag-what-to-remember`, `ag-where-the-tests-are`, `ag-fig-187_vrc_commands_in_action_dag`.

## Requests for other tabs

- **01 Overview**: the reading-plan row cites `ad-fig-84`, `bg-fig-32`, `ad-fig-87` as "Figures 1, 1 and …"
  with `ref bare`; they are now figures 1, 2 and 4 of this tab.
- **12 Theory**: line ~29 cites `ad-why-a-timed-plan-is-not-enough`–`ad-the-adg-in-our-software` as "Part I"
  of its own tab; they are here now. Its "VECS chain quirk" and "committed schedule" bullets link
  `ad-our-edges-versus-type-1-and-type-2` / `ad-persistent-planning-…`: the VECS quirk is now described in
  `ag-serialising` and the invariants; the committed-schedule bullet should say the base schedule is empty in
  practice and not echoed (see Facts corrected).
- **04 Plan call** (line ~716 "The two schedules share no edges") and the base-schedule section: add that the
  response does not contain the base nodes and that Dispatch would reject it, and that Dispatch never sends a
  non-empty base schedule today. Step "Build the action graph" can link `#ad-how-the-action-dag-is-built`
  (unchanged).
- **06 Motion planning** line ~39 says Dispatch "is outside the snapshots; the Action graph tab explains…":
  central is in the export now; link `#doc-dispatch`.
- **08 Dispatch**: please explain `ShouldCallPlanner` / `enable_overlapping_planning_`, the base-schedule
  echo check in `PlanClientCallback`, `IsNodeReadyForChaining`, `IsVrcAccessSafe`, `HoldVrcForBliftBay`; this
  tab links `#ds-what-dispatch-does-with-the-response` and `#doc-dispatch`.
- **05 Task planning**: this tab links `#bg-vrcs-in-task-planning`; keep that id.
- **11 Refactor**: SW2-1338 (reserve the VRC carriage in the motion planner; remove `InsertVrcActionsIntoDag`
  and `GetTopologicalOrderingByMotionStart`) is linked from here as proposed work; the VECS chaining question
  above could be an open risk.
- **09 Build, test and debug**: `ad-how-the-action-dag-is-built` section number in its table changed (refs
  recompute); the stage-5 test rows should match "Where the tests are" here (`vrc_insertion_cycle_tests`,
  `cross_floor_pathing_tests` in `scheduler_advanced_tests`).

## Figures

- `32_motions_to_actions` (`fig_code4.py`): `ContinuousState`/`Chugg::SolveSequential` → `GarageTimeline` /
  `PlanEventTrajectories`, `final_state` → `planned_timeline`, VRC step label. Rebuilt.
- `87_adg_in_scheduler` (`fig_adg.py`): event DAG redrawn with lift and lower as their own `AgvMove` events
  (e0–e5), CHUGG wording removed, footnote updated. Rebuilt.
- `126_action_dag_construction` (`fig_actiondag.py`): CHUGG wording, module docstring commit, "two passes"
  wording. Rebuilt.
- `84_adg_delay`: unchanged (no stale names); `@figure` doc argument updated. Rebuilt.
- Added `187_vrc_commands_in_action_dag` (`fig_adg.py`, badge AS-BUILT): the two-ride case of
  `VrcInsertionCycle.ParallelRoutesUseCarriageInMotionOrder`. Number chosen high to avoid clashing with other
  agents adding figures in parallel.
- `14_vrc_floors` no longer used here (see above).
- The figure build also rewrote `figures/light/` for these five and the shared light-mode map/CSS
  (`lightmode.write_map_and_css`), as every partial build does.

## Site requests

- None needed. Not looked at in a browser: the running preview server serves a build, and stage 2 must not run
  `npm run build`.
