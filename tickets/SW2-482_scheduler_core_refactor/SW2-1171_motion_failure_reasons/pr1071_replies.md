# Draft replies on PR #1071 (2026-11-16, for Jon to post)

Facts checked against `a1da58083` and `origin/main`. Reply 3 assumes the branch is pushed at `f0021c833` (rebased on
main `c34d2778b`, rclcppx removed in the chore commit) before posting.

## Reply 1: thread on motion_cost_model.cpp:54

It was never called. On main, `WheelTurnDuration` is declared and defined but nothing calls it, tests included, so removing it changes no plan.

The planner does account for wheel turns, in the search that plans each AGV's moves and their timing around the other AGVs (safe interval path planning, `safe_interval_path_planning.cpp`). Each time that search adds a move, it compares the move's type with the previous one. When the AGV switches between driving, strafing and rotating, the move starts later by the wheel-turn time (`agv.wheel_turn_time`, 1.75 s in `params.yaml`), and that time is added to the path's cost. The cost audit lists it as "AGV wheel-turn". The removed function read the same parameter.

The two differ in one case. The removed function made a switch between strafing and rotating free, because the wheels turn only about 5° for it. The search charges the full wheel-turn time for that switch too. This PR keeps what the search does today; making the 5° switch free would be its own change.

## Reply 2: thread on chugg.hpp:79

Yes, it repeated the one above. Removed.

## Reply 3: general comment

Checked motion_planner's package.xml and CMakeLists after the removals. Two dependencies were unused, and both are removed: `site_config` from the test dependencies, and `rclcppx`. A later PR in this series adds `rclcppx` back when the motion planner starts using its logging macros. Everything else listed is still used.

## Reply 4 (posted 2026-11-16, discussion_r4592921460): thread on motion_cost_model.cpp:54, after Justin and Paula

I agree that the planner should account for the duration of every action. To clarify, my intent for this PR was a cleanup that removes unused code, but I've restored `WheelTurnDuration`, with a TODO for Paula.

One thing for the follow-up: [PR#782: [SW2-417] Updated cost functions](https://github.com/VolleyAutomation/volley/pull/782) set the wheel-turn time for a switch between strafing and rotating to zero, since the wheels turn only about 5°. Nothing calls `WheelTurnDuration` today, so that change has not yet reached the durations the planner uses to pick an AGV's path and to pick which AGV does a job. Two places compute how long an AGV's moves take, and neither calls it:

- The AGV path search (`safe_interval_path_planning.cpp`, `AddTraversalNeighbors`) adds the full `agv.wheel_turn_time` for every switch between driving, strafing and rotating, strafing <-> rotating included.
- `Scheduler::ComputeTravelDuration` (`agv_assignment.cpp`) estimates travel times when the scheduler compares AGVs for a tray or a move, and for charger trips. It times the route with `MotionCostModel` and adds no wheel-turn time at all.

Planned TODO (on the declaration in motion_cost_model.hpp):
`// TODO(paula): use this in the AGV path search and ComputeTravelDuration.`
