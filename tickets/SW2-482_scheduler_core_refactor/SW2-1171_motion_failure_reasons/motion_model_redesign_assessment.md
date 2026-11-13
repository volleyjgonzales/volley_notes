# motion_model_redesign.md against the SW2-1171 branch

Assessed 2026-11-12 on `jmg/SW2-1171/motion-failure-reasons` (16 commits plus the uncommitted test and
trajectory sweeps). Source: `volley_notes/subsystems/motion_planning/motion_model_redesign.md`, revision 5
(2026-10-28). Each finding was checked against the branch's code with `rg`.

## Already done on the branch

| Doc item | Where |
|---|---|
| 3.1.6 `action_id_` → `event_id_` (migration step 6, in part) | `Motion::GetEventId` (c6fd1ee6) |
| 3.1.1 "`delta` is a vague name" | `Motion::GetStateChange` (c6fd1ee6); still serialized |
| 3.4 `Trajectory::rbegin`/`rend` | replaced by `GetLastMotion()` (trajectory sweep) |
| 3.4 `FindInInterval` | folded into `RemoveInInterval` (trajectory sweep) |
| CBS (`chugg_cbs.cpp`) | removed (c95c4ec7) |
| `OnEvent` | is `ApplyEvent` since SW2-1170 |

## Still true, and small enough for this PR

1. **`AddMotion` can report success for a motion it did not add** (3.2.1). A zero-length motion starting at
   the same instant as an existing one is equivalent in the set's ordering, so `insert` keeps the old one
   and `AddMotion` returns `true`. Fix: return whether the insert happened. No caller checks the result
   today, so plans do not change.
2. **`GetEndState` drops one of two motions that end at the same instant** (3.2, latent bug). It collects
   every entity's motions into a `std::set` ordered by end time only. Fix: a vector stably sorted by end
   time. Today it is only called on the initial trajectories, whose motions change nothing, so plans do not
   change; it would matter once a solved plan is replayed.
3. **Dead code** (3.4): `CoalesceTrajectory` (with its tests and `Motion::WithInterval`) and
   `MotionCostModel::WheelTurnDuration` have no production callers. Removing them also removes one of the
   three run-coalescing implementations (3.3.1) and the wheel-turn rule that disagrees with the search's
   (3.3.2). `WheelTurnDuration` is in `cost_functions`, outside motion_planner.

## Fits the ticket's theme, but changes behaviour

4. **Make `AddMotion` `[[nodiscard]]` and fail the plan on an overlap** (3.2.2, migration step 3). Today a
   motion rejected for overlapping is dropped from the plan silently. Failing with a reason fits "report
   why motion planning failed", but any recorded plan that drops a motion today would change. The recording
   comparison would tell; worth trying as its own commit.

## Its own ticket (migration steps 4–10)

5. **A typed `Motion`** (3.1.2–3.1.5, steps 4–6): store the state change as a
   `std::variant<AgvPoseChangedMsg, ...>` instead of a serialized envelope, derive `location` and `is_idle`
   from it, named constructors. Removes the "failed serialization turns an action into a wait" hazard and
   the string dispatch in five readers, two of them in the scheduler.
6. **`Trajectory` as a sorted vector** with `Append` and `TruncateBack` (3.2, step 8). Every production
   insert is an append; the tray "edit" is the only exception.
7. **One wheel-turn rule and wheel alignment as its own step** (3.3.2–3.3.3, step 9).
8. **The target model** (`AgvState`, `AgvAction`, `AgvStep`, `AgvTimeline`; step 10). A project; Part 4 item 1
   (the search planning in runs) decides how hard.
9. `cost_audit` (3.5, step 1): Paul's tuning tool; ask him first.

## Doc corrections the branch makes necessary

The doc's file and symbol references predate the branch: `chugg_*.cpp` → `event_trajectory_planner.cpp` /
`event_planning.cpp`, `sipp_agv.cpp` → `safe_interval_agv_planner.cpp`, `SippEnvironment` → `Search`,
`action_id_` → `event_id_`, `delta` → `state_change`, `OnEvent` → `ApplyEvent`, CBS gone,
`GraphFilterProperties` → `TraversabilityMask`. Revision 6 should update section 2 and Part 3's line
references, and mark 3.1.6 and the `rbegin`/`FindInInterval` items done.
