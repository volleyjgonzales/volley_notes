I’d make **AGV lookahead** and **tray stall preference** the swap points. Keep #1153’s stage APIs and shared event emission. Rework #1155 into the validation PR.

## AGV assignment

Keep the current pinned bottleneck rounds as the default. Skip the per-round matcher seam. Minimum sum and bottleneck agreed on all 392 measured residuals, and only six had dimensions that let their objectives disagree. The pending three-AGV fill informs the benchmark, not the architecture. Revisit the matcher in a separate ticket only if it repeatedly improves motion-planned outcomes on representative workloads.

Use bounded beam search over a flexible job-shop approximation with sequence-dependent pickup travel. Branch on ready activity and AGV, tracking AGV availability and end location. Rank by estimated makespan, then empty travel, with stable ID ties. This can choose a different AGV even with one ready move, leaving the better-positioned AGV free for a later pickup. [Flexible job-shop formulation](https://arxiv.org/abs/2006.13064)

```cpp
using EventIndex = std::size_t;
using Duration = motion_planner::Interval::Duration;

struct Activity {
  std::vector<EventIndex> predecessors;
  Duration service_time;
  std::optional<std::uint16_t> fixed_agv_id;
  bool is_tray_move;
  bool changes_agv_pose;
};
struct AllocationProblem {
  std::vector<Activity> activities;
  std::vector<std::uint16_t> agv_ids;
  std::vector<std::vector<std::optional<Duration>>> approach_times;
};
struct AgvHint {
  EventIndex move;
  std::uint16_t agv_id;
};
using AgvHints = std::vector<AgvHint>;
using AllocateAgvsFn = stdx::Expected<AgvHints> (*)(const AllocationProblem&);
[[nodiscard]] stdx::Expected<AgvHints> AllocateWithLookahead(const AllocationProblem&);
```

Extract after tray assignment. Preserve exact input precedence, fixed AGV events, eligible AGV IDs and initial poses. Derive pickup poses from prior tray moves and destinations. Approach rows represent AGV starts followed by activity exits, with tray pickups indexed by activity column. Estimate unmasked approach, carry, lift and transition times. Live masks, reciprocal headings, bay holds, standby and lift contention remain authoritative during planning. Map stable input indices to cloned events because removing pending vertices renumbers them.

Return ranked preferences. Default `AssignAgvs` skips extraction. With hints, apply non-tray roots, compute live arcs and pin as today. Tentatively reserve feasible hinted pairs in rank order and fill with bottleneck. Accept the proposal only if it preserves the baseline round’s match count and unmatched eligible AGV entries. Existing pickup ordering, state replay and emission still decide legality. On a feasibility failure during emission, validation or motion planning, discard the attempt and retry once from the post-tray context. Report malformed hints and internal matcher errors, including with pins. A genuinely infeasible residual can still progress through pins. [Round implementation](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp:561)

## Tray assignment

Accept borrowed const garage state and services as the relocation boundary. Keep `ParkingRequest` and `TrayParkingPlan`, including ordered moves and route footprints. Ship a smaller swap first. The default uses today’s first-goal greedy search. The alternative reserves EV charging stalls by trying one blocker-free ordinary-stall search when the legacy plan would park a non-charging tray at a charger. Share the goal predicate and search, verify the route after final heading resolution, and keep the legacy plan if the probe fails. Measure charging-job delay and charger-blocked jobs on mixed fills, alongside added travel. [Open-space goal rules](/home/jon-gonzales/volley/src/planner/motion_planner/src/tray_path_search.cpp:198)

```cpp
struct StallCandidate {
  bool is_ev_charger;
  bool is_charging_requested;
};
using PreferStallFn = bool (*)(const StallCandidate&);
[[nodiscard]] bool PreferOrdinaryStall(const StallCandidate&);
[[nodiscard]] stdx::Expected<TrayParkingPlan> FindTrayParkingPlan(
    const GarageServices&, const DiscreteGarageState&, const ParkingRequest&,
    PreferStallFn prefer_stall = nullptr);
```

Apply the policy only to destinationless tray-stage parking. Eviction probes, clearing, recursion and job expansion continue through the legacy path. Keep charger choice, cycle checks, heading resolution and DAG emission in their adapters. A terminal stall score would require changing first-goal search semantics. Leave the 30-second blocker penalty fixed.

## Pre-PR evidence and sequence

- **#1155 · SW2-1461.** Remove stage solvers, factories and ROS switches. Keep both stores’ `ValidatePlanEvents`, AGV input-event preservation and the job-index guard. Verify rejected stores leave context intact.
- **New AGV ticket.** Compare baseline, priority-only and ranked AGV hints through actual motion planning on the pending large fill and multi-job fill/drain replays. Track makespan, empty travel, fallback rate and p95 planning latency. Cap search and route queries. Exercise sparse matches, pins plus errors, pickup cycles, held-bay/lift ordering and late failure with clean retry.
- **New tray ticket.** Replay the ordinary-stall policy on Gramercy mixed charging fills and dense Sunrise. Exercise full stalls, recursive carrier changes, eviction, root clearing and final headings. Require a repeatable charging benefit within the planning latency budget.

Select alternatives through constructor injection in tests and replay. Production ROS uses the defaults. Before each PR, require ungated determinism tests, all 106 recordings with `SCHEDULER_CHECK_RECORDINGS=1`, and nightly fill/drain parity. I did not run builds or tests.

The spike changes my earlier recommendation to ship minimum sum. I’d also advance the stall policy ahead of the earlier scored-empty-tray and seven-caller relocation plans. Full placement search, deliberate AGV idling, batch tray assignment, CP-SAT and plugin registration stay out of scope.