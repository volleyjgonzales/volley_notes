# Bound the safe interval search (draft design, 2026-11-18)

## Problem (measured)
- SIPP (safe_interval_agv_planner -> BestFirstSearch) stops only at kMaxExpansions = 5,000,000 expanded states.
  On Arkona a search for an unreachable unloaded cross-floor move discovers ~12 M states before giving up; in the
  sim the scheduler's process grew ~5 GB per such search (10 s watchdog samples: 20 -> 25 GB at 15:43:26-56;
  26 -> 35 GB over two searches at 15:55-15:56, stopped by the watchdog at 5 GB free). Retries repeat the same
  request every ~40 s. Jon L's drain OOM fits (his log not seen).
- Reproduced in three runs (ratio 0.5 fill; exits-clear ratio 1.0 fill; replay of call 5 with exit spots disabled).
- SW2-1288 step (a) removes one trigger (moves past AGVs held in bays); others remain.

## Code today (#1085 / SW2-1252, open, base main; SW2-1171 has the same loop)
- best_first_search.hpp: SearchStats {discovered, expanded, lowered_cost, open}; SearchResult {path, stats};
  loop `for(expansions = 1; !open.IsEmpty() && expansions <= detail::kMaxExpansions; ...)`.
- safe_interval_agv_planner.cpp: BestFirstSearch(initial_state, sipp_env); on no path logs
  "SIPP failed: n_closed=..." and returns nullopt -> "no traj_segment" -> "CHUGG failed to find a solution".

## Proposal
1. BestFirstSearch takes a SearchLimits {max_expanded, max_discovered, optional wall-time deadline}; defaults keep
   today's behaviour for every caller except SIPP. SearchResult says whether a limit stopped it and which.
2. SIPP passes a tighter budget: max_discovered sized from measured successful searches (largest discovered count
   across the scheduler test suite and the Arkona replays, with margin), plus a wall-time limit as a backstop.
3. The failure reason reaches the job: "motion search for a2 <src> -> <dst> stopped at its limit (N states)" instead
   of "CHUGG failed to find a solution". With SW2-1171's failure reasons if it lands first.
4. Tests: unit test in best_first_search_tests (unreachable goal, budget hit, limit reported); SIPP test with an
   unreachable goal returns fast; recordings unchanged (limits above every successful search).

## Open questions for review
- Base: stack on #1085 (introduces SearchStats/SearchResult) or SW2-1171 (also rewrites the loop and adds failure
  reasons)? Which merges first?
- Limit by discovered states (proxy for memory), by time, or both? Time makes results machine-dependent.
- How to size the cap: instrument max discovered over the test suite + replays first.
- Does memory return after a failed search (allocator keeps it)? A cap bounds the peak; returning is separate.

## Parent review (2026-11-18), adopted
- Base on main (safety net for every site; #1085/SW2-1171 are weeks out). Smallest form: limits as an argument at
  best_first_search.hpp:17/:198; #1085's rebase folds them into SearchStats/SearchResult (Jon's own conflict, say so in
  the PR). Not inside #1085 (its claim is no behaviour change).
- Limit expanded and discovered counts only; no wall-clock limit in the search (machine-dependent, breaks
  Deterministic tests/recordings). Optional outside guard that only logs, or none.
- Sizing: instrument the floor (max discovered/expanded over scheduler + motion planner suites, Arkona replays, CI
  system tests); pick the cap from a memory budget (~400 B per discovered state measured: e.g. 1 GB ~ 2.5 M states);
  report both. Optional scheduler parameter (pattern of #1074). Re-measure after #1080 (wheel mode) and SW2-1171.
- Stop reason: goal found / exhausted (no route) / limit reached (unknown), in the result and the job message with
  AGV, source, destination, counts (SW2-1252 lists it as out of scope).
- Look at a time horizon (AddTraversalNeighbors wait generation): if practical, cap = safety net, horizon = real fix,
  two steps.
- Other callers (tray path, open space, static path, AGV arrangement): pose-like states bounded by the graph; keep
  defaults; state why.
- Measure resident memory before / at cap / a minute after; no trimming in this change.
- Retry loop belongs with SW2-1273 family; link.
- Tests: unreachable goal ends exhausted or limit, quickly; N states succeeds with limit N, fails with N-1; same
  request twice same result; recordings incl. system tests.
- Draft a Jira ticket with measurements (measured/inferred), three reproductions; keep "Jon L's OOM fits" tentative.

## Horizon: first look (safe_interval_path_planning.cpp, main)
- A SIPP state is (goal index, source, target, safe interval). Waits are generated in AddWaitForTraversalNeighbors:
  for each outgoing traversal, one wait state per future safe interval of that edge (chained waits are not
  generated). So the state space is roughly poses x safe intervals per edge x goals; it is finite only because the
  schedule's intervals are finite, and an "infinite" last interval per edge keeps every pose reachable at some time.
  With many committed motions there are many intervals per edge, hence ~12 M states before the cap.
- A horizon is practical to express there: skip safe intervals beginning after earliest_start + H (and in the
  traversal neighbours). Risk: a legitimate plan that must wait longer than H (e.g. for a VRC used by a long earlier
  move) would then fail as "no route within horizon"; H must exceed the schedule's planned span, which the planner
  knows (last committed event end). So: cap first (safety net), horizon second (proves infeasible moves quickly),
  as the review suggests.

## Measurement (2026-11-18 ~03:02 UTC), branch tmp/sipp-measure = origin/main + temporary recorder
Recorder: RecordSearchSizeForMeasurement at both SingleSourceSearch call sites in safe_interval_agv_planner.cpp,
appends "found discovered expanded goals" to $SIPP_STATS_FILE. Data in artifacts/sipp_measure/.
| source | searches found | max discovered | p99 | > 2.5 M |
|---|---|---|---|---|
| motion_planner unit tests | 22 | 14,826 | 14,826 | 0 |
| scheduler_advanced_tests | 61 | 1,533 | 1,533 | 0 |
| scheduler unit tests | 1,111 | 338,645 | 12,200 | 0 |
| Jon L fill, 32 requests (AS_RUN layout) | 131 | 81,674 | 73,813 | 0 |
| my ratio-1.0 bag, 17 requests | 65 | 314,160 | 314,160 | 0 |
| Jon L drain, 1,013 requests (~100 before its deadlock plan motions) | 528 | 10,825,792 | 3,624,491 | 8 (3 > 5 M) |
- No failed search in any of these (failures seen only in the live sims: ~12 M discovered at the 5 M expanded cap).
- Largest successful: 10,825,792 discovered / 4,450,790 expanded, single goal (~4.3 GB at ~400 B/state).
- CONCLUSION: successful and failing searches overlap in size; a count cap cannot separate them. A cap at a 1 GB
  budget (~2.5 M) would fail 8 real drain plans; a cap above the largest success saves ~nothing vs today. The search
  needs to stop generating unbounded waiting states: horizon (or other pruning of wait states) becomes the main fix,
  the count cap only a last-resort net above the largest legitimate search. Caveat: measured on main's code; the
  large drain searches may shrink with #1084/1288a/1290 (re-measure on the combined tree).

## Stopped (2026-11-18, Jon: "I just want something to unblock Jon L, we don't need to fix every problem now")
- Partial re-measure on the combined tree (fill + first 200 drain requests) before stopping: fill 243 searches, max
  81,674; drain 2,407 searches, max 10,825,792, 7 > 2.5 M, 12 failed. Combined fixes do not shrink the large drain
  searches. Search-bound work paused; parent asked for the minimal unblock path.
