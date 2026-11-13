# PR text (paste into GitHub)

Same form as PR #1007 (`# What`, `# Why`, `# Testing`, a `Refs:` line; one line per paragraph and per bullet).
Updated on 2026-11-12 for the thirty-two commits at `2713eb6f` (after the review round and the naming pass); the
details live in the commit messages. The testing lines carry the counts of that tip.

Title: `[SW2-1171] Report why motion planning failed, and clean up the motion planner`

---

# What

Thirty-two commits. Four make motion planning report why it failed, two fix the static obstacle filter and the trajectory bookkeeping, twenty-five clean up and rename, and one turns test printouts into assertions the motion planner (CHUGG) with no behaviour change. Every recorded scenario is unchanged. Each commit message has the details.

**Failure reasons**

1. `SolveSequential` (now `Plan`) returns `stdx::Expected<ContinuousState>`, per-event planning returns `stdx::Result`, and a per-event failure names the event. `Scheduler::PlanMotions` returns the reason; `Plan()` reports `Motion planning failed: <reason>` instead of `CHUGG failed to find a solution, event dag may be infeasible`. `ScheduleEvent::ApplyTo` is `[[nodiscard]]`.
2. An event type the planner does not handle fails instead of planning as a success.
3. (review) A blocked AGV or tray move reports `Failed to plan event <event>: No collision-free trajectory found` instead of repeating the event; tests cover both and the reason reaching `PlanMotions`. Restoring an AGV planner's safe intervals moves the table instead of copying it.
4. (review) VRC transitions fail with `VRC transitions are not supported by the motion planner`. Commit 2 had dispatched them to a handler that recorded one IDLE-to-IDLE floor change, which the end-state replay rejects, and left the carried AGV and tray on the old floor; the handler is removed. The scheduler creates no VRC transitions.

**Static obstacle filter**

5. The filter builder collects blocked locations in named steps; the three ignore sets become an `IgnoredObstacles` struct, so callers write `{.agvs = {agv_id}}` instead of three positional sets.
6. A bare AGV is checked against a parked AGV as an AGV, not as a TRAY (below).

**Clean-up and names**

7. Conflict-based search and dead code removed: `SolveCbs`, `chugg_cbs.cpp`, the CBS-only node bookkeeping, unused helpers, commented-out code and banners.
8. `Chugg` → `EventTrajectoryPlanner`, with files and methods named for what they do.
9. The helpers that only read their inputs become free functions in `event_planning.hpp`; the class is implemented in one file. motion_planner gets the scheduler's `.clang-tidy` (`value()` throwing is the intended failure, as in the scheduler).
10. `stdx::ScopeExit` restores the audit sink and the AGV planner's safe intervals.
11. The Safe Interval Path Planning layer moves into `volley::motion_planner::safe_interval_path_planning` with plain names: `Search`, `State`, `Goal`, `Solution`, `AgvPlanner` (was `SippAgv`), `SafeIntervalTable`. `AgvPlanner` has one planning call, `PlanTrajectory(event_ids, start_state, start_time, filters)`, and is built from the AGV id. Its inputs read `motion_graph`, `collision_table`, `edge_durations`, `shortest_durations`, `wheel_turn_duration`, `motion_cost_params`; the per-footprint filter map is `StaticObstacleFilters`. Unused methods are removed.
12. The planner's internals: `PlanState` (was `Node`), `InitializePlanning`, `ReserveRestingEntities`, `moving_entities_`, `initial_trajectories` (the scheduler's name for them), `state_before_event`. Comments are cut to one line of reason each.
13. Shared with the scheduler: `Motion::GetEventId` (was `GetActionId`), `Motion::GetStateChange` (was `GetDelta`), `TraversabilityMask` (was `GraphFilterProperties`).
14. The safe interval search loses what only conflict-based search used: a `Goal` is a target vertex or a wait, so landmark intervals, edge targets and `GoalIsCompletable` go. A wait cost that was always overwritten before use is removed, the magic `99` for "waiting" becomes a `std::optional`, and comments are cut to the reasons (net 370 lines fewer).
15. The A* search (`path_search.hpp`) loses the `OnDiscovery`, `OnUpdate` and `OnTermination` callbacks nothing used; `SearchMetaData` becomes `SearchStats` with a `std::formatter`, the predecessor tuple a struct, and the solution moves the map it receives instead of copying it.
16. Every message in motion_planner's sources (logs, exceptions, audit labels, string helpers) is built by one `std::format` or `LOG_INFO` call; unused interval string helpers are removed.
17. `Motion`'s constructors delegate to one, and `Trajectory` loses its reverse iterators and unused removal helpers for `GetLastMotion()`; `MotionHasher`'s values are unchanged.
18. The motion planner tests stop printing: where a TODO said a result was only checked by eye, the test now asserts it.
19. `Trajectory::AddMotion` reports a motion the set did not insert, and `ContinuousState::GetEndState` keeps changes that end at the same instant (both tested; neither changes current plans).
20. `CoalesceTrajectory` and `MotionCostModel::WheelTurnDuration` are removed: no production callers.
21. `Interval` and `IntervalSet` lose their undefined, unused and test-only members.
22. `motion_planner_msgs.hpp` goes: motion_planner writes `interfaces::msg::X` instead of `*Msg` aliases.
23. motion_planner has no unused includes left (`misc-include-cleaner`); four scheduler sources include `discrete_garage_state_utils.hpp` directly.
24. `ContinuousState`: one helper rests every entity, `kNoEventId` names the no-event id, `GetEndState` returns `stdx::Expected`, and `CheckMotionCollision` loses its duplicated branches.
25. The blocking tray searches: clearer names, a named cost per blocking tray, unused members removed.
26. `Interval` and `Motion` are formatted by `std::formatter` instead of `std::to_string`; three message texts an earlier rename had damaged are restored.
27–29. Style: `&&`/`||` throughout, a structured binding, and switches where one event is compared against several types.
30. `SearchEnvironment::GetHeuristic` defaults to zero; unused pathing code (`ComputeEdgeMarginalDurations`, the always-null `audit` argument) is removed.
31. `static_graph_filtering` becomes `traversability_mask`, with builders named for the masks they return.
32. motion_planner moves into `volley::motion_planner`; the scheduler names what it uses as `motion_planner::X`.

### Behaviour changes

- A failed plan's response and job messages give the motion planner's reason (commits 1, 3).
- An event type the planner does not handle, and a VRC transition, fail the plan with a reason (commits 2, 4). Before, both planned as a success; the scheduler produces neither.
- The static obstacle filter checked every footprint from AGV up against a parked AGV as a TRAY; the reason given (an AGV meets the tray's legs before the payload) holds for payloads only. A bare AGV is now checked as an AGV, as the AGV planner already does for moving AGVs. In every production layout's collision table the two queries block the same poses, so plans there are unchanged; in the common_ros test layout an AGV parked at 7@0 no longer blocks 6@0 and 6@180 (commit 6, with a test).

### Not in this PR

- Planning VRC transitions (the carriage's two state steps, the carried AGV and tray changing floors, collisions at both VRC nodes).
- `CollisionEntityId_t` → a footprint name: it spans common_ros and most planner packages.
- Moving the rest of motion_planner into `volley::motion_planner`: it touches every scheduler file.

# Why

SW2-482 replaces the scheduler's stages one at a time. Operators and tests need to see why motion planning failed, and the later stages should start from a motion planner whose names and structure say what it does on first reading. The clean-up was deferred from the reviews of PR #1018 so motion_planner is reviewed once.

# Testing

- [x] `motion_planner`, `planner_core`, `scheduler`, `scheduler_advanced_tests` build with 0 warnings in the devcontainer; `prek` and the `clang-tidy` hook pass on the branch
- [x] `motion_planner` 87 tests (82 on main, five new), `planner_core` 24, `scheduler` 208 (one new test in a new `stages/motion_planning_tests` binary), `scheduler_advanced_tests` 15
- [x] `SCHEDULER_CHECK_RECORDINGS=1 poe test-pkg scheduler` and the same for `scheduler_advanced_tests`: every recording identical
- [x] `UnhandledEventFails` and `AgvChecksParkedAgvAsAgv` fail with their fix reverted; `VrcTransitionFails`, `BlockedAgvNamesEvent` and `BlockedTrayNamesEvent` assert outcomes and texts the previous code did not produce

Refs: SW2-1171
