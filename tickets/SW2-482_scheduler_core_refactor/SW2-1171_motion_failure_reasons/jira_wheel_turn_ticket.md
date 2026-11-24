# Jira draft: wheel-turn cost (2026-11-16)

Type: Task. Project: SW2. Link: Relates to SW2-1249 (PR #1071 keeps `WheelTurnDuration` for this ticket).
Assignee: left for Jon to decide (Paula offered the follow-up on #1071).

## Summary

Planner gets AGV wheel-turn times wrong: too long for strafe <-> rotate, missing from travel estimates

## Description

### Background

An AGV moves in three ways: it drives forward or backward, strafes sideways, or rotates in place. Before switching from
one to another, it stops and turns its wheels to the new angle. How far the wheels turn depends on the switch:

| Switch | Wheel turn | Time it should cost |
|---|---|---|
| drive <-> strafe | about 90° | `agv.wheel_turn_time` (1.75 s in `params.yaml`) |
| drive <-> rotate | about 95° | `agv.wheel_turn_time` |
| strafe <-> rotate | about 5° | none (about 0.08 s) |

When the planner chooses a route for an AGV, it adds up how long each move takes, including these wheel turns. It uses
those times to pick the fastest route and to schedule the AGVs around each other, so a wrong time can lead to a slower
route or an AGV waiting longer than needed.

### Problem

The planner charges 1.75 s for every switch, including strafe <-> rotate, which takes almost no time. So any route that
switches between strafing and rotating looks about 1.75 s slower per switch than it is.

The correct rule (the table above) is already written in `MotionCostModel::WheelTurnDuration`
(`src/planner/cost_functions/src/motion_cost_model.cpp`), but nothing calls it. The route search applies its own flat
1.75 s charge instead (`src/planner/motion_planner/src/safe_interval_path_planning.cpp`, `AddTraversalNeighbors`, where
`wheel_turn` is set).

A second place estimates AGV travel times and ignores wheel turns entirely: `Scheduler::ComputeTravelDuration`
(`src/planner/scheduler/src/agv_assignment.cpp`), which the scheduler uses to compare AGVs for a tray or a move and to
plan charger trips. It times the route with `MotionCostModel` (`FindPosePath`, then `ConvertPosePathToTrajectory`) and
adds no wheel-turn time for any switch, so those estimates come out short.

How it got this way: both were added together in #650, and the route search never called the function. In June,
473ba1d82 corrected the rule in `WheelTurnDuration` (making strafe <-> rotate free), but because nothing calls the
function, the correction never reached the plans.

Discussed on PR #1071 (https://github.com/VolleyAutomation/volley/pull/1071#discussion_r4589429289), which keeps the
function for this ticket.

## Acceptance criteria

- The route search takes each switch's wheel-turn time from the rule in `WheelTurnDuration`, and the rule lives in one
  place. (The search receives the cost parameters, not the cost model, so a free function over
  `MotionCostModel::Params` may fit.)
- `ComputeTravelDuration`'s estimates include wheel-turn time from the same rule.
- Strafe <-> rotate adds no wheel-turn time; drive <-> strafe and drive <-> rotate add `agv.wheel_turn_time`.
- The cost breakdown the planner logs ("AGV wheel-turn" entries) shows the same times.
- Tests cover each of the three switches. Recorded test plans that change are reviewed and re-recorded.
- Optional, if the hardware's turn times differ per switch: one parameter per switch instead of a single
  `agv.wheel_turn_time`. The simulator (`agvhito`) also uses one flat time for every switch.
