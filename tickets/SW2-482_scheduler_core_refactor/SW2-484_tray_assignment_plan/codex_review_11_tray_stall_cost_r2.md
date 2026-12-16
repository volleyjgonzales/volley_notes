### P1 · Fix before commit

- **Rank only reachable routes.** The costed search uses `BuildImmobileTrayMask`, which ignores AGVs. The subsequent reachability check can reject the winner and skip a reachable runner-up, or validate a detour while retaining the cheaper blocked route for occupancy tracking. Build the costed mask with all other trays and parked AGVs, excluding the carrier and the AGV under the source tray. Check both edges and target vertices, and return the route that was scored. Add a regression with a cheap stall behind an AGV and a costlier clear stall. [blocking_trays.cpp:282](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt-tray/src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp:282)
- **Score the final heading.** The reciprocal-heading shortcut can append a vertex with no connecting edge. The other branch checks edge existence and reachability via any route, leaving the appended edge unchecked. Apply final-heading eligibility during search and use the winning pose and route unchanged. Cover a stall that disallows rotation. [agv_eviction.cpp:341](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt-tray/src/planner/scheduler/src/task_planning/tray_assignment/agv_eviction.cpp:341)

### P2 · Correct the API and measurement

- An empty `StallCostFn` throws at invocation, and a sufficiently large positive fee can overflow signed duration addition. Reject an empty callback and guard travel-plus-fee arithmetic. Use `SearchResult::stats.open_count` on a miss to distinguish budget exhaustion from no feasible stall. [tray_path_search.cpp:291](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt-tray/src/planner/motion_planner/src/tray_path_search.cpp:291)
- `lost_job_count` counts scenarios that go from fully planned to partly planned or failed. It misses losses in already-partial scenarios. Compare executing job GUID sets and count baseline GUIDs absent under each policy. Rerun the report after the routing fixes. [tray_stall_policy_report_tests.cpp:147](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt-tray/src/planner/scheduler/test/src/stages/tray_stall_policy_report_tests.cpp:147)
- **Keep one opt-in trace.** The overload is justified for measuring the real pipeline. Reuse the sibling’s nullable private implementation, reset the trace at entry, and have ordinary `Plan` pass `nullptr`. Today a reused trace retains stale counts on early returns. Put the shared type in `plan_trace.hpp` with optional tray-choice counts, AGV allocation outcome, and makespan duration. Derive makespan from the existing timeline only when tracing. Remove measurement fields from both `AssignedPlan` and `TrayParkingPlan`. Record at the root decision through an optional stage-local sink, with explicit semantics for a failed stage. Keep CSV, aggregation, scenario discovery, and canonicalization in test support. Test success followed by an early return with the same trace. [scheduler.cpp:113](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt-tray/src/planner/scheduler/src/scheduler.cpp:113)

### Round 1 status

- **Fixed** — `MakeStartState` initializes blockers. The reported `-Werror` build passes.
- **Partly fixed** — Unreachable winners trigger legacy fallback. Final-heading validation and candidate filtering still have gaps.
- **Partly fixed** — Negative costs have a distinct error. Budget exhaustion still looks like no stall.
- **Fixed** — Costed search drops blocker-bearing states, eliminating stale blocker history from its ranking.
- **Fixed** — The costed branch adds no tray relocations. Legacy handles relocation.
- **Fixed** — Eviction probes and replans use legacy scoring.
- **Partly fixed** — Retrieval access documents the estimate. It still credits other stall headings and ignores payload orientation when choosing the bay heading.
- **Fixed for parity** — Default recordings reportedly match and a tie case exists. Trial-relocation rollback is moot in the narrowed design.
- **Partly fixed** — `[[nodiscard]]`, public docs, and the direct enum include landed. The branch still lacks the ticketed format.

### Quality and coverage

- Keep policy code in the tray-assignment library. Fold the charger lambda into `stall_policy.cpp` and keep tuning constants private. Pass the callback only to root parking, removing the copy-and-clear from `ParkingRequest`. Keep the root chooser out of the eviction implementation. Rename `ChooseNearestParkingPlan` to `ChooseLegacyParkingPlan` and correct the “travel time alone” log.
- Replace `StallCostNeverAddsTrayMoves` with cases that prove the policy ran and that fallback preserves the legacy move chain. Replace self-derived real-layout rankings with known expected routes. Add one configured-policy test through `Scheduler::Plan`. Extract new fixtures from the oversized suites, use fixture files for YAML, and trim setup narration per the house rules.
- Share scenario discovery with the sibling report and include both policy and allocator in `SharedScheduler`’s cache key.

### Proposed commit split

1. `feat(motion-planner): rank reachable stalls by cost` — `tray_path_search.hpp/.cpp`, search tests and fixtures.
2. `feat(scheduler): apply stall costs to destinationless tray moves` — `blocking_trays`, `agv_eviction`, `tray_assignment` headers/sources, root chooser, assignment tests.
3. `feat(scheduler): configure tray stall policies` — policy sources/headers/tests, `scheduler.hpp/.cpp`, `scheduler_ros.cpp` and tests, `params.yaml`, policy CMake entries.
4. `test(scheduler): report tray stall policy outcomes` — shared trace and sink wiring, scenario support, report test, README and report CMake entry.

The split is dependency-ordered by inspection. I ran no builds or tests.