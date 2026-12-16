## Opus cross-review, round 3

I made no edits and ran nothing that changes state.

### 1. The disputed points D1-D7

**D1, hint shape: Codex and the lead are right, and my selector was the weaker idea.**
- My served-move selector only decides which moves are served when there are more moves than AGVs. In the spike that is the 1x2 and 1x3 problems: 21 of 392.
- The 2x1 and 3x1 problems (207 of 392) are a different decision: which AGV takes the move. Fable's preferred-AGV hint covers those.
- Fable's filter drops the other AGVs' edges, and `CountRequiredMatches` then counts only the filtered edges (`assignment_problem.hpp:61-74`). So a hint can quietly leave a free AGV idle.
- Codex's "keep the baseline match count" guard prevents that.
- Resolution: a hint is a preferred AGV plus a rank. The round applies the filter, and drops it for that round if the match count would fall.

**D2, matcher seam: Fable and Codex are right; I drop my test-only matcher seam.**
- "No AGV has a cost" is reachable from a real scenario (`matching.cpp:148-150`), so a test can drive that error to `PlanResponse` without injection.
- Malformed output and internal errors are tested by injecting a failing allocator into the hint seam, which exists anyway.
- The pins-plus-error fix stays, with a unit test on the bottleneck solver.

**D3, second AGV algorithm: the lead is right.**
- Earliest-finish list scheduling with critical-path tie-breaks.
- My critical-path rule becomes its tie-break.
- Beam search comes later, behind the same types.

**D4, tray policy: see section 2.** My mechanism holds. My scope (all callers through `GarageServices`) was wrong.

**D5, selection: the lead is right.** Constructor injection now, and a ROS parameter only after a measured gain.

**D6, metrics: the measurement is missing.** We need a tool that reports the motion-planned schedule end time per scenario and per fill/drain replay, plus the relocation count for the tray side.
- Accept a change only with a median gain of at least 3%, no scenario worse by more than 1%, and no new failures.
- Fable's "stop under 3% spread" rule is right for the headroom spike.

**D7, fallback: Codex is right.**
- Stage-local rerun from the const `Input` (Fable) is the first fallback.
- Retry once more without hints after a validation or motion-planning failure too. Otherwise a hint could fail a plan that the default would have produced.
- The cost is paid only when something fails.

### 2. Tray side: Codex's probe against the goal cost

**An empty function leaves the default bit-identical.**
- With no `goal_cost_fn`, `FindPathToOpenSpace` keeps today's `IsGoal` lambda (`tray_path_search.cpp:207-229`). No code on the default path changes.
- Fable's worry about heap ties is wrong even for an all-zero terminal cost:
  - every pop up to the first goal is identical to today;
  - the terminal state's predecessor changes only on a strictly lower cost (`best_first_search.hpp:177`);
  - so it keeps the first goal popped.
- I would still branch on the empty function rather than rely on that argument.

**Extra effort when a cost is set.**
- The search settles every pose with g below c1 + C, where c1 is the first goal's cost and C is the largest goal cost.
- Each expansion costs out-degree × tray-count collision queries (`tray_path_search.cpp:53-77`).
- The worst case is a full sweep of reachable poses (312 on Sunrise). That is the same cost as today's tier-1 miss, which already sweeps everything before trying tier 2 (`blocking_trays.cpp:66-68`).

**Cap the cost below the blocker penalty.** C must stay under `blocking_tray_cost` (30 s). Then a preferred stall never wins by forcing a relocation, which gives Codex's "blocker-free" property inside a single search.

**Scope: Codex is right about blast radius; I was wrong to use `GarageServices`.**
- Carry the policy in `ParkingRequest`.
- The eviction paths copy the request (`agv_eviction.cpp:90` via `search.request`, and `:236`), so they inherit the policy and stay consistent inside one decision.
- Recursion (`blocking_trays.cpp:158`), clearing (`root_path.cpp:155`) and job expansion (`job_expansion.cpp:501`, `:602`) build fresh requests, so they stay legacy automatically.
- `:501` only checks feasibility, and a goal cost never changes feasibility.
- `:602` parks a charging tray, which a charger-reservation policy does not affect.

**Oscillation.** The re-search loop ends through `seen_arrangements` (`blocking_trays.cpp:208,257`). A cost can change which target is chosen between iterations, which may produce more "cycle" errors, but it cannot loop forever. The forced-policy run counts those errors.

**Codex's probe is one hard-coded policy, not a swappable algorithm.**
- `PreferStallFn(bool, bool)` admits only "on" or "off".
- It is not zero-risk either:
  - it still needs a "no chargers" goal predicate (`tray_path_search.cpp:211-212`);
  - it needs an all-trays-immobile mask to be blocker-free;
  - it runs a second search and re-checks heading.

**Both can be the same seam.** Charger reservation becomes the first `StallCostFn`: K seconds (K < 30 s) on a charger stall for a tray that is not charging. Unlike the probe, it is a soft preference: it accepts up to K seconds of extra travel rather than any amount.

### 3. AGV side

**My selector is a special case of the merged hint** (rank only), so it is subsumed.

**Deferral cannot deadlock a held bay or a lift chain under the count guard.**
- The number of unserved moves equals today's; only which moves wait can change. So no new class of stall appears.
- A held transition is released when no tray move is ready (`agv_assignment.cpp:343-346`). That rule does not change.
- Held AGVs are already left out of matching (`matching.cpp:56-64`).
- A round with zero matches still errors and does not spin.
- A lift-ordering failure can still come from different pairs, in the final ordering step (`agv_assignment.cpp:616-620`). The D7 fallback covers it.

### 4. Merged design I would sign

**AGV hint seam** [majority; the exact form is mine]
```cpp
struct AllocationProblem { /* Fable's tasks, AGVs, approach estimates, precedence */ };
struct TrayMoveHint { std::optional<uint16_t> preferred_agv_id; std::size_t rank; };
using AgvHints = std::vector<TrayMoveHint>;  // indexed by task
using AllocateAgvsFn = std::function<stdx::Expected<AgvHints>(const AllocationProblem&)>;
```
- **Per round:** pin first, then filter by preferred AGV in rank order, then run bottleneck. If the match count falls below the unfiltered count, rerun that round unfiltered. [majority]
- **Default:** no allocator, which is today's plan. [agreed by all]
- **Second algorithm:** earliest-finish list scheduling with critical-path tie-breaks. [majority; Codex prefers beam search]
- **Fallback:** stage rerun without hints, plus one retry after a validation or motion-planning failure. [still disputed: Fable against Codex and me]

**Tray policy seam** [still disputed: Codex against Fable and me]
```cpp
struct StallCandidate { interfaces::msg::GaragePose pose; uint8_t node_type; bool is_charging_requested; };
using StallCostFn = std::function<Interval::Duration(const StallCandidate&)>;  // result capped below blocking_tray_cost
// ParkingRequest: StallCostFn stall_cost_fn = {};  OpenSpaceOptions: same field, root tier only
```
- **Default:** empty function, with the legacy branch untouched.
- **First implementation:** charger reservation (Codex's policy). Later: a depth-aware stall cost.
- **Blocker penalty:** stays fixed at 30 s. [majority]
- **Scope:** the request carries the policy, and only the tray stage sets it. [agreed by all on scope]

**Selection:** constructor injection, plus a ROS parameter after a measured gain. [majority; Codex wants injection only]

**Gates before each PR**
- All recordings with `SCHEDULER_CHECK_RECORDINGS=1`.
- An ungated determinism test.
- The forced-alternative run over all 106 scenarios.
- A makespan gain of at least 3% (AGV), or fewer charger-blocked jobs and fewer relocations with no makespan loss (tray).
- p95 latency within budget.

**PR sequence** [agreed by all on order]
1. #1155 as the cleanup and validation PR.
2. A makespan tool and a headroom spike (not merged).
3. The AGV hint seam with earliest-finish, if the headroom spike shows a gain.
4. The tray `StallCostFn` with charger reservation, after its forced-run measurement.