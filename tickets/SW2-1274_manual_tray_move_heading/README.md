# SW2-1274: manual tray moves get the retrieval heading instead of the commanded one

Jira: https://volleyautomation.atlassian.net/browse/SW2-1274 (Bug, Highest, To Do, parent SW2-1067).
Status: Phase 1 (read-only analysis) done 2026-11-17; proposal sent to the "SW2-1171 guide" session for review.
Waiting for that review and for Jon's go-ahead before Phase 2.

## Ticket
- Expected: in manual dispatch mode, a tray move sent from the NOC parks a loaded tray at any enabled
  node in any heading the layout allows.
- Reported on 26.46, combined layout (`5675_pecos_combined`):
  - payload not reciprocal: 13@-90 -> 15@-90 ends at 15@90 with a rotation in the plan
  - payload reciprocal: 5@90 -> 2@-90 ends at 2@90 with a rotation

## Path from the NOC to the scheduler
- REST `dispatch_move_tray` (MoveTray, no allow_reciprocal) and `dispatch_repark_tray` (ReparkTray,
  `allow_reciprocal = False`), `src/central_api/central_api/rest_api.py:1220-1236` on 26.46.
- Dispatch keeps the pose unchanged: `MoveTrayJob::ToRos` / `ReparkTrayJob::ToRos`,
  `src/central/src/dispatch_jobs.cpp:96-123`. Dispatch never touches the heading.
- Scheduler: `TYPE_MOVE_TRAY` and `TYPE_REPARK_TRAY` both go to
  `ExpandReparkTrayJob(ctx, job.tray_id, job_index, job.allow_reciprocal, job.destination)`,
  `src/planner/scheduler/src/scheduler.cpp:264-266`. allow_reciprocal is false for both NOC moves.

## Cause (origin/main d3a2d9714)
`src/planner/scheduler/src/job_expansion.cpp:351-367`, `Scheduler::ExpandReparkTrayJob`:
```cpp
const auto retrieval_heading_opt = FindPreferredTrayHeadingForRetrieval(dest->node_id, payload_opt);
if(is_reciprocal_heading_allowed && IsParkingWithoutBayOrCharger(working_state, dest->node_id)) {
  if(payload_opt) { dest->heading = retrieval_heading_opt.value_or(dest->heading); }   // :357
  else { KeepTrayHeadingIfEquivalent(*dest, tray_opt->pose.heading); }
}
if(tray_opt->pose == *dest) { return {}; }
dest->heading = retrieval_heading_opt.value_or(dest->heading);                         // :366  <- bug
```
Line 366 overwrites the destination heading with the retrieval heading for every loaded tray whose
destination node has one, even when `allow_reciprocal` is false. Retrieval headings exist only for
TYPE_PARKING nodes (`StorePreferredPayloadHeadingsForRetrieval`, scheduler.cpp:97-136), so this hits a
loaded tray sent to a parking node, which is the ticket's case. `ResolveDestinationHeading` in
`AssignTrays` (tray_assignment.cpp:188, 638-657) keeps the heading whenever the vertex exists. It is not
the cause.

Combined layout: both bays have `headings: [90]` and `faces_reciprocal: true`. That gives an inbound
heading of -90 (`GetInboundHeading` = headings[0] + 180) and a retrieval heading of 90 for every
parking node that can reach the retrieve bay. A non-reciprocal payload therefore gets tray heading 90 and
a reciprocal one gets -90 (`FindPreferredTrayHeadingForRetrieval`, tray_assignment.cpp:876-886).
- Example 1 (non-reciprocal, 15@-90 -> 15@90) is explained exactly.
- Example 2 (reciprocal, 2@-90 requested) should give -90 by this code, the heading that was asked
  for, so line 366 would not change it. Either the payload was not `reciprocal_to_tray` in the
  scheduler's state, or node 2 has another cause. The Phase 2 scenario test settles it.

The only other callers of `ExpandReparkTrayJob` with a destination and a tray are bays (:244) and VECS
(:844). Neither is a parking node, so neither has a retrieval heading and line 366 is a no-op for them.
Line 513 has no tray. **Line 366 matters only for the NOC MOVE_TRAY / REPARK_TRAY jobs.**

## Introducing commit and "regression in 26.46"
- The post-validation override is old. It was added by `9d6877dd6` (2025-03-19, volleypaul, "fulton sim scenario
  insert, clean garage, repark tray, and retrieval orientation (#116)") as `UseRetrievalHeading(dst, ...)` after
  the destination checks, next to the allow_recip block. Its comment in that block said the retrieval heading
  is preferred "Except if the attendant manually moved the tray." The later unconditional call defeats that.
- It was carried unchanged through `6664181d5` (move to planner), `110dff33c`, `7d2dd4a60` and `725b7d0ef`
  (2026-10-29/30 refactors, "applies it at the same two points as before").
- 26.44 `PlanReparkTrayJob` (scheduler.cpp:938-1062 at tag 26.44) has the same logic: allow_recip block,
  early return, validation, then `UsePreferredHeading` -> `UseRetrievalHeading` unconditionally.
  `InitRetrievalHeadings` at 26.44 equals `StorePreferredPayloadHeadingsForRetrieval` at 26.46.
- Dispatch (`git diff 26.44 26.46 -- src/central`) and central_api changed nothing on these moves.
- What did change for this site between the tags: `6246531ca` (2026-11-12, paula van camp, "give bay7 priority
  over b21 in combined layout") makes bay 21 the back of `bay_prioritization`, so retrieval headings are
  now computed toward bay 21. Also `params_5675_pecos_combined.yaml` is new in 26.46, so the site may only
  have started running this layout with 26.46. Both bays share the heading, so the retrieval heading value is
  the same. Only reachability could differ. **Not verified**: no code change between 26.44 and 26.46 explains the
  report, so "regression" most likely means the site first saw the old behaviour on 26.46.

Commands:
```bash
git blame -L 351,371 origin/main -- src/planner/scheduler/src/job_expansion.cpp
git show 26.44:src/planner/scheduler/src/scheduler.cpp | sed -n 938,1062p
git show 26.44:src/planner/scheduler/src/scheduler.cpp | sed -n 1773,1850p   # UsePreferredHeading / UseRetrievalHeading
git log --format='%h %ad %an %s' --date=short -S "UseRetrievalHeading(" | cat
git log --oneline 26.44..26.46 -- src/config/site_config/layouts/5675_pecos_combined.yaml
git diff 26.44 26.46 -- src/central/src/dispatch.cpp src/central/src/dispatch_jobs.cpp
```

## Proposal
### A (recommended): scheduler, delete job_expansion.cpp:366
- A fixed destination with `allow_reciprocal = false` keeps the commanded heading.
- With `allow_reciprocal = true`, a loaded tray going to a plain parking node still takes the retrieval
  heading (line 357). That is what the code is for: retrieve-ready parking for stored payloads.
- Automatic parking (stores, blocking-tray reparks, rebalancing) does not come through here with a fixed
  destination. It uses `is_retrieval_heading_enforced` in the tray search (tray_assignment.cpp:528, 896-906),
  which this change leaves alone.
- Diff: remove the line. Optionally move `retrieval_heading_opt` into the `if(payload_opt)` branch, since only
  357 uses it. Keeping the lookup where it is gives the smaller diff.

### B (not recommended): dispatch / central
Dispatch already sends `allow_reciprocal = false` and the exact pose. It cannot stop the scheduler from
overriding the heading without a new field such as `is_heading_required`. That would mean a message change,
the same scheduler change, and a NOC/REST change, all for the same effect as A.

### Test (Phase 2)
- New initial state `initial_states/5675_pecos_combined/loaded_trays_at_w13_and_p5.yaml`:
  - one AGV parked out of the way (W8 or a charger)
  - tray A at 13@-90 with a non-reciprocal payload, tray B at 5@90 with a `reciprocal_to_tray` payload
  - 15 and 2 empty
- `ReparkTrayJob.KeepsCommandedHeading` in `test/src/jobs/repark_tray_job_tests.cpp`, with scenario files under
  `plan/repark_tray_job/`:
  - `.non_reciprocal`: MOVE_TRAY tray A to 15@-90
  - `.reciprocal`: REPARK_TRAY tray B to 2@-90 with `allow_reciprocal: false`

  Each asserts that the response succeeds, the job is scheduled, and the tray's last pose change ends at
  the commanded pose.
- Guard: `ReparkTrayJob.AllowReciprocalTakesRetrievalHeading`, REPARK_TRAY tray A to 15@-90 with
  `allow_reciprocal: true`, ends at 15@90.
- Expect `.non_reciprocal` to fail on main and pass with A. If `.reciprocal` passes on main, example 2 has
  another cause and goes to a follow-up.
- Recordings: only scenarios with a loaded tray sent by MOVE_TRAY/REPARK_TRAY (allow_reciprocal false) to a
  parking node whose retrieval heading differs from the request can change. Candidates from
  `git grep -E "type: (MOVE_TRAY|REPARK_TRAY)" -- src/planner/scheduler/test/scenarios`:
  - `repark_tray_job/ReturnsTrayAfterEarlierRepark`, `AdvancesBlockersToWaypoint`
  - `retrieve_job/FailedJobLeavesNoEvents`
  - `insert_job/EvictionAfterCarryingEarlierTray`, `StallBlockedByAgvRouteClearedByEarlierTrayMove`
  - `move_job/*`

  None is known to change. `SCHEDULER_CHECK_RECORDINGS=1` will show it.

### Conflicts with the stack
- SW2-1250 (#1076), SW2-1251, SW2-1252 and SW2-1171 all keep `ExpandReparkTrayJob` byte-identical
  (line 366, or 367 on SW2-1252/SW2-1171). Their job_expansion.cpp hunks are at 11, 147, 197, 396, 606, 941
  and 968, none inside 317-381.
- None of them touches `repark_tray_job_tests.cpp`. The only test-side risk is the stack's namespace and
  include renames (SW2-1250 moves motion_planner into `volley::motion_planner`). The new test uses only
  `scenarios::Plan` and messages, so it should rebase cleanly.

### Follow-ups (not in this fix)
- Example 2 if the test shows main already keeps 2@-90 (check the site's payload `reciprocal_to_tray`).
- Check whether `6246531ca` (bay 7 vs 21 priority) did what its title says. The back of `bay_prioritization`
  is the bay preferred for retrieve, so prioritization_value 1 on bay 7 makes bay 21 the retrieve bay.
- `ResolveBlockingTrays` TODO "Apply the preferred retrieval heading to this destination" (tray_assignment.cpp).

## Review (parent session, 2026-11-17): agrees with the cause and fix A; four points
1. **Per-node retrieval heading (example 2).** `SetRetrievalHeading` has one caller (scheduler.cpp:134). It stores
   the single layout-wide `preferred_retrieval_heading`, here reverse(inbound of bay 21) = 90, or nothing
   when node@90 cannot reach the bay. No node can hold -90. With reciprocal_to_tray true, line 366 gives -90 or
   leaves the heading alone, and never produces 2@90. Example 2 cannot come from this line unless the
   scheduler's state had the payload as not reciprocal. Whether nodes 2, 5, 13 and 15 have a heading at all
   (reachability) shows up in the Phase 2 test. Plan: write both reproductions first and show each failing on
   main for the ticket's reason (final pose 15@90 / 2@90), then passing with the fix. If `.reciprocal` passes on
   main, say so and do not call example 2 fixed.
   `git grep -n "SetRetrievalHeading" origin/main -- src`
2. **Retrievability after a manual move.** Add `RetrieveJob.AfterManualMoveOffRetrievalHeading` (combined layout,
   payload parked at 15@-90 non-reciprocal) and say in the PR where the plan rotates. Parking nodes have
   `rotation_allowed: false`; only W8 and W22 allow rotation (`headings: [0, 90]`), so the rotation should
   happen on the way at W8/W22. If the retrieve fails, tell Jon before merge.
3. **Senders of fixed-pose MOVE_TRAY / REPARK_TRAY.** Dispatch creates them only in its service handlers,
   `/central/move_tray` (dispatch.cpp:342) and `/central/repark_tray` (dispatch.cpp:376); no automated dispatch
   flow (rebalance, clean garage, failed retrieve) makes one. Callers of those services:
   - REST `POST /api/dispatch/move-tray` (`DispatchMoveTray`, rest_api.py:2135) -> MoveTray, no flag
   - REST `POST /api/dispatch/repark-tray` (`DispatchReparkTray`, rest_api.py:2188) -> ReparkTray with
     allow_reciprocal hardcoded False (rest_api.py:1240)
   - simulator sim events (simulator.cpp:120, 152) driven by exerciser scenarios (`src/scenario/scenarios/*`:
     charge_then_repark, tiny_lot_move_tray, triple_pick, vrc_map_multi*, eccles playground) and system_tests
   - not in rest_api_v3

   Which external clients call the two v1 REST endpoints (NOC only?) is not visible in this repo; ask Jon. No
   automated source relies on the correction.
   `git grep -n -E "make_unique<(ReparkTrayJob|MoveTrayJob)>" origin/main -- src/central/src`
4. **Early return at :363** now compares against the commanded pose, which is the intended meaning. Phase 2:
   find or add a scenario for "already there, no events".

For Jon:
- The ticket reply draft should say plainly (marked unverified) that the logic dates from 2025 and that
  the site likely first hit it on 26.46 through the combined layout. He may want a cherry-pick to `release/26.46`.
- Behaviour change for QA: with reciprocal not allowed (both NOC endpoints), the scheduler parks a loaded
  tray at exactly the commanded heading; with reciprocal allowed, it still chooses the retrieval heading.

## Phase 2 (2026-11-17)
- Branch `jmg/SW2-1274/keep-manual-move-heading` from origin/main d3a2d9714. Change: delete job_expansion.cpp:366
  (unstaged). Jon: no new test.
- `volley-in-container build scheduler`: OK, 0 warnings.
- `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test scheduler scheduler_advanced_tests`: every assertion passes;
  scheduler_advanced_tests 15/15. Five recordings differ (the summary says 8 failures; 5 distinct tests), all
  38_gramercy REPARK_TRAY of loaded tray 1 to P13 @ 90 with allow_reciprocal false:
  - repark_tray_job: UnplugsCharger, UnplugsChargerAgvMovesFirst, FromReadyCharger, WhileCharging
  - retrieve_job: FailedJobLeavesNoEvents

  The recordings ended the tray at 13@-90 although the request (and each description) says 13@90: the bug,
  recorded. The fixed plan's last move takes 11.02 s instead of 3.81 s (it now reaches the commanded heading).
  Log: ~/.cache/volley-in-container/logs/20261117-130144-test-scheduler_scheduler_advanced_tests.log
- Re-recorded with Jon's approval (`volley-in-container record-reference scheduler <binary> <filter>`; FromReadyCharger
  and WhileCharging live in `repark_tray_job_charger_tests`). In each of the five files the plan drops from 18 action
  nodes to 7: before, the tray detoured 14 -> 8 -> 9 -> 10 -> 11 -> 5 -> ... -> 7 -> 13 to turn round and end at 13@-90;
  now it goes 14 -> 13 and ends at 13@90 as requested. `git diff --stat`: 6 files, +25 / -741.
- Rerun `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test scheduler scheduler_advanced_tests`: scheduler 148/148,
  scheduler_advanced_tests 15/15.
- The branch tracks origin/main; set the upstream to its own name when pushing.

- Committed with Jon's approval: `88dc4ae28` fix(scheduler): keep the commanded heading of a tray move that does
  not allow reciprocal. Hooks passed. Pushed; tidy 0 findings.
- Draft PR [#1077](https://github.com/VolleyAutomation/volley/pull/1077) opened by Jon's request, no reviewers yet.
  The body explains #116's motivation and what removing the override gives up.

## Site evidence (central-comb, 2026-11-17, read-only)
Source: `ssh central-comb`, hourly logs in `/data/logs/stack/<YYYYMMDDTHH0000Z>-app-comb_central.log` (Nov 10 to now),
live state from `curl http://localhost/api/garage-state/discrete` on the host. `logstore ls` crashed (CLI expects a
`truncated` field the platform does not send), so the logs were read over SSH; nothing downloaded to ~/Downloads.
Dispatch was in MANUAL mode for these moves ("Received request to move tray!").

Every manual move today (requested heading visible only in failures; the planned destination in `Planning ... TRAY_MOVE ... Dest:`):
```
18:04  t5 -> 13@-90  planned 13@-90   (13 is a waypoint: no retrieval heading)
18:04  t5 -> 14@-90  FAILED disabled area
18:04:40 t5 -> 15@?  planned 15@90    (example 1; executed path rotated at W8: 8@-90 -> 8@0 -> 8@90 -> 13 -> 15)
18:06..18:30 t5 -> 15 eight more times, every one planned 15@90 (nine successes 18:04-18:30)
18:27:36 t5 -> 15@-90 FAILED "Failed to apply TRAY_MOVE Tray ID: 5 Dest: 15@90 ... t5 moving in-place at 15@90"
(log timestamps are epoch seconds; `date -u -d @<t>`)
18:38  t1 -> 2@-90   planned 2@-90    (example 2)
```
- Example 1 is the bug: the failure at 18:27 shows request 15@-90 rewritten to 15@90 (job_expansion.cpp:366), and
  because t5 already stood at 15@90 the rewritten move was in place and failed. The fix covers this too: the early
  return at :363 still compares against the requested pose, and with :366 gone the move to 15@-90 plans normally.
- Example 2 is not a scheduler bug. t1 carried payload 1EF057AC, inserted in bay 7 on 2026-11-16 21:17Z with t1 at
  7@90 against bay 7's inbound -90, so `reciprocal_to_tray = true` (garage_tracker.cpp:673). The store parked it at
  5@-90 (retrieval heading 90 reversed). The manual move asked for 2@-90 and the tray went 5@-90 -> 2@-90 in a
  straight line with no rotation: `AGV a17 pose changed: node 5@90 -> node 2@90 (carrying t1@-90)`.
  The reported "5@90" and "2@90" are the payload's heading (the NOC shows a reciprocal payload at tray heading + 180,
  garage_tracker.cpp:1100-1106) or the AGV's heading, not the tray's. Command headings are tray headings, so an
  operator who reads the payload heading on the NOC and types it into a move gets the opposite tray heading.
  Possible follow-up: say in the NOC which heading a move takes, or show the tray heading next to the payload's.
- The only manual move to node 2 in the retained logs (Nov 10 to Nov 17) is that 18:38 one; the other plans ending
  at 2@90 (Nov 11, 13, 16, 17) are automatic stores from bay 7 in AUTO mode.

## Rebase onto main 48b1856b5 (2026-11-17)
Stack 1250 -> 1251 -> 1252 -> 1171 rebased with `--update-refs`; 1274 and 1190 rebased alone (each sits on main).
`git range-diff` shows every patch unchanged (25 commits, all `=`); main's new commit only touches central_api Python.
Old tips: 1250 597f7d2b0, 1251 937d66d2a, 1252 ee2496d18, 1171 2c2c1ef1e, 1274 88dc4ae28, 1190 cbc652525.
Not pushed. Jira comment converted to ADF (`jira_comment_adf.json`) and posted on SW2-1274 at Jon's request
(2026-11-17, `acli jira workitem comment create --key SW2-1274 --body-file jira_comment_adf.json`). Slack reply drafted for
Paula's thread in #software (ts 1794942716.539919); Jon posts it himself.

## Greptile review on #1077 (2026-11-17)
One P2 thread: the charger repark tests accepted the requested heading or its reciprocal, so CI (no recording check)
would pass with the bug. Tightened `ReparkTrayJob.FromReadyCharger` and `WhileCharging` to
`EXPECT_EQ(destination, lowered)` and dropped the "retrieval-heading rule may turn the car around" comment;
`ToReadyCharger` (destination is a charger) left as is. With :366 restored both fail (13@-90 vs 13@90); with the fix
scheduler 148/148, advanced 15/15 with `SCHEDULER_CHECK_RECORDINGS=1`. Unstaged for Jon.

## Decisions
- 2026-11-17: fix A, reviewed. Jon: branch from main tip, no new test.
