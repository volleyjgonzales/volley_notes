# Jira text for SW2-1205 (draft for Jon to paste; replaces Objective, Scope, Definition of Done, Out of scope)

Summary: Move AGV assignment into an agv_assignment module that returns its plan

## Objective

AGV assignment is about twenty `Scheduler` member functions in `agv_assignment.cpp`. It edits the plan context in place, and it throws on some failures instead of returning them. Give it the module layout of tray assignment and job expansion: free functions over `GarageServices`, its own library and tests. Make it a function from a const input to a returned plan. No change to the plans, apart from the fixes listed.

## Scope

* `agv_assignment` folder, library and test target under `task_planning/`, in the layout of `tray_assignment`.
* An entry point that returns the assigned plan and leaves its input unchanged: `AssignAgvs(services, input, logger)` copies the event DAG, replaces the tray moves and AGV evictions it assigns with copies, and returns the DAG with `first_event_by_tray` and `agv_evictions`. `Plan()` stores the result.
* `stdx::Result` / `stdx::Expected` in place of the four `throw std::runtime_error`, and for a tray move without a destination. `Plan()` reports them as job failures.
* The cost functions as free functions: `ComputeAgvAssignmentCost`, `ComputeAgvLiftDuration`, `ComputeAgvMoveDuration`, `ComputeTrayCarryDuration`.
* The cost tests move to the module and link it without the scheduler library. New direct tests for path repair and for ordering AGV moves after blocking AGVs.
* Fix: node ids keep 32 bits when a pickup is ordered after the trays on its route.
* Fix: an AGV's pickup is timed and routed to the pose its move ends at.
* Fix: an AGV's loaded leg is timed to the heading it arrives with.
* Fix: the bay at an AGV's node is looked up without truncating the 32-bit node id (AGV assignment and `IsAgvFreeForTrayMoves`).
* Fix: ordering a lift around a bay transition fails where it would create a cycle.
* planner_core: a `Dag` moves without copying its graph, so the stage's steps can hand their state over by value.

## Definition of Done

* The recorded scenarios are identical (`SCHEDULER_CHECK_RECORDINGS=1`).
* No `throw` left in AGV assignment.
* A test shows the input event DAG and its events unchanged after the stage, on success and on failure.
* The module's tests link without the scheduler library.
* Peak memory and planning time on the scheduler's plan tests are within run-to-run noise of the in-place version.
* `scheduler`, `scheduler_advanced_tests` and `planner_core` tests pass. Tidy is clean.

## Out of scope

* A solver interface for AGV assignment.
* Tray assignment returning its plan (SW2-484).
* Moving the scenario recorder off the scheduler library, so the recorded stage tests can link the module alone (SW2-1204).
* The same 16-bit bay lookup in job expansion and tray assignment.
* Starting each AGV from the time its committed work ends, in place of zero (new ticket).
