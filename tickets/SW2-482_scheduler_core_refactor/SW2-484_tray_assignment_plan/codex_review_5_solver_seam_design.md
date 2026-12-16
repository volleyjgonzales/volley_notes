## What `AssignTrays` decides

- **Missing tray ID:** `ChooseEmptyTray` picks a nearest eligible empty tray for the requested destination using blocker-aware path costs. It excludes trays held in bays and trays in other bays, and can adjust the arrival heading. [empty_tray.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/empty_tray.cpp:15)
- **Missing destination:** The parking search chooses a compatible stall or charging location, can fall back to a waypoint stash, and recursively relocates blocking trays. The eviction heuristic can try moving eligible parked AGVs to reachable free chargers if that improves on a stash or clears an obstructed route. The stage checks whether the evictions can be ordered without a cycle. [blocking_trays.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp:190), [agv_eviction.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/agv_eviction.cpp:279)
- **Specified destination:** `PlanRootMove` resolves the heading and route. `PlanRootPathClearing` chooses blocker moves and can advance the requested tray partway to make room. [root_path.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/root_path.cpp:126)

By inspection, roughly **80% of the 579-line `tray_assignment.cpp`** is orchestration and bookkeeping. Across the roughly 1,600 lines of tray-stage `.cpp` files, the split is closer to **one-third integration, two-thirds decision and feasibility code**. Integration includes cloning changed events, remapping pointers, walking the DAG, replaying transitions and moves, recording occupancy, adding dependency edges, emitting and tagging evictions, and maintaining the maps. Trial simulation inside a search is part of the decision algorithm. [tray_assignment.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:50)

## Which formulations fit?

| Formulation | Standard input → output and fit |
|---|---|
| Linear / bottleneck assignment | Eligible bipartite pairs with costs → a matching minimizing total or maximum cost. Fits empty trays to requests or trays to slots when choices are independent. [Linear assignment](https://developers.google.com/optimization/assignment/linear_assignment) |
| Min-cost flow | Directed network with supplies, demands, capacities and costs → flow per arc. Fits capacity-aware allocation. A time-expanded network can be acyclic, with arcs representing flow rather than precedence. [Min-cost flow](https://developers.google.com/optimization/flow/mincostflow) |
| Storage location assignment | Items, available locations, capacities, compatibility and handling costs → item-to-slot allocation. Fits parking destination choice. [Storage location assignment](https://boa.unimib.it/handle/10281/391586) |
| Block relocation / pre-marshalling | Initial stacks and retrieval order or priorities → relocations during retrieval, or rearrangements beforehand. Good analogues for blocker moves, with stack access rules. [Survey](https://www.sciencedirect.com/science/article/pii/S0360835222005381) |
| Puzzle-based retrieval | Occupied grid, empty cells, target and exit → legal move sequence. Closest analogue for clearing routes through dense storage. [Gue and Kim](https://doi.org/10.1002/nav.20230) |
| Precedence scheduling / CP-SAT | Activities, durations, resources and **precedence DAG** → start times and, in flexible models, resource choices. CP-SAT can also model optional relocations and changing occupancy if those constraints are supplied explicitly. [Project scheduling](https://www.om-db.wi.tum.de/psplib/files/handbook1.pdf#page=1), [Job shop](https://developers.google.com/optimization/scheduling/job_shop) |

## Where to swap algorithms

DAG in/out is a sound **stage boundary** and an expensive algorithm seam. A second `Solver` must reproduce or extract the stage’s cloning, event emission, ordering and map maintenance. `StoreAssignedPlan` checks the returned graph and references. The reusable `TrayDagWriter` currently lives inside the default implementation.

AGV assignment already shows the narrower seam. It takes a ready frontier, computes feasible pickup costs, pins eligible AGVs already at pickup, and passes residual IDs, move indices and costs to `SolveBottleneckAssignment`. Pickup ordering, lift events and graph updates live around the matcher. [matching.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp:139), [agv_assignment.cpp](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp:556)

The tray loop commits each choice before evaluating the next. That allows batching independent ready requests after extracting their candidates. Joint optimization across requests needs **extract → solve → replay and emit**. An early choice can consume the only usable stall or block a later route, and a shared predecessor-free frontier alone gives no guarantee of independence.

## Alternative interfaces

These signatures use value records and IDs. `Move` carries an entity ID, destination pose ID, footprint and originating task ID.

```cpp
struct ChoiceProblem { std::vector<TaskId> tasks; std::vector<CostEdge> edges; };
struct ChoiceSolution { std::vector<EdgeId> picks; };
stdx::Expected<ChoiceSolution> Match(const ChoiceProblem&);

struct MoveProblem { Request request; Snapshot state; Geometry geometry; };
struct MoveSolution { std::vector<Move> moves; std::vector<StepEdge> before; };
stdx::Expected<MoveSolution> PlanMove(const MoveProblem&);

struct BatchProblem { Snapshot initial; Geometry geometry;
                      std::vector<Task> tasks; std::vector<TaskEdge> before; };
struct BatchSolution { std::vector<std::variant<TaskId, Move>> replay; };
stdx::Expected<BatchSolution> PlanBatch(const BatchProblem&);
```

- **Small — matching.** Extract eligible tray or slot edges from one snapshot. The current stage builds the DAG.
- **Medium — per request.** Adapt the existing parking and clearing helpers. Pass occupancy, geometry and eviction eligibility as data. The shared writer emits moves and edges.
- **Big — batch.** Extract fixed transitions and job precedences alongside flexible requests. Model changing occupancy across the horizon. A shared emitter replays the result and derives the required dependencies.

## Recommendation

**Merge PR 1 on design merits.** It enables direct stage tests and validates the result before updating `PlanContext`. **Narrow PR 2** to the independent validation improvements. Defer solver classes, factories and ROS parameters until a second algorithm demonstrates the contract it needs. Start by extracting scored empty-tray candidates for one request, preserving the current choice and tie behavior. That gives matching a concrete input while keeping event construction in one place.