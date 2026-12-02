# SW2-1203 naming proposal: functions start with a verb (2026-11-30, PR #1099 at `c1b08e2cc`)

Jon's rule: a function name starts with a verb. Scope: every function this PR adds or renames (production code,
test helpers). Not applied to types (`Garage`, `RootTrayPath`), gtest macros, or names already on `main`.

## Production code

| Now | Proposed | Why that verb | Where | Commit |
|---|---|---|---|---|
| `TrayCollisionId(services, state, tray_id)` | `GetTrayCollisionId` | a lookup; matches `Motion::GetCollisionId` (motion_planner) and the Get* accessors | `masks.{hpp,cpp}`, 4 module callers, `tray_assignment.cpp`, tests | 1 |
| `TraysBlockingPath(services, state, tray, path)` | `CollectTraysBlockingPath` | gathers a list; matches `CollectTraysHeldInBays`, `CollectIllegalPosesOfParkedAgvs` (Find* in this module means a search that can fail) | `root_path.{hpp,cpp}` (3 internal calls), tests | 5 |
| `PreferredRetrievalHeading(services, node_id, payload_opt)` | `GetPreferredRetrievalHeading` | an optional lookup, like `GarageGraph::GetRetrievalHeading` it wraps | `headings.{hpp,cpp}`, `job_expansion.cpp`, tests | 1 |
| `Scheduler::Services()` | `Scheduler::GetServices()` | its neighbours are `GetLayout()`, `GetMotionGraph()`, `GetCollisionTable()` | `scheduler.hpp`, `job_expansion.cpp` (retrieved-tray check) | 1 |

## Test helpers

| Now | Proposed | Where | Commit |
|---|---|---|---|
| `Garage::Services()`, `Garage::MotionGraph()` | `GetServices()`, `GetMotionGraph()` (same as `Scheduler`) | `test/.../garage.hpp`, every module test | 1 |
| `MobileTrayMask(services, state)` | `BuildMobileTrayMask` (like `BuildImmobileTrayMask`) | `tray_root_path_tests.cpp` | 5 |
| `SunriseLayout()` | `GetSunriseLayout()` | `garage_nodes_tests.cpp` | 1 |
| `BliftReadyToInsert()` | `GetBliftReadyToInsert()` | `tray_masks_tests.cpp` | 1 |
| `Shared()` (per-file static fixture, 6 files) | `GetShared()` | every module test file | 1-5 (per file) |

Judgement calls (verbs already, but not the repo's predicate form `Is`/`Has`/`Are`, e.g. `IsCarryingTray`,
`HasPayload`, `AreTrayMovesReachable`); recommended for consistency:

| Now | Proposed | Where | Commit |
|---|---|---|---|
| `MovesTray(plan, tray_id)` | `IsTrayMoved(plan, tray_id)` | `tray_blocking_trays_tests.cpp` | 3 |
| `ParksOnRemainingPath(services, root_path, clearing)` | `IsParkedOnRemainingPath` | `tray_root_path_tests.cpp` | 5 |

## Checked and left

- Verb-first already: `ApplyTrayMove`, `ApplyAgvMove`, `ChooseEmptyTray`, `ChooseTrayParkingPlan`,
  `FindTrayParkingPlan`, `FindParkingPlanByEvictingAgvs`, `FindRootTrayPath`, `FindDestinationForRootTray`,
  `FindBlockingTrayResolution`, `SearchOpenSpace`, `PlanRootMove`, `PlanRootPathClearing`,
  `PlanAgvEvictionsToChargers`, `ResolveDestinationHeading`, `ResolveTrayParkingPose`, `StoreRetrievalHeadings`,
  `BuildImmobileTrayMask`, `CollectTraysHeldInBays(Except)`, `ListTraysHeldInBays`, `GetTrayArrangement`,
  `IsParkingNode`, `IsWaypointNode`, `IsNodeOfType`, `IsTrayDestinationReachable`, `AreTrayMovesReachable`,
  `EmitMoveChain`, `CommitRootMove`, `OrderAfterPriorOccupants`, `ChainTrayEvent`, `CheckPlanExecutes`,
  `CheckTrayReaches`, `FindPathToTinyLotBay`, `MakeFreeChargersFn`, `MakePayload`.
- On `main`, not this PR: `SharedScheduler` (test support), `CollisionEntityIdFromTrayState` (common_ros).
- Behaviour-neutral renames only; recording check per commit as before.
- 2026-11-30: renames applied at the tip (19 files, +149/-149, not formatted or built): the devcontainer volley-user-develop was not running; waiting for Jon to start it. Script: scratchpad fold5/rename.py (MovesTray renamed in module tests only; main's stage-test MovesTray untouched).
- Done 2026-11-30 on Jon's word ("Yes, all of them"; "force push and delete the temp branch"): renames folded on
  `238804cc2`: `b1dd43d70`, `7908c5eb9` (full per-commit checks, 172 / 177 with the recording check), `f99c45ed6`,
  `abb6f9126`, `4b6ae3e7b`, `29b0dd300` (light checks: build with 0 warnings plus module tests, Jon's tiering).
  Tip: scheduler 205 plain and with the recording check, advanced 7 (rebuilt), planner_core 24, no recording change,
  tidy 0; tip tree equals the tested `W7`. Messages 1, 3, 5, 6 use the new names. Force-pushed with lease
  (`c1b08e2cc` → `29b0dd300`); local branch switched; temp branch deleted.
