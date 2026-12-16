# PR 2 redesign, draft 1 (2026-12-12) — for critique

Goal (Jon): swappable algorithms for tray assignment and AGV assignment, built around well-known formulations. PR #1155 (draft) put a `Solver` on the whole stage (DAG in, DAG out); that is the wrong swap point. PR #1153 (stage as a pure function: `MakeInput` / `Assign*` / `Store*`) stays as is.

## What the four surveys found

Code, AGV stage (`src/task_planning/agv_assignment/`):
- Rounds over the ready frontier. Per round: build edge costs (wait + approach travel + raise; real path-planning calls against the working state; infeasible pair = no entry), pin AGVs already on a tray's node, solve `SolveBottleneckAssignment(BottleneckAssignmentInput{agv_ids, tray_move_indices, edge_costs})` on the rest, order AGVs, emit events.
- `BottleneckAssignmentInput` is already plain data (ids, indices, durations). Ties in the bottleneck solver fall to unordered-container iteration order. No secondary objective.
- Emission consumes "AGV -> move" plus an AGV order; any matcher can drive it unchanged.
- A whole-plan problem (moves, precedence, AGV starts, durations) can be extracted up front but only with approximate travel times (masks, AGV poses, bay holds and standby moves depend on earlier rounds).

Code, tray stage (`src/task_planning/tray_assignment/`):
- One loop over events in topological order; per tray move up to four decisions: empty tray (`ChooseEmptyTray`), parking plan = destination + blocker relocations + stash-or-evict + heading (`ChooseTrayParkingPlan`), root path (`PlanRootMove`), root-path clearing (`PlanRootPathClearing`).
- Decision functions take `(GarageServices, DiscreteGarageState, request)` and return plain structs (`TrayChoice`, `TrayParkingPlan`, `RootTrayPath`, `RootPathClearing`). No DAG or event pointers, except one callback (`eviction_order_check_fn`) that closes over the plan's DAG.
- There is NO cost matrix anywhere: each choice is the goal of a best-first search whose edge costs depend on the current tray layout (+30 s per blocker crossed), and the parking search mutates a trial state between searches. Empty-tray choice is a single nearest-goal search.
- Emission (`TrayDagWriter`) already consumes plain planned moves; AGV-eviction emission is inline next to it.
- ~80% of `tray_assignment.cpp` is orchestration.

Literature:
- Matching family (linear sum / bottleneck / lexicographic bottleneck assignment, min-cost flow, dispatching rules): input = agents, tasks, costs; no DAG, no time. One interface serves all.
- Whole-plan with precedence (flexible job shop / RCPSP via CP-SAT, iterated auction with precedence, PDPTW): DAG and time ARE standard input. Different interface; can host frontier matchers through an adapter, not the reverse. Today's AGV rounds are essentially McIntire/Nunes/Gini's iterated auction with a bottleneck matching.
- Tray decisions: (1) empty tray and (2) destination stall fit linear assignment / min-cost flow with a storage-location-assignment policy supplying the costs; (3) blocker relocation fits puzzle-based-storage retrieval / block relocation (state in, ordered moves out). No standard formulation takes a precedence DAG; BRP takes a priority order.
- Libraries: OR-Tools (assignment, min-cost flow, CP-SAT, routing), LEMON, lapjv. BRP/PBS code found is GPL or unlicensed: reference only.

## Proposed design

Three layers, same in both stages: **extract** (shared, builds a plain-data problem from the stage state) -> **solve** (swappable) -> **emit** (shared, turns the solution into events, edges, maps). The stage functions from #1153 keep their signatures and own extract and emit.

### A. Shared assignment interface (new, `task_planning/assignment/`)

```cpp
struct AssignmentArc { size_t agent_index; size_t task_index; Duration cost; };
struct AssignmentProblem {
  size_t agent_count;
  size_t task_count;
  std::vector<AssignmentArc> arcs;   // absent arc = forbidden
};
struct AssignmentSolution { std::vector<std::optional<size_t>> task_index_by_agent; };

class AssignmentSolver {
 public:
  [[nodiscard]] virtual stdx::Expected<AssignmentSolution> Solve(const AssignmentProblem&) const = 0;
};
```
Implementations: `BottleneckAssignmentSolver` (today's algorithm, default), plus ONE real second algorithm in this PR to prove the interface: candidates are linear-sum (Jonker-Volgenant / Hungarian) or lexicographic bottleneck (keeps today's objective, removes the hash-order ties). `AssignmentSolverKind`, `ParseAssignmentSolverKind`, `MakeAssignmentSolver` reuse #1155's factory mechanism (`solver_names.hpp`).

### B. AGV stage

- `MatchReadyTrayMoves` builds an `AssignmentProblem` from the residual (after pinning) and calls the injected `AssignmentSolver`; mapping back is unchanged.
- ROS parameter `scheduler.agv_assignment_solver: bottleneck | <second>`; default `bottleneck`, so recorded plans do not change.
- Whole-plan allocator (precedence + durations in, per-AGV sequences out): a second, separate interface, NOT in this PR. Named as the follow-up, with the caveat about approximate travel times.

### C. Tray stage

Honest position: the tray decisions are not matrix problems today. Options:
- C1. **Strategy interfaces on the existing decision functions** (state snapshot + request in, plain plan out): `ParkingPlanner` (default: `ChooseTrayParkingPlan`), optionally `EmptyTrayChooser`, `RootPathClearer`. Small change; swappable; input is the domain state rather than ids-and-numbers. Requires replacing the DAG-closing `eviction_order_check_fn` with a precomputed flag or a plain predicate.
- C2. **Empty-tray choice as an `AssignmentProblem`** through layer A (arcs = request x empty tray, cost = one path search per candidate). With one request it reduces to "nearest", so its value needs batching of several fills, and it costs more searches than today's single nearest-goal search.
- C3. **Destination as assignment + relocation as its own interface** (`RelocationProblem{graph, occupants, parkable, targets}` -> ordered moves): the textbook shapes, but a big change and a behaviour change (re-recorded scenarios).

Draft choice: C1 for `ParkingPlanner` only in this PR (the decision with real algorithmic content), selected by `scheduler.tray_parking_planner` (one value today). C2/C3 are follow-ups decided when a concrete algorithm is chosen.

### D. What happens to #1155's content

- Drop: stage-level `Solver`/`DefaultSolver`, `PlanningSolvers`, stage `SolverKind` factories, `scheduler.tray_assignment_solver` / `scheduler.agv_assignment_solver` as stage switches.
- Keep / re-home: `solver_names.hpp` name-table helper; AGV store requiring every input event; job-index guard in the action graph; `ValidatePlanEvents` (optional now that no outside solver produces plans).
- Tests that injected a failing stage solver to check that `Plan()` fails all jobs: re-express by injecting a failing `AssignmentSolver` / `ParkingPlanner`.

### E. Open questions

1. Second assignment algorithm for this PR: linear-sum or lexicographic bottleneck? Own implementation (sizes are tiny) or OR-Tools dependency?
2. Is one `AssignmentProblem` shared by both stages right, or premature given the tray side does not use it yet?
3. Tray side in this PR: C1 only, C1 + C2, or nothing until an algorithm is chosen?
4. Should pinning (AGV already on the tray's node) be part of the problem (`fixed_pairs`) or stay outside the solver?
5. Is there any reason to keep a stage-level injection point (tests, a future whole-plan optimiser)?
6. PR split and order.
