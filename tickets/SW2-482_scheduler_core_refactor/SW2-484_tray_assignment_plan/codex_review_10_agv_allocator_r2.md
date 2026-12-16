### P1 — Before commit

- **Hold the ROS selector.** The report log confirms both beam-4 regressions were successful rebalance plans: `RebalanceParksBlockingTrayAfterEmptyTrayLeaves` went from 326.7 to 387.1 s, and `RebalanceReadiesTwoBaysNearFull` from 325.2 to 335.0 s. Width 1 took the latter to 398.3 s. These exceed the design’s 1% regression limit. The 19 unknown-start skips ran the baseline matcher. [Report log](/home/jon-gonzales/.cache/volley-in-container/logs/20261212-215651-sh.log:11) · [Design gate](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/SW2-484_tray_assignment_plan/pr2_design_final.md:37)
- **The estimate and the live round can both explain the slowdowns.** Extraction uses unmasked travel and collapses non-tray events to precedence. The beam scores that simplified schedule, and the live matcher can accept a higher bottleneck cost or a different ready subset at equal cardinality. Motion planning then pays for occupancy, blocking and shared VRCs. The log contains timings and outcomes, so attributing either run to a specific hint or extraction defect remains unverified. [allocation_extraction.cpp:133](src/planner/scheduler/src/task_planning/agv_assignment/allocation_extraction.cpp#L133) · [preferred_matching.cpp:94](src/planner/scheduler/src/task_planning/agv_assignment/preferred_matching.cpp#L94)
- **Enforce fixed eligibility before pinning and residual matching.** An input-fixed AGV currently gets a soft claim. An on-node pin, missing edge, duplicate claim or fallback can still assign another AGV. Restrict edges for fixed moves, including on retry. If preserving legacy behavior requires deferring that change, skip lookahead for explicit fixed moves. Test a conflicting pin and an unavailable fixed AGV. [matching.cpp:155](src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp#L155)

### P2 — Rework defects

- **Filter before ranking.** An unavailable low-rank preference can suppress a reachable later claim for the same AGV. Check the residual edge before choosing the claim. Also require the filtered result to satisfy more eligible preferences than baseline. With excess ready moves, filtering can swap the ready subset while honoring zero hints. Test both cases and the resulting pickup dependencies. [matching.cpp:149](src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp#L149) · [preferred_matching.cpp:101](src/planner/scheduler/src/task_planning/agv_assignment/preferred_matching.cpp#L101)
- **Use the reciprocal AGV’s actual exit pose.** Initially carried travel now uses the AGV heading, but the next approach still starts at the tray heading. Store the carried AGV’s exit pose separately and extend the reciprocal fixture to two moves. Ordinary pickups still approximate loaded travel when the chosen heading is reciprocal. [allocation_extraction.cpp:116](src/planner/scheduler/src/task_planning/agv_assignment/allocation_extraction.cpp#L116) · [allocation_extraction.cpp:169](src/planner/scheduler/src/task_planning/agv_assignment/allocation_extraction.cpp#L169)
- **Require two successful plans for comparison.** `Compare` can admit a partial result when both variants fail and leave timelines. This did not affect the two reported regressions. Report denominators and distinguish extraction success, applied hints and retry. `ALLOCATED` currently includes runs with zero applied hints. [agv_allocation_report_tests.cpp:161](src/planner/scheduler/test/src/stages/agv_allocation_report_tests.cpp#L161) · [agv_assignment.cpp:766](src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp#L766)

### Round-one disposition

- **Fixed — cardinality guard.** Exact equality, pins-only early return and regression coverage.
- **Fixed — makespan source.** Same-run production timeline with per-variant latency.
- **Partial — retry.** Restarts from clean clones after a changed match. Store validation is split, internal errors can trigger retry, and downstream checks remain outside it. Share one validator and test late failure against the full baseline DAG.
- **Partial — reciprocal pickup.** Initially carried duration and skipped raise covered. Exit pose remains wrong.
- **Partial — fixed assignments and availability.** Explicit moves and bay starts conservatively skip extraction. Fixed eligibility remains soft.
- **Fixed — unreachable tasks.** No fabricated completions. Repositioning and blocked successors have coverage.
- **Partial — second solve.** Pins and AGV membership preserved, redundant solves skipped. Ready-subset and pickup-order coverage remain open.
- **Fixed — default path and clone identity.** Empty-map fast path and multi-round test added. Reported recording parity supplies the baseline comparison.
- **Mostly fixed — build hygiene.** Duration checks and `<utility>` added. Rank now affects matching and needs a direct integration test.

### Measurement surface and cleanup

Keep **one** traced `Scheduler::Plan` overload with a nullable private implementation. Reset the trace on entry and move `{start_time, timeline}` into it after action-graph success. The current timeline copy skews measured latency. Add AGV application/skip/retry and tray-choice counts through optional stage diagnostics. Remove the measurement fields from both `AssignedPlan` and `TrayParkingPlan`. Keep `StallChoice` local to the parking decision. Keep makespan and CSV logic in test support.

Use a fifth constructor argument for injection to preserve existing fourth-argument `{}` calls. Reuse `SharedScheduler` and the duplicate myopic fixture. ROS startup only proves parameter acceptance. Trim narrative comments and the duplicate validation wrapper, use `k_equal_within_seconds`, and mirror the makespan test under `scenarios/`.

### Commit split

1. `feat(scheduler): model agv allocation` — problem, extraction, beam, unit tests, reciprocal YAML.
2. `feat(scheduler): apply agv assignment hints` — preferred matching, assignment state, retry, stage tests, scheduler injection.
3. `test(scheduler): compare agv allocation makespans` — shared trace, scenario helpers/cache, report and makespan tests.
4. **Hold** `feat(scheduler): expose the agv allocator parameter` — selector/factory, ROS wiring/tests, launcher YAML.

Include each target’s CMake hunks with its sources. The split was reviewed statically. Builds and tests were outside this review.