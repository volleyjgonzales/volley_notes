Title: [SW2-1309] Charge a flat cost per SIPP step

# What

Safe Interval Path Planning (SIPP) searches for timed, collision-free AGV routes. It adds a penalty to
each traversal and wait for a traversal to discourage routes with many steps. This penalty affects route
selection, not the duration of the emitted motions. Previously, each penalty was 3 s times the number of
steps already taken, making the cumulative penalty grow quadratically with route length. It affected
route selection even when arrival times differed.

With this PR each traversal and wait for a traversal adds a flat 3 s penalty (`kStepCost`) to its
existing cost. The preference for fewer steps remains, but the penalty no longer grows with the number of
steps already taken. Other wait costs, including AGV lift events, are unchanged.

### Scope

Motion planner only: the step and wait costs in `safe_interval_path_planning.cpp`.

The search objective changes, so plans change: five recorded scenarios differ (see Testing). Their full
diffs still need review; the branch does not yet update the recordings.

SW2-1171 rewrites the same search and still charges `kStepCost * parent.GetPredecessorCount()`; whichever
of the two merges second carries the flat cost over by hand.

# Why

On the draft 203_arkona_court layout a stall is reached by riding a bay lift and crossing floors. A
feasible route of about 20 steps carried about 600 s of added cost on top of a few minutes of travel, so
the search reached its 5,000,000-expansion limit with that route still unexpanded and reported no route.
In the Arkona fill at bay readiness ratio 0.5 one rebalance failed this way on every retry (a4 405@90 ->
212@90, 12.7 million states discovered) and the fill stopped at 66 of 123 inserts; the drains at 0 and
0.5 failed repeatedly the same way, each failed search using several GB.

# Testing

- [x] motion_planner and scheduler build with 0 warnings; `prek` and `clang-tidy` pass
- [x] motion_planner tests: 77 pass
- [x] scheduler tests: the assertions pass. With `SCHEDULER_CHECK_RECORDINGS=1`, five recordings differ:
  `BayJob.ReadyForInsert` (reported duration difference: 11.93 s -> 3.94 s),
  `RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay` (11.30 s -> 6.81 s),
  `InsertJob.StallBlockedByAgvEvictedAwayFromRoute` and `RetrieveJob.WithClearWaypoints` (a pose
  heading), `AgvChargeJob.TwoAgvsDistinctChargers` (job order). These are the first reported differences,
  not a complete review or verified total-plan durations.
- [ ] Review all five full recording diffs, update the recordings after approval, and rerun the recording
  comparison.
- [x] Arkona plan requests replayed on the scheduler alone (local replay; the layout is not in the
  repository): the stalled rebalance plans (37 commands); all 7 failing drain requests tried plan (49 to
  301 commands).
- [x] Arkona simulations (local): no search reached the state limit in either run that includes this change. two local runs include this change, on different stacks. The fill at bay readiness ratio 0.5 (m12) completed 123/123 inserts on a seven-commit stack: #1084, SW2-1288, SW2-1290, SW2-1309, SW2-1310 and two test-only commits (a dispatch retry of failed rebalances, and a malloc setting since removed). The fill at ratio 1.0 (m16) completed 123/123 on the full stack, which adds SW2-1311, SW2-1312 and [SW2-1313](https://volleyautomation.atlassian.net/browse/SW2-1313). The 0.5 fill has not been rerun on the full stack. These runs do not isolate this change. Neither run establishes a general search-time or memory bound.

Refs: SW2-1309
