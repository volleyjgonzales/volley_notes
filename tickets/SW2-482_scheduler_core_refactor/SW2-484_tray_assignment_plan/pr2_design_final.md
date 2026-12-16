# Swappable algorithms in tray and AGV assignment: reconciled design (2026-12-12)

Inputs: AGV matcher spike, three independent designs (Fable, Opus, Codex) and one cross-review round in which each attacked the others (the `design_round3_*.md` inputs are in Git at `0224f88`). This document records the 2026-12-12 proposal. See the [epic log](../SW2-482_notes.md) for the implementation and later decisions.

## Evidence
- Per-round matcher is not a decision: 392 matching problems in the scheduler suite, bottleneck and minimum-sum agree on all; only 6 are 2x2 or larger.
- 3-AGV fill of 5675_pecos_all (partial, run still going): 49 problems so far, 46 are 3 AGVs x 1 move, 3 are 2x1. Every real decision is "which AGV takes this one move".
- The round cost stops at pickup + raise (`costs.cpp:86-109`): it ignores carry time and where the AGV ends up. That is the gap a look-ahead can use.

## 1. #1155 becomes a cleanup PR (agreed by all)
- Remove stage-level `Solver`, `PlanningSolvers`, factories, `SolverKind`, both ROS switches.
- Keep `ValidatePlanEvents` in both stores, AGV input-event preservation, job-index guard.
- Matcher fixes: validate the bottleneck result before indexing (keys, live edges, uniqueness, cardinality); propagate a solver error even when pins exist.
- No matcher seam, no minimum-sum. Error paths are tested on the result-checking function directly plus one real stage failure reaching `PlanResponse`. (Fable alone would keep a test-only matcher callable.)
- Gate: all recordings identical, determinism, rejected store leaves the context intact.

## 2. AGV swap point: look-ahead hints (new ticket)
```cpp
struct AllocationTask {
  interfaces::msg::GaragePose pickup;
  interfaces::msg::GaragePose dropoff;
  Duration carry_duration;
  std::vector<size_t> predecessor_task_indices;
  std::optional<uint16_t> fixed_agv_id;
};
struct AllocationAgv { uint16_t agv_id; interfaces::msg::GaragePose start; };
struct AllocationProblem {
  std::vector<AllocationAgv> agvs;
  std::vector<AllocationTask> tasks;
  std::vector<std::optional<Duration>> approach_durations;  // row-major, estimates
  Duration raise_duration;
  Duration lower_duration;
};
struct TaskHint { std::optional<uint16_t> preferred_agv_id; size_t rank = 0; };
using AllocateAgvsFn = std::function<stdx::Expected<std::vector<TaskHint>>(const AllocationProblem&)>;
```
- Exact in the problem: precedence, dropoffs, raise/lower, carry, AGV starts, AGV pose after a move. Estimated: approach travel (unmasked), bay holds, standby, waits.
- Default: no allocator, extraction skipped, today's plans bit-identical.
- Second algorithm: earliest-finish list scheduling, ties by longest remaining critical path then stable ids. Written with a beam-width parameter starting at 1, so beam search is the same code later.
- Round rule: pin first on unfiltered costs; for a ready move whose preferred AGV has an edge, drop other AGVs' edges; one bottleneck solve. Accept only if it matches as many moves as the unhinted round, else use the unhinted result. Rank (deferral) ignored in v1. (Codex would bias costs instead of filtering; Fable, Opus and lead prefer filter + guard.)
- Fallback: any failure inside the stage reruns `AssignAgvs` from the const input without hints; malformed hints and internal errors are reported, not hidden.
- Open: also retry once without hints after validation/motion-planning failure? Codex + Opus yes; Fable no (doubles worst-case latency, hides failures). Decide from the headroom spike's failure count.
- Selection: constructor injection; one ROS parameter only after a measured gain.
- Gate (measure before building the PR): a makespan tool (latest motion end minus request start; fill/drain elapsed), then a headroom spike forcing hints. Build only if median improvement >= 3%, no baseline success lost, no scenario > 1% worse, p95 planning overhead <= 10%.

## 3. Tray swap point: stall cost (new ticket, after the AGV one)
```cpp
using StallCostFn = std::function<Duration(const StallCandidate&)>;  // empty = today's first-goal search
```
- Carried on `ParkingRequest`; set only by the tray stage for destinationless root parking. Eviction, clearing, recursion and job expansion keep today's path.
- Empty function = original goal test, state identity and heap operations (branch, not a zero cost).
- Cost capped below the 30 s blocker penalty, which stays fixed; on cycle, budget or invalid route, retry the legacy search from the original state.
- Second algorithms: charger reservation (cost on an EV stall for a non-charging tray), then retrieval-aware cost (bay travel, routes blocked).
- Disagreement: Fable now prefers a "preferred tier" predicate tried before the existing tiers (keeps first-goal semantics); Codex and Opus prefer the cost. Lead: cost, because it expresses storage-location policies; the cap and legacy retry cover Fable's feasibility concern, to be confirmed by a forced-policy run over all scenarios.
- Gate: fewer charger-blocked jobs / relocations and no drain-time loss on Pecos and Sunrise fill-drain.
- Relocation contract and bounded placement search: deferred.

## Out of scope
Minimum-sum matcher, per-round matcher seam, relocation contract, placement search, CP-SAT, batch tray assignment, shared types across stages, plugin registration.

## Sequence
1. #1155 cleanup (SW2-1461, scope text to update).
2. Makespan tool + headroom spike (not merged).
3. AGV hint PR if the gate passes.
4. Tray stall-cost PR after its forced-policy measurement.
