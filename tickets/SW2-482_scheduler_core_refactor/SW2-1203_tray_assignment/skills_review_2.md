# SW2-1203 review 2 (2026-11-24, PR #1099 at `1ebf4e93f`)

Jon's three comments (parameter counts, where the node predicates live, dense expressions), checked against the
same four skills: Core Guidelines I.23 (few arguments), F.2/F.3 (one operation, short functions), ES.5 and
Con.4, the architecture skill's "no utils/helpers" naming and its parameter-object guidance balanced against
separation of concerns, and the house `is_` boolean rule. Not implemented.

## 1. Parameters (more than four)

Rule used: bundle only inputs that always travel together and mean one thing; never bundle the per-trial
`DiscreteGarageState` with the constant `GarageServices` (one changes on every trial, the other never).

| Function | Now | Proposal | After |
|---|---|---|---|
| `ChooseTrayParkingPlan` (public) | 6 | `struct ParkingHooks { FindChargersCallback find_chargers; IsEvictionOrderableCallback is_eviction_orderable; rclcpp::Logger logger; }`: what the scheduler lends the module | 4 |
| `FindParkingPlanByEvictingAgvs` (public) | 4 | takes `const ParkingHooks&` for symmetry (uses `find_chargers`) | 4 |
| `PlanAgvEvictionsToChargers` (file-local, recursive) | 6 | `struct EvictionSearch { services, request, excluded_charger_node_ids, find_chargers }` built once; recursion takes `(search, state, blocking_agv_ids)`; like `tray_path_search::Inputs` | 3 |
| `FindRootTrayPath` (public) | 5 | fold `ResolveDestinationHeading` and the mask in: `PlanRootMove(services, state, tray_id, requested_destination) -> Expected<RootTrayPath>`, with `RootTrayPath::destination` (the resolved heading) and the held-bay suffix in its error. Moves two more decisions out of `AssignTrays` | 4 |
| `TraysBlockingPath` (public) | 5 | `RootTrayPath` gains `tray_id`; `TraysBlockingPath(services, state, const RootTrayPath&, span)`; `PlanRootPathClearing(services, state, root_path)` drops to 3 | 4 |
| `FindBlockingTrayResolution` (file-local) | 5 | caller builds the blocker's `ParkingRequest` (illegal poses, immobile, heading); pass `(services, state, blocker_request, root_tray_id)` | 4 |
| `EmitMoveChain`, `CommitRootMove`, `OrderAfterPriorOccupants` (scheduler, file-local) | 8, 8, 6 | `class TrayDagWriter` holding `services`, `logger`, `ctx`, `state` (borrowed, assignment deleted) with the three as members | 4, 4, 3 |

Trade-off kept: `ParkingRequest` stays the request (what to plan) and `ParkingHooks` the caller's ports (how to
reach scheduler-side data and logging); mixing them would put callbacks into a value the tests build with
designated initialisers. `GarageServices` stays read-only data with no callbacks or logger.

## 2. `IsWaypointNode` / `IsParkingNode`

They read only the `Layout`, so they are not tray assignment. Recommended: `Layout::IsWaypointNode(id)` and
`Layout::IsParkingNode(id)` in `common_ros`, next to the existing `Layout::IsVrcNode`; `job_expansion.cpp:642`
does the same waypoint check inline and would use it. Touches a second package (common_ros), so its dependents
rebuild. Alternative inside the package: a scheduler-level header in `scheduler_utils` (not `headings`, not a file
called utils), e.g. `scheduler/garage_nodes.hpp`. `headings` then holds headings only.

## 3. Dense expressions

| Where | Proposal |
|---|---|
| `agv_eviction.cpp` `IsTrayDestinationReachable` return | `const bool is_destination_free = mask.IsEnabled(...)`; `const bool is_destination_reachable = !FindPosePath(...).empty()`; return both; the path search only when free |
| `agv_eviction.cpp` `AreTrayMovesReachable` | the condition applies a move inside an `||`: check reachability, then apply, as two statements |
| `agv_eviction.cpp` blocking-AGV filter (five conjuncts) | `is_parked`, `is_movable`, `is_blocking` locals, or an `IsEvictable(agv)` lambda |
| `agv_eviction.cpp` `ChooseTrayParkingPlan` | `eviction_or` is overwritten with a made-up error, then tested again: `const bool is_eviction_usable = eviction_or.has_value() && hooks.is_eviction_orderable();` and one if/else |
| `root_path.cpp` `is_blocking` (three-line `!...empty()`) | `const auto next_step_blockers = TraysBlockingPath(...); const bool is_next_step_clear = next_step_blockers.empty();` |
| `empty_tray.cpp` heading condition | `is_heading_equivalent`, `is_destination_a_node` (`GetNodeById(...).has_value()`, not a bare optional in `&&`) |

## 4. Also from the skills

- `PlanRootPathClearing` is about 95 lines (F.3): the advance branch becomes `TryAdvanceRootTray(...)` returning
  the advance move or nothing.
- Test helper `CheckTrayReaches` re-implements `IsTrayDestinationReachable` (writing-good-tests: mirror
  assertion). Expose one `IsTrayDestinationReachable` from the module and use it in the helper, or keep the copy
  deliberately as an independent oracle; say which.
- `AssignTrays` is 124 lines; item 1's `PlanRootMove` and `TrayDagWriter` shorten it further.

## Placement (six commits)

Commit 1: `Layout` predicates (or the package header) and `IsParkingNode`'s move. Commit 3:
`FindBlockingTrayResolution`. Commit 4: `IsWaypointNode`'s move, `EvictionSearch`, `ParkingHooks` for the search,
dense expressions in `agv_eviction.cpp`. Commit 5: `ParkingHooks` on `ChooseTrayParkingPlan`, `PlanRootMove`,
`RootTrayPath::tray_id`, `TrayDagWriter`, `TryAdvanceRootTray`, the root-path and empty-tray expressions. All
behaviour-neutral; recording check per commit.

## Revision 2 (same day): Jon's constraint and Codex's check

Jon: every change stays under `src/planner` (no common_ros). Codex reran the 27 scheduler CTest targets with the
recording check at `1ebf4e93f`: green, and CI's scheduler and tray-move system checks passed. Both new Codex
findings were verified in the source.

### Plan (supersedes sections 1-4 where they differ)

| # | Change | Commit |
|---|---|---|
| A | `PlanRootPathClearing` returns an empty clearing before copying the state when `blocking_trays` is empty (Codex) | 5 |
| B | Eviction keeps the cause: `FindParkingPlanByEvictingAgvs` passes through a missing-tray error instead of "no stall", and the "no stall" / "no destination found after relocating" texts end with `: <reason>` (Codex; eviction texts are in no recording) | 4 |
| C | `IsWaypointNode`, `IsParkingNode` move to `scheduler/garage_nodes.hpp` in `scheduler_utils`; unknown node stays `false`; `job_expansion.cpp:642` uses `IsWaypointNode`. `headings` keeps headings only | 1 (parking), 4 (waypoint) |
| D | `EvictionSearch` for the fixed inputs of `PlanAgvEvictionsToChargers` (6 → 3) | 4 |
| E | `ParkingHooks { find_chargers, is_eviction_orderable, logger }` on `ChooseTrayParkingPlan` only (6 → 4); `FindParkingPlanByEvictingAgvs` keeps its four arguments | 5 |
| F | `PlanRootMove(services, state, tray_id, requested_destination)`: held-bay mask, heading resolution and path search in one call; `RootTrayPath::destination`; the held-bay suffix still added only after a path-search failure, heading errors unchanged | 5 |
| G | File-local `TrayDagWriter` (services, logger, ctx, state) owning `EmitMoveChain`, `CommitRootMove`, `OrderAfterPriorOccupants` (8/8/6 → 4/4/3) | 5 |
| H | Named booleans, short circuits kept: destination-free guard before `FindPosePath`; reachability split from applying the move; AGV overlap query last in the eviction filter; `is_eviction_usable` keeping both fallback messages and calling `is_eviction_orderable` only after a successful search; `is_next_step_clear`; empty-tray `is_heading_equivalent` | 4, 5, 2 |
| I | `TraysBlockingPath` keeps a standalone span; its tray id and footprint grouped as `MovingTray { tray_id, footprint }` (5 → 4); `RootTrayPath` carries it | 5, 6 |
| J | `CheckPlanExecutes` stays test-local; its one-line doc states the scope: tray reachability after replaying AGV relocations as state changes, not the AGVs' routes | 3 (4 for AGVs) |

Dropped on Codex's reasoning: the blocker-request rewrite of `FindBlockingTrayResolution` (the root is immobile
only when it recurses), and `TryAdvanceRootTray` (the advance branch coordinates trial state, path cursor and
reserved poses; the boundary matters more than the line count). Every item behaviour-neutral except B's text on a
failure path; recording check per commit.

## Implemented at the tip (2026-11-24, working tree on `1ebf4e93f`, not built; awaiting Jon's review)

A-J as planned. `FindRootTrayPath` is now file-local in `root_path.cpp` (taking the tray state); `PlanRootMove`
also does the missing-tray check that `AssignTrays` had (same text). New: `garage_nodes_tests` (unknown node
false), `TrayAgvEviction.MissingTrayFails`. Snapshot: scratchpad `W3/`. Next: Jon's review, build and test,
then fold into the six commits (C1 garage_nodes + IsParkingNode, C2 empty-tray booleans, C4 eviction items +
IsWaypointNode, C5 hooks/PlanRootMove/MovingTray/early return/TrayDagWriter/next-step boolean, C6 sweep fix on
the MovingTray signature).
- 2026-11-24, Jon's naming round: `footprint` / `collision_entity` → `collision_id` (src/planner convention, 146
  uses); `FindChargersCallback` → `FreeChargersCallback`, `IsEvictionOrderableCallback` →
  `EvictionOrderCheckCallback`; fields and parameters `free_chargers_fn`, `eviction_order_check_fn` (scheduler's
  `_fn` precedent); test helper `MakeFreeChargersFn`, `no_chargers_fn`; `is_retrieval_heading_met` →
  `meets_retrieval_heading`; `applied_moves` → `applied_move_count`; `advanced_steps` → `advanced_step_count`;
  `advance` → `advance_move`. The first build also exposed a broken TrayDagWriter edit (missing braces), rebuilt
  from the committed functions. Before the callback renames: scheduler 203 plain and with the recording check,
  advanced 7, planner_core 24, no recording change.
- Folded 2026-11-24 into six commits on local `jmg/SW2-1203/six-commits`: `0f3ab6970`, `64aafcfe6`, `f83df0665`,
  `aa95f8e44`, `6d7ff1359`, `55dc2deb0` on `0c91dfda0`. Each built with 0 warnings and passed scheduler (170, 175,
  184, 189, 201, 203) and advanced (7) with the recording check, no recording change; planner_core 24 and tidy 0
  at the tip; tip tree equals the tested `W4`. Trees from `fold2/build.py` (garage_nodes and the collision_id
  rename in commit 1, CMake edited per commit). Messages of commits 1, 4 and 5 updated. Pushed by Jon 2026-11-24: origin at `55dc2deb0` (was
  `1ebf4e93f`). PR body updated and posted for this round 2026-11-24 (garage_nodes, PlanRootMove, ParkingHooks, TrayDagWriter,
  eviction causes, 45 module tests plus 3 garage_nodes tests).
- Jon rebased onto main `099a9a67b` and force-pushed (head `e9b580dcb`, scheduler tree identical to `55dc2deb0`), marked ready for review 2026-11-24 22:19 UTC; Greptile and Claude check suites queued on the new head.
