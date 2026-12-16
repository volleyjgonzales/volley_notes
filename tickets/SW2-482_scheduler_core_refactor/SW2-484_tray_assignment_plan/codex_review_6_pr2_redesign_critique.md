## Design verdict

Keep extract → solve → emit **inside each AGV frontier round or tray decision**, with `MakeInput`, `Assign*` and `StoreAssignedPlan` as the stage API. AGV extraction owns bay holds, pinning and masked pickup estimates. Emission owns pickup ordering, event insertion and state updates. Individually feasible arcs can still produce a pickup cycle or fail motion planning. [matching.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp:139)

`ParkingPlanner(snapshot, request) → TrayParkingPlan` is function injection around a policy bundle. Put the tray seam at `FindTrayParkingPlan`. Formulate relocation over tray placements on the pose graph, with a root tray, immovable IDs, forbidden poses, tiered goals and shared collision and move rules. Return ordered relocations, final pose and route for occupancy dependencies. Keep charger selection, eviction ordering and final heading policy outside. The current eviction cycle predicate can become a precomputed decision because it depends only on earlier events and the root event. Route the parking, root-clearing and job-expansion callers deliberately through the relocation contract. [blocking_trays.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp:190)

One zero-heuristic traversal **per source and snapshot** can enumerate candidate poses with settled cost, route and blockers. `BestFirstSearch` currently stops at the first goal, drops the cost and caps expansions. Preserve heap order, goal tiers and the first accepted pose for parity. The 30 s charge is per distinct blocker, while state equality uses only the vertex, so these are heuristic labels. Empty-tray search starts at the destination. Stall assignment would need one capacity per physical stall across headings, and batching would change when occupancy is evaluated. Today relocation mutates occupancy and can select a different stall on the next search. A frozen matrix cannot reproduce that loop. [tray_path_search.cpp](/home/jon-gonzales/volley/src/planner/motion_planner/src/tray_path_search.cpp:22) · [best_first_search.hpp](/home/jon-gonzales/volley/src/planner/motion_planner/include/motion_planner/best_first_search.hpp:133)

## E1–E6

1. **Minimum sum**, opt-in. Keep bottleneck as default. Use roughly 100 lines of in-tree unit-capacity min-cost flow, with shortest residual augmentations to the required cardinality. Workspace manifests, CMake and Docker declare no C++ assignment library or OR-Tools. Boost is present and SciPy is a Python dependency. Minimum sum can increase the worst pickup cost. Even a tie-only change can alter recordings.
2. **Keep the contract AGV-local.** Reuse the existing ID/index types and sparse costs. Extract a common type when a second caller has the same cardinality and feasibility contract.
3. **Defer C1 and C2.** In PR3, pair the relocation contract with the legacy greedy implementation and an opt-in bounded best-first search over placements. Share legality and goal tiers. Distinguish budget exhaustion from infeasibility.
4. **Pin before solving.** Preserve feasible same-node pins. Require `min(residual AGVs with any arc, residual moves)` matches, counting isolated moves. Skip an edgeless residual. Infeasibility can permit progress via pins. Solver errors must propagate even with pins.
5. **Remove stage injection.** Pass the narrow callable through `Scheduler`. A whole-plan optimizer would need precedence, timing and a different contract.
6. **Land parity before alternatives**, in the sequence below.

## Build first

In `volley::scheduler::task_planning::agv_assignment`, reuse `AgvTrayMoveCosts`, `TrayMoveIndex` and `TrayMoveIndexByAgv`.

```cpp
struct AssignmentProblem {
  const std::vector<uint16_t>& agv_ids;
  const std::vector<TrayMoveIndex>& tray_move_indices;
  const AgvTrayMoveCosts& edge_costs;
  std::size_t required_matches;

  AssignmentProblem& operator=(const AssignmentProblem&) = delete;
  AssignmentProblem& operator=(AssignmentProblem&&) = delete;
};

using AssignmentResult = stdx::Expected<std::optional<TrayMoveIndexByAgv>>;
using SolveAssignmentFn = std::function<AssignmentResult(const AssignmentProblem&)>;

[[nodiscard]] AssignmentResult SolveBottleneckAssignment(const AssignmentProblem&);
[[nodiscard]] AssignmentResult SolveMinimumSumAssignment(const AssignmentProblem&);
[[nodiscard]] stdx::Expected<AssignedPlan> AssignAgvs(
    const GarageServices&, const Input&, const rclcpp::Logger&,
    const SolveAssignmentFn& solve_assignment_fn = SolveBottleneckAssignment);
```

Use `.has_value()`/`.value()` at both result levels. `nullopt` means no exact matching. Validate keys, count, unique tasks and arc membership before mapping back. Preserve unmatched eligible AGVs in the ordering input.

## Commit disposition and verification

- Delete both stage `solver.hpp` and `solver_factory.*`, plus `planning_solvers.*`. Restore direct stage calls in `scheduler.cpp`, replace `RequireSolvers` with one owned, nonempty AGV callable in `scheduler.hpp`, and keep `fail_all_jobs`. Thread the callable through `AssignmentContext` to `matching.cpp`.
- In `scheduler_ros.*` and launcher YAML, remove both draft switches. In PR2 reuse `solver_names.hpp` for `scheduler.agv_assignment_solver` with `bottleneck` and `minimum_sum`. Drop the old factory targets and add the matcher tests in CMake. Keep `package.xml` unchanged.
- Keep `ValidatePlanEvents` in `validation.*` and the utils target. Both stores use it before committing, and sequence validation assumes valid IDs. Keep AGV input-event preservation and assigned-AGV checks in `StoreAssignedPlan`, and the job-index guard at `action_graph.cpp`’s indexing site.
- Carry over stage recordings and cost, ordering, tray search, eviction, and store atomicity tests. Port bottleneck cases to the exact-cardinality contract. Replace factory tests with ROS name/default/selection coverage. Replace stage fakes with narrow failure injection. Force a nonempty residual round and verify the reason reaches `PlanResponse`, with `success=true`, an empty schedule and every scheduled job marked error by GUID. Cover pins plus solver error separately from pins plus infeasibility.
- Prove different objectives with costs `[[6,9],[0,6]]`. Test sparse infeasibility and malformed output. Use stable ID/frontier order for the alternate, permute arc insertion, and add an ungated stage determinism test. Preserve legacy hash traversal for default parity, then compare all recordings with `SCHEDULER_CHECK_RECORDINGS=1`. Inspect `ChainsThreeMovesAcrossTwoAgvs` for matching changes and `ResolvesManyBlockersThenAssignsAgvs`, `ParksBlockerOnCriticalPath` and `CarParkedBeforeRebalanceStashesTwoTraysOnItsRoute` for relocation changes. These are candidates, pending replay.

Skip batch tray assignment, CP-SAT, global relocation optimality, plugin registration and automatic rematching after pickup cycles.

## PR sequence

1. Remove stage injection and introduce the legacy AGV matcher seam with recording parity.
2. Add opt-in minimum-sum matching and ROS selection.
3. Extract tray relocation and add the bounded alternative behind the same contract.