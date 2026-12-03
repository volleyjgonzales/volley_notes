Title: [SW2-1337] Order every VRC access after the previous one in motion order

# What

`InsertVrcActionsIntoDag` adds the VRC commands to a plan's action graph. It walked the actions in a topological order that interleaves AGV routes that do not depend on each other, and tracked the carriage's floor along that walk, so the floor it assumed could differ from where the carriage would be when the action ran. When it assumed the carriage was already at the requested floor, the access got no dependency on the previous access on that VRC.

With this PR the actions are walked in planned motion order: among actions whose dependencies are satisfied, the earliest planned motion comes first. Every VRC access now waits for the previous one on that VRC, also when the carriage is already at the requested floor.

### Behaviour change

An access that cannot be ordered after the previous one without a cycle now fails the plan with "Cannot order VRC ... access". Before, that ordering was left out. No known scenario reaches this path, so it has no test.

### Scope

Scheduler: `action_graph.cpp`. Recorded scenario plans are unchanged.

# Why

In `system_single_triple_pick_retrieve` (layout 550_w21st, two AGVs) the retrieve sometimes never completes: the dispatcher sends VRC r1 to floor 1 twice in a row, the second time while the carriage is already there, that action never completes, both AGVs wait for orders, and the test times out. No planning failure is logged.

`system-tests / Triple pick retrieve tests` failed this way on #1080 (three heads), #1085 (three attempts on one head), #1084 and #1089. #1089 changes only central_api, so the failure follows runner timing and not a planner change. The same job passed on main 932080264.

# Testing

- [x] scheduler and scheduler_advanced_tests build with 0 warnings; `prek` and `clang-tidy` pass
- [x] `VrcInsertionCycle.ParallelRoutesUseCarriageInMotionOrder` (new): two rides on different floors with no collision dependency between them get VRC commands in motion order (floors 2, 3, 4), and the second approach waits for the first AGV's exit. It fails without the change.
- [x] `SCHEDULER_CHECK_RECORDINGS=1 poe test-pkg scheduler`: 148 tests pass, no recorded plan changes; `poe test-pkg scheduler_advanced_tests`: 7 tests pass
- [x] `launch_test src/system_tests/tests/system_single_triple_pick_retrieve.py` and the same with `scenario:=single_triple_pick_monoagv_retrieve.yaml` pass locally with the collision table CI used (`550_w21st_collision_table_23e5ffa1...`); no VRC floor is commanded twice in a row (one run each)
- [x] CI passes

Refs: SW2-1337

