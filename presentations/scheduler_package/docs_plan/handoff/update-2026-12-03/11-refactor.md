# 11 Refactor: update to `main` at `86310aafb` (2026-12-03)

## What the diff changed and what changed in the tab

Sources read: `git log/diff 0c91dfda0..origin/main -- src/planner/scheduler src/planner/planner_core`, the six
SW2-1203 commits (`c5ea6cbbc` .. `1a904c450`, merge `f575320c1`), the merged headers under
`include/scheduler/task_planning/tray_assignment/`, `garage_services.hpp`, `garage_nodes.*`, `scheduler.hpp`,
`tray_assignment.cpp`, `CMakeLists.txt`; the author's notes (epic README, Status of `SW2-482_notes.md`,
`SW2-1203_tray_assignment/{plan,pr_description,api_cleanup_proposal,naming_proposal,jira_followups}.md`); Jira
status of every ticket the tab names (read-only query); `gh pr view` for #1090, #1098, #1099, #1107, #1108, #1121,
#1122; local and remote branches (read-only).

- **Intro and scope box:** no longer "what is on a branch" / "how the module is designed"; Checked against
  `86310aafb` (2026-12-03).
- **Complexity table:** free functions for tray assignment, one emission path, `GarageServices` for trays: in
  progress -> landed (PR #1099).
- **Staged plan table:** date 2026-12-03; SW2-1203 in progress (draft PR #1099) -> landed PR #1099; SW2-484 and
  SW2-1353 "blocked by SW2-1203" -> "not started"; SW2-1172 second half noted as having no ticket (SW2-1172 is
  Done in Jira).
- **Where the code will live:** the module is on `main`; its library links only `scheduler_utils`.
- **What has landed:** nine -> ten PRs; "neither assignment stage has moved" -> tray assignment's decisions moved,
  `AssignTrays` still a member that writes the DAG, AGV assignment not moved; new table row SW2-1203 / #1099 /
  2026-11-30 (gh mergedAt 2026-12-01T01:02Z, US date as for the other rows).
- **h2 "In progress: the tray assignment module" -> h3 "The tray assignment module (SW2-1203)" under "What has
  landed"** (id `pr-in-progress-tray-assignment-module` kept). Rewritten from the merged code: header table with
  merged names (`GetTrayCollisionId`, `GetPreferredRetrievalHeading`, `StoreRetrievalHeadings`, `PlanRootMove`,
  `PlanRootPathClearing`, `CollectTraysBlockingPath`, `ParkingHooks`, `FreeChargersCallback`,
  `EvictionOrderCheckCallback`, `ApplyTrayMove`); a list of differences from the plan (Expected return and blocker
  loop done here instead of SW2-484; logger out of `GarageServices`; callbacks via `ParkingHooks`; `TrayDagWriter`
  with `ChainKind` and optional `RootOccupancy` instead of option structs; `ApplyTrayMove` guard; verb-first names,
  `FindRootTrayPath` -> `PlanRootMove`; six commits not seven; `IsParkingNode`/`IsWaypointNode` in
  `scheduler_utils`); the behaviour change kept; follow-ups (SW2-1323, 1354-1359, all To Do) with a proposed chip;
  "What is still to do in the PR" removed (all of it was done). Deep dive: declarations from `main` (was the
  branch at `d5cbb4eb7`), and what stays on `Scheduler`. Links to Task planning for how it works.
- **Errors section:** "the SW2-1203 review proposes Expected for the parking search" -> the parking searches return
  `stdx::Expected` since SW2-1203.
- **Behaviour fixes:** "the eviction search that SW2-1203 moves" -> "moved"; one line for SW2-1324 (PR #1108,
  open, outside the epic) with an in-progress chip. No new scheduler fix merged in the window.
- **Proposed next:** order now SW2-484 and SW2-1353, then 1204, then 1205; "nothing of the epic is in progress"
  (no branch for any of them; the only SW2-484 branch is an unrelated one from 2026-10-16). SW2-484 and SW2-1353
  unblocked, not started; SW2-484 notes the two steps done in SW2-1203. SW2-1172 second half: no open ticket.
- **Benchmark deep dive:** SW2-1350 (draft PR #1098, In Review in Jira) noted as in progress against the SW2-1222
  gap (binary collision-table format).
- **VRC planning work:** now a list with a chip per item. SW2-1287 and SW2-1288: each one commit on a local branch
  rebased on current `main`, no PR -> in progress (was "prototype stacked on #1084" / "drafts in notes"; SW2-1288's
  description follows its commit: assignment vs validation on AGVs held in bays). SW2-1338..1341 proposed (To Do).
  New paragraph: #1090, #1107, #1121, #1122 are outside the scheduler and change none of this; the scheduler's VRC
  handling is unchanged in the window.
- **Invariants:** all ten still hold on `main` (failure prefixes in `scheduler.cpp`; `ChainTrayEvent` keeps
  `first_event_by_tray` as the first move; commit `1ef0d72a7` states event/edge order unchanged; CMake comment and
  link lines keep the module off the scheduler library). Invariant 10 extended: a module returns plain data and
  failures with reasons, the entry point writes the context.
- **Decisions:** intro lists the settled API choices of SW2-1203; no table row was settled by the merge.
- **Risks:** risk 4 notes `ApplyTrayMove`'s guard; risks 7 and 8 still true (occupancy history keyed by shared
  pointers in `TrayAssignmentState`; `CommitRootMove` with no occupancy for destination-less moves); risk 9: still
  four throws in `agv_assignment.cpp`.
- **Remaining renames:** every "current" name in the four tables still exists on `main` (grepped); SW2-1203
  renamed none of them, so no row leaves. `BoolStringPair` still in `central` and `common_ros`.

## Figures

- `60_tray_tree_after` (`fig_proposal.py`): redrawn from the merged headers, badge in-progress -> as-built, title
  "PR #1099, merged 2026-11-30"; `TrayDagWriter`, `ParkingHooks`, `PlanRootMove`/`PlanRootPathClearing`,
  `GarageServices` without logger, `garage_nodes` in `scheduler_utils`.
- `34_coupling_matrix` (`fig_code4.py`): rebuilt from the refreshed snapshot (tray assignment rows shrink to what
  is left in `tray_assignment.cpp`); new column `svc` (`services_`); subtitle says the module's free functions are
  not rows; footnote `86310aafb`. `TrayDagWriter` members are not parsed as rows by the snapshot parser.
- `03_garage_xy`, `99_motion_solver_interface`: unchanged by the diff.

## Shared files

- `glossary.yaml` "tray_assignment module": def now "merged", code names updated, target
  `pr-in-progress-tray-assignment-module` (the old target `pr-the-new-pieces-and-how-they-fit-together` survives as
  an empty anchor in the tab).
- `definitions.yaml`: the two `from: content` entries (branch `GarageServices`, module types) replaced by snapshot
  entries for `TrayChoice`, the parking-plan types and `RootTrayPath`/`RootPathClearing`; `GarageServices` comes
  from the snapshot entry another agent added. `check_definitions.py`: 0 problems. `npm run verify`: OK (all tabs).

## Not verified

- That SW2-1287's and SW2-1288's local commits are the author's current intent (notes last touched 2026-11-18/20;
  branches rebased 2026-12-03).
- Not built or run: no claim that depends on running the tests beyond what the commit messages state.

## Requests for other tabs

- 05 Task planning: if it gains a section on the module, retarget the glossary term "tray_assignment module" there.
