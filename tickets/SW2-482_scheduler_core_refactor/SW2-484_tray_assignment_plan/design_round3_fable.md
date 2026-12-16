# Fable review: swappable algorithms (round 3)

Paths are relative to `/home/jon-gonzales/volley/src/planner/scheduler/`; `aa/` = `src/task_planning/agv_assignment/`. Line numbers are from the spike working tree. Nothing was built or run.

## A. What I would ship

**AGV stage: no per-round matcher seam.** Call `SolveBottleneckAssignment` directly, as before the spike. The swap point is a whole-plan allocator whose output the existing rounds honour as an AGV preference (section B).
- Default: no preference, which is today's plan.
- Second: earliest-finish list scheduling plus pairwise-exchange local search.
- Metric: motion-planned schedule end time and nightly fill/drain duration.
- Selection: one callable owned by `Scheduler`, ROS `scheduler.agv_allocator: none | earliest_finish`, default `none`.

**Tray stage: a parking cost policy, not the relocation contract** (section C).

## B. Per-round matcher and lookahead

**Do not ship the matcher seam.** Two matchers that agree on 392 of 392 problems fail the brief's own test for a second algorithm. The round cost is wait + approach + raise only (`aa/costs.cpp:86-109`); carry time and where the AGV ends up are not in it, so every per-round objective is equally myopic.

The pending 3-AGV fill decides one thing: if 2x2-or-wider residuals are common there and the matchers disagree on more than a few percent, revive the spike as it stands. Otherwise delete it.

**Problem extraction**

Exact:
- Tray-move set and precedence, from `input.event_dag`, closed transitively over non-tray events.
- Dropoff poses (a destination is required, `aa/agv_assignment.cpp:446-449`).
- Pickup pose, if each tray's moves are chained. I did not verify that; extraction should check it and return no preference otherwise.
- Raise and lower durations, which are constants (`aa/costs.cpp:34-39`).
- Carry duration, which is unmasked (`aa/costs.cpp:112-117`), up to the AGV's 0/180 heading.
- AGV start poses and the assignable set.
- AGV position after a move, which is the move's destination (`aa/agv_assignment.cpp:481-482`).

Estimated:
- Approach travel: real rounds mask against the working state (`aa/matching.cpp:70-72`); the allocator uses unmasked `ComputeTravelDuration` over (AGV starts + dropoffs) x pickups.
- Bay holds (`aa/matching.cpp:56-64`), standby moves (`aa/agv_assignment.cpp:347-354`) and eviction source poses (`:289-292`).
- Waits.

The baseline's own times are estimates too: `busy_duration_by_agv` is a sum of work with no idle time (`aa/agv_assignment.cpp:556`), compared against DAG time at `aa/matching.cpp:81-82`. The stage therefore has no faithful makespan to optimise or compare against.

**Types**

```cpp
struct AllocationTask {
  interfaces::msg::GaragePose pickup;
  interfaces::msg::GaragePose dropoff;
  Duration carry_duration;
  std::vector<size_t> predecessor_task_indices;
};
struct AllocationAgv { uint16_t agv_id; interfaces::msg::GaragePose start; };
struct AllocationProblem {
  std::vector<AllocationAgv> agvs;
  std::vector<AllocationTask> tasks;
  std::vector<Duration> approach_durations;  // row-major, estimates
  Duration raise_duration;
  Duration lower_duration;
};
struct AgvAllocation { std::vector<std::optional<uint16_t>> preferred_agv_by_task; };
using AllocateAgvsFn = std::function<stdx::Expected<AgvAllocation>(const AllocationProblem&)>;
```

**Composition with the round loop** (about 40 shared lines in `MatchReadyTrayMoves`)
1. Compute edge costs as today (`aa/matching.cpp:146`).
2. Pin on the unfiltered costs (`:151`). Pins are physical: an idle occupant makes another AGV's arrival fail (`aa/agv_assignment.cpp:182-186`).
3. For each residual ready move whose preferred AGV has an edge, drop the other AGVs' edges. If the preferred edge is absent, leave that move unfiltered.
4. Run the bottleneck matcher unchanged.

A ready move then waits naturally when its preferred AGV is taken this round. Emission is untouched.

**Infeasibility**
- Matching is const on the state (`aa/matching.cpp:144-145`), so a filtered round that fails is retried unfiltered in place.
- A failure after emission starts (pickup cycle at `aa/agv_assignment.cpp:590-593`, arrival ordering) cannot be retried in place: the state copy is shallow (`planner_core/include/planner_core/event_dag.hpp:34-35`) and events are mutated (`SetAgvId` at `:479`).
- So rerun `AssignAgvs` from the const `Input` with no preferences; `CopyInputPlan` re-clones (`:111-136`).
- Result: the allocator can never fail a plan the default produces.

**Measurement:** the motion-planned end time on the 106 recordings and nightly fill/drain, at `none` versus `earliest_finish`. I found no makespan metric in the tree, so that needs a small tool.

Rejected alternative: exact rollout over the round function. `AssignReadyTrayMoves` takes the state by value (`:561`), but the shallow copy means a deep-clone remap of seven pointer-keyed maps, or a quadratic number of reruns.

## C. Tray side

"Borrowed garage + plain request/solution" is an acceptable boundary; puzzle-storage and block-relocation algorithms take a state anyway. I would still **defer the relocation contract**: seven call sites, the parity traps, and a roughly 300-line search with no evidence yet that it finds better plans.

Smaller first step, `ParkingCostPolicy { Duration blocking_tray_cost; StallCostFn stall_cost_fn; }`:
- `blocking_tray_cost` replaces the hard-coded `kBlockingTrayCost` (`motion_planner/src/tray_path_search.cpp:23,75`), passed through `Inputs`.
- `stall_cost_fn` gives a terminal cost through a "parked" search state, so `BestFirstSearch` stays unchanged.
- Default keeps today's code path exactly (branch on policy; a zero-cost parked state would perturb heap ties).
- Second algorithm: a turnover or depth-aware stall cost. Metric: relocations per retrieval and drain duration.

## D. Risks to retire before any PR

1. **No headroom.** Test-only spike: force about 200 random preference sets on the 3-AGV fill and look at the spread of motion-planned end time. Under about 3%, stop; AGV work is then cleanup only.
2. **Filtered edges break cardinality.** `CountRequiredMatches` counts isolated moves (`include/scheduler/task_planning/agv_assignment/assignment_problem.hpp:61-74`). Property test: random filters never fail where the unfiltered round succeeds once the retry is in place.
3. **Pickup pose not derivable** when a tray's moves are not chained. Assert it over all recordings.
4. **Cost of extraction.** Time roughly N² unmasked path queries on the 150-node layout.
5. **Empty preference parity.** All recordings with `SCHEDULER_CHECK_RECORDINGS=1`.
6. **Tray policy parity** on `ResolvesManyBlockersThenAssignsAgvs` and `ParksBlockerOnCriticalPath`.

## E. PR plan

1. **#1155 reworked (SW2-1461):** delete the stage solvers, factories and both ROS switches; keep `ValidatePlanEvents`, the input-event check and the job-index guard; propagate matcher errors when pins exist (`aa/matching.cpp:201-210`); validate matcher output. No seam, no parameter.
2. **Headroom spike:** measurement only, not merged.
3. **If headroom, new ticket:** allocation extraction, preference filter, `earliest_finish`, ROS parameter.
4. **New ticket:** `ParkingCostPolicy`.

Out of scope: minimum-sum matcher, relocation contract, CP-SAT, types shared across stages, batch tray assignment.

## F. Disagreements

- **Proposal:** minimum-sum plus a ROS parameter is a seam with no observable effect. It also files the allocator under "not now" when it is the only AGV lever.
- **Codex 6:** three matcher PRs is process around a decision that does not exist; "pin before solving" is right.
- **Codex 7:** accurate analysis, wrong order. The cost policy gives swappable behaviour for about a tenth of the risk.
- **Codex 5:** scored empty-tray candidates reduce to "nearest" for a single request.
