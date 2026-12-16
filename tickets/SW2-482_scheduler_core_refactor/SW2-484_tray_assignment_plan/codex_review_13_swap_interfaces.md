I’d make two decisions swappable: **residual AGV matching for one ready round** and **parking one tray whose destination is unset**. Both already return data the stage can consume through its existing validation and event-writing paths.

## AGV assignment

Add these declarations in the existing `agv_assignment` namespace. The alias lives beside `BottleneckAssignmentInput`.

```cpp
// agv_assignment/bottleneck_assignment.hpp
using SolveResidualMatchingFn = stdx::Expected<std::optional<TrayMoveIndexByAgv>>(
    const BottleneckAssignmentInput&);

// agv_assignment/agv_tray_move_matching.hpp
[[nodiscard]] stdx::Expected<AgvTrayMoveMatching> SolveAgvTrayMoveMatching(
    const AgvTrayMoveMatchingProblem& problem,
    SolveResidualMatchingFn& solve_residual_matching_fn = SolveBottleneckAssignment);

// agv_assignment/agv_assignment.hpp
[[nodiscard]] stdx::Expected<AssignedPlan> AssignAgvs(
    const GarageServices& services, const Input& input, const rclcpp::Logger& logger,
    SolveResidualMatchingFn& solve_residual_matching_fn = SolveBottleneckAssignment);
```

Pass the function reference through `AssignReadyTrayMoves` and `MatchReadyTrayMoves`. Invoke it at the current `SolveBottleneckAssignment` call inside `SolveAgvTrayMoveMatching`, with `AcceptBottleneckAssignment` still checking the result before binding indices. The default keeps the existing bottleneck objective, edge insertion, and pair order. The round adapter still handles the empty residual and pins-only outcomes. [agv_tray_move_matching.cpp](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_refactor/src/planner/scheduler/src/task_planning/agv_assignment/agv_tray_move_matching.cpp:44)

The function receives residual AGV IDs, ready-move indices, and eligible edges weighted by estimated wait, approach, and lift. It returns a one-to-one map matching the smaller of the edge-bearing AGV set and the remaining move set, with explicit unmatched entries for edge-bearing AGVs left idle. An empty outer optional means that cardinality is infeasible. `Unexpected` means the solve failed.

**Fits:** minimum-cost flow with unit capacities and the required flow fixed to that cardinality. **Outside its scope:** whole-horizon job-shop scheduling, which needs future moves, precedence, carry durations, and post-move AGV poses. The stage still commits one ready round before forming the next.

A free-function reference is non-null and fits the stateless solve. A named test function can select the other eligible AGV in a two-AGV fixture. Assert that `AssignAgvs` emits that AGV’s approach and lift, and that a fake returning an out-of-range index fails before binding. Keep ready-set extraction, cost construction, forced pairs, pickup ordering, and event emission fixed.

## Tray assignment

Add these declarations in the existing `tray_assignment` namespace. The checkout declares `ChooseTrayParkingPlan` in `agv_eviction.hpp`.

```cpp
// tray_assignment/agv_eviction.hpp
using ChooseTrayParkingPlanFn = std::function<stdx::Expected<TrayParkingPlan>(
    const GarageServices&, const DiscreteGarageState&, const TrayParkingRequest&,
    const TrayParkingHooks&)>;

// tray_assignment/tray_assignment.hpp
struct Decisions {
  ChooseTrayParkingPlanFn choose_tray_parking_plan_fn = ChooseTrayParkingPlan;
};

[[nodiscard]] stdx::Expected<AssignedPlan> AssignTrays(
    const GarageServices& services, const Input& input, const rclcpp::Logger& logger,
    const Decisions& decisions = {});
```

Call it after `MakeTrayParkingRequest` and before `TrayDagWriter::AddTrayParkingToPlan`. The default is the existing chooser, including stash fallback, eviction checks, and heading resolution. An alternative receives the current garage snapshot, geometry and costs, request constraints, and synchronous charger and eviction-order hooks. It returns the resolved pose, root route, and ordered prerequisite moves. The writer applies AGV evictions, then tray relocations, then the root move. Reject an empty callable, unknown entities or graph poses, and disallowed evictions before writing.

**Fits:** A* over tray configurations, expanding legal blocker relocations and seeking a configuration with a reachable parking pose for the root tray. **Outside its scope:** Conflict-Based Search for coordinated, timed multi-agent routes. The result carries neither time nor arbitrary interleavings, and the next parking decision sees the state after this one commits.

`std::function` lets a caller own a captured cost table and lets a test capture a second legal parking plan. Inject that plan through `AssignTrays`, assert the alternate destination is emitted, and verify the stored DAG orders a later move after the tray vacates its original pose. Keep prescribed routing and clearing together because the writer consumes their shared path-prefix accounting. Keep `ChooseEmptyTray` fixed because job expansion already uses it for bay fills and the stage retries unresolved moves. A stage-only callback would cover only the retry. [job_expansion.cpp](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_refactor/src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp:632)

## Wiring and commits

`Scheduler::Plan` uses the stage defaults. Callers can supply alternatives directly. Once a second production algorithm exists, select it in C++ at scheduler construction and forward it through the same stage arguments. Keep `GarageServices` for shared garage data. Neither parked experiment, a factory, nor a ROS parameter is needed.

1. Inject residual matching and add the AGV stage tests.
2. Inject root parking and add the tray stage tests.

Build and run `SCHEDULER_CHECK_RECORDINGS=1 poe test-pkg scheduler` after each commit, including the determinism tests, with no recording updates. This round was read-only. Build and replay parity remain unverified.

**Weakest point:** `TrayParkingPlan` relies on the chooser to describe the poses occupied during relocations accurately. Structural checks catch malformed references, but the writer still trusts that occupancy data when deriving dependencies.