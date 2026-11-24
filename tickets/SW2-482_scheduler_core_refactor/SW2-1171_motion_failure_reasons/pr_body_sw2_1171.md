Title: [SW2-1171] Report why motion planning failed

# What

When motion planning fails, `Scheduler::Plan` now reports the event that failed and the reason in the plan response and in each affected job's message:

`Motion planning failed: Failed to plan event <event>: No collision-free trajectory found`

Previously every failure was reported as `CHUGG failed to find a solution, event dag may be infeasible`, and the cause was only logged. Propagating the reason requires every layer of the motion planner to return errors instead of logging them, so this PR rebuilds the planner as a stack of small layers that each return `stdx::Expected`. Successful plans are unchanged: every recorded scheduler scenario reproduces its plan.

This is the last PR of the SW2-1171 stack (#1071, #1076, #1083, #1085).

### How to review

The rebuild is mostly new code, so the new files read better than the diff. We suggest reading them top-down, from the scheduler's entry point to the data types:

1. **Error reporting in the scheduler:** `Scheduler::PlanMotions` returns the motion planner's error, and `Scheduler::Plan` writes it into the plan response and the job messages (`scheduler.cpp`). The test `PreservesEventFailureReason` shows the message produced for a blocked AGV move.
2. **Event planner:** `PlanEventTrajectories` (`event_trajectory_planner.cpp`) reserves the motions already in progress, plans the events one at a time in dependency order, and finishes with a collision check over all planned motions. The first event that cannot be planned is returned as an error that names it.
3. **Per-AGV planner:** `AgvPlanner` (`safe_interval_agv_planner.cpp`) holds each AGV's goal for every event and the motions of other entities that the AGV must avoid, and converts a found path into motions.
4. **Route search:** `FindSafeIntervalPath` (`safe_interval_path_planning.cpp`) runs Safe Interval Path Planning over the free time windows kept in `SafeIntervalTable` (`safe_interval_table.hpp`). Edges are timed with the cost model tuned in #1080.
5. **Data types:** `GarageTimeline` holds every entity's trajectory and checks them for collisions, `Trajectory` holds one entity's motions in time order, and `Interval` is a time span.

The other three commits are small and read well as diffs. `0b78a774f` moves the run rule and the velocity limits into cost_functions so that the route search uses them instead of its own copy, `e61868fe7` fixes two timeline defects in the old code, and `45650ccb9` adds the fixes found while reviewing the rebuild.

### Interface changes

Components that callers constructed only to call a single method are now free functions, with their implementation classes private to the source file. The static helpers of `GarageTimeline` are now free functions as well.

| Component | Before | After |
|---|---|---|
| Event planning | `EventTrajectoryPlanner` (public class) and `SolveSequential()` | `PlanEventTrajectories(...)`, returning `stdx::Expected<GarageTimeline>` |
| Timed route search | `SippEnvironment` (public class), run through `BestFirstSearch` | `FindSafeIntervalPath(...)`; the search environment is internal |
| Free time windows | `IntervalSet` class (merge, carve, remove) | sorted `std::vector<Interval>` and `SubtractInterval(...)` |
| Collision checks | `GarageTimeline::CheckCollisions`, `CheckMotionCollision`, `BayIsReadyToRetrieve` (static members) | `FindCollisions`, `AreMotionsColliding`, `IsBayReadyToRetrieve` (free functions) |

`AgvPlanner`, `SafeIntervalTable`, `GarageTimeline`, `Motion`, `Trajectory` and `Interval` remain classes because they hold state. `GarageTimeline` no longer stores the collision table, `Motion` is created through named constructors (`Traverse`, `Wait`, `Lift`, `OperateBay`, `OperateEvCharger`), and `SippState` and `SippGoal` are renamed `State` and `Goal`.

### Behaviour changes

- **Failure reasons:** a failed plan names the event and the reason. Tests: `PreservesEventFailureReason`, `BlockedAgvNamesEvent`, `BlockedTrayNamesEvent`.
- **Unplannable events:** an unhandled event type, a VRC transition, a destination that is not in the motion graph, and a lift with a configured duration of zero now fail the plan with a reason. Previously the planner skipped the first two and reported success, planned a move to a missing destination without moving the AGV, and dropped a zero-length lift from the plan. The scheduler does not create any of these events today. Tests: `UnhandledEventFails`, `VrcTransitionFails`, `DestinationOutsideGraphNamesEvent`, `LiftWithoutDurationFails`.
- **Motions in progress:** motions that are still running when planning starts are now reserved, so other AGVs plan around them. A tray that is lifted after its initial trajectory ends rests from that end, so its rest no longer overlaps the initial one. Scheduler requests start from a snapshot with no such motions, so their plans do not change. Tests: `AvoidsOtherAgvsInitialMotions`, `LiftsTrayRestingPastStart`.
- **Timeline consistency:** adding a motion out of time order now throws instead of silently dropping the motion, and when several motions end at the same time all of their state changes are applied instead of one. Tests: `AddMotions`, `EndStateKeepsSimultaneousChanges`.
- **Serialisation:** a state change that cannot be serialised now fails the action graph build instead of being replaced by a wait. This only occurs if ROS serialisation throws, so no test covers it.

### Scope

- #1095 (merged) also changes `action_graph.cpp`. Its VRC ordering logic is kept as merged, and its test `ParallelRoutesUseCarriageInMotionOrder` is updated to build its timeline with the new API.

### Not in this PR

- [SW2-1317](https://volleyautomation.atlassian.net/browse/SW2-1317): report why the route search found no path (step limit reached or no states left).
- [SW2-1343](https://volleyautomation.atlassian.net/browse/SW2-1343), [SW2-1344](https://volleyautomation.atlassian.net/browse/SW2-1344), [SW2-1346](https://volleyautomation.atlassian.net/browse/SW2-1346): close timing gaps in the route search for wheel turns, loaded speeds and waits for free windows.
- [SW2-1347](https://volleyautomation.atlassian.net/browse/SW2-1347): return an error instead of throwing for events that fail validation before planning.
- [SW2-1318](https://volleyautomation.atlassian.net/browse/SW2-1318), [SW2-1345](https://volleyautomation.atlassian.net/browse/SW2-1345), [SW2-1348](https://volleyautomation.atlassian.net/browse/SW2-1348): prune dominated search states, require all planning inputs, and include in-progress motions in the final collision check.
- [SW2-1338](https://volleyautomation.atlassian.net/browse/SW2-1338): plan the VRC carriage so that VRC transition events can be planned.

# Why

Every motion planning failure produced the same message, so identifying the failing event required reading the planner's logs. The rebuild also removes the previous event planner and its duplicated code, reducing the code by 2003 lines.

# Testing

- [x] Builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] cost_functions, planner_core, motion_planner, scheduler, scheduler_advanced_tests and agvhito_tools pass with `SCHEDULER_CHECK_RECORDINGS=1`
- [x] Each of the four commits builds and passes the same packages
- [x] CI passes

Refs: SW2-1171
