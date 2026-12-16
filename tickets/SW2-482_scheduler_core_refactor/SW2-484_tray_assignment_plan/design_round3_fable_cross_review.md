# Fable cross-review (round 3)

Read-only; nothing built or run. Paths are relative to `src/planner/`; `aa/` = `scheduler/src/task_planning/agv_assignment/`, `ta/` = `scheduler/src/task_planning/tray_assignment/`.

## 1. D1-D7

- **D1 (hint shape): the lead's merged type is right, and Codex's guard is needed. My filter was unsafe as written.**
  - Counter-example: the filter leaves m1 and m2 only to AGV a, while b and c keep edges only to m3. `CountRequiredMatches` then demands 3 (`scheduler/include/scheduler/task_planning/agv_assignment/assignment_problem.hpp:61-74`), the maximum is 2, and the round returns nullopt and fails (`aa/matching.cpp:207-209`), although the unfiltered round was feasible.
  - My "retry unfiltered" covered this, but only as an afterthought. The guard should be a first-class rule.
- **D2 (matcher seam): Opus is right; I was wrong to delete outright.**
  - The bottleneck solver's errors are internal invariants (`aa/bottleneck_assignment.cpp:103,229,233`).
  - Without injection, the "propagate the error when pins exist" fix (`aa/matching.cpp:201-210`) is untestable.
  - Keep the spike's defaulted callable, with no ROS parameter and no second matcher.
- **D3 (second AGV algorithm): the lead is right.** Earliest-finish list scheduling is beam search at width 1, so write it once with a width parameter and start at 1.
- **D4 (tray mechanism): Codex is right on mechanism; Opus and I were wrong on neutrality.** Details are in section 3.
- **D5 (selection): the lead is right.** Constructor injection now; a ROS parameter only after a measured gain.
- **D6 (measurement): my 3% was arbitrary.** Planning is deterministic, so the gate is about value: median motion-planned end time at least 3% better on fill/drain, no scenario more than 1% worse, and fallback rate reported.
- **D7 (fallback): stage-local rerun only.** Codex's "post-tray context" is the same thing as my rerun from the const `Input` (`aa/agv_assignment.cpp:111-136`). A retry after motion-planning failure doubles worst-case latency and hides failures; count them in the spike and add the retry only if hinted plans fail there more often than baseline.

## 2. Codex's AGV design

- **Reserve-then-fill breaks both rules by construction.**
  - The bottleneck value can rise. That is the intent of a hint, and acceptable.
  - Greedy reservation can shrink the maximum matching: reserve (a, m1) when a was m2's only AGV. Hence its guard.
  - It needs a second solver path. My filter keeps one solve and needs the same guard.
- **The guard forbids deferral**, which Codex lists as out of scope. That is the right first version: 365 of 392 measured rounds are k x 1, where the hint only chooses which AGV.
- **A filtered round cannot starve or deadlock on bay holds, standby or pins, as far as I checked.**
  - AGVs held in bays have no edges (`aa/matching.cpp:56-64`), so their moves stay unfiltered.
  - Pins run on unfiltered costs.
  - Held transitions are released once no tray move is ready (`aa/agv_assignment.cpp:343-362`).
  - I did not check lift-chain ordering (`OrderTransitionsAroundAgvLifts`).
- **Beam search first is premature.** It is the same extraction with more tuning (width, caps).

## 3. Codex's tray design

- **Its objection is literally wrong but right in substance.**
  - A parked state leaves `BestFirstSearch` untouched: it still stops at the first goal popped (`motion_planner/include/motion_planner/best_first_search.hpp:159`).
  - With an empty function behind a branch the default is bit-identical: the hash only feeds lookups (`:104,146`), never heap order.
  - With a non-empty function, a costed goal behind a blocker can beat a free nearer one. The outer loop then relocates and re-searches (`ta/blocking_trays.cpp:211-226`), and can newly fail on the cycle check (`:257`) or "no open space for blockers" (`:232-234`).
  - So Opus's claim that goal costs never change feasibility is false for `FindTrayParkingPlan`, and the success-only check at `scheduler/src/task_planning/job_expansion/job_expansion.cpp:501` can flip.
  - Search effort also grows by up to the largest goal cost on every loop iteration.
- **Codex's policy is real.** A non-charging tray may take an EV stall today: `IsChargeRequestMet` is true when no charge is requested (`motion_planner/src/tray_path_search.cpp:166-171`).
- **Better mechanism than a bespoke probe:** a goal predicate as a preferred tier, tried before the existing tiers in `SearchOpenSpace` (`ta/blocking_trays.cpp:62-70`).
  - Semantics stay first-goal and the fallback is automatic.
  - The cost is one extra search, only when the preferred tier is empty.
  - Codex's blocker-free restriction keeps it out of the re-search loop; keep that for v1.
- **Leave the 30 s penalty fixed** until a measurement asks for it.

## 4. Opus's selector versus my filter

- Neither is a special case of the other.
  - The selector cannot choose an AGV, so it does nothing in the 365 k x 1 rounds.
  - My filter cannot defer a move without naming an AGV.
  - The lead's "preferred AGV + rank" covers both.
- Deferral cannot deadlock the loop: an empty served set gives empty costs and an error (`aa/matching.cpp:148-150`), not a spin. It can fail a round the baseline passes, so it needs the same guard. Defer the rank half to v2.

## 5. Design I would sign

**AGV hint seam** [majority: Fable + lead; Codex differs on ranked list and beam first; Opus on selector first]

```cpp
struct AllocationTask {
  interfaces::msg::GaragePose pickup;
  interfaces::msg::GaragePose dropoff;
  Duration carry_duration;
  std::vector<size_t> predecessor_task_indices;
  std::optional<uint16_t> fixed_agv_id;
};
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

- Default: empty function, extraction skipped, today's plans. [agreed by all]
- Second: `AllocateByEarliestFinish` with a beam width parameter, starting at 1. [majority; disputed: Codex wants beam, Opus critical path]
- Round rule: pin first, filter edges, one bottleneck solve. Accept only if the match count equals the unfiltered round's; otherwise use the unfiltered result. Rank is ignored in v1. [filter: Fable + lead vs Codex's reserve-then-fill; guard: Codex + lead, and now me]
- Fallback: any stage failure reruns `AssignAgvs` without hints. [agreed by all] Retry after motion planning: [still disputed: Codex vs Fable].
- Matcher: test-only `SolveAssignmentFn` injection, plus both fixes. [still disputed: Opus + Fable-now vs Codex + lead]

**Tray policy seam** [still disputed: Codex + Fable-now vs Opus's goal cost]

```cpp
using PreferGoalFn = std::function<bool(const StallCandidate&)>;  // empty = today
```

- Carried as a preferred tier in `OpenSpaceOptions`.
- Applied to destinationless tray-stage parking only, blocker-free.
- Second policy: `PreferOrdinaryStall`.

**Selection:** constructor injection; ROS parameter only after a gain. [majority]

**Gates and sequence**
1. #1155 cleanup: gated by all 106 recordings. [agreed by all]
2. Makespan tool plus headroom spike: the D6 threshold gates the AGV PR.
3. AGV hint PR.
4. Tray preferred-tier PR: gated by charger-blocked jobs and charging delay on mixed fills, with added travel reported.
