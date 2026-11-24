# SW2-1288: AGV assignment and pre-motion validation disagree on whether a VRC can be used

## Finding (2026-11-18), corrects the ticket's explanation

Arkona collision table (container `~/.cache/volley/203_arkona_court_collision_table_6f22231b77c432142d920af70a7d1425.json`),
queried with `vrc_blockers.py` (this folder):

```
volley-in-container sh "echo $(base64 -w0 vrc_blockers.py) | base64 -d > /tmp/vrc_blockers.py && \
  python3 -I /tmp/vrc_blockers.py ~/.cache/volley/203_arkona_court_collision_table_6f22231b77c432142d920af70a7d1425.json"
```

| entity at BL1 (node 1) / BL2 (node 2) | blocks an unloaded AGV at that VRC's stops |
|---|---|
| TRAY_LEGS | none |
| TRAY | all five storage-floor stops |
| AGV | all five storage-floor stops |
| BAY_ODP | no entry for BLift nodes |

- `traversability_mask.cpp` `BlockTrays`: an unloaded AGV (collision id AGV) is checked against TRAY_LEGS only.
- `agv_assignment.cpp:361` `ComputeAgvAssignmentEdgeCosts` builds the mask with `.agvs = all_enabled_agvs`
  (every AGV ignored). Result: nothing blocks the VRC stops; the cross-floor move gets a cost.
- `validation.cpp:89` `ValidateMoveDestinationAndPath` ignores only the moving AGV; the idle AGVs in BL1/BL2
  (a3, a2 in request #28) block every stop of both VRCs: "Cannot find path".
- So the disagreement is the parked AGVs, not the tray. A held BLift tray with no AGV under it blocks neither
  check, although the platform cannot leave the insert floor.
- In the sim the same unreachable move reaches SIPP (motion planning), which expands 5,000,000 states (~5 GB)
  before failing: the OOM trigger (SW2-1287 design.md, 15:14-15:56).

## Proposed design

One physical rule in the traversability mask: a VRC whose root is a bay that is not ready to retrieve and holds
a tray cannot serve anyone else. `MaskBuilder::BlockVrcsHeldByBays(ignored trays)`: for each such VRC, unless its
root tray is ignored (the job's own tray riding it), block every pose and edge at its non-root stops.

- Same `CollectTraysHeldInBays` meaning as #1084 (bay state != READY_TO_RETRIEVE, tray on the bay node).
- Lives in `BuildTraversabilityMask`, so AGV assignment, validation, tray searches and SIPP's static mask agree.
- AGV assignment then gives no cost to the floor-2 pickup; fail with a reason naming the VRC
  ("no AGV can reach ...: VRC 1 held by b1 STATE_VEHICLE_INSERTED, VRC 2 held by b2 STATE_READY_TO_INSERT").
- Expected recording changes: any scenario where an AGV used the VRC of a held BLift (Pecos BL148 / VRC 2 stop
  190 while b148 is not ready to retrieve). Each is a plan the hardware could not run; review one by one.
- Open: does SIPP's per-interval obstacle set use BuildTraversabilityMask? If not, also cap SIPP (memory/time)
  separately (OOM safety net ticket).

## SIPP and the mask (checked 2026-11-18)

- `event_trajectory_planner.cpp:338`: SIPP's static constraints come from
  `BuildTraversabilityMasks(work_state, geometry_, {.trays = moving_trays, .agvs = movable_agvs, .bays = moving_bays})`.
  A held-VRC rule in the mask reaches motion planning too; trays that move in the plan are exempt.
- That alone may not stop SIPP from exhausting n_closed (time-dimension waiting); what removes the trigger is
  assignment never handing out the unreachable move. Keep the SIPP memory/time bound as its own safety net.
- Parent review requested 2026-11-18 (questions: planning-time exemption, mask vs assignment-only, parked AGVs,
  recording changes, stacking/conflicts with SW2-1252).

## Parent review (2026-11-18): split in two

- Real disagreement: assignment ignores every enabled AGV as an obstacle (`.agvs = all_enabled_agvs`) yet
  refuses work to AGVs in bays not ready to retrieve (agv_assignment.cpp:371). It ignores AGVs it has decided
  will not move; validation counts them.
- (a) Now, small PR from main: ignore only assignable AGVs (agvs_to_assign minus the bay-skipped ones); failure
  reason names the AGVs standing in bays and the bay states. Covers ordinary bays too.
- (b) Safety net ticket: cap SIPP by memory or time.
- (c) Later: VRC-held rule in the mask, only after Jon confirms the interlock with the VRC/bay owners
  (docs/architecture/bay.md; SW2-1187 shows the platform moves in unexpected bay states). Key on VRC
  current_floor at root + bay not ready to retrieve. No `ignored.trays` exemption: every consumer already applies
  the job's bay transition before building the mask. Test the timing case (earlier move uses VRC X, later job in
  the same plan makes X's BLift not ready to retrieve). Shared predicate in common_ros
  (discrete_garage_state_utils) for "bay holds its tray", used by agv_assignment, tray_assignment, mask; SW2-1287
  gate should use the same VRC-level function. Count recording changes before more code.
- Base on main, not SW2-1287. agv_assignment.cpp also changed by SW2-1252, SW2-1171 (small conflicts);
  traversability_mask.cpp only by SW2-1171.
- Correct the ticket text: TRAY_LEGS block nothing (measured); parked AGVs are the disagreement; held tray with
  no AGV is a second gap; 5M-state search as observed consequence (measured vs inferred).

## Step (a) implemented (2026-11-18), branch jmg/SW2-1288/agv-assignment-parked-agvs from origin/main 5511e291b

- agv_assignment.cpp: `CollectAgvsHeldInBays(state, agv_ids)` (bay state != READY_TO_RETRIEVE),
  `DescribeAgvsHeldInBays` -> " (AGVs held in bays: a1 in b148 STATE_READY_TO_INSERT ...)" appended to
  "no AGV has a cost for any tray move" and "no complete assignment". ComputeAgvAssignmentEdgeCosts: mask ignores
  only movable AGVs (agvs_to_assign minus held); cost loop skips held via the same set.
- Test AgvAssignment.FailsWhenAgvHeldInBayBlocksTheOnlyRoute, fixture
  5675_pecos_all/agv_under_empty_tray_in_bl148_node_184_disabled (a1 under t148 in BL148 ready to insert,
  a2 at 160, t199 -> 200 on floor 1, node 184 disabled). Fails without the fix (a2 assigned through VRC 2).
- Build 0 warnings; SCHEDULER_CHECK_RECORDINGS=1: 148 tests, 0 failures, no recording changes. Uncommitted.

## Restacked on #1084 (2026-11-18, Jon: "stack on #1084")

- Branch jmg/SW2-1288/agv-assignment-parked-agvs now based on jmg/SW2-1284 bb67b8c7d (moved with git switch -c;
  old branch had no commits). PR will target #1084's branch, retarget to main after #1084 merges.
- Shared `IsNodeHeldByBay(state, node_id)` in scheduler/utils.{hpp,cpp}; `CollectTraysHeldInBays` (#1084) and
  `CollectAgvsHeldInBays` call it. bay_report.hpp include dropped from tray_assignment.cpp and agv_assignment.cpp.
- Build 0 warnings; SCHEDULER_CHECK_RECORDINGS=1: 152 tests (147 main + 4 #1084 + 1 new), 0 failures. Uncommitted.
- SW2-1287 (26847c065... rebased as 5fa9d24d7 then amended 26847c065) also stacks on #1084; its IsVrcAvailable
  should use IsNodeHeldByBay once both land.

## Renames per Jon (2026-11-18), not rebuilt (Jon reviews before builds)

- IsNodeHeldByBay -> IsBayWaitingForPatron (bays are static; wording of #1084's title).
- DescribeAgvsHeldInBays -> ListAgvsHeldInBays (scheduler pattern: ListTraysHeldInBays, agv_list, ToString;
  Describe* only in modbus/agvhito), plus FailAgvAssignment(reason, state, agv_ids) with the #1084 two-return
  pattern. Comments removed. Parent review requested on assignment_fix_wip.diff.

## Parent review of step (a) applied (2026-11-18), not built (awaiting Jon's review)

- IsBayWaitingForPatron -> IsBayOffLimits (true for VEHICLE_INSERTED, TRANSITIONING, ERROR... where nobody waits
  for a patron; states the consequence: the garage leaves the bay alone). No comment (Jon). Alt: IsBayBusy.
- FailAgvAssignment kept ("Fail" is the house verb, job_expansion.cpp Fail()). Messages already match #1084
  ("t148 in b148 STATE_READY_TO_INSERT Enabled" / "a1 in b148 ...").
- Shared predicate stays in this PR (second user arrives here), scheduler/utils for now.
- Added control AgvAssignment.AssignsMoveThroughBayReadyToRetrieve (same fixture, b148 ready to retrieve).
- Other AGV masks: job_expansion.cpp:953 and validation.cpp:91 ignore only the moving AGV; agv_assignment.cpp:933
  ignores caller-chosen sets; tray_assignment.cpp:677 BuildImmobileTrayFilter ignores every AGV for tray routes
  (held trays already immobile since #1084, so the gap is an AGV held in a bay with no tray). Say so in the PR.
- To do after Jon's review: build, SCHEDULER_CHECK_RECORDINGS=1, verify the new tests (control passes with and
  without fix), Arkona replays #25 #28 #30 #76 #78: expect #28/#30/#78 to fail in AGV assignment with the new
  reason, not in validation or motion planning.
- Jon via parent: FailAgvAssignment flipped (named bool is_any_agv_held_in_bay guards the detailed message; plain
  failure is the default). #1084's two tray-side sites (tray_assignment.cpp:234, :588) keep the empty-first shape:
  flip them in #1084 only if Jon wants.
- Jon via parent: IsBayOffLimits must become a positive predicate negated at the call site. Options: (A)
  IsBayReadyToRetrieve(const DiscreteBayState&) with `bay_opt.has_value() && !IsBayReadyToRetrieve(...)` in the
  collectors; (B) IsFreeToLeave(state, node_id) used as `!IsFreeToLeave(...)`. Waiting for Jon's pick.
- Jon via parent (final): no shared predicate; local `const bool is_bay_ready_to_retrieve` as in #1084.
  utils.{hpp,cpp} and tray_assignment.cpp reverted (PR no longer touches #1084's code). CollectAgvsHeldInBays
  mirrors CollectTraysHeldInBays. PR = agv_assignment.cpp + test + fixture. Not built.

## Step (a) built and tested (2026-11-18 16:50)

- Build 0 warnings; SCHEDULER_CHECK_RECORDINGS=1: 153 tests, 0 failures, no recording changes.
- Fix disabled (mask ignores every AGV): FailsWhenAgvHeldInBayBlocksTheOnlyRoute FAILS, control
  AssignsMoveThroughBayReadyToRetrieve passes. Code restored and rebuilt.
- Arkona replays (artifacts/sw2_1288_replay, run_replay.sh, scheduler peak 8.2 GB):
  - #25, #76 SAME (controls).
  - #30 (INSERT b2; b1 9, b2 9; a3 in BL1, a2 in BL2) now PLANS: 38 commands, a2 from BL2 does the floor-2 moves
    (231 -> 261, 233 -> 260, 235 -> 259). a3 in b1 (held) now blocks VRC 1 in assignment, so a2 gets the work.
  - #28 (INSERT b1; b1 9, b2 3) still fails in pre-motion validation: a1 408@90 -> 233@90 "Cannot find path".
    The insert's own BAY_TRANSITION makes b1 ready to retrieve in assignment's working state, so a3 (under the
    job's own tray in BL1) is movable and ignored, VRC 1 looks open; validation sees a3 still standing at node 1.
    This is the timing case: an AGV in the job's own bay is free in the state but has not left yet. SW2-1287 area.
  - #78 (RETRIEVE; b1 3, b2 3; a4 in BL1, a3 in BL2) still fails in validation, now on a TRAY_MOVE:
    t108 227@90 -> 506@90 by a5 "Cannot find path". Tray assignment's route mask (tray_assignment.cpp:677,
    BuildImmobileTrayFilter) ignores every AGV, so a loaded route through a VRC whose BLift holds an AGV (and an
    empty readiness tray) looks open. Gap noted in review; candidate extension of step (a) to the tray mask.

## Checkpoint and #78 re-diagnosis (2026-11-18)

- Committed step (a) as 59ff8c302 on jmg/SW2-1288/agv-assignment-parked-agvs (base bb67b8c7d); tidy 0 findings.
- #78 corrected: both BLifts hold empty trays (t510 BL1 with a4, t323 BL2 with a3), bays 3/3, platforms at floor 0.
  The retrieve transitions b1, so t510 must leave; clearing t510's route moves t108 227 -> 506 (floor 2 -> 5), which
  needs a VRC. VRC 2 is closed in tray search already (t323 held/immobile, TRAY footprint). VRC 1 looks open (b1
  transitioned) but t510 + a4 still stand in BL1 when t108 rides: validation "Cannot find path".
- Extending BuildImmobileTrayFilter to block held AGVs adds nothing where a held tray stands (tray footprint
  covers it); only an AGV held in a bay with no tray. No effect on #78 or #28. Not implemented; asked Jon.
- #28 and #78 share SW2-1287's structure: the job's own tray occupies the only usable VRC and the moves clearing
  its route need that VRC first. Candidate: replay #28/#78 on SW2-1287 stash + SW2-1288 together.

## Parent review of the replay assessment (2026-11-18)

- Reading of #28 and #78 confirmed against logs and code; #30 planning is a real step (a) improvement.
- Design principle (for SW2-1287 and step c): an AGV or tray may be treated as out of the way only if it moves
  before the move being planned. Assignment and tray search currently treat "can move" as "has moved".
- Lead: `FindBlockingTrayResolution` builds the blocker's route mask from `root_request.immobile_trays`, which
  excludes the root tray, although blockers always move before the root (the recursion and the explicit-destination
  path do mark the root immobile). In #78 that lets t108 ride VRC 1 through the standing root t510.
  Experiment: add root_request.tray_id to the immobile set for that path_filter; rebuild; replay #28/#78; suite with
  recordings; list any recording changes. Separate small PR (or part of SW2-1287), not step (a).
- Then replay #28/#78 on SW2-1287 + SW2-1288 combined; for #78 report which AGV does each move (the payload's tray
  must still come down the same VRC after t510 is set down).
- Step (a) PR: target #1084's branch; state replay results exactly (controls identical, #30 plans, #28/#78 still
  fail in validation because the job's own bay is already ready to retrieve in assignment's state); mention the
  tray-less held-AGV gap; name an existing test showing a movable AGV on the route is still ignored, or say none.
  #1080 touches ComputeTravelDuration in the same file, far from this hunk.
- Remove artifacts/sw2_1288_replay when replays are done; keep needed logs in notes.

## Root-immobile experiment (2026-11-18): no effect

- Edit (uncommitted): FindBlockingTrayResolution builds immobile_trays_with_root (root added) before the blocker's
  path_filter and uses it for the first search too; recursion unchanged.
- Build 0 warnings; replays (artifacts/sw2_1288_replay/root_immobile): #25, #76 SAME; #30 plans (38 cmds); #28 and
  #78 fail exactly as before (a1 408 -> 233; t108 227 -> 506 by a5). Suite 153/0, no recording changes.
- So t108 -> 506 is not chosen by the blocker's first search with t510 as root. Next: temporary logging at each
  site that creates a TrayMove in tray assignment (ResolveBlockingTrays loop, explicit destination, empty-tray
  search, eviction, stash) to see which path routes t108 across floors in #78.

## #78 traced with temporary logging (2026-11-18), experiment reverted

`grep "SW2-1288 debug" artifacts/sw2_1288_replay/debug/drain/scheduler_node.log`:
```
blocker of t213: t325 -> 125@90
blocker of t510: t213 -> 165@90
open space: t510 -> 127@90            BL1's readiness tray leaves
explicit destination: t209 -> 1@90    retrieved payload tray to BL1
explicit-path blocker: t221 -> 221@90
blocker of t127: t108 -> 506@90       failing move, floor 2 -> 5 via VRC 1
blocker of t127: t313 -> 505@90
explicit-path blocker: t127 -> 504@90
```
- t108 blocks t127 (which blocks t209's explicit path to BL1), not t510: why the root-immobile experiment had no effect.
- Tray search routes t108 on a working state where t510 -> 127 is already applied (VRC 1 looks free), but the DAG
  has no edge t510-move -> t108-move; validation applies events in DAG order and meets t510 + a4 still on VRC 1.
- Missing ordering, not a wrong mask. OrderAfterPriorOccupants orders by destination occupancy only; the conflict is
  on the route (t108 rides the stops stacked above node 1). Candidate fix: order a tray move after earlier-planned
  moves whose start pose collides with its route. Tray assignment (SW2-1287 or own PR), not step (a).
- Same principle as the parent's: treated as out of the way only if it moves before. #28 likely the AGV-side twin.

## Parent assessment of #78 and code check (2026-11-18)

- Ordering, not validation: any topological order is a valid dispatch, so a failing one means a missing edge.
- Route ordering exists: blocker moves are ordered after prior occupants of every pose in occupied_poses (their
  whole path) via OrderAfterPriorOccupants -> occupancy_history.GetBlockers (a collision lookup).
- Gap confirmed by reading (tray_assignment.cpp at 59ff8c302 + debug lines): in AssignDestinationAndUnblockingMoves
  (no-destination path, "open space: t510 -> 127") the root move gets ApplyToWorkingState, AGV-move and last_move
  edges and ChainTrayEvent, but no OrderAfterPriorOccupants and no AddOccupant for its source, path or destination.
  The explicit path (~:440-470, from #1075) records source ("a move out of a bay waits for the bay's last
  transition") and every pose of its root path. So t510's departure from node 1 is not in the occupancy history and
  t108's VRC-stop poses find no prior occupant: no edge. The SW2-1121 session listed this gap when #1075 went in.
- Fix: give the no-destination root move the explicit root's records (order after prior occupants of destination and
  source; add itself as occupant of source and path). Own ticket and PR (tray move ordering in the no-destination
  path), before the stash; may make #78 plan with no stash (#78 is not circular). Log refused AddDependency edges
  while testing. Runtime confirmation optional: print GetBlockers for a t108 VRC-stop pose (expect empty).
- #78 vs #28: #78 is an ordering gap with a valid plan. #28 has no valid order (t408's blockers are on floor 2, no AGV
  there, VRC 2 held by b2, VRC 1 carries a3 + t408 which leave only after those blockers): needs SW2-1287.
- Step (a) PR unchanged; mention only "#78 fails for a different reason, tracked separately".
- Debug log kept at logs/plan_0078_debug_scheduler_node.log; remove artifacts/sw2_1288_replay when done.

## SW2-1290 created and started (2026-11-18)

- Jira SW2-1290 (Bug) "Scheduler: a tray sent to an open space is not recorded in the plan's occupancy, so later
  moves are not ordered after its departure"; label Scheduler_and_Dispatcher; Time of Occurrence 2026-11-17
  15:27:35 -0800 (drain's first failure); Relates SW2-1288, SW2-1284, SW2-1121 (read back). Source:
  ordering_ticket_description.md.
- Branch jmg/SW2-1290/order-after-open-space-departure from #1084 bb67b8c7d. Debug logging reverted.
- Edit (sw2_1290_wip.diff): in AssignDestinationAndUnblockingMoves, before applying the root move: order after prior
  occupants of destination and source (root collision id); add occupant source (TRAY, as the explicit path) and
  destination (root collision id). Intermediate root path poses not available from ResolveBlockingTrays.
- Not built (Jon reviews first). Then: replay #78 (+ controls), suite with recordings, then a plan-scenario test.

## SW2-1290 build + replays + suite (2026-11-18 17:20)

- Build 0 warnings. Replays (artifacts/sw2_1288_replay/sw2_1290): #25, #76 SAME; **#78 PLANS (114 commands)**;
  #28 fails in validation (circular case, SW2-1287); #30 fails as with #1084 alone (step (a) not on this branch).
- #78 plan: all floor changes on VRC 1 (12 VRC commands), VRC 2 unused (b2 holds t323 + a3). a4 takes t510 out of BL1
  to 127 (f1), later t127 -> 504 (f5); a1 floor-1 blockers then t313 -> 505 (f5); a5 clears 222/221 then t108 227 ->
  506 via VRC 1 (the move that failed); a2 rides from f3 to f2, takes payload tray t209 at 209 down into BL1.
- Suite: 1 recording differs, RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay (5675_pecos_showcase), line
  1091: node index 94 (a1 sets tray 130 down at 160, root open-space move out of BL148) parents [93] -> [74, 93]:
  now also waits for index 74 (a3 lifts a tray at 199, floor 1). Other assertions pass. Cause not yet identified:
  the showcase table has no TRAY/TRAY collision between 199 and 160 (fixed 1/2 at 199 -> only 199). Next: find which
  occupancy entry (source 148 or destination 160) produced it before deciding to re-record.

## SW2-1290: the changed recording, investigated (2026-11-18)

- No footprint pair between 199 and 160 collides in the 5675_pecos_showcase table (all fixed/queried ids checked).
- Temporary log of GetBlockers in the new block (QueuedRetrievesWithAgvUnderEmptyTrayInBay, run directly in the
  container with SCHEDULER_TEST_LOG=1): the open-space root moves out of BL148 (t130, t154, t183, t200) are now
  ordered after B148's earlier bay transitions and after every earlier tray move whose recorded poses collide with
  148 (moves into/out of BL148, and moves whose tray-assignment route passed VRC 2's stack, e.g. t199 -> 150,
  t188/t200 -> 199). t200's destination 199 also waits for t199 leaving 199. All are "wait until it has left"
  edges, conservative and correct in principle.
- The action graph shows one changed node: index 94 (a1 sets t154 down at 160, job 1002) gains parent index 74
  (a3 lifts t199 at 199, job 1002). The tray-level edge behind it is not pinned (t154's own blockers do not include
  t199's move); likely transitive through the new edges on other BL148 roots and a1's command chain. Plan still
  succeeds; every other assertion passes.
- Debug logging removed; working tree = the reviewed 16-line fix; rebuilt.

## Parent review of SW2-1290 applied (2026-11-18), not built

- Placement and ids confirmed. Now mirrors the explicit path exactly: OrderAfterPriorOccupants for destination and
  source with the plain TRAY id; AddOccupant source (TRAY) and destination (root collision id). Named locals
  destination_pose = dest.value(), source_pose = tray_opt.value().pose; two explicit calls; no comment.
- Ordering after the bay's earlier transitions at the source is intended (explicit path's stated rule).
- Limit for the PR: the open-space root's route is not recorded (ResolveBlockingTrays returns only the destination);
  SW2-1252 (#1085) returns the path; follow-up line in SW2-1290.
- Fix applies cleanly on origin/main (patch --dry-run: hunk at offset -49): SW2-1290 can be based on main. Jon's call.
- Recording check: in the old QueuedRetrievesWithAgvUnderEmptyTrayInBay graph, action 74 is NOT an ancestor of 94,
  so the new parent is a real added wait. Still to answer from the new recording: total duration change and the
  colliding pose pair. Needs RECORD_REFERENCE_OUTPUT (record-reference asks Jon).
- Tests planned: stage test (open-space root leaving a bay + later move whose path collides with its start pose;
  assert the DAG orders it after the root; fails on main) and, if feasible, a Plan() scenario on
  5675_pecos_all/node 184 disabled (retrieve into BL148, readiness tray to open space, blocker rides VRC 2).
- PR text: replay table (#25/#76 identical, #30 plans with step a, #78 plans with this, #28 fails: SW2-1287).

## SW2-1290 recording measured (2026-11-18 17:35)

- Built with the review edits (0 warnings); suite: same single diff. Re-recorded
  QueuedRetrievesWithAgvUnderEmptyTrayInBay (volley-in-container record-reference; uncommitted; old copy in
  scratchpad Queued_old.yaml).
- Same 179 commands (identical multiset), no ordering lost, exactly ONE new direct edge (132 transitive orderings):
  `a1 165^->160^` (a1 brings t154 out of BL148 to 160) => `a3 199^->198^` (a3 starts carrying t199 from 199).
  Node order in the file changed too, so index-based comparisons were misleading (the earlier "74 -> 94" reading
  had the direction wrong).
- Makespan (longest path by duration): 1343.31 s -> 1389.23 s (+45.9 s, +3.4 %).
- Cause: tray assignment's planned route for t199 (199 -> 150) passes BL148 / VRC 2 (occupancy log: GetBlockers at
  148 lists "TRAY_MOVE Tray ID: 199 Dest: 150"); t154's departure from 148 is now recorded, so t199's move waits
  until t154 has left BL148. No pose of t199's executed route (VRC 1: 184/131) collides with 160 or 148 (table
  check), so the wait is correct for the route tray assignment planned and conservative for the route motion
  planning chose. Same limit as the stated one: occupancy follows tray assignment's routes, not the final motions.

## SW2-1290 test (2026-11-18 17:40)

- TrayAssignment.OrdersMoveIntoSpotAfterTraySentToOpenSpaceLeavesIt (#1084 fixture
  floor_1_full_node_184_disabled_empty_tray_in_bl148): t148 to open space (no destination) added first, then t199 ->
  148@90; AssignTrays; EXPECT WouldCreateCycle(move_into_bay, move_to_open_space) (i.e. into-bay after open-space).
- Passes with the fix; fails without it (fix file swapped for HEAD, :250); restored, rebuilt.
- Suite with recordings: 152 tests, 0 failures (with the re-recorded QueuedRetrievesWithAgvUnderEmptyTrayInBay).
- Uncommitted: tray_assignment.cpp (+22), test (+18), recording (126 lines reordered/changed).
- Committed e40e7afde on jmg/SW2-1290/order-after-open-space-departure (base #1084 bb67b8c7d), Jon approved;
  hooks passed, tidy 0 findings. Not pushed. Message: sw2_1290_commit_message.txt.

## Parent review of PR drafts and layout (2026-11-18)

- Siblings on #1084 confirmed (CI runs on any base). All three wait on #1084 (still draft, no reviewers, CI green):
  getting #1084 reviewed gates Arkona.
- Drafts rewritten to Jon's merged-PR format (#1075/#1077/#1083: H1 What/Why/Scope/Testing, ### subsections,
  "Refs:"). SW2-1288: no per-search GB figure (observed: one search reached 5,000,000 states while memory grew by
  several GB); table column "On #1084"; SW2-1288 stays open (VRC rule + SIPP bound remain; no ticket for the SIPP
  bound yet). SW2-1290: title "Order later moves after the departure of a tray sent to an open space"; Behaviour
  change section (planned vs driven route, +46 s, consistent with #1075's explicit path); no plan-level scenario and
  why; #30 explained.
- Open: (1) combined replay SW2-1288 + SW2-1290 on a throwaway local merge before pushing; table goes into #1084 /
  SW2-1284, not the child PRs. (2) Avoid the 1287/1290 test-file conflict by moving one test (amend). (3) SW2-1287 vs
  SW2-1252 (#1085) order: Jon picks (keep a blocking-tray limit in #1085's options, or SW2-1287 re-adds it).

## Arkona fill matrix, combined fixes (2026-11-18 18:02)

- Throwaway local branch tmp/arkona-combined from #1084 bb67b8c7d with `git cherry-pick --no-commit` of 59ff8c302
  (SW2-1288 a), e40e7afde (SW2-1290), 26847c065 (SW2-1287 stash); test-file conflict recomposed (#1084 file + both
  branches' added tests). Not committed; delete after the runs.
- Build of all 36 sim packages 0 warnings; scheduler suite with recordings 157/0.
- artifacts/sw2_arkona_matrix/run_one.sh (memory stop < 8 GB available, stall stop after 20 min without an insert,
  watch.log every 10 s) and run_matrix.sh: fill at ratios 1.0, 0.5, 0.0 in sequence, current layout (cache
  6f22231b...), scenarios 203_arkona_court_full_trays_ratio{10,05,00}_start_in_auto.yaml.
- Plan-request capture added (Jon asked whether a failure could be investigated): record_plans.sh records
  /scheduler/plan service events (`ros2 bag record -o <out>/plans_bag_<HHMMSS> --services /scheduler/plan`; the
  topic is hidden, `ros2 topic list --include-hidden-topics`) until run.log says done; run_one.sh starts it for the
  0.5 and 0.0 runs. Ratio 1.0 recording started 01:10:28 UTC (first ~16 inserts not captured; fill_ratio10/plans_bag
  is an empty earlier attempt). Requests replay with artifacts/sw2_1284 dump_plans.py / replay.py.

## Ratio 1.0 fill, combined fixes: result and first analysis (2026-11-18 ~01:35 UTC)

- Run fill_ratio10: 24 inserts (b1 10, b2 14) by 01:14:39 (Jon L's run deadlocked at 16), then stalled: both bays
  awaiting_insert_job with payloads, both INSERT jobs dropped by the dispatcher ("Failed to plan INSERT job ... Job
  was not retained") after 3 attempts each, all failing in pre-motion validation. 0 "is idle there", 0 SIPP state-
  limit searches, 0 dropped rebalances, 0 crashes, memory flat 14 GB. Stopped by hand (Jon) at 01:3x.
- Plan capture: plans_bag_011028 (34 service events = 17 calls from 01:10:28); calls 5 (b1, 108.7 s) and 15 (b2,
  219.5 s) are the dropped inserts; dumped to fill_ratio10/requests; both replay SAME on the scheduler alone with the
  combined build (replay_combined/). Recorder note: ros2 bag record buffers the mcap until it exits; SIGINT was
  ignored, SIGTERM flushed it (167 KB).
- Call 5: INSERT b1. BL1 = payload t222 + a4 (job's own), BL2 = empty t116 + a1 (b2 ready to insert: held), both
  platforms at floor 0, floors 3-5 full, free parking f1: 3, f2: 3. Fails: a2 227 (f2, under t225) -> 127 (f1, t226):
  a2 sent to pick up t226 on floor 1 (no chargers on this layout). VRC 2 is blocked for a2 (a1 held, step a), VRC 1
  looks free in assignment (b1 transitioned, a4 movable) but a4 + t222 are still on it: "can move" vs "has moved".
- Call 15: INSERT b2. BL1 = t222 + a4 (b1's insert still pending, held), BL2 = payload t233 + a2 (job's own).
  Fails: a1 127 (f1, under t116) -> 231 (f2, t230). Same structure, mirrored.
- So the stash rule (SW2-1287) did not avoid moving other trays: tray assignment still planned a floor-1/2 tray move
  needing an AGV from another floor. Unknown yet: whether the zero-blocker searches found nothing (dense floors) or
  were not reached. Next (after checkout returns): restore arkona_combined_tree.patch, replay call 5 with temporary
  logging in FindDestinationForRootTray (gate values, zero-blocker parking/stash results) and the tray-destination
  sites.
- Separate: the dispatcher drops a job whose planning fails (INSERT here, REBALANCE in the ratio-0.5 run) and nothing
  re-requests it, turning a recoverable failure into a permanent stall. Needs its own ticket.

## Root cause of the ratio 1.0 stall (call 5 replayed with temporary logging, 2026-11-18)

Combined tree restored from arkona_combined_tree.patch on tmp/arkona-combined + temporary DEBUG logs (stash gate,
first-search result, tray-destination sites). Replay artifacts/sw2_arkona_matrix/fill_ratio10/replay_debug:
```
stash gate t222 at 1: in_bay_lift=true another_vrc=true any_other_vrc_available=false avoid=true
stash search t222: first search -> none
dest blocker of t222: t226 -> 126@-90
stash gate t222 at 1: ... avoid=true
stash search t222: first search -> 127@-90 with 0 blocking trays
dest open space: t222 -> 127@-90
```
- The stash rule applied, but no parking spot and no waypoint (26 per floor away from VRC stops) is reachable for the
  payload tray t222 without moving a tray. VRC 1's floor-1 stop 135 connects only to 162/164; the spot t226 occupies
  (127) collides with the payload footprint at the exit, so every route off the VRC on that floor starts with a
  blocker. Once t226 is moved, 127 is free with 0 blockers.
- The fallback plans t226 127 -> 126 on floor 1, which needs an AGV on floor 1; none can get there (a1 held in BL2,
  a4 under t222 on VRC 1). Assignment picks a2 from floor 2 via VRC 1 (job's own bay transitioned, so a4 counts as
  movable): validation "Cannot find path from 227@-90 to 127@-90". Dispatcher then drops the INSERT.
- So on a dense floor at ratio 1.0 the waypoint stash cannot help: the blocker is at the VRC exit itself.
- What would work physically: the job's own AGV does the floor's blocker moves. a4 rides VRC 1 up with t222 on the
  platform, drives out unloaded, moves t226 127 -> 126, returns, lifts t222 and parks it at 127. That needs the
  scheduler to allow (a) the job tray to stay on its VRC stop on a storage floor while its AGV works, and (b) the
  AGV under the job tray to be assigned the blocker moves on that floor (today it rides with its tray only).
  This is SW2-1287's "two-leg" alternative, now with the concrete case.

## Parent review of the root cause + measurement (2026-11-18)

- Parent: chain of events convincing; the inferred link ("payload footprint collides at the VRC exit") must be
  measured; do not build the two-leg plan yet (needs hardware answers: may a tray be left on the VRC platform at a
  storage floor; architecture = staged root move in tray assignment + new AGV-assignment behaviour). Simpler
  alternatives: VRC-stop stash shifts the problem to dispatch; moving the other BLift's readiness tray: no (#1084).
  Cheapest test: fill with exit-adjacent spots left empty/disabled. #1084, SW2-1288 (a), SW2-1290 stand; SW2-1287
  stash should not go up as the fix (its gate fired and found nothing); rewrite SW2-1287's ticket.
- MEASURED (exit_block.py on the 6f22... table, call 5 state, all payload ids 4-14): parked trays next to VRC 1's
  exits block a payload tray only on their own node (t226@127 -> 127; t225@227 -> 227; t132@327; t108@408, t133@409;
  t508@508, t509@509). Exit nodes 162/164, 263/265, 363/365, 417/419, 518/520 are not blocked. So the inferred
  link is WRONG: the zero-blocker search found nothing for another reason. Candidates: the waypoint-stash tier did
  not run (request.is_waypoint_stash_allowed false on this path?) or found nothing because of the excluded
  stop-and-neighbour poses / heading; the free parking spots are deep in columns (126 behind 127/125; 116 via
  115/117/154; 133 via 155/156). Next: log inside find_solution_moving_no_other_trays (parking result, whether the
  stash tier runs, its result).
- Dispatcher: SW2-1273 (To Do) covers the dropped REBALANCE and notes that only retrieves, and inserts while an AGV
  charges, are requeued, so a failed INSERT is dropped too. Extend SW2-1273 or a sibling for INSERT: draft only.

## Inside the no-other-trays search (call 5, second debug replay, replay_debug2)

```
no-other-trays t222: parking search (heading enforced=true) -> none; stash allowed=true
no-other-trays t222: stash search (67 illegal poses) -> none
```
- Both tiers ran; both empty. Exit edges (135-162/164, 236-263/265) are blocked in the table only by t222 itself at
  node 1 (stacked stops; the moving tray is not its own blocker).
- Reachability without crossing a parked tray (poses + edges, headings ignored; reach.py): payload id 4: floor 1 33
  nodes incl. free parking 116, 133 and waypoints 137-166; floor 2 only 262-267. Payload ids 9 and 14: floor 1 only
  161-166, floor 2 only 262-267 (the cross-aisle at the VRC). So a large payload tray is boxed into the VRC's
  cross-aisle on a full floor. Not yet explained: why waypoints 161/163/165/166 (not excluded) are no stash
  candidates: heading changes/rotation sweeps or other illegal poses. t222's payload id unknown (request payload
  lookup failed). Next: log the search's expanded candidates or rerun with max_blocking_trays = 1 and log the
  blocking tray of the nearest candidate.

## Why the stash found nothing: answered (replay_debug3, 2026-11-18)

- The VRC-stop exclusion (largest payload at stops + neighbours, collision query) also bars the next cross-aisle
  waypoints: floor 1 161, 165; floor 2 262, 266 (excl.py, table query, all payload sizes).
- Probe search allowing 1 blocking tray: `probe 1-blocker stash t222 -> 126@90 blocked by t226`. The zero-blocker
  search found nothing, so every destination (incl. waypoints 163/166) needs at least one tray moved, and the cheapest
  is t226 at 127, the spot beside VRC 1's floor-1 exit. Pose/edge reachability (headings ignored) let a payload pass
  127 on straight edges, so the blocking is most likely the turn at the exit sweeping 127 (inferred, not isolated).
- Conclusion: with a tray parked at 127 (floor 1) / 227 (floor 2, by symmetry: t225; not separately probed), a payload
  tray cannot leave VRC 1 on that floor without moving that tray first. Matches the parent's "exit-adjacent spot"
  hypothesis in corrected form. Supports the cheap test: fill with the exit-adjacent spots kept clear.
- Checkout: debug removed (verified equal to arkona_combined_tree.patch), patch reversed, back on
  jmg/SW2-1290/order-after-open-space-departure e40e7afde, clean; tmp/arkona-combined deleted.

## Exits-clear test (2026-11-18 ~19:07 local), ratio 1.0

- VRC-exit-adjacent parking (parking two hops from a storage-floor stop): VRC 1 only: 127, 227, 327, 408, 409, 508,
  509; VRC 2's exits have none. A disabled node blocks the largest payload at it; table check: disabled 127/227 block
  no exit pose or edge for payload 9, so disabling is safe.
- Scenario copy 203_arkona_court_full_trays_ratio10_exits_clear_start_in_auto.yaml: trays on those 7 spots removed
  (116 trays), set_node_disabledness true for the 7 at t=0.3, ratio 1.0. Events copy 203_arkona_court_events_fill_116
  (first 116 patron arrivals). Both in install/ only.
- Combined tree recreated (tmp/arkona-combined from patch), 36 packages rebuilt (0 warnings). run_one.sh takes the
  events name as optional 3rd argument. Output artifacts/sw2_arkona_matrix/fill_ratio10_exits_clear.
- First exits-clear attempt (02:07 UTC) invalid: both bays faulted at boot ("The latest vehicle pose reading is
  58339.8s old") because the previous run's sim_clock_node, vrc managers and visualizer (started 01:01:54) were
  still alive on ROS domain 85: two sim clocks. Kept as fill_ratio10_exits_clear_stale_clock. The earlier ratio-1.0
  result is unaffected (it started on a clean domain). run_one.sh now aborts if any ROS process from an earlier run is
  alive. Relaunched 02:12:35 UTC; bays healthy, first insert 02:13.
- Exits-clear run stopped at 3.5 min (Jon: stop on large adverse deviation): 5 inserts vs reference 8, and 2 SIPP
  state-limit searches (02:14:11, 02:14:45: a3 unloaded 312@90 (f3) -> 130@90 (f1), INSERT + REBALANCE failed with
  "CHUGG failed"), RSS 13 -> 20 GB; reference had 0 such searches. Table check (dis_agv.py): each disabled exit spot
  blocks only the AGV edge into itself (127-164, 227-265, 327-365, 408-417, 409-419, 508-518, 509-520), no stop or
  exit; so not caused by the test setup. Same remaining gap as the ratio-1.0 stall (cross-floor move given while the
  only usable VRC is held by the job's own tray/AGV; here validation passed and motion planning searched to the cap).
  Pace check: pace.py against fill_ratio10/watch.log; alert below 60% of reference after 5 min or 5 min without insert.

## Parent review of the exits-clear findings (2026-11-18)

- No more sim runs now (each hit a different race; a state-limit search costs ~7 GB on a shared machine; harness not
  yet trustworthy). Instead three scheduler-only replays of the recorded requests, then the write-up:
  1. call 5 with the stash exclusion narrowed to stops only: if it then stashes on one of the six cross-aisle
     waypoints, proven: on this layout every no-blocker set-down sits on the VRC's own approach (closes the stash).
  2. log where blocking_trays first becomes non-empty on the one-blocker route to 126 (pose/edge, collision ids), to
     replace the "turn sweeps 127" inference with a measurement or drop it.
  3. calls 5 and 15 with the tray on the exit-adjacent spot removed from the base state: if the insert plans,
     "an empty spot beside the exit lets the insert plan" is measured (not "a fill completes").
- Exits-clear sim: report as not completed (3.5 min, too short), not failed. The 2 SIPP searches are a second
  reproduction of the unbounded search; cause of infeasibility not traced (do not call it "same gap").
- Next code change after the three PRs: bound the safe interval search (memory/time). Before any further sim run.
- Write-up needs: status table with evidence level per line; PR state (#1084 draft gates 1288a and 1290, neither
  pushed; stash branch reference only); ticket drafts (search bound; INSERT sibling of SW2-1273; SW2-1287 rewrite;
  SW2-1288 step c); questions for the VRC/bay owner and for Jon Lessner (ratio 1.0 required? RAM? tray on every spot
  at start a requirement?); three sentences Jon can tell Jon L (no workaround proven; ratio 0.5 has not completed).
- Housekeeping done 2026-11-18: no sim processes left; run_one.sh/record_plans.sh wait deadlock killed and fixed
  (wait $LAUNCH). Still to do after the replays: remove tmp/arkona-combined + debug logging; move needed artifacts.

## Replay 3: calls 5 and 15 with the exit-adjacent spots changed (combined build, no code change)

Requests: fill_ratio10/requests/{exits_clear,exits_disabled}/ (trays + payloads on 127 227 327 408 409 508 509
removed; AGVs stay; exits_disabled also lists the 7 nodes in base_state.disabled_nodes).
| variant | call 5 (INSERT b1) | call 15 (INSERT b2) |
|---|---|---|
| as recorded | pre-motion "Cannot find path" | pre-motion "Cannot find path" |
| exits empty | plans, 10 cmds: a4 rides VRC 1 with t222 to f1, turns at 165, parks on 127 | plans, 10 cmds: a2 rides VRC 2 with t233 to f2, turns at 266, parks on 227 |
| exits empty + disabled | CHUGG failed: SIPP n_closed=5e6, a4 125@-90 -> 130@-90 | plans, 24 cmds (below) |
- Measured: an empty exit spot lets the insert plan, but the plan parks the tray on that spot (recreating the blocker).
  With the spots disabled one of two plans; the other is a third reproduction of the unbounded search.
- Call 15 disabled plan: VRC 2 -> f2 with a2 but without t233 (left "in BL2"); a2 moves t231 231 -> 230; back to
  237; VRC 2 -> f0; a2 lifts t233 at node 2; VRC 2 -> f2; parks t233 on 231. The planner models the bay-lift tray as
  staying at node 2 while the platform moves. Physically the tray sits on the platform, so this plan may be
  impossible: question for the VRC/bay owner (with: when may the platform leave the insert floor; may a tray be
  left on it at a storage floor).

## Replays 1 and 2 (2026-11-18 ~02:31 UTC)

Temporary edits on tmp/arkona-combined: (1) CollectVrcStopAndNeighborPoses -> stops only; (2) tray_path_search.cpp
prints each new blocker for t222 when max_blocking_trays is set (tray, its collision id and pose, edge, t222's id).
Replay of call 5 (replay_narrow):
- Replay 1: plans (5 commands): "tray 222 remains stashed on 162@90" (162 = neighbour of VRC 1's floor-1 stop 135).
  PROVEN: on this layout the only set-down needing no other tray moved is on the VRC's own approach. The stash as
  designed (approach excluded) cannot succeed; allowing it means parking on the approach.
- Replay 2: every blocker is a tray on the node being entered: t226 on 127 (edge 164->127), t225 on 227 (265->227),
  t227 stashed on waypoint 261 (262->261), t327 stashed on waypoint 361 (362->361), t133 on 409 (419->409), t134 on
  waypoint 415, t508/t509 (empty, collision 2) on 508/509. t222 is collision 5; parked payload trays are collision 5
  too. No turn sweep: the "turn at the exit sweeps 127" inference was WRONG and is withdrawn. Every destination
  beyond the approach waypoints is behind an occupied node, including trays already stashed on waypoints.
- Earlier table checks (exit_block.py, reach.py, dis*.py) queried parked trays as bare trays (entity 2); the search
  uses each parked tray's own footprint (payload, 5 here). Those results are superseded by this replay.
- Cleanup: tmp/arkona-combined deleted (tree verified == arkona_combined_tree.patch before reversing); checkout clean on
  jmg/SW2-1290/order-after-open-space-departure e40e7afde. Run evidence moved to arkona_runs/ (5.9 MB: fill_ratio10
  incl. plans bag, requests and all replays; fill_ratio10_exits_clear; stale-clock run: run.log + first 3000 sim.log
  lines of 525 MB; scripts/). artifacts/sw2_arkona_matrix removed. Still staged in install/ (not repo): Arkona layout,
  floor spec, params, scenario/events copies. No sim processes running.

## Jon's answers (2026-11-18)
- #1084 likely reviewed/merged tomorrow.
- VRC/bay questions: solution space open for now (platform may leave the insert floor with a tray; a tray may be left
  on the platform at a storage floor; BLift tray rides the platform).
- Arkona must support bay readiness ratios 0, 0.5 and 1.0.

## Minimal unblock plan (parent, 2026-11-18, after Jon: "just unblock Jon L")
1. #1084 merges; push SW2-1288 (a) + SW2-1290, open PRs.
2. Acceptance pass on those three together, NO stash: ratio 0 and 0.5, fill then drain (4 runs, ~2 h of container).
3. Fix only what stops them: likely (a) dispatcher "do not drop, requeue" for REBALANCE/INSERT (check a scenario-level
   workaround first), (b) memory: ask Jon L's RAM (~14 GB baseline rules out 16 GB); measure whether memory returns
   after a state-limit search (replay one request 3x, watch RSS); if it only grows, a release after an oversized search
   is far smaller than a horizon.
4. Give Jon L a branch with the fixes (push with Jon's approval) + two lines on what works.
5. Ratio 1.0 = second milestone (planner change understood, not built). Approach-stash only as a later experiment.
Dropped for now: horizon/cap, two-leg + hardware questions, SW2-1288 step c, SW2-1287 stash PR, layout experiments,
write-up polish.
