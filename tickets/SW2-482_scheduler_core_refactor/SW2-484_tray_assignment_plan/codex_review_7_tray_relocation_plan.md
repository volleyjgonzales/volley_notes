## Callers and adapters

- **Destinationless tray move.** `AssignTrays` calls `ChooseTrayParkingPlan` with the current trial state, tray ID, payload-based retrieval-heading enforcement, unevictable AGVs, charger lookup and DAG cycle check. It emits AGV evictions first, then ordered tray relocations, then the root move. Routes and occupied poses feed DAG dependencies. Keep this orchestration outside `FindTrayParkingPlan`. [tray_assignment.cpp:296](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:296)
- **Eviction.** `ChooseTrayParkingPlan` calls `FindTrayParkingPlan` at line 286. A stash triggers `FindParkingPlanByEvictingAgvs` at 298, whose stall-only, AGV-overlap probe at 239 consumes only the destination. An obstructed non-stash plan instead triggers route eviction at 313. Both branches try chargers on copied states and re-solve at 90 with the original request, then reject stashes and replay reachability. Keep both adapters and precompute the DAG cycle decision. [agv_eviction.cpp:86](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/agv_eviction.cpp:86)
- **Fixed destination.** `AssignTrays` calls `PlanRootMove`, then `PlanRootPathClearing`, and consumes clearing rounds plus the advanced-step count to trim the root route. Clearing calls `FindTrayParkingPlan` per blocker with the original root immovable and path/prior destinations forbidden. It consumes prerequisites and destination, substituting root-path occupancy for the returned route. Keep advance/retry/rescan in this adapter. [tray_assignment.cpp:504](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:504) · [root_path.cpp:148](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/root_path.cpp:148)
- **Other calls.** Greedy recursion at `blocking_trays.cpp:158` freezes the parent root and passes its path exclusions. It consumes destination and prerequisites and stays inside greedy. Post-retrieve validation at `job_expansion.cpp:501` passes tray ID and simulated next-plan state and consumes success only, retrying without reservations at 1063. Charge expansion at 602 passes tray ID and planned state, consumes destination only, checks for a VECS and emits a fixed repark. Both job callers can keep their requests through the wrapper. Empty-tray choice uses a separate reverse query. [blocking_trays.cpp:156](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp:156) · [job_expansion.cpp:467](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp:467) · [empty_tray.cpp:32](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/empty_tray.cpp:32)

## Contract and state

```cpp
enum class GoalNodes { Stall, StallOrWaypoint };
enum class RetrievalHeading { Any, Required };
enum class ParkedAgvOverlap { Forbidden, Allowed };

struct RelocationGoalTier {
  GoalNodes nodes;
  RetrievalHeading heading;
};

struct RelocationProblem {
  const DiscreteGarageState& initial_state;
  const GarageServices& services;
  uint16_t root_tray_id;
  std::set<uint16_t> immovable_tray_ids;
  VertexCollisionIdMap forbidden_poses;
  std::vector<RelocationGoalTier> root_goal_tiers;
  std::vector<RelocationGoalTier> blocker_goal_tiers;
  ParkedAgvOverlap parked_agv_overlap;

  RelocationProblem& operator=(const RelocationProblem&) = delete;
  RelocationProblem& operator=(RelocationProblem&&) = delete;
};

struct RelocationSolution {
  std::vector<PlannedTrayMove> prerequisites;
  interfaces::msg::GaragePose destination;
  motion_planner::tray_path_search::Path route;
};

struct RelocationFailure {
  enum class Reason { NoPlan, BudgetExhausted, InvalidState };
  Reason reason;
  std::string message;
};

using RelocationResult = stdx::Expected<RelocationSolution, RelocationFailure>;
using SolveRelocationFn = std::function<RelocationResult(const RelocationProblem&)>;

[[nodiscard]] RelocationResult SolveGreedyRelocation(const RelocationProblem&);
[[nodiscard]] RelocationResult SolveBestFirstRelocation(const RelocationProblem&);
```

- **Problem and shared legality.** Borrow placements, payloads, carriers, bay/device state and graph services. Share held-bay exclusions, trial move application, footprint lookup, pose/swept-edge collisions, physical-node vacancy and endpoint exclusions. Rebuild masks for immovable trays, disabled nodes/entities, bay/VRC restrictions and size limits. Share payload headroom, reciprocal retrieval heading and EV-facing rules. Active parked AGVs affect endpoints by policy. Disabled AGVs still affect traversal. [masks.cpp:11](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/masks.cpp:11) · [traversability_mask.cpp:248](/home/jon-gonzales/volley/src/planner/motion_planner/src/traversability_mask.cpp:248) · [tray_path_search.cpp:125](/home/jon-gonzales/volley/src/planner/motion_planner/src/tray_path_search.cpp:125)
- **Search-local and outside.** Trial copies, visited arrangements, costs and caps are solver-local. Keep initial-state AGV keep-out masks, charger eligibility and ordering, VECS readiness, final heading rewrites and DAG emission in callers. [tray_assignment.cpp:94](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:94) · [headings.cpp:60](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/headings.cpp:60)
- A self-contained numeric export needs topology, costs, rule metadata and collision relations. Dense pose/edge collision export costs `C²V(V+E)` bits. Assuming three directed edges per pose, Pecos All and Sunrise need roughly **8–56 million entries, 1–7 MiB bit-packed**, duplicating the existing sparse table. [collision_table.cpp:400](/home/jon-gonzales/volley/src/common_ros/src/collision_table.cpp:400)

## Search and commits

Leave both motion-planner files untouched for greedy. For the alternative, prototype masked `FindPosePath` per destination. Then add a separate single-source query in `tray_path_search` returning eligible poses, settled costs and reconstructible routes. Reuse the goal predicate and check both edges and vertices against other trays. `best_first_search.hpp` can stay unchanged with a dedicated traversal. Reusing it would require an additive settled visitor exposing cost and predecessor, continuation after goals and explicit cap status.

Run placement search in scheduler. Each edge moves one tray, costs its route duration and stores its footprint. Key by ordered ID/pose and carrier links. Charge the terminal root move too. Preserve root tier precedence and use stable ties. Layout YAML gives nodes/poses of **8/18** Tiny Lot, **15/34** East 82nd, **85/182** Pecos All and **150/312** Sunrise. With 5–10 candidate trays and 20–80 poses, point queries cost 100–800 calls per expansion versus 5–10 traversals. Start at **32 placements or 256 traversals per solve**. Report exhaustion separately and fall back to greedy at the adapter.

1. **Spike first, 1–2 hours.** Enumerate strict successors for one Tiny Lot and dense Sunrise snapshot. Replay via `ApplyTrayMove` and count queries, legal successors and latency.
2. Extract greedy behind `FindTrayParkingPlan`, preserving errors and ordered output (~120 lines, 4 files).
3. Thread one `solve_relocation_fn` through stage, eviction, clearing, expansion and post-retrieve validation (~150 lines, 10 files).
4. Add shared goal evaluation and costed enumeration (~150 lines, 4 files).
5. **Riskiest commit:** add bounded placement search, opt-in selection and replay/cap tests (~300 lines, 7 files).

Build and test each commit. Gate greedy parity with `tray_blocking_trays_tests` for recursive replay and immobility, `tray_agv_eviction_tests` for charger/stash choices, `tray_root_path_tests` for advance/fallback, and `tray_assignment_plan_tests` for ordering and atomicity. Compare exact destinations, move order, occupancy and DAG using `SCHEDULER_CHECK_RECORDINGS=1`, especially `ResolvesManyBlockersThenAssignsAgvs`, `ParksBlockerOnCriticalPath`, `CarParkedBeforeRebalanceStashesTwoTraysOnItsRoute` and `ChargePayloadJob.FromBayToCharger`.

## Surprises found

- Applying a trial move can detach or attach a carrier. Recursive requests also reset overlap and stash defaults, and recursive blocker moves lose their route footprint. [discrete_garage_state.cpp:1374](/home/jon-gonzales/volley/src/common_ros/src/discrete_garage_state.cpp:1374) · [blocking_trays.cpp:156](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp:156)
- Root fallback relaxes heading and admits stalls too. Blocker fallback retains heading. Final heading copy can append a vertex without re-searching it. [blocking_trays.cpp:94](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp:94) · [agv_eviction.cpp:325](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/agv_eviction.cpp:325)
- Ascending `std::set` blocker order and heap ties affect parity. The 30-second distinct-blocker penalty uses vertex-only identity, and decrease-key retains the old heap label. The five-million cap applies to each inner query. [tray_path_search.cpp:22](/home/jon-gonzales/volley/src/planner/motion_planner/src/tray_path_search.cpp:22) · [best_first_search.hpp:93](/home/jon-gonzales/volley/src/planner/motion_planner/include/motion_planner/best_first_search.hpp:93)

## Still unknown without running code

- Exact recording parity, successor replay through motion planning, tail latency across eviction retries, and solution loss under the proposed bounds.