# PR 2 redesign proposal (2026-12-12)

Inputs: four agent reports (two literature/GitHub surveys, two code maps), draft 1 (`pr2_redesign_draft.md`), Codex critique (`codex_review_6_pr2_redesign_critique.md`). Not yet approved by Jon.

## Principle

Stage API from #1153 stays (`MakeInput` / `Assign*` / `Store*`). Inside a stage: extract -> solve -> emit, and only "solve" is swappable. No stage-level `Solver`.

## PR A = #1155 reworked (SW2-1461): AGV matcher

1. Remove the stage-level injection: both `solver.hpp`, both `solver_factory.*`, `planning_solvers.*`, the two stage ROS switches. `scheduler.cpp` calls the stages directly again.
2. Matcher seam, AGV-local, default behaviour identical (recordings must not change):
   ```cpp
   struct AssignmentProblem {
     const std::vector<uint16_t>& agv_ids;
     const std::vector<TrayMoveIndex>& tray_move_indices;
     const AgvTrayMoveCosts& edge_costs;   // absent pair = forbidden
     std::size_t required_matches;
   };
   using AssignmentResult = stdx::Expected<std::optional<TrayMoveIndexByAgv>>;  // nullopt = no matching
   using SolveAssignmentFn = std::function<AssignmentResult(const AssignmentProblem&)>;
   [[nodiscard]] AssignmentResult SolveBottleneckAssignment(const AssignmentProblem&);
   ```
   `AssignAgvs(services, input, logger, solve_assignment_fn = SolveBottleneckAssignment)`; `Scheduler` owns one callable; pinning stays outside the solver; a solver error propagates even when pins exist (today it is dropped).
3. Second algorithm, opt-in: `SolveMinimumSumAssignment`, ~100 lines in-tree (unit-capacity min-cost flow / shortest augmenting paths; no OR-Tools in the workspace, Boost only). ROS `scheduler.agv_assignment_solver: bottleneck | minimum_sum`, default `bottleneck`, via `solver_names.hpp`.
4. Keep from the current commit: `ValidatePlanEvents` in both stores, AGV store keeps every input event, job-index guard.
5. Tests: port bottleneck cases; objectives differ on `[[6,9],[0,6]]`; sparse infeasibility; malformed solver output; arc-order permutation and stage determinism; failing matcher reaches `PlanResponse` (all jobs error); pins + error vs pins + infeasible; ROS name/default/selection; all recordings with `SCHEDULER_CHECK_RECORDINGS=1`.

## PR B (new ticket): tray relocation contract

Seam at `FindTrayParkingPlan`: problem = tray placements on the pose graph, root tray, immovable ids, forbidden poses, tiered goals; solution = ordered relocations, final pose, route. Charger choice, eviction ordering and final heading stay outside; the eviction cycle check becomes a precomputed flag. Default = today's greedy search (parity); alternative = bounded best-first search over placements (puzzle-based-storage style). Needs the motion-planner search to enumerate goals with costs instead of stopping at the first.

## Not now

Shared assignment type across stages (wait for a second caller with the same contract); empty-tray or stall choice as a matrix (a frozen matrix cannot reproduce the search loop that mutates occupancy); batch tray assignment; whole-plan AGV allocator with precedence (separate interface: moves, precedence, durations in; per-AGV sequences out; travel times only approximate); CP-SAT; plugin registration.

## Where I differ from Codex / open for Jon

- Codex: three PRs (seam, then min-sum, then tray). Proposal: two PRs, with PR A as three commits.
- `Expected<optional<...>>` is two-level; a small result struct with a status may read better. Minor.
- Lexicographic bottleneck (same objective as today, no hash-order ties) is the better candidate for a future DEFAULT; minimum-sum is the better second algorithm to prove the seam.

## Spike results (2026-12-12, local branch `spike/agv-matcher-seam`, uncommitted)

- Seam built: `assignment_problem.hpp` (`AssignmentProblem`, `AssignmentResult`, `SolveAssignmentFn`), bottleneck solver adapted with algorithm untouched, `SolveMinimumSumAssignment` (193 lines, Bellman-Ford augmenting paths, vector-order deterministic), callable threaded `AssignAgvs` -> `AssignmentContext` -> `MatchReadyTrayMoves` (one new parameter, one new member). Builds with 0 warnings.
- Default parity: scheduler 427 tests, 0 failures with `SCHEDULER_CHECK_RECORDINGS=1`.
- With minimum-sum forced: 427 tests, 0 failures, recordings identical.
- Why: of 392 matching problems solved across the suite, sizes are 1x1 158, 2x1 132, 3x1 75, 1x2 12, 1x3 9, 3x2 3, 2x2 3 (AGVs x ready moves). Only 6 have a real choice between objectives, and the two matchers agree on all 392.
- Findings for a production version: cardinality rule is min(AGVs with an edge, moves) and an edgeless move can fail the whole solve; `required_match_count` is redundant for bottleneck; "no matching" vs "no edges" both map to nullopt; solver output is not validated in `matching.cpp` (no bounds check, pinned AGV silently ignored); pins + solver failure still dropped silently (unchanged in spike).
- Consequence: the per-round matcher is rarely a real decision in today's scenarios. A swappable matcher is cheap and safe but will not change plans much; the lever with effect is lookahead across rounds (whole-plan allocator), which is the bigger, approximate-cost interface.

## Tray relocation plan (Codex, `codex_review_7_tray_relocation_plan.md`)

- The problem cannot be ids-and-numbers: it borrows `DiscreteGarageState` and `GarageServices` (exporting collision legality would be 1-7 MiB per layout). Contract = plain request fields + borrowed garage; plain solution.
- Five callers of the parking search (stage, eviction x2, root-path clearing, greedy recursion, two in job expansion); adapters stay for eviction and clearing.
- Greedy default needs no motion_planner change; the alternative needs a new single-source costed query in `tray_path_search`.
- Commit plan: spike successors (1-2 h) -> extract greedy behind the contract (~120 lines) -> thread callable (~150 lines, 10 files) -> costed enumeration (~150) -> bounded placement search (~300, riskiest).
- Surprises: trial moves attach/detach carriers; recursive requests reset overlap/stash defaults and lose route footprints; root vs blocker fallback tiers differ; final heading copy appends a vertex without re-search; parity depends on std::set order and heap ties; 5M expansion cap is per inner query.
