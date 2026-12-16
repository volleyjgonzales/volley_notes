## Opus review: swappable algorithms (round 3). Emphasis on C and D.

Everything below was checked in the code. I made no edits, ran no builds, and changed no git state.

### A. What I would ship

**AGV stage.** Keep the spike's seam (`assignment_problem.hpp`), local to the AGV stage, with the pins applied before the solver runs.
- The default stays `SolveBottleneckAssignment`.
- Two fixes go in with it:
  - validate the solver's output before mapping it back;
  - let a solver error propagate even when pins exist. Today `matching.cpp:208` drops it.
- Select the matcher by test injection only. Add no ROS parameter until a second matcher shows a real effect.
- Minimum-sum is not a credible second algorithm. It agreed with bottleneck on all 392 problems. The credible second sits one level up (see B).

**Tray stage.** The swap point is a cost policy inside the parking search, not a relocation solver.
```cpp
// motion_planner/tray_path_search.hpp
struct Inputs { ...; Interval::Duration blocking_tray_cost = std::chrono::seconds(30); };
using GoalCostFn = std::function<Interval::Duration(const interfaces::msg::GaragePose&)>;
struct OpenSpaceOptions { ...; GoalCostFn goal_cost_fn = {}; };  // empty = today's first-goal search
// scheduler/garage_services.hpp
struct TrayPlacementPolicy { Interval::Duration blocking_tray_cost; GoalCostFn root_goal_cost_fn; };
const TrayPlacementPolicy& tray_placement_policy;  // new GarageServices member
```
- **Default:** 30 s and no goal cost, which is exactly today's behaviour.
- **Second policy:** a retrieval-aware stall cost (storage-location-assignment style). Each stall is weighted by its carry time to the nearest bay and by how many other stalls' bay routes it blocks. That pushes trays deep and keeps the aisles clear.
- **Metric:** blocker relocations per drain and drain makespan, on a fill-then-drain run on Pecos All and Sunrise.
- **Selection:** ROS `scheduler.tray_placement_policy: nearest | retrieval_aware`, in a later PR, and only if the measurement shows a gain.

### B. Is the per-round matcher seam worth it?

Only as a cheap test seam that carries the robustness fixes. The real lever is which ready moves get served when there are more ready moves than AGVs. The 1x2 and 1x3 cases (21 in the suite) and any 3-AGV fill with many ready moves are exactly that. Today bottleneck picks the cheapest pickup there and ignores what comes after.

Cheap lookahead that the existing rounds honour, inserted before the matcher in `AssignReadyTrayMoves` (`agv_assignment.cpp:568-578`):
```cpp
struct ReadyTrayMove { TrayMoveIndex index; Interval::Duration remaining_critical_path; };
using SelectServedTrayMovesFn = std::function<std::vector<TrayMoveIndex>(std::span<const ReadyTrayMove>, size_t free_agv_count)>;
```
- **Default:** serve every ready move, which keeps recordings identical.
- **Second:** critical-path list scheduling, which serves the moves with the longest remaining duration through the pending DAG first. The tail estimate uses nominal durations (exact precedence, estimated travel).
- **Emission:** unchanged. A move that is not served stays a root for the next round, so emission has no new way to fail.
- **Metric:** plan makespan.

A full whole-plan allocator stays out of scope until this shows a gain.

**Dependency on the pending 3-AGV measurement:**
- If real-choice problems stay under about 5%, minimum-sum and ROS matcher selection are dropped for good.
- If ready moves often exceed free AGVs, the priority selector is the next AGV PR.

### C. The tray relocation contract: modify, and defer it

A borrowed garage plus a plain request and solution is acceptable as a strategy seam. It is not a well-known formulation, though, and it has only one implementation today.

Its alternative is the riskiest piece of the whole plan: a new costed single-source query, bounded search over placements, and about 10 files. Nothing yet shows that greedy relocation is where plans lose time.

The smaller first step changes behaviour without any new search:
- **Blocker penalty.** `kBlockingTrayCost` is a file-local constant (`tray_path_search.cpp:23`) used once (`:75`). Turning it into an `Inputs` field defaulting to 30 s is trivially plan-neutral.
- **Goal cost.** The search stops at the first goal it pops (`best_first_search.hpp:159`). For a non-empty `goal_cost_fn`, add a terminal state reached only from goal vertices with cost `goal_cost_fn(pose)`, and test that state as the goal. `SearchState` gets an `is_terminal` flag in `==` and in the hash (`tray_path_search.cpp:30,34`). The terminal state is stripped from the returned `Path`. An empty function keeps today's branch untouched.
- **Goal costs never change feasibility, only which goal is chosen.** So the success-only check in job expansion (`job_expansion.cpp:501`) cannot change, and the eviction code (`agv_eviction.cpp`) is unaffected because it compares stash or no stash, not cost.
- **What it touches:**
  - `tray_path_search.{hpp,cpp}`
  - the two scheduler `Inputs` builders in `blocking_trays.cpp:90,126`, plus `empty_tray.cpp:33` and `root_path.cpp:47` for the penalty
  - the two `GarageServices` construction sites (`scheduler.cpp:104`, `test/.../garage.hpp:43`)
- **Consistency.** All seven parking-search callers, including job expansion (`:501`, `:602`), read the policy from `services`, so they stay consistent with no signature changes.
- **Precompute cost.** The retrieval-aware table is built once in the `Scheduler` constructor, next to `StoreRetrievalHeadings` (`scheduler.cpp:113`).

Apply the goal cost only to the root's stall tier. Blockers (`blocking_trays.cpp:130`) and the waypoint-stash tier keep their current behaviour.

### D. Risks, and how each is retired before the PR

1. **Default plans change.** The empty function and the 30 s default leave the code path identical. Retire with:
   - all scheduler tests run with `SCHEDULER_CHECK_RECORDINGS=1`;
   - `tray_path_search_tests` unchanged;
   - a new test: all-zero goal costs give the same path as no function on the `OneBlockingTray` and `WaypointStashPrefersParking` fixtures.
2. **The terminal state breaks the vertex-only label.** Neither pass/fail test can catch a broken hash/equality, so the precise statement of the risk is a wrong choice. Retire with a unit test where a nearer but costly stall loses to a farther cheap one, plus one with a blocker on the cheap stall (the blocker penalty plus goal cost decides).
3. **Search effort.** The search now continues past the first goal, and the 5M cap applies per query (`best_first_search.hpp:51`). Retire by capping goal costs (at most 60 s) and logging `SearchStats` on a dense Sunrise snapshot during the spike.
4. **Outer-loop instability.** The parking loop re-searches after every blocker move (`blocking_trays.cpp:211`), so the target can flip and trip the cycle check (`:257`). Retire by forcing the policy with an environment variable, as the matcher spike did, over all 106 scenarios, and counting cycle errors and relocations.
5. **Job-expansion drift.** The charge repark (`job_expansion.cpp:602`) uses the destination, so it must see the same policy. Getting it from `services` guarantees that. Check `ChargePayloadJob.FromBayToCharger`.
6. **Determinism.** Ties between goals fall to the Fibonacci heap's order. That order is deterministic: `GetTrays` is a `std::map` (`discrete_garage_state.hpp:107`), and edge order comes from the graph. Add a repeat-run equality test.
7. **No benefit.** The biggest surprise would be measuring nothing. Spike first: a local fill-then-drain on Pecos All and Sunrise, `nearest` against `retrieval_aware`. If relocations and makespan do not improve, ship only the penalty parameter, or nothing.
8. **AGV priority selector.** It adds rounds, and a deferred move could deadlock a bay hold. Retire by forcing the selector across all scenarios and the 3-AGV fill, and checking the existing pickup-cycle error path (`agv_assignment.cpp:592`).

### E. PR plan

1. **#1155 (SW2-1461)** becomes:
   - remove the stage-level `Solver`, factories and switches;
   - keep `ValidatePlanEvents`, the AGV store guard and the job-index guard;
   - add the bottleneck matcher seam (injection only), output validation, and error propagation when pins exist.
2. **New ticket: tray placement-cost seam.** Blocker penalty plus `goal_cost_fn`, with defaults that keep plans unchanged. Lands only after the risk 4 and 7 spike.
3. **New ticket: `retrieval_aware` policy and its ROS parameter.** Lands only if the drain metric improves.
4. **New ticket: AGV served-move selector (critical path).** Lands only if the 3-AGV measurement shows enough contention.

Out of scope: minimum-sum in production, the relocation contract, bounded placement search, the whole-plan allocator, CP-SAT, a shared assignment type, batch tray assignment, and plugin registration.

### F. Where I disagree

- **Proposal:** minimum-sum "proves the seam" in name only, since it agreed with bottleneck on 392 of 392 problems. PR B (relocation) is the wrong next step: it is the largest and riskiest piece and has no evidence of a gain.
- **Codex review 7:** the contract is sound engineering but premature. I agree that exporting legality as data (1-7 MiB per layout) is wrong.
- **Codex review 5:** extracting scored empty-tray candidates for one request reduces to "nearest", so it adds no value as a first step.
- **Agreements with Codex:** AGV-local types, pinning before the solver, removing the stage-level injection, and no shared type yet.