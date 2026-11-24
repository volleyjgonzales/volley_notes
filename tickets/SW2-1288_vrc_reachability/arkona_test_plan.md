# Test plan: test Arkona at ratios 0 / 0.5 / 1.0 and fix what stops it (draft, 2026-11-18)

Jon: "test and try to fix issues as much as possible; you can stack and create tmp branches to test with
a branch with all the patches."

## Ground rules
- Work only on local `test/*` branches. Local commits allowed there (one commit per fix, so each fix can be
  lifted into a real branch tomorrow); nothing pushed; real branches (#1084, SW2-1288, SW2-1290, SW2-1287) untouched.
  No Jira, PR, Slack or GitHub writes.
- Every code change: format, build (0 warnings), scheduler suite with SCHEDULER_CHECK_RECORDINGS=1, tidy, before any
  sim run. Recording changes are reviewed one by one and listed in the morning report, never blanket re-recorded.
- Sim harness: run_one.sh (stale-process abort, memory stop below 8 GB available, stall stop after 20 min without
  progress, plan capture via `ros2 bag record --services /scheduler/plan`, recorder stopped with SIGTERM, fixed wait).
  One sim at a time. After each run: confirm no ROS process is left.
- Evidence labels on every result: measured / replayed / inferred / not tested.

## Base
`test/arkona-base` = #1084 (bb67b8c7d) + SW2-1288 (a) 59ff8c302 + SW2-1290 e40e7afde (cherry-picked, committed
locally). No stash. Build all 36 sim packages.

## Phase 1: baseline matrix on the three fixes (~6 runs, up to ~90 min each, stops early on stall)
Order (easy first, so early fixes get validated sooner):
1. fill ratio 0      2. fill ratio 0.5      3. drain ratio 0      4. drain ratio 0.5      5. fill ratio 1.0
6. drain ratio 1.0
- Fill: Jon L's 203_arkona_court_full_trays scenario with the ratio edited, 123 arrivals.
- Drain: Jon L's 203_arkona_court_115_loaded scenario with the ratio edited, 115 retrieve requests.
- Progress metric: fill = bay insert_verified count; drain = completed retrieves (identify the log line first).
- Pace reference: previous runs where available; otherwise the stall guard.

## Phase 2: fix loop (in priority order; each fix on top of the base as its own commit on `test/arkona-fixes`)
A run that stops is classified from its log and the captured plan request (replayed on the scheduler alone):
1. Dropped job ("Failed to plan ... Job was not retained"): dispatcher requeues failed INSERT and REBALANCE the way
   retrieves are requeued, under the same retry limit (SW2-1273's proposal + INSERT). Unit test in dispatch_tests.
   First check whether that alone recovers the observed stalls (the ratio-0.5 stall recovered with one manual
   rebalance).
2. Memory growth: replay one state-limit request three times on the scheduler alone, record RSS before / after each /
   a minute later. If memory is not returned, release it after an oversized search (malloc_trim or equivalent) and
   re-measure. No horizon, no cap.
3. Ratio 1.0 blocker: one experiment with the stash allowed on the VRC approach (exclusion narrowed to stops),
   judged by whether the fill completes, not by one request planning. Reported as an experiment, not a fix.
4. Any new failure class: capture, replay, diagnose; fix only if small and clearly correct; otherwise document.
After each fix: rerun the run(s) it should unblock, then continue the matrix.

## Stop conditions
- Memory guard fires twice on the same failure class with no fix available: stop that ratio, move on.
- A fix needs a design decision (anything beyond the three classes above): document, do not build.
- By ~06:00 local: stop starting new runs; write the report.

## Morning report (one file + short message)
- Status table per run (ratio, fill/drain, code, inserts/retrieves completed, how it ended, evidence level).
- Each tmp fix: what it changes, tests, which runs it unblocked, recording changes.
- Open items and the three-line message for Jon L.
- Cleanup state: branches, staged install files, artifacts, no processes left.

## Parent review applied (2026-11-18)
- Settle with Jon first: (a) local commits on test/* only via `volley-in-container git commit`, never on jmg/SW2-*,
  no amend/rebase of the three reviewed commits, no push; (b) machine kept awake, no other session uses the checkout
  or container until done; (c) dry-run one full cycle (build, test, short sim, test-branch commit) while Jon is present. If
  anything is denied: stop that item, no workaround.
- Order: fill 0.5, drain 0.5 (most informative), then fill 0, drain 0; ratio 1.0 last (fill known to stall; rerun only
  after a fix aimed at it; drain 1.0 once). Drain scenario starts prefilled, so order within a ratio is free. After a
  fix rerun only the runs it targets plus one control.
- Guardrails: one change per test-branch commit with its test; build + suite (recordings) + tidy before sims; red suite after
  one attempt -> revert and record; ~2 h time box per item; new classes: diagnose and write up, implement at most one
  small one; never re-record (list diffs with the command). Dispatcher requeue: only "failed INSERT/REBALANCE stays
  queued and is retried" with a bound/backoff; more -> write design. Everything tonight is "experiment" except the
  three reviewed commits.
- Memory: measure 3x (RSS before/peak/+1 min); if not returned, malloc_trim(0) after an oversized search as a tmp
  experiment with numbers; if it is returned, find what retains memory first.
- Drain metric: count RETRIEVE jobs reaching success in dispatch job reporting, calibrated on Jon L's drain log (28);
  inserts calibrated on his fill (16).
- Stop early: container down/restarted; available memory below 8 GB twice in a row (the stop means "less than 8 GB
  available", not a ceiling: the scheduler alone holds ~14 GB); disk filling (check before each run, prune extracted
  bags); leftover processes after cleanup; checkout/branch not as left; two consecutive harness failures.
- Morning report: run table with test-branch commit and evidence; per fix change/test/suite/runs changed; branch map and
  checkout state; push/PR proposal only; artifact locations and cleanup.

## Execution log
- Branch test/arkona-base: main 5511e291b + bb67b8c7d (#1084) + 36eb71823 (= 59ff8c302) + ff60ac50f (= e40e7afde);
  host `git cherry-pick --no-commit` + `volley-in-container git commit`. 36 packages built (0 warnings), suite 154/0.
- Harness: artifacts/sw2_arkona_test/{run_one.sh,run_matrix.sh,record_plans.sh}; built_head stamp; per-run code.txt
  (branch, head, built head, scenario hash, status); caps fill 45 min, drain 60 min; stops as in the review.
- Counters calibrated on Jon L's logs: fill insert_verified = 16; drain 'awaiting_vehicle_retrieval' -> 'vehicle_gone'
  = 28 (= his CSV SUCCESS 28). Note for the report: each drain starts from its own prefilled state (115 loaded trays),
  not from the end of the fill at that ratio.
- Dry run (5 min fill 0.5): 9 inserts, 13 GB RSS, bag flushed, leftover=[], no prompts.
- Matrix started (Jon's go after parent review): m1_fill05, m2_drain05, m3_fill00, m4_drain00, m5_drain10.
- 04:02 UTC: fill cap 45 min was too short (rate 1.8/min -> full fill ~68 min; the 13-min estimate was wrong). m1 left
  running to its 45-min cap; matrix loop restarted after m1 with cap 90 min for m2-m5, plus m6_fill05_full (fill 0.5,
  90 min) to see past m1's cut-off (~80 inserts, where the earlier ratio-0.5 run ran out of memory).
- 04:30 UTC parent review of m1: clean (0 failures vs #1084-alone's transient failures and SIPP searches) but stopped
  at 67, short of the earlier failure point (77-80). End-of-run slowdown explained: 04:16:44 b2 ready and awaiting the
  next patron; patron arrived 04:20:30 because events use wait_for_job_completion and the previous INSERT (a4 + t210,
  several VRC trips to floors 2-3) took ~3.75 min. Longer jobs to farther spots, not planning slowness; no charging.
- Queue reordered: m6_fill05_full (cap 120) right after m2, then m3, m4, m5 (90). Status table gains the b1/b2 split.
- Measured rate for future caps: fill 0.5 ~1.8/min early, ~1.5/min by 67 inserts (full fill ~80+ min).
- Post-run: planning time per call from each plans_bag (min/median/max per 5 min); sim time vs wall (RTF) if available.
- m2 drain 0.5 (04:23-04:57 UTC): 28/115 retrieves (b1 27 / b2 1), steady 0.8/min, 0 failures until 04:54; then one
  RETRIEVE (call 33 in m2's plans_bag) failed 9 times, every ~26 s: SIPP n_closed=5e6, n_discovered=8,581,525, tray
  (collision 2) 122@90 (f1) -> 506@90 (f5), "CHUGG failed"; nothing dropped. RSS 21 -> 35 GB over the 9 searches
  (~1.5 GB each, never returned); memory guard stopped the run at 7 GB available. Same count (28) and same ending
  (OOM) as Jon L's drain, now with all three fixes. State (call 33): b1 empty ready to retrieve, VRC 1 at f2; b2 holds
  t323 + a3 (held, VRC 2 unusable); 506 holds t506 (payload) at the start; free parking per floor 2/2/3/1/1.
  Infeasible chain through the only usable VRC; cause of the timing infeasibility not yet traced.
- Queue: m6_fill05_full running; then memtest.sh (call 33 replayed 3x on one scheduler, 60 s apart, RSS every 2 s ->
  artifacts/sw2_arkona_test/memtest/), then m3 fill 0, m4 drain 0, m5 drain 1.0 (90 min each).
- m6 fill 0.5 (from 04:58 UTC): 75 inserts by 05:53:05 (3 / 72), then REBALANCE dropped twice (05:53:36, 05:55:43; SIPP
  limit, unloaded AGV 333@90 (f3) -> 202@90 (f2), CHUGG failed, "not retained"); both bays ready to retrieve from
  05:54:47; stall. Earlier transients: 05:05:24 pre-motion t131 -> 264 (2 attempts, recovered); 05:22 SIPP limit twice
  on unloaded same-floor move 231@-90 -> 225@-90 (recovered). RSS 14 -> 24 GB over 6 limit searches.
- 06:00:28 UTC one manual rebalance (ros2 service call /central/rebalance_garage, domain 85; logged in
  m6_fill05_full/manual_actions.log): planned, b2 readied, insert 76 at 06:00:46. MEASURED: a later retry of the dropped
  REBALANCE succeeds; the stall is the dispatcher dropping it. Supports fix-loop item 1 (requeue with a limit).
- 06:11 m6 ended by hand at 76 (stalled again: third dropped REBALANCE; pattern established).
- Memory test (memtest/, after fixing the runner's missing output folder; first attempt kept as memtest_failed_nodir):
  m2's call 33 replayed 3x on one standalone scheduler, 60 s apart: each SAME (CHUGG failed; SIPP n_closed=5e6,
  n_discovered=8,581,525), RSS flat at 7,063 MB, VmHWM unchanged at 7,679 MB (table load). MEASURED: the failed search
  does not hold GBs in the standalone scheduler. In sim-central the same request grew RSS ~1.5 GB per failure. The
  earlier "~400 B/state, ~5 GB per search" was an inference from process growth and is withdrawn.
  Candidates: glibc per-thread arenas in the multi-threaded component container; or per-failed-plan retention in
  another node (dispatcher / execution state). Test 1 queued: m7_drain05_arena2 = m2 rerun with MALLOC_ARENA_MAX=2
  after m5.
- m3 fill ratio 0: 0 inserts after 8+ min, ended by hand. By design of the harness: scenario patron_arrival_event.py
  waits for a bay in STATE_READY_TO_INSERT; ratio 0 keeps every bay ready to retrieve; in AUTO the dispatcher rejects
  the manual transition to insert. A ratio-0 fill never starts. Needs Jon's decision on what "support ratio 0" means for
  inserts (on-demand transition when a patron arrives, or operator action). Not a planner failure.
- m4 drain ratio 0: clean to 14 retrieves (b1 14 / b2 0, ~0.8/min), then from 06:44:38 one RETRIEVE retried 11x
  (+2 REBALANCE), each SIPP n_closed=5e6 / n_discovered=8,503,261: payload tray (collision 5) 220@90 (f2) -> 331@90
  (f3). RSS 14 -> 32 GB, 10 GB available at 06:50; memory guard about to stop it. Same pattern as m2 (drain 0.5).
- m4 drain ratio 0 ended by the memory guard at 39 retrieves (b1 39 / b2 0); stuck retrieves recovered on retry
  (14 -> 39), but each SIPP-limit retry grew sim-central (16 searches, 14 -> 35 GB).
- m5 drain ratio 1.0 (07:17-07:54 UTC): 31 SUCCESS / 84 ERROR in events.csv (all 115 processed). From ~retrieve 30
  every RETRIEVE plan failed pre-motion validation (unloaded cross-floor AGV moves a2 227 -> 327, a1 125 -> 227 / 327:
  both BLifts ready to insert, both VRCs held); the dispatcher's retry limit turned them into ERROR. No SIPP-limit
  searches, memory flat 14 GB. Note: exercise_sim_events ends by killing every "ros-args" process in the container.
- m7 (drain 0.5, MALLOC_ARENA_MAX=2) started ~07:55 UTC.
- m7 drain 0.5 with MALLOC_ARENA_MAX=2 (confirmed in sim-central's /proc/<pid>/environ), started 07:55 UTC:
  RSS 11 GB at start (m2: 18 GB at the same elapsed time); at 08:40 UTC 31 retrieves, 18 SIPP state-limit searches,
  RSS 12 GB, 30 GB available (m2: 9 searches -> 35 GB, memory guard at 28). MEASURED: the memory growth in sim-central
  is glibc per-thread malloc arenas in the multi-threaded component container (the standalone scheduler showed no growth
  for the same searches). Fix candidates (small): set MALLOC_ARENA_MAX for the central process (launch/deployment env),
  or malloc_trim(0) after an oversized search. The horizon/cap redesign is not needed for the OOM.
- m7 ended 09:25:43 UTC at the 90-min cap, 50 retrieves, memory flat (~12 GB).

## Fix loop (test/arkona-fixes, from test/arkona-base ff60ac50f)

- 2ff7bccaa fix(launcher): `additional_env={"MALLOC_ARENA_MAX": "2"}` on the central containers (sim_nodes.py
  central_sim_nodes, central.launch.py central_nodes). Launcher builds; confirmed in the m8 sim-central environ.
- 7a70ae6d7 fix(central): a failed REBALANCE_GARAGE plan is requeued like a RETRIEVE (dispatch.cpp ERROR branch),
  bounded by kMaxRequeueRetries (10), counted the same way. Why: m6's 3 dropped rebalances left bays unready; in a fill
  no new insert arrives to queue another rebalance, and the idle trigger fires once per idle episode, so the garage
  stalled; a manual rebalance recovered it. Test DispatchTests.FailedRebalanceJobRequeuedUpToLimit (pending after 1
  failure, dropped after 20); fails without the fix, dispatch_tests 21/21 pass, tidy 0 findings.
  Not changed: INSERT still requeues only while a charging AGV may be in the way (no INSERT drop seen in m1-m7).
- Harness note: the matrix must run inside the container (`volley-in-container sh 'bash .../run_matrix.sh ...'`);
  a host launch fails with "setsid: failed to execute ros2". run_matrix.sh now takes EXPECT_BRANCH from the env.
- m8_fill05_fixes (fill 0.5, cap 120) started 09:42:38 UTC; m9_drain05_fixes (drain 0.5, cap 90) follows.

## m8 stall: root cause (replay, 2026-11-19 ~10:50-11:10 UTC)

- m8 fill 0.5 (test/arkona-fixes 7a70ae6d7): 66 inserts clean in 40 min, then stalled: one REBALANCE_GARAGE
  failed identically on every retry (a4 unloaded 405@90 -> 212@90, SIPP n_closed=5e6, n_discovered=12,720,515);
  dropped after 10 retries; stall guard ended m8 at 10:47:44. m9 (drain 0.5) stopped at Jon's request at 10:50.
- Replay of plan 134 (artifacts/sw2_arkona_test/m8_replay/, standalone scheduler, staged layout, ratio-0.5 params)
  reproduces it exactly. Scratch diagnostics on SIPP failure (not committed):
  - reachable space is tiny: 338 vertices, 783 directed edges; but 11,446,343 distinct (edge, start time) states.
    Max path length 21. The state key (exact movement times + num_predecessors) prevents any dominance pruning.
  - the goal 212@90 is always safe for AGV id 3 (no constraint; t212's legs do not block an AGV at 212 per the
    collision table). Earlier "goal closed forever" reading was my overflow of Timepoint::min() - init; withdrawn.
  - a valid 21-step path to 212 WAS discovered (405 -> ... -> 411 -> VRC 337 -> 237 -> ... -> 251 -> 212,
    arrival 165 s) but never expanded (closed=0).
  - Cause: kMagicPredecessorCost = 3 s * parent.GetPredecessorCount() added per step (safe_interval_path_planning.cpp
    469, 543; Gunther 2024-11-15 "avoid lots of agv bouncing"). The penalty is quadratic in path length: this path
    pays 3*(0+..+20) = 630 s on 165 s of travel, so A* expands every time-variant of shorter paths first, and the
    exact-time state key makes those effectively unbounded.
- Experiments (replay only):
  - drop num_predecessors_ from SippState::operator==: no change (12,720,389 discovered).
  - kMagicPredecessorCost = 0: plan 134 plans (37 cmds).
  - flat penalty (3 s per step, not multiplied by the count): plan 134 plans (37 cmds); 133 plans by another route
    (18 cmds); 145 unchanged (CLEAN_GARAGE "no AGV has a cost for any tray move": separate, AGV assignment).
  - flat penalty on m7's drain failures (plans 31, 33, 49, 51, 74, 76, 91, all "CHUGG failed"): all 7 plan
    (301/295/129/120/59/49/213 cmds), 0 SIPP failures.
- Conclusion: the 5 M-expansion failures on Arkona (fill rebalance and drain retrieves) are feasible moves lost by the
  search's quadratic path-length penalty plus the time-exact state key, not infeasible task assignment.
- Flat penalty, suite: motion_planner 77/77 pass. scheduler with SCHEDULER_CHECK_RECORDINGS=1: 154 tests, 5 recording
  diffs, no assertion failures (ctest counts the 4 binaries again, "9 failures"):
  AgvChargeJob.TwoAgvsDistinctChargers (job order 1001/1002), BayJob.ReadyForInsert (duration 11.93 -> 3.94),
  InsertJob.StallBlockedByAgvEvictedAwayFromRoute and RetrieveJob.WithClearWaypoints (pose 22 heading 180 -> 0),
  RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay (duration 11.30 -> 6.81). Not re-recorded; not inspected
  beyond the first diff line.
- Fix branch jmg/sipp-flat-step-cost @c2fac3837 (from main 5511e291b, local, no ticket yet): kMagicPredecessorCost
  (3 s x predecessor count) -> kStepCost (flat 3 s per step and per wait). Recordings NOT updated: the 5 diffs above
  are expected on that branch until Jon reviews them. Cherry-picked onto test/arkona-fixes as 6edc9f45e; build clean,
  tidy 0. m10_fill05_flat (cap 120) and m11_drain05_flat (cap 90) started ~11:12 UTC.
- Follow-ups noted: num_predecessors_ is now unused in cost but still in SippState::operator== (inflates the state
  space for no purpose); SIPP has no dominance by safe interval; CLEAN_GARAGE "no AGV has a cost for any tray move"
  (m8 plan 145); revisit the rebalance requeue (retries an unchanged state).

## m10 (flat step cost) result and open-space failure (2026-11-19 ~11:13-12:50 UTC)

- m10 fill 0.5 on 6edc9f45e: 89 inserts (best fill so far; m1 67, m6 76, m8 66), 0 SIPP-limit searches, 0 failed
  plans until 89, RSS flat 13 GB. Then two INSERTs dropped "Failed to find open space for t311" (b2) and t302 (b1);
  stopped by hand at 12:35 at Jon's request; m11 held.
- Replay of plan 172 (artifacts/sw2_arkona_test/m10_replay/) reproduces it. State: 123 trays (88 loaded, all
  L15_00in payloads), 123 parking nodes; 115 trays on parking, 7 LOADED trays stashed on aisle waypoints
  (t101 265, t122 419, t125 412, t127 166, t131 421, t230 266, t508 518), t311 in b2; 8 parking nodes free, 7 of them
  fit t311 (123, 201, 202, 203, 210, 311, 405).
- Scratch logging (tray_assignment.cpp, uncommitted): t311's search commits to one target, 405@-90, blocked by t104
  (406); t104 -> 404, blocked by t125 (stashed on 412); t125 -> 311 with 4 blockers; the recursive root search for
  t125 finds nothing (its parents t311/t104 are immobile), so the whole chain fails. No other free spot is tried.
- Clean garage never ran after the start: dispatcher GarageDirtiness() = trays on waypoints / waypoints = 7/110 = 0.064
  < garage_dirtiness_threshold_ratio 0.10 (needs 11 stashes on Arkona), and it is checked only when active jobs empty.
  A CLEAN_GARAGE request built on plan 172's state fails the same way (t101 -> 405 via t104 -> t125).
- Reading: stashes of blocking trays (tier-2 waypoint stash) accumulate in the aisles and are not returned before
  they jam the open-space search; the search is greedy (one destination per level, no backtracking to other free
  spots). Threshold is a launch arg: `garage_dirtiness_threshold_ratio:=<x>` (sim_nodes.py), default params.yaml 0.10.
- Jon (12:50 UTC): fix the search/task assignment first; lowering garage_dirtiness_threshold_ratio is not realistic,
  discarded.
- Prototype (scratch on test/arkona-fixes, uncommitted): ResolveBlockingTrays falls back to another destination when
  no blocker of the chosen one can be resolved (adds the target to illegal_poses with the root footprint, resets
  working_state / required_moves / seen_arrangements, re-searches). Replays: plan 172 plans (265 cmds, ~0.2 s tray
  assignment); 168 SAME (61); 177 passes tray assignment, fails pre-motion validation (a1 127 -> 232, both VRCs held:
  SW2-1287 class, state exists only because 172 failed); synthetic CLEAN_GARAGE on 172's state: "Failed to get the
  topological ordering while ordering AGV moves". SW2-1252 (#1085) keeps the same loop; the change ports directly.
  Design sent to the parent session for review.
- Parent review of the fallback (13:00 UTC): diagnosis agreed. Changes asked: (1) keep failed destinations in a local
  excluded_destinations map merged only into the root search; illegal_poses leaks into blocking_tray_illegal_poses
  and the recursion, and `[v] =` overwrote existing entries (done, scratch); (2) one search budget shared by the whole
  top-level call, sized from measurement; consider falling back on the cycle exit too (ask Jon); (3) reset is correct;
  (4) do not accept 265 cmds unexamined; (5) raise with Jon: clean-garage may fail on this state ("topological
  ordering"), and a failed INSERT still leaves the tray in the bay. Staging: branch from main, strip DIAG, two tests
  (dead cheapest destination; all dead within budget), SCHEDULER_CHECK_RECORDINGS=1.
- 265-cmd plan for 172: 18 tray pickups, critical path 1519 s, VRC 1 commanded 271 s, VRC 2 60 s (normal insert
  168: 4 pickups, 502 s). Forcing each of the 7 fitting spots (scratch VOLLEY_DIAG_EXCLUDE_NODES) gives the SAME
  265-cmd plan every time: the loop retargets the root tray after each blocker move (t311 ends on 231, a spot freed by
  the chain), so "candidate destinations" are not separable at depth 0 this way.
- Full m10 replay with the fallback build (179 requests, timestamped) running for search counts and SAME/DIFFERENT.
- Search counts (full m10 replay, 179 requests, fallback build): root searches per plan median 1, max 27 (170/171/172),
  max 20 for plans without a fallback; fallbacks only in 170-172 (1 each) and 175-177 (3 each). Budget chosen:
  kMaxRootSearches = 100 per top-level call, shared through ResolveRequest::remaining_root_searches.
- Clean version on jmg/open-space-destination-fallback (from main, UNCOMMITTED; diff saved in the session scratchpad as
  open_space_fallback_final.diff): local excluded_destinations, shared budget, reset on fallback, and NO waypoint
  stash once a destination was excluded. Without that last rule the fallback turned Jon's
  RetrieveJob.RejectsRetrieveThatStrandsItsTray (b183861b4) into a waypoint stash at 3@180 (175_e82nd) and accepted
  the retrieve; with it, scheduler suite 147/147 pass with SCHEDULER_CHECK_RECORDINGS=1, no recording changes.
- Same diff applied uncommitted on test/arkona-fixes (one conflict with #1084's immobile merge, resolved): full m10
  replay 173 SAME, 170-172 now plan (313/313/265 cmds), 175-177 pass tray assignment and fail pre-motion validation
  (both VRCs held; state only exists because 172 failed). Tests for the fixture cases not written yet.
- Jon (13:10 UTC): yes to the cycle-exit fallback; get parent review; keep each solution piece on its own branch, Jira
  tickets only once a combined solution works.
- jmg/open-space-destination-fallback (from main, uncommitted): cycle exit now also falls back (one lambda
  try_another_destination at both exits). Suite 147/147 with recordings, no changes. Diff v2 in the scratchpad
  (open_space_fallback_v2.diff); sent to the parent session for review.
- Parent review 2 applied: budget as `int& remaining_root_searches` parameter through
  ResolveBlockingTraysWithinBudget / FindBlockingTrayResolution (public ResolveBlockingTrays unchanged), WARN once when
  spent, INFO when the search ends after giving up on destinations; the no-stash rule set in try_another_destination
  (resolve_request.is_waypoint_stash_allowed = false; recursion requests do not copy it). Fallback plans 170-172 drop
  trays only on Parking (18-20 drops each), no waypoint stash, so blocker stashes need no extra rule for now.
  Per-candidate table: forcing candidates is not separable (loop retargets after each blocker move; all 7 forced runs
  give the same 265-cmd plan).
- Committed (Jon: each piece on its own branch): jmg/open-space-destination-fallback 977b75159 (from main; suite 147/147
  with recordings, motion_planner 77/77, tidy 0). Cherry-picked onto test/arkona-fixes as 95ef13118 (clean); full m10
  replay 173 SAME, 170-172 plan. m12_fill05_fallback (fill 0.5, cap 120) started ~13:13 UTC.
- Tests still to write: dead cheapest destination (from ReturnsWhenBlockingTraysCycle + a reachable free stall), and
  an assertion that RejectsRetrieveThatStrandsItsTray fails by running out of destinations, not budget.

## m12: first complete fill (2026-11-19 13:13-14:53 UTC)

- m12_fill05_fallback on test/arkona-fixes 95ef13118 (#1084 + SW2-1288a + SW2-1290 + MALLOC_ARENA_MAX=2 + rebalance
  requeue + flat SIPP step cost + open-space destination fallback): **123/123 inserts, events.csv 123 SUCCESS**, in
  100 min (13:13:10 -> 14:53:34). 0 dropped jobs, 0 SIPP-limit searches, RSS flat 13 GB. Final stretch 117 -> 123 in
  ~7 min (14:46 -> 14:53).
- 5 failed plans, all "Failed to get the topological ordering while ordering AGV moves" (14:30:45 INSERT b1 +
  REBALANCE, retried and planned; 14:45:20 REBALANCE, requeued once by the requeue fix, then planned).
- Fallback: 3 cycle exits (t234, t103, t210), each "No open space ... after giving up on 1 destinations": no live
  fallback success; m12 avoided the t311 jam rather than resolving it. Positive fallback evidence = m10-bag replay.
- Ordering failure dated: present on the base stack ff60ac50f in m7 (26x), absent m1-m6/m8-m10. Parent: the cycle
  is added inside AssignAgvs (AssignTrays checks acyclicity at tray_assignment.cpp:476); suspects agv_assignment.cpp
  84/614/722, first 614 (OrderArrivalAfterPriorOccupant). Fix shape: checked EventDag entry naming both events, each
  rule decides fail vs skip; bring Jon the dumped cycle first.

## Fallback success-case test: search so far (2026-11-19 ~15:00-15:20 UTC)

- Jon: add missing tests (keep CI time in mind: stay on layouts each binary already loads), fix the ordering error, skip
  the requeue rework, delete MALLOC_ARENA_MAX (reverted on test/arkona-fixes as 561d27d2b; it was exercised in m7/m8,
  not needed since the flat step cost), next sim at ratio 1.0, parent review on each step.
- Sweeps (artifacts/sw2_fallback_tests/): with-fix vs without-fix (rebuilt, and a kept nofix binary + lib):
  175_e82nd five_retrieved / full_garage, one tray removed, single retrieves: 93 variants, 0 outcome differences.
  5675_pecos_combined busy_garage_car_in_bay_7_charger_14_enabled, each stall made the free one (P24 disabled or
  enabled), INSERT b7: 16 variants, all plan both ways, 0 fallbacks. tiny_lot too small (every route crosses a stall).
- Conclusion: the existing small layouts do not reach "nearest destination's blocker is dead, another fits".
  Candidate: a purpose-built test layout (tiny, cheap table): Bay 1 - W2 - W3 - A (dead end) and W2 - W4 - C (longer);
  a large loaded tray B at W3; A and C too small for B, both fit the root tray R (car in the bay, INSERT). Greedy picks A
  (blocked by B, B has no space) and fails; the fallback excludes A and parks R at C.

## Ordering error ("Failed to get the topological ordering while ordering AGV moves"), 2026-11-19 ~15:30 UTC

- Jon: skip the fallback success test (use the m10 replay as evidence); fix the ordering error; next sim ratio 1.0.
- Reproduced by replay (artifacts/sw2_arkona_test/cycle_replay/): m12 plans 197, 229; m7 plan 126; synthetic CLEAN
  m10_replay/req/plan_0901. Scratch diagnostics on test/arkona-fixes (uncommitted) log when an unchecked AGV-assignment
  edge closes a cycle, with the loop path.
- Plan 197 loop: T123 (a1, 127 -> 125) -> a4 move_to_tray 127@-90 -> 119 -> a4 raise -> T119 (-> bay 2) -> a4 lower
  -> [OrderArrivalAfterPriorOccupant] a1 move 122 -> 127 -> a1 raise -> [ChainAgvEvent] T123. The first edge is
  OrderAfterTraysOnPath: a4 starts at 127@-90 under t123 and its path first rotates to 127@90; the loop starts at
  path_index 1 and skips only the tray's node, so the start node repeated by the rotation counts t123 (the tray a4 is
  parked under) as on its path. Skipping agv.pose.node_id too fixes 197 (plans, 102 cmds).
- Plan 229 loop: T221 (a1) -> a1 move 223 -> 222 -> raise -> T223 -> lower -> a1 move 220 -> 226 -> raise -> T221:
  a1 is chained to do T223 before T221 while an edge already orders its trip to t223 after T221: the AGV's job order
  contradicts the DAG. 126 (m7) and 901 also still loop (ChainAgvEvent and OrderArrivalAfterPriorOccupant edges).
- Plan 229's edge is also OrderAfterTraysOnPath (t221 at 226 on a1's nav path to t223). Rule origin: 117a223fa
  (#686, ported from jra/SW2-106 #668): order a bare AGV's trip after every tray on its unmasked nav path, so
  SanityCheckEvents does not reject "Cannot find path". Arkona table: only 20 of 510 TRAY_LEGS poses block any AGV pose.
- Experiment B (scratch): order after a tray only if TRAY_LEGS at its pose collides with the AGV at the path pose. All
  4 loopers plan (197: 91, 229: 192, m7 126: 163, synthetic CLEAN: 517). Full replays (~20 min, too long; sample next
  time): m12 241 req: 235 SAME, 3 failures now plan, 2 changed, 1 regression (126: CHUGG failed); m7 159: 78 failures now
  plan, 22 changed, 2 regressions (20, 71). Without B the 3 regressions plan, so B causes them (pose-only check misses
  legs that block edge travel). Next options sent to the parent for review: B' (pose + edge check), C (masked nav
  path), D (614 departure). Jon: review first, then decide.
- m12's code pinned as branch test/arkona-m12-fill05 (95ef13118) so the 123/123 fill can be rerun: switch to it,
  `volley-in-container build launcher scheduler central`, stamp built_head, then
  run_matrix.sh m13_...:fill:05:120 with EXPECT_BRANCH=test/arkona-m12-fill05 inside the container. The staged
  Arkona layout/scenario/events in install/ must stay in place (a rebuild of site_config/scenario replaces them).
- Option C (Jon chose it): jmg/agv-trip-order-after-blocking-trays fc44cbe01 (from main): skip tray-order edges when a
  route exists past the parked trays (mask as ValidateMoveDestinationAndPath builds it, target tray and all AGVs
  ignored); else today's rule plus the start-node skip. Suite: 1 recording differs,
  RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay: 179 -> 178 cmds, span 1343.3 -> 1236.8 s, same per-AGV
  counts, all 4 jobs executing (not re-recorded). tidy 0. Cherry-picked onto test/arkona-fixes as 3a7e518f6.
- Tier 1 (7 requests): C plans all 4 loopers (197: 91, 229: 192, m7 126: 163, CLEAN: 517) but the 3 regressions stay
  (m12 126, m7 20, m7 71: CHUGG failed; e.g. a4 235@90 -> 128@90 SIPP 5e6 / 12.66e6 discovered). The dropped edge
  made the trip wait until the route's tray moves were done; without it SIPP must plan a long wait and drowns (the
  time-exact state key). Start-node skip alone (A): 197 plans; 126/20/71 plan (71: 74 vs 73 cmds); 229, m7 126 and CLEAN
  still loop.
- Jon (16:15 UTC): switch to the reviewer's plan. Option C reverted on test/arkona-fixes (6b2aa3f03), kept on
  jmg/agv-trip-order-after-blocking-trays fc44cbe01. Start-node fix alone: jmg/agv-trip-start-node 06070078e (from main):
  suite 147/147 with recordings, no changes; tidy 0. Cherry-picked onto test/arkona-fixes as d2f811322, built, stamped.
  Spot-check: 197 plans; m12 126 and m7 20 SAME; m7 71 plans (74 vs 73 cmds).
- Start-node test search: sweep (artifacts/sw2_fallback_tests/sweep_start_node.py) over 175_e82nd and pecos_combined
  states with AGVs under trays, single and paired retrieves, AGV heading as is or flipped: main never loops, 0 outcome
  differences. No checked-in layout has multi-heading or reciprocal stalls (Arkona neither; its 127@-90 -> 127@90
  step is the AGV reversing its pose heading in place). OrderAfterTraysOnPath is private; a stage test would have
  to steer AGV assignment into giving the parked AGV another pickup while another AGV moves its tray.
- Reviewer: ship the start-node fix without a new test (needs AGV under a tray moved by another AGV, sent elsewhere on a
  route that starts by reversing in place; no checked-in layout produced it); PR says so plainly; option of a unit-tested
  free function for the path-node filter only if Jon asks.
- 15-min check, m12 plan 126 under C (scratch): the failing trip is 506@90 (f5) -> 326@90 (f3); SIPP discovered 43
  poses on floor 3 but never the goal (goal reached=0), 14.4e6 discovered. Unreachable at the trip's new place in the
  order (something rests on the way for good), not a long wait: C's static premise needs the state where the trip runs,
  which assignment does not know. C is dead as designed.
- Assignment experiment (reviewer's suggestion): in ComputeAgvAssignmentEdgeCosts, skip AGV X for root tray move T when
  ctx.event_dag.WouldCreateCycle(last_event_by_agv[X], T). On the test stack (with the start-node fix), all 7 plan:
  197 (102), 229 (190), m7 126 (156), synthetic CLEAN (517), m12 126 SAME (450), m7 20 SAME (161), m7 71 (74, as with
  the start-node fix alone). It skipped a1 for 10 tray moves in these requests. No edge removed.
- Branch jmg/agv-assignment-skip-looping-pairs (from main), UNCOMMITTED: suite 147/147 with recordings, no changes.
  The commit was denied by the permission classifier (Jon had approved only the start-node branch); waiting for Jon.
- Committed (Jon approved): jmg/agv-assignment-skip-looping-pairs 9652550b9 (from main; suite 147/147 with recordings,
  no changes; tidy 0). Cherry-picked onto test/arkona-fixes as 1262a34b4 (clean merge next to SW2-1288's held-in-bay
  check), built, stamped. Full m12 (241) and m7 (159) replays on this stack running in the background (~20 min).
- Test stack now: main + #1084 + SW2-1288a + SW2-1290 + rebalance requeue + flat SIPP step cost + open-space fallback +
  start-node fix + looping-pair skip (arena limit and option C reverted). Next: ratio 1.0 run on it.
- Final-stack replays (1262a34b4): m12 241 req: 238 SAME, 3 previous failures plan, 0 regressions, 0 topological-
  ordering errors. m7 159 req: 60 SAME, 78 previous failures plan, 21 changed (older base), 0 regressions, 0 ordering
  errors.
- m13_fill10 (fill ratio 1.0, cap 120) then m14_drain10 (drain ratio 1.0, cap 90) started ~16:37 UTC on 1262a34b4.

## m13 fill ratio 1.0 on 1262a34b4 (2026-11-19 16:38-16:56 UTC) and the held-VRC failure

- m13: 23 inserts in 14 min (2.0/min early, both bays used: b1 11 / b2 12), then both INSERTs dropped after
  "Pre-motion planning sanity check failed: Invalid destination for ... a1 |Src: 509@90 |Dst: 331@90". Stopped by hand
  at Jon's request 16:56; m14 (drain 1.0) not started. Earlier fill at 1.0 (2026-11-18, older stack): 24 inserts, same
  failure class; Jon L's original: 16.
- Replays (artifacts/sw2_arkona_test/vrc_held/, scratch DIAG in validation.cpp printing the event order up to the failing
  move and what stands on the bay-lift nodes):
  - plan 24 (INSERT b1): order = [b1 transition, a1 509@90 (f5) -> 331@90 (f3), ...]. At the failure node 1 (VRC 1
    platform at floor 0) still holds t509 (the car being inserted) + a5; node 2 holds t335 + a3 (b2 ready to insert).
  - plan 26 (INSERT b2): mirror: b1 holds its car (dropped insert), b2's t335 (new car) + a3 still on VRC 2's platform;
    same first move for a1.
- Reading: a1's floor change is ordered before the bay tray and AGV leave that VRC's platform. Assignment treats the
  lift as usable once the bay transitions ("can move" vs "has moved"); no ordering rule waits for the departure:
  OrderAgvMoveAfterBlockerDeparture needs a single AGV whose absence clears the path (here a tray is on the platform
  too), and OrderAfterTraysOnPath only looks at trays on the path's own nodes (the bay node is the column's floor-0
  stop, not on a f5 -> f3 path).
- Reviewer: find a1's purpose first. Answer (DIAG parents/children + tray moves): plan 24's INSERT sends t509 (car) to
  331@-90 (f3), where t233 stands; t233 -> 333 first, fetched by a1 from f5. a1's move has no parents; child = a1 raise
  -> T233. Case (ii): a prerequisite blocker move needing a lift while VRC 1 carries t509 itself and VRC 2 is held by b2
  (ready to insert). An ordering rule would only be skipped as a cycle.
- SW2-1287 (26847c065) merged by hand as scratch onto test/arkona-fixes (conflicts with the fallback in
  FindDestinationForRootTray), with DIAG logs per tier. Plans 24 and 26: gate holds ("in a bay lift with no other VRC
  free"); the no-blocker PARKING tier finds nothing for the car; with the STASH tier both plan in 7 commands: the bay's
  own AGV lifts the car, rides its VRC to floor 4 and lowers it on waypoint 415 (b1: a5 via VRC 1; b2: a3 via VRC 2).
  Without the stash tier both still fail. Plan 21 (succeeded on m13, 32 cmds) changes to 10 cmds under the gate.
- So at ratio 1.0 the held-lift stall is unblocked only by aisle stashes, the mechanism that clogged m10 at 0.5.
- Validation toggles (empty node 1 / move VRC 1's platform) skipped: case (ii) explains the failure without them.
- Why the no-blocker parking tier finds nothing (plan 24): 123 trays on 123 stalls (22 loaded); the 4 free stalls are
  222, 225 (f2) and 333, 335 (f3), all fit t509 (L15_00in), no AGV on any; floors 1, 4, 5 are full, f2 and f3 have 2
  free each. So every free stall needs another tray moved, which needs an AGV on f2/f3; the only AGV that can change
  floors is the bay's own, riding with the car. No idle-AGV eviction tier would help here.
- Plan 21 under the SW2-1287 gate: 32 -> 10 cmds. Not a stash: the car is parked at 509 (f5) both ways. The REBALANCE
  in the same request plans no moves under the gate (originally a3 brought an empty tray into b2). Unexplained; must be
  understood before a sim run with the gate means anything.
- Reviewer: the stash is a stopgap to measure, not the answer. Design options for Jon: (a) two-leg insert in one plan:
  the bay's own AGV carries the car up, sets it down, moves the blocker, then parks the car (structural: today a repark
  in the same plan would run before the root's move); (b) readiness invariant: make a bay ready to insert only when its
  next car has a stall reachable with no other tray moved (the staging rebalance also clears that stall).
- CORRECTION (plan 21): the 32 -> 10 change was my replay error, not the SW2-1287 gate. replay.sh loads
  scheduler_params_main_r05.yaml (bay_readiness_ratio 0.5), but m13 ran at 1.0; at 0.5 b1 alone suffices and the
  rebalance has nothing to do. vrc_held/replay.sh now takes PARAMS (scheduler_params_main.yaml = 1.0). At ratio 1.0:
  without the gate 21 SAME (32), 24/26 fail as recorded; with the gate 21 SAME (32, rebalance refills b2), 24/26 plan in
  7 cmds via the stash on 415. The 0.5 replays (m7-m12) used the right params and stand.
- Jon: run the stash stopgap. Committed on a new branch test/arkona-stash-stopgap 1d4fbcbac (from test/arkona-fixes
  1262a34b4; SW2-1287 merge + tier and validation DIAG logs; "not for review"); test/arkona-fixes left without it.
  m15_fill10_stash (fill ratio 1.0, cap 120) started ~17:10 UTC. Tracking: gate hits, parking vs stash tier per insert
  (DIAG lines in sim.log), CLEAN_GARAGE jobs, inserts, dropped jobs.
- m15 (stash stopgap, ratio 1.0 fill): 24 inserts (b1 10, b2 14) in 13 min, then stalled; stopped at Jon's request
  17:25:53. Gate hit 43 times; no-blocker parking tier 28, stash tier 4 (from the first minutes, while the normal search
  would have parked); clean-garage 0. At the stall, for t233 (b2) and t222 (b1) both no-blocker tiers found nothing, the
  search fell back, and both INSERTs failed pre-motion validation (a1/a2 cross-floor trips) and were dropped, as in m13
  (23). The stopgap does not pass the held-lift wall. Next: parent review of the two designs (two-leg insert,
  readiness invariant).

## Design review (2026-11-19 ~17:30 UTC) and the readiness-invariant check (a)

- Reviewer recommends design B (readiness invariant) over A (two-leg insert, which needs a set-down spot that m15 showed
  does not exist at the wall). Validation (a), analysis only: for each plan's start state and each bay, is a stall
  reachable with 0 blocking trays?
- Scratch: Scheduler::DiagLogUnblockedStalls at Plan() start (test/arkona-stash-stopgap tree, uncommitted): open-space
  search from the bay's tray, parking only, max_blocking_trays 0 and unlimited. First try with the largest payload
  footprint (L19) found nothing even with blockers (L19 does not pass the aisles); rerun with L15 (every fill car is
  4.4186 m).
- m13 (all 28 requests): unblocked stall exists at plans 08, 0C, 10, 18, 1C, 2C, 30, 38-50, 58 (inserts planned); NONE
  at 14, 20, 24, 28, 34, 54 (1-2 blockers) where the inserts still planned (blocker moved by an AGV already on that
  floor); NONE at 5C onward (333@90, 1 blocker), where the inserts fail. So the invariant breaks right before the wall
  but also 6 times earlier without failure: as stated, B would refuse readiness needlessly 6 times. The predictive
  condition is narrower: no unblocked stall AND the blockers' moves need an AGV that must change floors.
- Reviewer (check (a) verdict): B goes ahead with the narrower condition; remedy at staging = pre-position an idle AGV on
  the next car's stall floor while the bay's lift is free; refuse readiness only if that cannot be done. Footprint for
  "next car" is a requirement question for Jon (L19 passes no aisle on Arkona; experiments use L15).
- Cheapest test (wall state, m13 plan 24 = job 0x59): move a1 from 509@90 (f5) to waypoint 361@90 or 360@90 (f3), replay
  at ratio 1.0 (gate off): the insert PLANS (14 / 15 cmds): a1 moves t233 331 -> 333 on floor 3, then a5 rides VRC 1
  with the car to floor 3 and parks it at 331. Unedited state still fails. Confirms the wall is "no AGV on the blocker's
  floor".
- Scoring the narrower predicate (best stall from the open-space search with blockers; FAIL if no unblocked stall and a
  blocker's floor has no AGV outside a bay lift): m13 predicts FAIL at 14, 20, 24, 28, 34, 54 (all planned: false
  positives) and at 5C+ (true). m15 similar (14, 1C, 20, 24 false; 54-5A, 66+ around the wall). Not exact: the
  predicate looks at only the cheapest stall, while the real insert may use another stall whose blockers sit on a staffed
  floor. Needs evaluating all candidate stalls (e.g. iterate the search excluding found targets), not tuning.

## Review items from Jon (via the parent session, 2026-11-19 ~17:45 UTC)

### Item 1: harness pass criterion (done)
- run_one.sh's done_count counted bay transitions (insert_verified / 'awaiting_vehicle_retrieval' -> 'vehicle_gone' in
  sim.log), and "done (events finished)" only meant the exerciser exited. New: artifacts/sw2_arkona_test/grade.py
  (run inside the container, ROS sourced): PASS only if events.csv has every expected job (fill 123 patron_arrival,
  drain 115 retrieve_request) as unique SUCCESS, none failed, and the last recorded plan state has the right inventory
  (fill: 123 cars, 0 in bays; drain: 0 cars). Missing events.csv (runs ended by guard or by hand) can never pass; the
  bay-transition count is shown as the lower-confidence figure. run_one.sh appends "grade: ..." to run.log;
  snapshot.sh shows GRADE in status.md (grade.txt written for earlier runs).
- Re-graded: m12 PASS (123/123 SUCCESS, 123 cars parked, 0 in bays; bay split b1 4 / b2 119). All others FAIL:
  m1 56 short, m2 87, m3 123 (0 inserted; reported as "done (events finished)"), m4 76, m5 84 (31/115 SUCCESS in
  events.csv, 84 cars left), m6 47, m7 65, m8 57, m9 114, m10 34 (2 cars in bays), m13 100 (2 in bays), m15 99 (2 in
  bays).
- Ratio 0 facts (for Jon's conversation with Jon Lessner): the sim's patron_arrival event polls for a bay in
  STATE_READY_TO_INSERT and sends the insert only then (patron_arrival_event.py _check_bay / _get_ready_to_insert_bays);
  no "patron waiting" signal reaches central. In AUTO the only path to ready-to-insert is the scheduler's rebalance
  toward bay_readiness_ratio, which is 0 here, so bays stay ready to retrieve. The manual TransitionBayToInsert service
  is refused in AUTO (Dispatch::CanAcceptManualJob: "not in MANUAL mode"). So at ratio 0 an arriving patron waits
  forever; nothing on-demand exists today.

### Item 3: narrowing the start-node skip (in progress)
- Narrowed (scratch, jmg/agv-trip-start-node working tree): skip the start node only while the path's initial entries
  stay on it (is_turning_on_start_node). Suite 147/147 with recordings, no changes. On the test stack: m12 126 and m7 20
  SAME, m7 71 74 cmds, 229 / m7 126 / synthetic CLEAN plan (the looping-pair skip), but m12 197 FAILS again
  ("topological ordering").
- Why: a4's nav path in 197 is 127@-90 164 165@-90 165@180 165@90 164@90 127@90 126@90 ... 119@90: a4 drives out from
  under t123, turns at waypoint 165 and passes back through 127 under t123 at the other heading. The narrowed rule
  counts that second pass as a tray on the route. t123's legs at 127 block no AGV pose in the collision table.
- Options sent for review: keep the broad skip (any index), or narrow with a collision check limited to the start-node
  tray (skip a later pass through the start node when TRAY_LEGS of that tray does not collide with the AGV at that
  pose). Working tree restored; test stack rebuilt at its committed tip.
- Reviewer on item 3: keep the broad skip (a). Reason: the tray over the AGV's start node can only be moved after this
  AGV has left that node, and the trip is one event that includes the departure, so "the trip waits for that tray's
  first move" can never hold at any path index; a genuinely blocked later pass would be rejected by validation, not
  fixed by an edge. Only the comment and the commit message change (they described an in-place rotation, which is not
  the 197 case). Proposed comment: "The tray over the AGV's start node cannot move before the AGV leaves, so the trip
  never waits for it." PR note: the 197 path, and that the narrowed variant was tried and fails 197.
- Item 3 done (Jon approved the amend): jmg/agv-trip-start-node rewritten as 3cfd317a1 (was 06070078e) from main: same
  condition (broad skip), comment and commit message now state the real case (route passing back through the AGV's own
  node, e.g. 197: drives out, turns at 165, returns under t123) and reason (the tray over the start node cannot move
  before the AGV leaves). Only the comment differs from 06070078e. Suite 147/147 with recordings, tidy 0.
  test/arkona-fixes keeps the old message on its cherry-pick d2f811322 (same code; rewriting it would need a rebase).
  PR note to include: the 197 path and that the narrowed variant (initial stay only) was tried and fails 197.

### Item 2: ratio 1.0 feasibility (scoring, scratch on test/arkona-stash-stopgap, uncommitted)
- DiagLogInsertFeasibility (Plan() start): up to 12 candidate stalls for the bay's tray (open-space search, L15
  footprint, excluding found targets); a candidate is feasible when every blocker has a destination on its own floor
  needing no other tray moved and an assignable AGV that reaches it without changing floors.
- v1 (AGVs outside bay lifts only): m13 NONE at 14, 20, 24, 28, 34, 54 (planned: false) and 5C+ (true); m15 similar.
- Plan 14 (m13 job 0x14) shows why: the inserting bay's own AGV (a1 in b1) rode its own lift with the car on the
  platform to floor 1, moved blocker t127 127 -> 126, came back, then carried the car to floor 3. The bay's own AGV
  reaches any floor via its own lift.
- v2 (own-bay AGV counted, any floor): every wall plan is FEASIBLE (m13 5C+ via 333@90 with t233 moved by a5; m15 66+
  via 230@90). Remaining NONE (m13 14, 24, 28, 34; m15 14) are the "blocker stays on its floor" approximation being too
  strict (those planned).
- Confirmation: wall request (m13 plan 24) with a1 disabled PLANS (25 cmds): a5 rides VRC 1 to floor 3 and moves t233
  331 -> 333, then a2 brings the car up VRC 1 to 331. So the wall is AGV assignment giving the blocker move to a1 (f5),
  whose route needs a lift held by the bay's tray; costing does not know lift availability and validation rejects the
  plan afterwards. This is SW2-1288's planned second step (lift availability in AGV costing), never built.
- Reviewer: fix in costing; shelve design B; feasibility function stays diagnostic only. Physical question for Jon at
  the top: in the plans that work, the car rides the VRC platform between floors while the bay's AGV gets off elsewhere
  (a1-disabled replay: VRC 1 to f3 with a5 + car, a5 drives off at 336; platform to f1 with the car, a2 drives on at
  135; down to f0, a2 lifts the car at node 1; up to f3, a2 parks it at 331). Needs "the platform may leave the insert
  floor with a tray" (open interlock question).
- What blocks a1's trip (scratch DIAGTOGGLE, mask as validation, a1 509@90 -> 331@90 on plan 24's state): tray+AGV on
  node 1: NONE; t509 ignored: NONE; a5 ignored: path (9 poses); both: path. So the AGV standing on the lift stop (a5,
  "movable" after the bay transition but not moved) blocks it, not the tray. Job-level toggles on node 1 change the job
  itself (no tray / no AGV to insert); node-2 toggles leave a1's failure unchanged.
- Costing change (reviewer's shape): in ComputeAgvAssignmentEdgeCosts, cost each pairing first with a mask that treats
  every other AGV as standing where it is (ignore only the candidate), as validation does; if that finds no route, cost
  with today's mask plus kPassingOtherAgvsPenalty (600 s). No new failures by construction.
  - Scratch on the test stack, ratio 1.0 replays: m13 24 SAME (incl. the 6 earlier inserts), the 4 wall requests now
    plan (25-37 cmds, all jobs executing); fallback used 102 times. m15: the 6 wall requests plan; 6 early requests
    differ because m15 was recorded with the stash gate on and replayed with it off.
  - m5 drain 1.0, first 401 of 987 requests: 305 previous failures plan, 31 ok stay ok, 0 regressions, 65 still
    "fail": 32 empty plans with no error (nothing to schedule), 11 TRAY_MOVE path, 11 AGV_MOVE path, 11 CHUGG.
  - Branch jmg/agv-cost-routes-around-standing-agvs from main, UNCOMMITTED: suite 147/147 with recordings, no changes.
  - Full m12 (241) + m7 (159) replays at 0.5 on the test stack with the change: running.
  - Full 0.5 replays with the change (test stack): m12 241 req: 237 SAME, 3 previous ordering failures plan (as
    before), 1 changed (plan 204: 99 -> 71 cmds), 0 regressions. m7 159 req: 47 SAME, 90 previous failures plan (78
    without the change), 22 changed, 0 regressions.
- Committed (Jon approved): jmg/agv-cost-routes-around-standing-agvs 51087edc9 (from main; tidy 0) and on
  test/arkona-fixes as d659ebcae (hand-merged next to SW2-1288's mask), built and stamped. m16_fill10_costing (fill
  ratio 1.0, cap 120) started ~18:24 UTC; graded by grade.py at the end.
- m16_fill10_costing (fill ratio 1.0 on test/arkona-fixes d659ebcae): PASS, 123/123 SUCCESS, 97 min (18:24:43 ->
  20:01:44), bays b1 / b2 split evenly, 4 failed plans (insert + rebalance, a5 AGV move, both retried and planned),
  0 dropped jobs, 0 SIPP-limit searches, RSS 13-15 GB. First complete fill at ratio 1.0. Caveats: the plans rely on the
  lift platform leaving the insert floor with a car (open interlock question); a1 and a2 sat idle on floor 5 for the
  last stretch (lifts held), and the fill scenario is serial by design (wait_for_job_completion on every arrival), so
  this tests plannability, not throughput.

## After m16 (2026-11-19 ~20:10 UTC)
- Parent rebased every jmg/* and test/* branch onto main 983da3ac5 at Jon's request and force-pushed the five remote
  ones. New tips: test/arkona-fixes 0f6d98ca4 (was d659ebcae), jmg/agv-cost-routes-around-standing-agvs 9211309d4 (was
  51087edc9), jmg/SW2-1284 cfa8a4d6f; others changed too (old tips in the parent's scratchpad). Next build recompiles
  scheduler (mtimes).
- m16 lift-with-car count (128 recorded plans, schedule node order taken as execution order): of 123 executing INSERT
  plans, 29 move the inserting bay's VRC before an AGV lifts the car at the bay node (the platform travels with the
  car on it); 94 do not.
- m16's 4 failed plans = one plan request at ~19:42 UTC, retried once: INSERT b1 + REBALANCE, "a5 132@90 (f1) ->
  221@90 (f2): Cannot find path"; the next request planned. Same cross-floor class, reached through the costing's
  penalised fallback (route through movable AGVs).
- Jira drafts (jira_drafts_arkona.md) revised after the parent's review (Codex): two labels per draft (needed by this
  sim / production priority); drafts 1-5 add no checked-in test (stage-level tests listed for 3, 4, 5; synthetic-layout
  cases for 2); 1: behaviour change, recordings vs invariants, SW2-1171 merge note (kStepCost * GetPredecessorCount
  still there); 3: acyclic + valid plan acceptance, comment pre-PR fix; 4: empty cost map fails at once; 5: penalty is
  a preference not a guarantee, mask once per AGV per round, 29/123 counted by node order (confirm from dependencies or
  timestamps); 6 split into 6a (termination reason, relates SW2-1252) and 6b (dominance; SW2-1171 keeps behaviour);
  7 raised to High with retry/cancel/no-duplicate/operator spec; 8 both rebalance loops + partial semantics; 9 raised,
  completes 5; 10 on-demand spec questions; 11 measure jobs and waiting time; 12 release criterion; SW2-1290 footprint
  merge gate.
- Jira drafts rewritten to the team template read with acli from SW2-1288, SW2-1290 and SW2-1273 (summary
  "Component: what goes wrong"; Issue / Proposed fix / Scope / Tests / Notes), in plain language for a developer new to
  the scheduler (terms explained in place, one shared background paragraph), keeping every point of the review.
- Jira drafts: no custom fields. Type and Priority are Jira's own (types limited to those in use in SW2: Bug, Task,
  Story); labels = Scheduler_and_Dispatcher (existing) + Arkona_Sim (new); relationships with Blocks / Relates
  (D5 blocks D9, D10 blocks D12 for ratio 0, others Relates); "needed by the Arkona sim" moved into each ticket's Notes.
- Jira tickets created (Jon approved): SW2-1309 flat SIPP step cost; SW2-1310 open-space destination fallback;
  SW2-1311 start-node skip; SW2-1312 looping-pair skip; SW2-1313 costing around standing AGVs; SW2-1314 failed INSERT
  dropped with the car in the bay; SW2-1315 rebalance success after refused staging; SW2-1316 penalised pairing still
  fails validation; SW2-1317 SIPP termination reason; SW2-1318 SIPP dominance; SW2-1319 ratio 0 admission (Story);
  SW2-1320 idle AGVs stranded at 1.0; SW2-1321 concurrent-arrival scenarios. Labels Scheduler_and_Dispatcher +
  Arkona_Sim (SW2-1321: Arkona_Sim only). Links verified in Jira: SW2-1313 blocks SW2-1316; SW2-1319 blocks SW2-1321;
  Relates as drafted. (acli link create --out B --in A --type Blocks gives "A blocks B".) customfield_10039 exists
  only on Bugs; the Tasks and the Story were created without it.
- Branches renamed to their tickets (local only; none was on origin): jmg/SW2-1309/sipp-flat-step-cost (cdf03dbaf),
  jmg/SW2-1310/open-space-destination-fallback (4c5d54f2e), jmg/SW2-1311/agv-trip-start-node (db03501e7),
  jmg/SW2-1312/agv-assignment-skip-looping-pairs (33751685d), jmg/SW2-1313/agv-cost-routes-around-standing-agvs
  (9211309d4). SW2-1314..1321 have no branch (no code yet). jmg/agv-trip-order-after-blocking-trays (option C,
  rejected; evidence only) has no ticket.
- PR drafts (Jon's merged-PR format, end at Refs:, no stamp): refreshed pr_body_sw2_1288.md and pr_body_sw2_1290.md
  (SW2-1290: footprint gate noted); new pr_body_sw2_1309.md .. pr_body_sw2_1313.md. Items marked [..] are to do before
  review: SW2-1309 re-record after review; SW2-1311 one-line comment; SW2-1312 and SW2-1313 stage tests; SW2-1313 mask
  once per AGV, comment wording, hardware answer. Jon pushes and opens the PRs.

## Branch tips after the rebase onto main 68e537071 (parent session, at Jon's request; force-pushed the remote ones)
SW2-1284 48ad7c3e6, SW2-1288 89af802dc, SW2-1290 1c478270e, SW2-1309 089f5f8e3, SW2-1310 37e54d470, SW2-1311
98f2fffad, SW2-1312 796671386, SW2-1313 bb90f1137, SW2-1287 e4328a510, SW2-1252 f50eef4e1, SW2-1171 2290444bc,
test/arkona-fixes c9b7d95d0 (checked out, clean), test/arkona-base cb108c405, test/arkona-m12-fill05 c8c5656fe,
test/arkona-stash-stopgap 64f8f75b9. The Jira descriptions of SW2-1309..1313 still name the old branch names and
hashes (no Jira write without Jon).

## Pre-review checklist (each item resolved in code and its bracket removed before the PR opens)
Order proposed by the parent: #1084 -> SW2-1288, SW2-1290 (stacked) -> SW2-1312 -> SW2-1311 -> SW2-1309 -> SW2-1310
-> SW2-1313. Every code item: propose the diff to Jon, build only after his review.
- [ ] SW2-1312: AGV-assignment stage test (cyclic pairing skipped, another AGV chosen, clear failure when none).
- [ ] SW2-1311: one-line code comment that does not claim "never waits"; try a stage test (AGV under a tray given to
      another AGV, route returning through its own node); keep the disclosed gap if a fixture is too costly (CI time).
- [ ] SW2-1290: settle the footprint: compare with the explicit-destination path from #1075; check prior occupants with
      the footprint the move registers (lean: actual footprint) or state why bare TRAY is enough; add a loaded-tray
      stage test where only the payload overhang overlaps. Remove the "Open before review" paragraph.
- [ ] SW2-1309: no code change; walk Jon through the five full recording diffs; re-record only after approval; rerun
      the comparison. Next time the branch is touched: one-line source comment matching "traversals and waits for a
      traversal" (it says "every step and wait").
- [ ] SW2-1310: none (replay evidence, Jon's decision; synthetic-layout cases listed as later work).
- [ ] SW2-1313 (last): standing-AGV mask once per AGV per round; one-line comment without "last resort"; stage test;
      keep the 600 s penalty (SW2-1316 completes it). Do not open until the 29/123 count is confirmed from m16's
      timestamps or plan dependencies, and Jon has the hardware answer.
- [ ] SW2-1288: none beyond the evidence wording (done).
- Draft edits done: simulation evidence names each run's stack (m12 0.5 on the 7-commit stack, m16 1.0 on the full
  stack; 0.5 not rerun on the full stack); ticket references SW2-1313/1316/1317/1318 read back and correct.

## m17 (2026-11-19 23:05 -> 2026-11-20 00:06 UTC)
- Rebuilt launcher/scheduler/central on test/arkona-fixes 56231f0dc (m16 stack rebased on main 68e537071; same fix
  commits), 0 warnings; staged Arkona install files backed up to artifacts/sw2_arkona_test/staged_backup/ (13 files,
  survived the build).
- m17_drain10_final (drain ratio 1.0, cap 150): FAIL, stopped by the memory guard at 55/115 (60 min). Furthest drain
  so far (m7: 50). 54 retrieves clean at 1.0/min, RSS flat 13 GB. Then the retrieve of payload ...0142 failed 8 of 10
  retries, each on SIPP's 5M expansion limit for a4 125@90 (f1) -> 506@90 (f5), 11.2M discovered; central RSS
  13 -> 31 GB (about 2-3 GB kept per failed search), free memory 8 GB -> guard stop. b1 served 54 retrieves, b2 one
  (b2 returned to ready_to_insert, as ratio 1.0 asks).
- Reading: the flat step cost (SW2-1309) is not enough for this f1 -> f5 route; candidates SW2-1318 (dominance) and
  SW2-1317 (termination reason). Memory kept after failed searches is a separate issue (seen before, partly masked by
  the removed arena limit). Next: extract the failing plan request from plans_bag and replay it on the scheduler alone.
- m17 failure analysis (plan 111, artifacts/sw2_arkona_test/m17_replay/): replay on the scheduler alone (ratio-1.0
  params) reproduces it exactly (n_closed 5,000,000, n_discovered 11,192,898), so it is deterministic. Plan: retrieve
  t502 from 506@90 (f5) to b1. a4 leaves b1 (1 -> 127) at once; a2 takes b1's empty tray t217 to 126, then fetches
  t213 505 (f5) -> 217 (f2); a5 moves t126 504 (f5) -> 216 (f2); then a4 125@90 (f1) -> 506@90 (f5) fails. a4 is free
  from 14:22; a2 settles at 24:44, a5 at 20:33. Collision table: of the final obstacles only a3, held in b2 at node 2,
  blocks a lift shaft (all six VRC2 stops); VRC1 stops are clear and trays block a lowered AGV nowhere. So a static
  route exists by VRC1 once a2 and a5 have used it: the goal is reachable, the search runs out first. Most likely
  cause: a4 must wait ~10 min for VRC1, waits cost half their duration, the heuristic is travel time only, and states
  are keyed by exact time and step count (no dominance), so A* must expand every cheaper (place, time, step count)
  combination during that window. This is SW2-1318's case, not an infeasible plan. Confirmation needs a scratch build
  with a larger kMaxExpansions (best_first_search.hpp:17) to see whether it plans; not done (needs Jon's diff review).
- Parent review of the m17 analysis (2026-11-20): the "~10 min wait" premise is unverified. An AGV event's search
  starts at max(its own end, GetDependencyCompletionTime) (event_trajectory_planner_sequential.cpp:119-126); if
  OrderAfterTraysOnPath gave event 26 in-edges from t126/t213's moves, the search starts near 24:44, VRC1 is quiet,
  and a 5M failure would mean a permanent block, not SW2-1318. Current wording: "m17 stopped at a SIPP expansion limit
  on a4 125 -> 506; a static route very likely exists (event 23 took a2 126 (f1) -> 505 (f5) by VRC1 with a3 in b2);
  whether the search needed a long wait or was blocked is not yet established." Memory growth: plausible retained
  allocation, unmeasured. Next (in order): (a) scratch-log event 26's in-edges and search start; (b) if ~14:22, scratch
  wait cost /64 and replay; (c) if ~24:44, log VRC1 safe intervals for AGV after 24:44 and find what closes them. The
  50M-limit replay is dropped (may hit memory and prove nothing). Also to close: VRC1 edges (not just poses) vs AGVs
  at 216/217, and pre-motion validation's working state.
- Scratch logging for (a) applied uncommitted on test/arkona-fixes (3 INFOS lines, "SCRATCH ..."), awaiting Jon's
  diff review before build.
- Parent's updated m17 plan (after a Codex review it checked against the code), 2026-11-20:
  - Static route settled: ValidateMoveDestinationAndPath (validation.cpp:71-103) passed this exact move with every
    other AGV where the working state has it.
  - Start time alone does not decide. New suspect: AddWaitForTraversalNeighbors (safe_interval_path_planning.cpp:
    476-548) waits only at the vertex right before an edge whose interval is closed now, only until that edge opens,
    only if the source vertex is safe for the whole wait, and never chains waits; and GetTraversableEdges can delay a
    departure for an occupied destination pose while the edge interval is open, which the wait generator skips. If a4
    must hold upstream (e.g. at 125) for ~10 min, no wait successor expresses it and SIPP can only shuttle.
  - Steps: (1) one replay of plan 111 at the 5M cap with scratch logging for event 26: in-edges, initial_time,
    validation route pose by pose, safe intervals for a4's collision id on every vertex and edge; (2) build a timed
    witness by hand -> wait buried by cost/state count (SW2-1318 becomes a drain priority) / wait needed where none is
    generated (fix wait generation as its own change) / an interval never reopens (name the closer; ordering or
    assignment fault, SW2-1316 family); (3) no 50M replay; cheaper-wait probe only if (2) says the wait is generated,
    as a diagnostic; (4) containment proposal for Jon, no work now: SW2-1317 separates budget from frontier
    exhaustion, no identical retry after a budget failure, measure live allocation vs RSS before claiming retention;
    (5) acceptance: plan 111 plans under the existing cap with far fewer states, then rerun the ratio-1.0 drain.
  - Wording until (2) is done: whether the search needed a long wait or was blocked is not yet established.
- Scratch logging revised to step 1 (uncommitted on test/arkona-fixes: event_trajectory_planner.cpp,
  event_trajectory_planner_sequential.cpp, validation.cpp; all gated on event 26 / a4 -> 506), awaiting Jon's review.
- Step 1 done (scratch build of scheduler + motion_planner, replay artifacts/sw2_arkona_test/m17_replay/scratch/):
  same failure (5M). Event 26's only in-edge is a4's own event 14, finished 00:55:11; the search starts 00:55:11
  (this log's time base; the deconflict times quoted earlier are not comparable). Validation route (collision id 3):
  125 126 127 164 135 | 236 336 410 511 (VRC1) | 518 517 516 515 506 (all @90).
- Step 2, timed witness from the logged safe intervals (id 3): every vertex and edge on the route is open to inf from
  01:04:26 at the latest (VRC1 stops and 164->135, 511->518 from 01:04:26; 518 from 01:03:34; 517/516/515 from
  01:03:06-01:03:20; 125 and 506 always). Between 01:01:49 and 01:03:22 there is a short VRC1 window, too tight to
  reach 515/506 (their window is 01:02:24-01:02:47). Witness using only waits SIPP generates
  (AddWaitForTraversalNeighbors loops over every later edge interval, skips only the current one, and allows a wait
  after each traversal; only wait-after-wait is barred):
  start 125 @00:55:11 -> wait at 125 until 00:59:09 (125->126 reopens; 125 always safe) -> 126 -> 127 -> wait at 127
  until 01:00:43 (127 safe from 00:59:14; 127->164 reopens) -> 164 -> wait at 164 until 01:04:26 (164 safe from
  01:00:43; 164->135's later interval) -> 135 -> 236 -> 336 -> 410 -> 511 -> 518 -> 517 -> 516 -> 515 -> 506, all
  open to inf by then. Total waiting ~9 min (cost ~4.6 min at half price) on top of travel.
- Reading: outcome 1 of the parent's plan. A legal timed route exists and needs only waits SIPP generates; it is
  buried by cost and state count (no dominance, exact-time keys), so SW2-1318 becomes a drain priority. The parent's
  "no wait at 125" concern does not hold: at 125 the later interval of 125->126 (from 00:59:09) gets a wait. What holds
  VRC1 until 01:04:26 is a2/a5's rides (not yet attributed motion by motion). Next per plan (needs Jon's go): the
  cheaper-wait-cost probe as a diagnostic only (wait_duration / 2 -> / 64) on plan 111.
- Scratch logging still applied, uncommitted (3 files), on test/arkona-fixes; installed scheduler has it.
- Parent check of step 2 (2026-11-20): agrees with outcome 1; withdrew the "no wait at 125" concern (GetTraversableEdges
  returns closed-now edges with their next feasible start, so waits are generated). One hop to verify: a traversal
  after a wait is added only if it can start now, and GetTraversableEdges delays the start if the target vertex is
  not yet safe at arrival. Checked from the log, per hop (edge open -> target vertex safe from): 125->126 00:59:09 ->
  126 safe from 00:59:09; 126->127 00:59:14 -> 127 from 00:59:14 (if a4 reaches 126 before 00:59:14 it gets a wait at
  126, after a traversal); 127->164 01:00:43 -> 164 from 01:00:43; 164->135 01:04:26 -> 135 from 01:04:26; VRC1 hops
  01:04:26 -> stops from 01:04:26; 511->518 01:04:26 -> 518 from 01:03:34; 518->517 01:03:34 -> 517 from 01:03:20;
  517->516 01:03:20 -> 516 from 01:03:11; 516->515 01:03:11 -> 515 from 01:03:06; 515->506 01:03:06 -> 506 always.
  Holds on every hop. Wording: timed route exists (witness by hand); all waits on it are generated; search fails on
  cost/state count.
- Fix discussion for Jon (no work now): compare (a) SIPP dominance (SW2-1318, general) with (b) ordering a4's trip
  after the last earlier user of its corridor and lift (SW2-1316 family, small, only where the blocker is known at
  assignment time); say which m17/m5 replay requests each covers before recommending one.
- Probe diff applied (uncommitted): safe_interval_path_planning.cpp wait_cost = wait_duration / 64 + kStepCost
  (was / 2), diagnostic only; record n_closed / n_discovered. Awaiting Jon's go.
- Wait-cost probe (Jon approved; diagnostic only; artifacts/sw2_arkona_test/m17_replay/wait64/): with wait_cost =
  wait_duration / 64 + kStepCost, plan 111 plans: 143 commands, event 26 (a4 125 -> 506) searched in about 12 ms
  (including the scratch interval dump) against 24 s and the 5M limit with / 2. The search does not log n_closed on
  success. Confirms outcome 1: the route was buried by the cost of the ~9 min wait, not missing from the successor
  space. First probe attempt was invalid: stale scheduler nodes from earlier replays (replay.sh's pkill did not
  match; each node lives until its 900 s timeout) answered the request; replay.sh now kills "lib/[s]cheduler/
  scheduler_node" and the probe was rerun with none left.
- Caveat: the m17_replay/scratch run (17:53) was valid (it logged the SCRATCH lines; the 17:12 base node had already
  timed out), but any earlier back-to-back replays within 15 min of each other may have been answered by a stale node.
- Stale-node audit (2026-11-20, parent's request; read-only on existing logs):
  - Method: all 130 scheduler_node.log files under artifacts/ (every replay since 2026-11-18, incl. sipp_measure);
    per log: node start, SIGTERM time, CHUGG solves vs requests sent; check for any two node lifetimes overlapping;
    transcript search for replays truncated inside the container command; ROS domains.
  - Result: every node received SIGTERM at the end of its own replay (the old pkill pattern did work), and no node
    started while another was alive. Logs with 0 solves handled their requests and failed before motion planning
    (e.g. "Failed to assign AGVs", "Pre-motion planning sanity check failed", "Failed to find open space"). Sims use
    ROS domain 85, replays 84. The only stale nodes were today's: the m17 scratch replay (00:53) and the first
    wait64 attempt (00:59) were run as "replay.sh ... | head -N" inside volley-in-container sh, so SIGPIPE killed
    replay.sh before its cleanup. The scratch node answered its own request (no other node alive; base ended
    00:13:10) and then the first wait64 request; that attempt was discarded and rerun clean (01:00:55).
  - Classification: verified for every cited replay result (SW2-1288/1290 request tables #25/#28/#30/#76/#78,
    SW2-1309 m8 flat/flat_m7, SW2-1310 m10 all_v3, SW2-1311 cycle_replay narrow/check126, SW2-1312
    m12/m7 all/final, SW2-1313 m12/m7 costing and m5_cost, m17 base/scratch/wait64). None cannot-tell or suspect;
    no reruns needed, drafts unchanged.
  - Guard added to all replay scripts (vrc_held/replay.sh, vrc_held/replay_all.sh, m8_replay/replay.sh,
    m10_replay/replay_all.sh, sw2_1284/run_replay.sh): abort if a scheduler node is already running; cleanup in a
    trap on EXIT/INT/TERM/PIPE with the pattern "lib/[s]cheduler/scheduler_node"; build_stamp.txt per replay (HEAD,
    branch, worktree diff sha, sha and mtime of libscheduler.so / libmotion_planner.so, built_head).
- The probe's / 64 divisor is a diagnostic, not a candidate fix. SIPP logs no counts on success: a gap for SW2-1317
  (termination reason and counts on both outcomes).
- Parent reproduced the audit (130 logs, all end with SIGTERM, no overlap, longest node lifetime 446 s). Residual:
  the audit shows which node answered, not which binary it ran; stamps exist only from build_stamp.txt (added
  2026-11-20). Classification wording: "verified against stale nodes; build identity by procedure (rebuild before
  each replay), stamped from 2026-11-20 on". With/without results that differ in the expected direction show two
  binaries ran; "SAME / 0 regressions" results cannot. If a 0-regression claim becomes deciding evidence in a PR
  (SW2-1312 m12/m7, SW2-1313 m12/m7 costing, SW2-1310 m10 173 same), rerun it with the stamp first.
- Next decision is Jon's: m17 fix direction (ordering after the corridor's last user, SW2-1316 family, vs SIPP
  dominance SW2-1318), with a coverage comparison over the m17/m5 failing requests first.
- Parent's next steps (2026-11-20, from a Codex review it checked; each code edit/build/run needs Jon's go):
  - Codex compared all 1,846 event-26 pose/edge safe-interval entries between the /2 and /64 replays: identical
    within the log's 1 s resolution once start times are aligned, so /64 is a clean diagnostic (same constraints,
    cheaper waits, route found). The 12 ms includes the diagnostic logging; there is no success-side expansion count.
  - 1. Clean the checkout: scratch diff saved as m17_scratch_probe.patch (this folder; 4 files, +36/-1); restore the
    four files, rebuild, stamp. Proposed, awaiting Jon.
  - 2. Replay guard as added is unsafe: the process-wide pgrep aborts every replay while a sim runs, and the
    EXIT trap then pkills the sim's scheduler (domain 85). Proposed fix (awaiting Jon): shared
    artifacts/sw2_arkona_test/replay_guard.sh; check and cleanup only touch scheduler nodes whose environ has this
    replay's ROS_DOMAIN_ID; cleanup kills and waits the replay's own timeout PID (exec'd in the subshell), then any
    leftover domain-84 node. No replay or sim may run until this lands.
  - 3. Scratch ordering experiment at normal wait cost: in-edge to event 26 from the event whose end matches the
    01:04:26 opening of VRC1 (a2's trip to 505 / carry to 217); check no cycle; replay plan 111; record time and, if
    cheap, expansions; state what assignment would need to know to add the edge itself and what it serializes.
  - 4. Coverage, corrected: m5's failures are pre-motion validation (1,848 "Cannot find path", 0 "SIPP failed"),
    so they belong to SW2-1313/SW2-1316, not to ordering or dominance. For the SIPP-limit class, count requests across
    m17 and the earlier drains on the current stack and say which candidate covers how many.
  - 5. Priority for Jon: SW2-1318 general fix and a drain priority; ordering edge a possible short-term unblock if 3
    works; SW2-1317 should log counts on success too.
- Steps 1-2 done (Jon approved, 2026-11-20): the four scratch files restored (patch kept as m17_scratch_probe.patch);
  launcher/scheduler/central rebuilt on test/arkona-fixes 56231f0dc, clean tree, 0 warnings, libraries relinked
  20:15 local; built_head stamped; 13 staged Arkona files present. Replay guard replaced in all five scripts by
  artifacts/sw2_arkona_test/replay_guard.sh (domain-scoped check and cleanup, own timeout PID killed and waited,
  build_stamp.txt). Dry test with dummy processes in the container: a domain-84 node blocks a replay; cleanup kills
  it; a domain-85 (sim) node is left alive and does not block a replay.
- Step 3 ordering probe (Jon approved with Codex's corrections; patch m17_order_probe.patch; replay
  artifacts/sw2_arkona_test/m17_replay/order/, build_stamp.txt present): event 26's search start delayed to the end
  of events 22 (a5 lowers t126 at 216) and 25 (a2 lowers t213 at 217), normal wait cost, probe throws if either event
  has no motion (both found). Times in this replay's clock: event 22 ends 03:29:26, event 25 03:33:36, search starts
  03:33:36. Relative to a4's original start (event 14 end; Codex's reading of the scratch trace): event 22 +6:12,
  VRC1 approach reopens +9:15, event 25 +10:22. So the start is 67 s after the corridor/lift is released.
  Result: plan 111 plans (143 commands, same command count as the /64 probe); event 26 SIPP n_closed=49,
  n_discovered=150 (vs 5,000,000 / 11,192,898). Largest search in the plan: n_closed 212 (a2 from 126). a4's first
  motion time is not logged; with 49 expansions it almost certainly leaves at once.
  Caveats (Codex): the probe moves only the trajectory start; the event DAG is unchanged, and the action builder
  drops idle waits and takes dependencies from the DAG (action_graph.cpp:371, :443), so dispatch would not enforce
  this order. A real fix needs a checked DAG edge, then inspection of the resulting action dependencies.
  What assignment would need to know: that a4's route (125 -> 164 -> VRC1 -> 506) shares the VRC1 approach and shaft
  with routes already given to a5 and a2 in this plan, and which of their events releases it (here the motion that
  leaves the VRC1 approach, not the later tray lowering). What it gives up: ordering on the last event (the lowering
  at 217) holds a4 67 s past the release, through unrelated floor-2 work; an edge from the releasing motion would not.
  Parallelism lost otherwise is small here: the lift shaft is exclusive, so a4 could not share VRC1 with a2/a5 anyway.
- Parent's notes on step 3 (2026-11-20): the probe is not a fix candidate as built: it moves only the trajectory
  start; a real version is a checked DAG edge, and its effect on dispatch must be read from the action dependencies.
  Price of the simple rule: release at +9:15, start at +10:22 (67 s through unrelated floor-2 work); a rule keyed on
  "last VRC1 ride ends" needs per-motion release times that assignment does not have today. What assignment would
  need (shared approach/shaft between routes and which event releases it) is the same information SW2-1316 needs
  for the departure dependency, so the two may be one change (Jon to decide).
- Checkout state after the probe: test/arkona-fixes 56231f0dc with the order probe uncommitted in 3 files
  (event_trajectory_planner.cpp, event_trajectory_planner_sequential.cpp, safe_interval_agv_planner.cpp); the
  installed scheduler/motion_planner contain it. The next evidence run needs the files restored, a clean rebuild and
  the stamp.
- Step 4 coverage (read-only; logs on the current fix stack: m16 fill 1.0 and m17 drain 1.0 live; replays on the
  costing stack d659ebcae, the same fix commits: m5_cost (m5 drain 1.0, 401 requests), m7_costing (drain 0.5),
  m12_costing (fill 0.5), m13_cost, m15_cost):
  - SIPP-limit failures: 19 failing requests, but only 2 distinct moves, each retried with the identical search:
    m17 a4 125 (f1) -> 506 (f5), 8 requests; m5_cost a2 227 (f2) -> 404 (f4), 11 requests (replay requests
    174-184). None in m16, m7_costing, m12_costing, m13_cost, m15_cost.
  - Both are AGVs that follow other AGVs' cross-floor moves in the same plan (m17: a2 401->1, a5 302->504, a2
    126->505; m5: a5 1->327, a1 125->1, a1 327->406, a5 326->405). Only m17's is verified as "waits for the lift and
    is buried" (timed witness, /64 and ordering probes). m5's is the same pattern by its plan shape, unverified; one
    scratch replay of one of requests 174-184 with the interval dump would settle it.
  - Coverage: ordering would cover m17 (verified) and probably m5; SW2-1318 dominance would cover both in principle;
    no SIPP-limit case found that only dominance covers. The sample is small (one live drain on the stack plus
    replays), so this does not show dominance is unnecessary.
  - Validation class, separate: m5_cost 32 "Cannot find path" (pre-motion validation; SW2-1313/SW2-1316), m16 4,
    m7_costing 4. Neither ordering nor dominance touches these.
- Parent's check of step 4 (2026-11-20): m17 (8 SIPP failed, all from 125@90, 0 Cannot find path) and m16 (0 / 4)
  confirmed; m5_cost counts are mine (log: artifacts/sw2_arkona_test/vrc_held/m5_cost/scheduler_node.log).
  Proposed recommendation for Jon: the SIPP-limit class is 2 distinct moves in about 1,000 requests and became a
  run-stopper only through identical retries (8 and 11), which is also where the memory went. So: (1) containment
  first (SW2-1317 "budget exhausted" reason, no identical retry after a budget failure); (2) the ordering edge as
  part of SW2-1316 (same information; dispatch needs the DAG edge anyway); (3) SW2-1318 dominance kept as the general
  fix, not ahead of those for the drain; sample-size caveat stated. Before recommending: settle m5's move with one
  scratch replay and the interval dump (Jon's go). The replay guard fix is already applied.
- m5 move settled (Jon approved; scratch patch m5_scratch_dump.patch; replay artifacts/sw2_arkona_test/m17_replay/
  m5_195/, request vrc_held/m5_all/plan_0195_request.yaml, ratio-1.0 params; the ordering probe was removed first):
  same SIPP limit (n_closed 5,000,000, n_discovered 12,186,699), a2 227@90 (f2) -> 404@90 (f4), event 24, no
  in-edges (search starts 03:27:52, a2's own end). Validation route: 227 265 | 236 336 410 (VRC1) | 417 416 415 414 413
  412 404. Intervals (id 3): 227, 265, 412, 404 and edges 227->265, 412->404 always safe; VRC1 stops and approach
  edge 265->236 open in short windows, to inf from 03:37:49; 417 from 03:37:23, 416 03:37:09, 415 03:37:00, 414
  03:36:55, 413 03:36:47, all to inf. Witness: 227 -> 265 (traversal), wait at 265 until 03:37:49 (a later interval
  of 265->236; 265 always safe; follows a traversal, so generated), then VRC1 up and floor 4 to 404; every hop's
  target is safe by its edge's opening. One ~10 min wait (~5 min of cost). Outcome 1 again: waits for VRC1 behind
  a5/a1's cross-floor moves and is buried. So both SIPP-limit moves on the current stack are covered by ordering
  after the lift's release, and by dominance in principle.
- Clean stack restored: the three scratch files reverted, launcher/scheduler/central rebuilt (0 warnings, libraries
  relinked 20:28 local), built_head stamped (56231f0dc), tree clean, 13 staged Arkona files present.
- Codex review of the m5 result (pasted by Jon, 2026-11-20): agrees on the mechanism; m5's evidence is a feasible
  timed route only, m17 also has the delayed-start probe (49 states), so the ordering fix still needs a replay on m5.
  Recommendation:
  1. SW2-1317 first (report "budget exhausted", suppress identical retries; dispatch.cpp:714). It protects memory and
     CPU but does not unblock the serial drain: the lift-clearing moves are inside the rejected plan, so waiting for
     a state change may leave the retrieve stuck; it needs a different planning attempt to resume.
  2. Test a real release dependency (a checked DAG edge from the motion/event that releases the shared lift
     approach) on both requests (m17 plan 111, m5 plan 195) at normal wait cost; require both full retrieves to plan
     under the existing cap; inspect the emitted action dependencies and any lost parallelism. This extends the
     SW2-1316 proposal (jira_drafts_arkona.md:362): it needs to know which route uses the lift and when it clears.
  3. SW2-1318 stays the general fix; land the release dependency first if it works cleanly on both. Two distinct
     moves support the experiment but say little about broader drain coverage.
  Codex verified test/arkona-fixes clean at 56231f0dc with a matching stamp.
- Release-dependency experiment drafted (scratch, uncommitted, awaiting Jon's go): scheduler.cpp, after AGV
  assignment and RemoveRedundantEdges, before ValidateEventSequence (so validation sees it): checked DAG edges
  (WouldCreateCycle, then AddDependency) from the last cross-floor tray moves of the other AGVs to the waiting trip:
  m17 plan 111: TRAY_MOVE t126 -> 216 (a5, f5 -> f2) and t213 -> 217 (a2, f5 -> f2) -> a4 125 -> 506;
  m5 plan 195: TRAY_MOVE t405 -> 504 (a5, f4 -> f5) and t119 -> 505 (a1, f4 -> f5) -> a2 227 -> 404.
  Events found by text; a missing releaser throws. safe_interval_agv_planner.cpp logs SIPP counts and start time on
  success. Pass: both full retrieves plan under the 5M cap at normal wait cost. Then inspect the replayed response's
  action dependencies for the new ordering, and the start gap after the lift's release (lost parallelism).
- Release-dependency experiment (Jon approved; patch release_edge_probe.patch; replays m17_replay/release_m17,
  release_m5, with build stamps; normal wait cost):
  - m17 plan 111: both edges added, no cycle (t126 -> 216 [event 5] and t213 -> 217 [event 6] -> a4 125 -> 506
    [event 26]). The full retrieve plans (143 commands); a4's search 49 closed / 150 discovered.
  - Action dependencies (artifacts' replayed schedules, a4's first move 125 -> 126): with the DAG edge its parents
    are a2 256L -> 217L (the last motion of the t213 carry) and a4's own lift-down; 79 ancestor actions from other
    AGVs. In the delayed-start probe (order/) and the /64 probe (wait64/), the same move's parents are only a2
    126 -> 127 and a4's lift-down; 31 ancestors from other AGVs. So the delayed-start probe was not enforced by
    dispatch, as Codex said, and the DAG edge is.
  - m5 plan 195: both edges added, no cycle (t405 -> 504 [7], t119 -> 505 [5] -> a2 227 -> 404 [24]). a2's move now
    plans (16 closed / 50 discovered), but the plan then fails on the next follower: a4 226@90 (f2) -> 403@90 (f4),
    event 27, SIPP limit (5,000,000 / 10,540,218), behind a2's own lift use. Hand-picked edges fix one follower and
    expose the next; a rule must cover every trip that follows another AGV through the same lift in a plan, in
    effect serializing lift use (which the shaft already forces). Result: pass for m17, fail for m5 as built.
  - Lost parallelism: not measured precisely here (no interval dump in these replays); the edge from the tray move
    releases at the drop (later than the lift's release by the drive off the lift), less than the 67 s of the
    last-event probe.
- Clean stack restored after the experiment: two scratch files reverted, launcher/scheduler/central rebuilt
  (0 warnings, relinked 20:35 local), built_head 56231f0dc, tree clean, 13 staged files present.
- Parent's reading of the release-edge result (2026-11-20): single release edge: pass m17, fail m5 (next follower);
  a real DAG edge is enforced by dispatch, the delayed-start probe was not. The unit is "trips through one lift in
  one plan happen in sequence": the lift as a resource, which the planner does not model today.
  Candidate rule (to test before committing): per VRC, chain the events whose planned route uses it, in assignment
  order, each with a cycle-checked edge from the previous user's last event on the lift. Lost parallelism should be
  approach driving, not lift time (one AGV rides at a time); to be measured. Needs at assignment time which VRC
  each trip and carry uses: known where routes are costed (ComputeAgvAssignmentEdgeCosts for AGV trips, the tray
  route search in tray assignment), not guaranteed later (motion planning may take another lift than the one
  costed, as in the SW2-1290 recording). Test plan: scratch rule on plans 111 and 195 (both end to end), then the
  full m5/m17 request sets for regressions and plan-duration change, then the 0.5 sets.
  Priority: containment (SW2-1317) still first; ordering (a per-lift serialization rule, larger than one edge,
  overlapping SW2-1316) vs SW2-1318 dominance (no lift knowledge, covers followers) is now open; give Jon both with
  costs.
- Per-lift rule drafted as scratch (Jon chose it; uncommitted, awaiting build go): in ValidateEventSequence, which
  already walks the events in topological order and computes each AGV trip's and tray carry's static route
  (FindPosePath, others standing where the working state has them), each route's floor changes are mapped to a lift
  (key: the x,y of the stop, shared by all stops of one VRC). Each event using a lift gets a cycle-checked DAG edge
  from the previous event (in that order) that used the same lift. Edges run forward in the order just walked, so a
  cycle is not expected; it is checked and logged anyway. Uses the validation route, which may differ from the lift
  motion planning takes (SW2-1290 recording). The parent is the previous user's whole event (trip or carry, ending at
  its destination), not the moment it leaves the lift; this overstates the wait, to be measured. Plus SIPP success
  counts. Tests: plans 111 and 195 end to end, then the full m5/m17 sets, then the 0.5 sets.
- Codex review of the per-lift draft (pasted by Jon): build for the two diagnostic replays only, after two fixes,
  both applied: chain keyed by VRC id (Layout::GetVrcForNodeId on both ends of each floor change; a floor change
  not on one VRC throws); a missing vertex, a cycle or an edge that cannot be added throws (an already-present edge
  counts as success), so a broken chain cannot pass. Each predicted lift use is logged. Interpretation: the action
  builder already orders real VRC commands through carriage exit (action_graph.cpp:139); what is missing is a
  reservation before SIPP. The draft predicts lift use from the static validation route and orders whole events,
  including the previous user's drive away; motion planning may choose another lift and recomputes the topological
  order. For 111 and 195 log predicted vs actual VRC per event, the edges that survive into dispatched dependencies,
  and the time from actual lift clearance to the follower's first move; on 195 check both a2 227->404 and a4
  226->403. Only if both full retrieves pass, run the broader sets and compare makespan and search counts.
  Containment first, SW2-1318 open.
- Per-lift chain probe (Jon approved; patch lift_chain_probe.patch; replays m17_replay/lift_m17, lift_m5, stamped;
  analysis script in the session scratchpad, schedules read from the replayed responses):
  - Both full retrieves plan at normal wait cost: plan 111 (142 commands), plan 195 (152 commands). No SIPP failure;
    largest search 185 closed (m17), 36 (m5). Followers: a4 125 -> 506 49/150; a2 227 -> 404 16/50; a4 226 -> 403
    35/95 (m5's second follower, which failed with the single edges, now plans).
  - Chain: m17 11 lift uses, 10 edges added; m5 13 uses, 12 edges; no cycle, no broken chain (the probe would have
    thrown). Predicted lift = VRC1 for every use in both plans; actual entries into lift stops in the schedules are
    all VRC1 too (no VRC2 use predicted or taken). Predicted uses outnumber actual entries by one per AGV here and
    there, because a route starting on a lift stop (e.g. a4 at b1, node 1) counts as a use but not as an entry.
  - Edges reach dispatch: a4's first move 125 -> 126 has parent a2 256L -> 217L (m17); in m5 a2 227 -> 265 has parent
    a5 513L -> 504L and a4 226 -> 227 has parent a2 514L -> 505L.
  - Cost, from the schedules' dependency timing (start = latest parent end, plus durations; ignores planned idle):
    m17 makespan 1614 s with the chain vs 1445 s with the two hand-picked release edges vs 1399 s for the /64 plan
    (no chain): +215 s (+15%) over the unchained plan. Lift handover gaps (leader's exit to follower's entry) 53-95 s
    with the chain vs 24-70 s without; the chain also changed the order of lift users (a2 before a5 at the start).
    m5: gaps 43-52 s; no unchained plan of 195 exists to compare.
  - Reading: the rule solves both diagnostic requests, including the follower that hand-picked edges missed, and its
    lift predictions matched motion planning here (one lift in use). The price is whole-event ordering: about 15% on
    m17's makespan. Not yet tested: the full m5/m17 request sets, the 0.5 sets, layouts with two usable lifts where the
    prediction can disagree with motion planning.
- Clean stack restored after the probe (two files reverted, rebuilt 20:43 local, 0 warnings, stamped 56231f0dc,
  tree clean, 13 staged files).
- Parent's qualifications on the lift-chain reading (2026-11-20):
  - The +15% is against the /64 plan, which is not deployable (the real unchained planner fails this request): "15%
    longer than the best plan found by the diagnostic, on one contended plan", from dependency timing with planned
    idle ignored (estimates). The hand-picked edges cost +3% over /64, so most of the chain's cost is its ordering and
    breadth (whole events, assignment order), not ordering as such.
  - The chain follows the validation walk's topological order and reordered lift users. A better order needs each
    event's expected time at the lift, which is only known after motion planning; assignment costs give a rough
    estimate (untested), otherwise it means planning the lift as a resource inside motion planning (a redesign).
  - Predicted lift = driven lift was untestable here (one usable lift). On two usable lifts the chain can serialize
    trips that would use different lifts, or chain on the wrong one; SW2-1290's recording already shows motion
    planning driving a different VRC than tray assignment routed. Main unknown.
  - Decision between the chain and SW2-1318 still needs, in order (each with Jon's go): (1) full m17 and m5 request
    sets with the chain: every previously planning request still plans, the SIPP-limit ones plan, the distribution
    of makespan change; (2) the 0.5 sets (m7, m12); (3) the scheduler tests with recordings, incl. pecos (layout
    with VRCs): how many recordings change and whether a two-lift case shows the wrong-lift problem. Small cost on
    1-3: chain as the drain unblock, SW2-1318 later; bad makespan or two-lift behaviour: dominance first.
    Containment first either way.
- Check 1, full request sets with the lift chain (Jon approved; artifacts/sw2_arkona_test/m17_replay/set_base_*,
  set_chain_*; base = clean 56231f0dc, chain = lift_chain_probe.patch, library sha identical to the lift_m17 probe;
  both stamped; ratio-1.0 params; m17 requests 0-111 (112-118 only retry 111), m5 all 401; comparison script in the
  session scratchpad, plan length from schedule dependency timing with planned idle ignored):
  - m17 (112): 55 plan in both, 1 fixed (111), 0 regressed; 56 have no work in either run (0 commands, no failure
    note, identical). SIPP limit: base 1, chain 0. No chain errors.
  - m5 (401): 336 plan in both, 11 fixed (195-205, the SIPP-limit requests), 0 regressed; 54 fail or are empty in
    both: 32 with no work, 22 pre-motion validation failures with identical notes (SW2-1313/SW2-1316 class,
    untouched by the chain). SIPP limit: base 11, chain 0.
  - Plan length, chain / base, over plans that plan in both: m17 (55): median 1.000, p90 1.098, min 0.922, max 1.214,
    17 changed; m5 (336): median 1.000, p90 1.152, min 0.922, max 1.211, 53 changed (largest: 300-304, 521 -> 630 s,
    the same request retried). So most plans are unchanged; about a third to a sixth change, up to +21%, some
    shorter (down to -8%).
  - Clean stack restored afterwards (rebuilt 20:54 local, stamped 56231f0dc, tree clean, library sha matches the base
    replays, 13 staged files).
- Check 1 additions (parent's request): summed plan length chain/base over plans in both: m17 39,151 / 38,301 s =
  1.022 (55 plans); m5 241,964 / 237,937 s = 1.017 (336 plans): about +2% throughput cost. Two lifts: in the chained
  schedules only 1 plan per set has any VRC2 command and none uses both VRCs; predicted lift uses m17 VRC1 251 / VRC2
  9, m5 VRC1 2,022 / VRC2 9. At ratio 1.0 b2's held AGV blocks the VRC2 shaft, so check 1 says nothing about the
  two-lift question; check 2 (ratio 0.5, where VRC2 should be usable) and check 3 must carry it, and check 2's reading
  must count plans that use both lifts and compare predicted with driven lift per event.
- Check 2, ratio-0.5 sets with the lift chain (Jon approved; m17_replay/r05_base_*, r05_chain_*; base clean
  56231f0dc, chain lib 4988a664 as before; default ratio-0.5 params; m12 fill 241 requests, m7 drain 159):
  - m12: 129 plan in both, 0 fixed, 0 regressed; 112 in neither (111 no work, 1 ordering failure with the same note).
    m7: 149 both, 0 fixed, 0 regressed; 10 neither (8 no work, 2 pre-motion validation, same notes). No SIPP-limit
    failure in either run at 0.5; no chain errors.
  - Plan length chain/base: m12 summed 69,825 / 67,917 s = 1.028; median 1.000, p90 1.095, max 1.608 (5 plans
    1.39-1.61x, e.g. plan 32 241 -> 387 s), 15 of 129 changed. m7 summed 142,470 / 134,615 s = 1.058; median 1.000,
    p90 1.224, max 1.236, 54 of 149 changed. At 0.5 the chain fixes nothing (nothing failed) and costs 3-6%
    throughput, more than at 1.0 (+2%), with single plans up to +61%.
  - Two lifts (the question check 1 could not answer): m12 has 59 plans with VRC commands on both lifts (58
    predicted to use both); m7 none. Per AGV per plan, predicted lifts vs lifts actually ridden (a ride = entering a
    stop and leaving from another stop of the same VRC): m12 206 of 217 equal, 11 predicted a lift not ridden, 0 rode
    a lift not predicted; m7 327 of 340 equal, 13 predicted-not-ridden, 0 unpredicted rides. So no wrong-lift case on
    Arkona at 0.5. A separate gap: in m12, 16 AGV-plans drive through a lift stop on one floor without riding (the
    aisle passes through the stop); on a BLift that position is shared across floors, so it is shaft use the chain
    does not order (SIPP still deconflicts it).
  - Clean stack restored (lib 87020584 as in the base replays, stamped 56231f0dc, tree clean, 13 staged files).
- Parent's reading of check 2 (2026-11-20): the chain is a blunt rule: 2% at 1.0, 3-6% at 0.5, single plans up to
  1.6x, to fix 12 requests at 1.0. Acceptable as a stated stopgap for the drain, weak as a permanent rule. Too wide
  (11/13 predicted-not-ridden uses chained for nothing) and too narrow (16 one-floor pass-throughs of a BLift stop
  not ordered, so the buried-wait failure can still occur there). Dominance (SW2-1318) has neither problem and no
  makespan cost, but is a larger change with cost unknown until built. Middle option to name, not build: chain only
  when the previous lift user's release is later than the follower's earliest start by more than a threshold (adds a
  tuning constant). Check 3 still worth doing (recordings on checked-in layouts). Containment first regardless.
- Worst check-2 plan explained (m12 plan 32, 241 -> 387 s, 1.61x): two jobs. a4 carries t409 up VRC1 (rides from
  b1, exits 410 -> 419 at 106-118 s). a1 drives 231 (f2) -> 408 (f4) to fetch t408 for bay b2. Unchained, motion
  planning sent a1 up the idle VRC2 (264 -> 237 at 24 s, out at 411 at 74 s), in parallel with a4. Validation's
  static route for a1 went via VRC1, so the chain ordered a1 after a4's whole carry on VRC1; a1 then rode VRC1 at
  185 s (67 s after a4 left) and everything after shifted by about 146 s. So the worst case is the chain forfeiting a
  free second lift because of the static prediction, the two-lift risk in another form (not a wrong-lift ride).
- Codex review of check 2 (pasted by Jon, 2026-11-20): keep the lift chain as an opt-in Arkona drain stopgap;
  SW2-1318 is the permanent fix; land SW2-1317 and suppress identical retries first. The replays recovered 12 failed
  requests that are two distinct failures plus retries, not a complete drain: run the full ratio-1.0 drain sim with
  the chain before calling the drain unblocked. Codex recomputed plan 32 from the emitted action dependencies:
  240.8 s -> 387.1 s; baseline a1 boards VRC2 at 24.5 s while a4 uses VRC1; chained, a1's first move waits for a4's
  whole carry to end at 160.2 s and boards VRC1 at 185.4 s (dispatch-level cost of ordering whole events from a
  static route prediction). The 2-6% is summed estimated makespan over requests planning both ways; live throughput
  is unmeasured. Wording fix: dominance = "no added event dependencies, plan duration unmeasured" (not "no makespan
  cost"). Defer the wait threshold (still needs to predict the lift and when it clears). If the chain is considered
  for default use, check 3 must include a two-usable-lift case and review changed dependency paths as well as
  recordings. Codex verified the checkout clean at 56231f0dc with a matching stamp.
- m18_drain10_chain (drain ratio 1.0, live, 2026-11-20 04:18 -> 06:04 UTC; local branch test/arkona-lift-chain
  4ab565b98 = test/arkona-fixes 56231f0dc + the per-lift chain probe, committed only so the harness accepts a clean
  tree; built and stamped): PASS, 115/115 retrieves (grade.py), 106 min, about 1.1 per minute. 0 failed plans,
  0 SIPP-limit searches, 0 chain errors, 343 chain edges added, largest successful search 32,376 closed (cap
  5,000,000). Memory flat: central RSS 13 GB, 27 GB free throughout (m17 ended at 31-32 GB). m17's failing retrieve
  (payload ...0142, a4 125 -> 506) planned first time with 49 closed / 150 discovered. First complete drain at ratio
  1.0. Caveats: the chain is a stopgap probe (opt-in, not for merge; costs 2-6% plan length in replays, can forfeit a
  free second lift); this layout at 1.0 uses one lift almost exclusively; drains at 0.5 and fills not run live with
  the chain. Checkout left on test/arkona-lift-chain with its build installed.
- m19_drain05_chain (drain ratio 0.5, live, 2026-11-20 13:14 -> 14:52 UTC, test/arkona-lift-chain 4ab565b98):
  115/115 retrieves SUCCESS in events.csv, 0 failed, 0 failed plans, 0 SIPP-limit searches, 0 chain errors, memory
  flat (13 GB central, 27 GB free), about 98 min. grade.py says FAIL only on its inventory check ("1 car in the
  garage"): it reads the state of the last plan request, which in m19 was the final retrieve itself (pending
  RETRIEVE + REBALANCE), so that state still holds the car being retrieved; events.csv shows it (payload ...0078)
  SUCCESS. In m18 a rebalance plan came after the last retrieve, so its state was empty. Substantively a pass: first
  complete drain at 0.5 (m7 stopped at 50). grade.py's inventory check needs to discount payloads whose retrieve in
  that last plan later succeeded (fix after the running sims finish).
- m20_fill05_chain (fill ratio 0.5, live, 2026-11-20 14:53 -> 16:35 UTC, test/arkona-lift-chain 4ab565b98): PASS,
  123/123 inserts (grade.py), 102 min. 0 failed plans, 0 SIPP-limit searches, 0 chain errors; memory flat (13 GB
  central, 26-27 GB free). Rate slowed from about 16 per 10 min early to 9-12 later. With m18 (drain 1.0 PASS) and
  m19 (drain 0.5, 115/115 SUCCESS, grader inventory artifact), the chain build has now completed drain 1.0, drain 0.5
  and fill 0.5 live. Not run on the chain build: fill 1.0 (passes without the chain, m16) and ratio 0.
- Correction (2026-11-20): my live counts of "failed plans" grepped the dispatcher's "Failed to plan" wording and
  missed the scheduler's "Failed job" lines. m18: 0. m19: 8 Failed job lines, m20: 4 (the status table's 4 is right),
  all "Pre-motion planning sanity check failed: Invalid destination ... Cannot find path" (validation class,
  SW2-1313/SW2-1316, not the chain), each retried and planned; no job dropped, both completed. m16 (no chain) had the
  same kind (4).
- Parent's review of m19/m20 and of my correction (2026-11-20):
  - m19: "115/115 by events.csv and by bay transitions; grader FAIL on an inventory check that cannot see the last
    retrieve", not PASS, until grade.py is fixed and m19 regraded (no rerun needed). Fix: take the final inventory from
    a state after the last job (the last garage state message, with the bay-transition count as cross-check), not the
    last plan request's base_state.
  - "Validation class, not chain" holds per request: ValidateEventSequence walks a fixed topological order, the state
    advances only by ApplyTo, and chain_lift_users runs after a move's check and only adds edges into the current
    event, so it does not feed a later check. Limits: across a run the chain changes what executes, so run counts with
    and without it are not like for like; the like-for-like evidence is replay check 2 (m7: same 2 validation failures
    in both builds); validation checks one topological order while later stages may use another, with or without
    the chain.
  - Correct counts: m19 8 "Failed job" lines = 4 job IDs (2 RETRIEVE, 2 REBALANCE_GARAGE) = 2 situations, each failing
    2 plan requests 60-90 ms apart (4 failed requests). m20 4 lines = 2 job IDs (INSERT + REBALANCE) = 1 situation,
    2 failed requests, a TRAY_MOVE (t129 to 233@-90, "Cannot find path from 331@-90"), the tray-route variant. m16:
    4 lines = 2 job IDs, 1 situation, AGV_MOVE. Each situation is an identical request retried within 100 ms and
    failing the same way (containment again). My earlier "6" and "5" job IDs were wrong.
  - Not watched by my monitor, checked: no "topological", "introduced a loop", "Failed to find open space", "no AGV
    has a cost", "not retained"; events.csv all SUCCESS. Each run has exactly 2 [ERROR] lines: rviz2 dies (exit -11)
    and rest_api dies (exit 1); the same two appear in m12, m16, m17 and m18 (pre-chain and chain), and neither
    run_one.sh, grade.py nor snapshot.sh uses them: known noise. Future monitors also grep "Failed job", "sanity check
    failed", "process has died", "terminate called" (a broken chain throws std::logic_error and would take the
    scheduler down) and non-SUCCESS rows in events.csv.
  - Status wording: drain 1.0 PASS (m18); fill 0.5 PASS (m20); drain 0.5 complete, regrade pending (m19); fill 1.0 not
    run on the chain stack; ratio 0 blocked on SW2-1319.
- m19 regraded offline (Codex, checked by the parent and by me in sim.log): 115 "Received request to remove payload
  from bay", 115 "remove_payload_from_bay response: success=true", 0 success=false, 115 'bay_cleared' transitions;
  final bay states b1 ready_to_retrieve, b2 ready_to_insert. With 115 unique SUCCESS rows in events.csv: 0 cars in the
  garage, 0 in bays. Status: m19 PASS (offline regrade from tracker removals; automated grade FAIL kept in run.log,
  the grader read the state before the last retrieve). run.log left untouched. Harness follow-up (diff for Jon): capture
  a garage-state snapshot after the last job and before shutdown, and point grade.py's inventory check at it.
- Scope limit (Codex): fills run from empty to 123 cars and drains start from a separate 115-car fixture, so a fill
  followed by a drain of the same cars is unverified.
- Parent's recommended next steps (Jon's decisions): (1) drain at ratio 0 on the chain stack, live: independent of the
  SW2-1319 admission decision, unblocked and untested (best so far 39/115 on stack A); (2) fill at 1.0 on the chain
  stack: replay m16's requests first, live only if the chain is to be enabled for fills or the exact build must be
  qualified; (3) fix direction still open: chain is a test-only probe, not mergeable as built; containment first, then
  chain-as-stopgap vs SW2-1318.
- Rebase (parent, at Jon's request, 2026-11-20): all jmg/* and test/* branches onto main 932080264 (includes #1080
  tuned AGV costs: planner cost model, SIPP, agv_assignment.cpp, 55 re-recorded scenarios; and #1079). Checkout now
  test/arkona-lift-chain 9858e7a41 (was 4ab565b98), clean; installed build (lib a78df745) and built_head are from the
  old commit, so the harness will refuse to run until rebuilt and restamped (ask Jon first). New tips: test/arkona-fixes
  24473ce0f, test/arkona-base e248a63a2, SW2-1284 069bb52fa, SW2-1288 ab6ed4008, SW2-1290 e3636d4b4, SW2-1309
  1fb283d9f, SW2-1310 3a1dc572b, SW2-1311 add587f2e, SW2-1312 ae42263b1, SW2-1313 7c03b199e. Conflict: QueuedRetrieves
  WithAgvUnderEmptyTrayInBay.yaml re-recorded by both #1080 and SW2-1290; main's kept, so that recording check fails on
  SW2-1290 and the test branches until re-recorded, and the 46 s figure in the SW2-1290 PR draft is stale. Files changed
  by both main and the stack: safe_interval_agv_planner.cpp, safe_interval_path_planning.cpp, agv_assignment.cpp.
  Nothing built or tested on the new base; all earlier counts, recording checks and replays are for the old base, and
  runs on the new base (#1080 AGV timings) are not like-for-like with m16-m20.
- PR #1084 session borrowed and returned the checkout (2026-11-20): back on test/arkona-lift-chain 9858e7a41, clean;
  build/ and install/ hold scheduler built from jmg/SW2-1284. SW2-1284 amended locally to 9074c255f (was 069bb52fa,
  not pushed); test/arkona-lift-chain is still stacked on the old commit (the parent restacks). Rebuild needed before
  any run.
