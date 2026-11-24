# SW2-1121: fill on 5675_pecos_all stalls (rebalance plan fails, dispatch drops it)

https://volleyautomation.atlassian.net/browse/SW2-1121

| File | What |
|---|---|
| `figures/01_tested_scenarios.svg`, `.png` | The figure for PR #1075 / Jira: the two scenario tests, drawn from their committed initial states and recorded plans, with all of floor 0 in every panel and floor 1 at the end of each row. Row A (`RebalanceReadiesTwoBaysNearFull`): on main B21 takes t175 back out of BL148; with the PR t188 comes from floor 1 down VRC 1. Row B (`RebalanceParksBlockingTrayAfterEmptyTrayLeaves`): without the ordering fix t199 parks on P170 before t175 has passed; with the PR it waits |
| `scripts/build_figure.py` | Draws `01_tested_scenarios` to scale with the scheduler_package kit (as SW2-1215). Reads the layout, the tests' initial states and recorded plans with `git show` from `VOLLEY_REF` (default `origin/jmg/SW2-1121/order-tray-moves-by-occupancy`), so it works whatever branch the checkout is on |
| `out/option_d_sketch_on_main.patch` | The 12-line sketch of option d used for the trial merge; not compiled |

Rebuild the figure, SVG and PNG (the PNG through headless Chrome at 1.5x, for Jira); it prints the file and fails
on overlapping labels:

```
python3 scripts/build_figure.py
```

Once a fill run's log exists, replace the illustrative positions with the real ones
(`../SW2-1215_e82nd_drain_hang/scripts/replay_poses.py --stop`).

| `scripts/replay_state.py` | Replays a pecos_all fill log (tracker poses, payload placements, bay states, VRC floors) up to a marker; `--yaml` writes a scheduler initial state |
| `out/fill_main_a6ee111d7_launch.log.gz` | The fill run on main `a6ee111d7` (2026-11-16), stopped by hand after the stall |
| `out/fill_5675_pecos_all_scenario.json` | The fill scenario that run generated (fixed seed): trays start on their own node, a1 173, a2 175, a3 5 |
| `out/state_at_failure_main_a6ee111d7.yaml` | Garage state just before the dropped rebalance (also the test's initial state) |

## Run on main `a6ee111d7`, 2026-11-16 (supersedes the read-only cause below)

Branch `jmg/SW2-1121/order-tray-moves-by-occupancy` from `origin/main` `a6ee111d7` (PR #1071 merged). Full
`poe build` (39 packages), then in the container:
`launch_test src/system_tests/tests/system_fill_garage.py layout:=5675_pecos_all n_agvs:=3 real_time_factor:=20`
(log `/tmp/sw2_1121/main/launch.log`, copy in `out/`). `rest_api` exits at start-up (no `INSTALLATION_ID`); unrelated.

- **Still stalls**: 28 of 36 inserts, then nothing for ~6 min wall (~2 h sim); all three bays READY_TO_RETRIEVE.
  Stopped by hand. 0 "Cannot find path" in the whole run.
- **What failed**: the idle rebalance (`UponActiveJobsEmpty`, line 33297) in AGV assignment: "a2's destination pose
  148@90 is on the same node as a1: 148@90". Dispatch: "Job was not retained" (line 33300). No other rebalance is
  queued (one idle rebalance per idle episode), so the fill stops. Earlier, transient failures at BL148 ("assigned
  event cost is infeasible", "a3 cannot arrive at node 148: a1 is idle there") retried and cleared.
- **State at the failure** (`scripts/replay_state.py`): 28 loaded, 8 empty trays; t175 empty behind t170 (loaded),
  as in the ticket; a1 under t154 on P160, a2 on C134, a3 on floor 1 (182); VRC 1 at floor 1, VRC 2 at floor 0.
  bay_readiness_ratio 0.5 with 3 bays: ceil(1.5) = 2 bays to ready for insert, in one plan.
- **Reproduced in the scheduler alone** (uncommitted on the branch): `initial_states/5675_pecos_all/
  near_full_bays_ready_to_retrieve.yaml` + `plan/bay_job/RebalanceReadiesTwoBaysNearFull.yaml` +
  `BayJob.RebalanceReadiesTwoBaysNearFull` in `bay_job_tests.cpp`. Fails in 0.9 s with the same message; the other 5
  BayJob tests pass. No recording yet (needs Jon's approval).
- **Cause on main, from the tray moves after AssignTrays** (temporary log, reverted):
  `t170 > 169`, `t175 > 148`, `BAY_TRANSITION 148`, **`t175 > 21`**, `BAY_TRANSITION 21`. Readying B21 picks t175
  again, out of BL148, where the same plan has just put it. `AssignTraysToBayFillMoves` (job_expansion.cpp)
  applies BL148's fill to its state, then `AssignEmptyTrayToMove` (tray_assignment.cpp) searches out from B21 for
  the nearest empty tray, and nothing stops it at a tray standing in a bay. AGV assignment then fails: a1 stays
  under t175 in BL148 while a2 must fetch t175 there.
- **What this changes**: the same family as the ticket (two fills in one plan that ignore each other), but a
  different defect. Option d (ordering) would not fix it; option b (one bay per rebalance) would; option a keeps a
  failed rebalance from stalling the fill. New option e: the empty-tray search must not take a tray from a bay (or
  any tray an earlier fill in the plan claimed). Decide with Jon.

### Fix e1 prototyped, 2026-11-16 (Jon chose e1: skip trays in bays)
- `Scheduler::AssignEmptyTrayToMove` (tray_assignment.cpp): trays standing on another bay node (`HasBay`, so BLifts
  too) go into the immobile set of `BuildImmobileTrayFilter`, so the empty-tray search can neither take them nor
  pass them (bays are dead ends). The bay being filled is left out. 8 lines, uncommitted.
- `BayJob.RebalanceReadiesTwoBaysNearFull`: every assertion passes (job executing, two TRANSITION_TO_INSERT); it
  fails only on "No recorded output" until recorded (needs Jon's approval).
- Scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`: 226 results, the only failure that test (counted twice,
  ctest + gtest XML). No existing recording changed.
- Recorded with Jon's approval (`record-reference scheduler bay_job_tests BayJob.RebalanceReadiesTwoBaysNearFull`);
  6/6 BayJob tests pass with recordings checked. The recorded plan: a1 stashes t170 on W169 and carries t175 into
  BL148; a3 lifts empty t188 on floor 1 and brings it down VRC 1 to B21.
- Other warnings in the main run (up to the stall), none of them the stall:
  - start-up: scheduler built the collision table (no cache), consistency monitor "Missing version info from:
    scheduler" for ~26 s, dispatcher "Stopping!" 14 times, then ran; `rest_api` died (no `INSTALLATION_ID`).
  - "assigned event cost is infeasible" (INSERT b21, b148, two REBALANCE) and "a3 cannot arrive at node 148: a1 is
    idle there with no scheduled departure" (INSERT b21, REBALANCE): 6 requests where every job failed; dispatch
    retried with a smaller request and they cleared. The second is the SW2-1199 message, still seen at BL148.
  - b148 rejected a TRANSITION_TO_INSERT 3 times, "Only an empty tray may be in the bay: A tray is not present"
    (log lines 10761, 12627, 29542); dispatch resent and it was accepted moments later. The command went out before
    the empty tray was in the bay: an ordering question worth a look, harmless here.
  - noise: 34 "Cannot accept transition to insert: ... not in MANUAL mode" (a manual transition request after each
    insert), 54 bay "Waiting for insert floor doors to close", 26 "Failed to validate AgvPoseChanged event, but
    ignoring until AGV reaches final heading".
- The three other issues, traced (2026-11-16):
  1. "Cannot accept transition to insert ... not in MANUAL mode": the scheduler. `ExpandInsertJob`
     (job_expansion.cpp:471-474) calls `reset_bay_state_request_fn_`, which scheduler_ros sends to dispatch's manual
     service `/central/transition_bay_to_insert`; `Dispatch::TransitionBayToInsertSrvCallback` (dispatch.cpp:416)
     refuses manual jobs in AUTO (`CanAcceptManualJob`). Dead request in AUTO; the rebalance dispatch queues after
     each insert does the work. Policy question (drop it in AUTO, or let dispatch take it), not this ticket.
  2. b148 "Only an empty tray may be in the bay: A tray is not present": only when the tray came down from floor 1
     on VRC 2 (190 > 148): 3 of the 4 such deliveries, 0 of the 11 that arrived on floor 0. At 10761: a1 reaches 148
     carrying t199 (246.753), its lower is enqueued as a command at node 190 (246.813), dispatch sends the bay
     command at 246.903 (refused) and again at 246.992 (accepted), the lower completes at 247.158. So the bay command
     does not wait for the lower when the tray arrives by VRC. Either the action graph (scheduler) hangs the bay
     command on the VRC arrival, or dispatch counts the lower at 190 done early. Not the motion planner. Needs one
     plan's action graph. Harmless here (dispatch resends).
  3. Transient "all jobs failed" (INSERT + REBALANCE in one request, 3 episodes): states in `out/state_episodeN.yaml`,
     requests in `out/plan_episodeN.yaml` (temporary tests, removed). Without e1: ep2 "a3 cannot arrive at node 148:
     a1 is idle there", ep3 "a2's destination pose 148@90 is on the same node as a1" (the run logged "infeasible"),
     both the tray-taking bug; with e1 both plan. Ep1 fails either way with "assigned event cost is infeasible"
     (agv_assignment.cpp:461/690: `ComputeTravelDuration` finds no path for an assigned move). Its tray moves:
     t17 (car) B21 > P193 (floor 1, VRC 1), t172 P15 > P17, t129 > W133, t130 (empty) > B21. Which move has no path
     is not known yet. Scheduler AGV assignment, separate from SW2-1121.

### Fill rerun with e1, 2026-11-16 evening (data for later)
- First attempt hung at start-up (central and AGV-sim containers never got their nodes loaded): stale FastDDS
  shared memory from the run stopped with Ctrl-C. Fixed by killing the run and `rm /dev/shm/fastdds*` with no ROS
  process running. Do this after any hand-stopped run.
- **e1 run** (`/tmp/sw2_1121/e1/`, log `out/fill_e1_launch.log.gz`): 0 tray-taking failures, but the fill stalls at
  **29/36**. Three INSERT + REBALANCE requests fail with "assigned event cost is infeasible" and clear on smaller
  retries; at insert 29 the idle rebalance alone fails the same way and is dropped ("Job was not retained").
  The first episode has the same state as episode 1 of the main run: deterministic.
- **"assigned event cost is infeasible" = the ticket's original bug** (option d). The dropped rebalance
  (`out/e1_state_dropped_rebalance.yaml`, request `out/e1_dropped_rebalance_plan.yaml`) reproduces offline in ~1 s.
  Tray moves after AssignTrays: `t170 > 169`, `t175 > 148`, `BAY_TRANSITION 148`, `t199 > 170`, `t151 > 21`,
  `BAY_TRANSITION 21`. B21's empty tray t151 (P151) is behind loaded t199 (P150); t199 is parked on P170, the node
  t175 has just left, with no dependency after t175's move. AGV assignment's `ComputeTravelDuration`
  (agv_assignment.cpp:461/690) then finds no path for a move (most likely t175's), instead of the sanity check's
  "Cannot find path" in the ticket. Next fix after e1: option d. Not confirmed yet which AGV move has no path.
- **b148 "A tray is not present" = dispatch execution**, not the plan. Offline plan of the request at e1 log line
  9190 (INSERT b148 payload 11 + REBALANCE; state `out/vrc_delivery_state_e1_line9189.yaml`, recorded action graph
  `out/vrc_delivery_plan_with_action_graph.yaml`): the TRANSITION_TO_INSERT for b148 (node 27) has parents [26, 13],
  26 = a1 lowers the tray at 148 after VRC 2 brings it down. So the plan orders it right. Live (e1 log ~10064): VRC 2
  reaches floor 0 at 273.966; dispatch sends a1 the lower addressed to node 190 ("Lower @ N190", AGV at 148) at
  274.032; sends the bay command at 274.120 (refused) and 274.211 (accepted) while the AGV reports `lifted=in-between`;
  the lower completes at 274.410. For a floor-0 delivery the bay command follows the lower's "Order ... has
  completed". So dispatch's ExecutionState completes the lower at the VRC stop early (likely tied to the node 190 vs
  148 mismatch). Central dispatch / execution state; harmless in the sim (bay re-checks), worth a ticket.
- **Diagnostic run with `printdags:=true record_artifacts:=true`** (`/tmp/sw2_1121/diag/`, mcap 199 MB in the
  container): not useful. printdags renders every DAG with graph-easy into the log (the .dot files are deleted), the
  log reached 46 MB and the run aborted at 23 inserts: "Dispatcher has been stopped for too long! 600.2 > 600.0".
  Use offline replays of saved states instead (`scripts/replay_state.py --stop-line N`, VRC floors included).

### Option d on top of e1, 2026-11-16 night: **fill passes 36/36**
- `AssignTrays` (tray_assignment.cpp), two additions: (1) each blocking tray's move is also ordered after earlier
  occupants of its destination (`OrderAfterPriorOccupants` on `unblock_move->GetDestination()`); (2) the root tray's
  move registers the poses of its remaining root path as occupied (`AddOccupant` per pose, root tray collision id).
  Together: t199 parks on P170 only after t175 has passed. Diff in `out/fill_e1_d_code.diff`.
- New test `BayJob.RebalanceParksBlockingTrayAfterEmptyTrayLeaves` (initial state
  `5675_pecos_all/near_full_empty_tray_behind_loaded_tray`, the e1 run's dropped-rebalance state): "infeasible"
  without d, every assertion passes with d. Recorded with Jon's approval: a3 stashes t170 on W169 and carries t175
  into BL148; a2 lifts t199 on P150 but moves it only after a3's lower in BL148 (parents [2, 17]), then parks it on
  P170 and carries t151 to B21.
- Scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`: 227 results, only failure the new test's missing recording.
  No existing recording changed (including `RebalanceReadiesTwoBaysNearFull`).
- Fill run (`/tmp/sw2_1121/e1d/`, log `out/fill_e1_d_launch.log.gz`): `Ran 1 test in 745.087s, OK`, exit 0,
  36/36 inserts, 0 dropped jobs. Still seen, all cleared by retries: 8 "assigned event cost is infeasible"
  (INSERT + REBALANCE requests around insert 25), and near full (insert ~34) 5 "CHUGG failed to find a solution,
  event dag may be infeasible" (motion planning stage; new in this run because no earlier run got this far);
  4 b148 "A tray is not present" (dispatch, see above).
- **Committed** 2026-11-16 with Jon's approval: `73ecf489b` "fix(scheduler): keep the bay fills of one rebalance
  plan from undoing each other" on `jmg/SW2-1121/order-tray-moves-by-occupancy` (from main `a6ee111d7`): e1 + d,
  the two tests sharing one helper, two initial states, two recorded plans. Before committing: `->` on an optional
  replaced by `.value()`, the e1 comment shortened. Hooks passed; `volley-in-container tidy`: 0 findings. Pushed and opened as **draft PR #1075**
  (https://github.com/VolleyAutomation/volley/pull/1075) on Jon's request; body in `pr_body.md` (no Claude stamp,
  per house style). CI not checked yet. 2026-11-17: commit amended to `8f84f08f9` without the Co-Authored-By
  trailer (same tree); `volley-in-container` refuses force pushes, so Jon force-pushes it. 2026-11-17: Jon rebased all his branches onto main `a6f77631d` (#1074 merged) and pushed;
  SW2-1121 is now `479dea965` (same change, no trailer); PR #1075 head matches, MERGEABLE.
  Later 2026-11-17: branch rebased again onto main `779912287` (#1070) as `6a7071bc2`, same change; CI 40 pass, 2
  skipped; PR body CI box ticked (gh api PATCH); figure added to the body by Jon. Tech-debt review asked of the
  parent session.
  Later: GitHub rebase put the PR at `7b482e417` (main `e6b4378ad`); local synced with `git switch -C`. Comments
  removed from the patch on Jon's request and amended locally as `51429f9ce` (only those 3 lines differ); force push
  left to Jon (`volley-in-container` refuses it). Jon pushed `51429f9ce`. Then the trays-in-other-bays condition
  split into `is_tray_in_any_bay` / `is_tray_in_destination_bay` (Jon's naming) and amended as `e1411c5e4`; 7/7
  BayJob with recordings; force push left to Jon.
- Not done: a pecos_all fill run with the fix, option a (dispatch),
  and whether the ticket's original ordering gap (option d) still shows on main once this is fixed.

Investigated 2026-11-16, read-only, at `origin/main` `c34d2778b`. Nothing run, built or edited in the workspace.

## Answer in short
- **Owner:** Jonathan's ticket (assignee and reporter `jonathan`, To Do, parent SW2-1082 "Project 0 Simulation",
  blocks SW2-1120 "Add 5675_pecos_all to nightly fill & drain", also his). Update 2026-11-16: Jon Lessner asked
  Jon on Slack to take a look this week ("not urgent", pecos_all is blocked on it), summing it up as a two-part
  plan that defeats itself: the second bay's move re-blocks the path the first part cleared. So no takeover
  question; still ask him for the proof branch and logs.
- **What exists:** the ticket and one comment by Jonathan (2026-11-03) describing the cause and a proven temporary
  fix. The proof branch `jpl/tmp/rebalance-requeue` is **not on origin** (no `jpl/*` branches on origin at all),
  and no PR mentions SW2-1121 or the requeue. The code exists only on Jonathan's machine.
- **Cause, corrected:** the ticket's story of trays is right, but the defect is a missing ordering edge, not a bad
  tray choice. The scheduler knows t175 has already left when it parks bay 21's blocking tray on node 170; it just
  never tells the plan that the parking has to wait until t175 has gone by.
- **Recommendation:** fix the ordering in `AssignTrays` (option d below), on top of the motion planner stack, after
  the stack merges; in parallel, and independent of everything, make dispatch not lose a failed rebalance
  (option a), from `main`. Skip the one-bay-per-rebalance workaround unless SW2-1120 cannot wait.

## Terms
- **Rebalance** (`RebalanceGarageJob` in central, `REBALANCE_GARAGE`, `ExpandRebalanceGarageJob` in the scheduler):
  a background job that dispatch queues after each drop-off (`dispatch.cpp:1404`), at start-up and when the garage
  goes idle. It sets each bay to ready for drop-off (READY_TO_INSERT: an empty tray waits in the bay) or ready for
  pick-up (READY_TO_RETRIEVE: the bay is clear), aiming for `target_insert_ready_bay_fraction` of bays ready for
  drop-off (`bay_rebalancing.cpp`, `CalculateDesiredBaySplit`). All the bays it changes go into one plan.
- **VRC vocabulary** (teammate, 2026-11-16): a Lift node is a VRC stop, so say VRC; a BLift is a bay VRC ("BLift" is fine for now). The figure labels node 131 as VRC 1.
- **Lift vs BLift** (`GarageNode.msg`: `TYPE_LIFT = 3`, `TYPE_BLIFT = 7`): both are stops of a VRC (vertical lift).
  A Lift only carries trays between floors (L131 and L184, VRC 1). A BLift is a customer bay built into a VRC
  (`docs/architecture/bay.md`, "Bay-Lift"): customers drop off and pick up there, it runs the bay state machine,
  has `insert_floor` and `system_floors`, and `Layout::GetBayLikeNodeIds` counts it as a bay (BL148, VRC 2 to L190).

## The cause in plain words
1. A rebalance readies several bays in one plan: `ExpandRebalanceGarageJob` loops over the bays
   (`job_expansion.cpp:647-674`; the ticket's `PlanRebalanceGarageJob` is this function's old name). Each bay's
   `ExpandReadyForInsertJob` (`:479`) adds a "bring an empty tray to the bay" move whose tray is chosen right away
   by `AssignTraysToBayFillMoves` (`:851`). Each bay sees the earlier bay's tray already in place, so the tray
   choices themselves are consistent: b148 gets t175, b21 gets another tray.
2. After all jobs are expanded, `AssignTrays` (`tray_assignment.cpp:124`) walks the moves in order and plans the
   trays in each one's way. For b148: t170 blocks t175, so t170 moves to waypoint 169 (`:244-367`), then t175 moves
   to the bay. In the scheduler's working copy of the garage t175 is now in bay 148 and node 170 is empty.
3. For b21: its blocking tray (t167 or t129) needs a spot; 170 is empty in the working copy, so it goes there.
   This is where order is lost. A blocking tray's move is ordered only against the poses of its own root tray's path
   (`:323`, `:350`), never against its **destination**. And a root move (t175 to the bay) registers only its start
   pose as occupied (`:396-407`), not the nodes it drives through. So nothing says "t167 enters 170 after t175 has
   passed through 170" (nor even "after t170 has left 170").
4. The pre-motion check `ValidateEventSequence` (`validation.cpp:18`) replays the moves in one valid order of the
   plan. In that order t167 lands on 170 before t175 leaves, and t175's path is blocked: "Cannot find path from
   175@90 to 148@90" (`validation.cpp:100`). `Plan` then fails **every** job in that plan (`scheduler.cpp:177-183`,
   `fail_all_jobs`). The state is the same on every retry, so every retry fails the same way.
5. Dispatch drops it. A failed job that is not a retrieve (or an insert while an AGV is charging) is completed in
   error: "Job was not retained" (`dispatch.cpp:719-770`). A new rebalance is queued only after an insert
   (`:1393-1406`) or when the garage goes idle (`UponActiveJobsEmpty`, `:1215-1229`), and the idle one fires once
   per idle episode (`queued_idle_rebalance_`). No bay is ready for insert, so no insert comes, and the garage sits
   idle with every bay in READY_TO_RETRIEVE.

Not explained by reading: the second error in the ticket, "failed to get topological ordering". It may be the same
missing edge surfacing as a cycle elsewhere, or a different path (`job_expansion.cpp:860` or
`tray_assignment.cpp:420`). Needs the logs.

The gap is not specific to rebalance: any two jobs in one plan whose trays cross (two READY_FOR_INSERT jobs, an
insert next to a retrieve) can hit it. That is the main argument for option d over b and c.

## Options

| | What | Where | Size | Fixes | Recorded scenarios | Proof |
|---|---|---|---|---|---|---|
| a | Dispatch keeps a failed rebalance: requeue it like a retrieve, or re-arm `queued_idle_rebalance_` so the next idle queues another | `src/central/src/dispatch.cpp` (`:719-770` or `:1225`), test in `src/central/test/dispatch_tests.cpp` | ~10-20 lines | The permanent stall only. The plan still fails each retry (same state, same failure) until something else changes; capped at 10 requeues (`kMaxRequeueRetries`) | None (scheduler untouched) | Dispatch unit test; the fill run for the end to end |
| b | One bay per rebalance: `ExpandRebalanceGarageJob` returns after the first bay that expands | `job_expansion.cpp:647-674` | ~5 lines | This layout, as Jonathan proved with a: 36/36 | None: no scenario uses REBALANCE_GARAGE today (only `bay_job/ReadyForInsert.yaml` and one retrieve scenario use READY_FOR_INSERT) | New scenario; fill run. Bays get readied one rebalance at a time, slower |
| c | Ticket's "proper" fix: earlier root trays' paths become illegal poses for later blocking trays | `AssignTrays` in `tray_assignment.cpp` (plan-wide map in `TrayAssignmentState`, merged into `root_path_illegal_poses` at `:254`, `:303`; the last-resort retry at `:309` drops them) | ~20-30 lines | This case, all bays in one plan | Possible: any plan whose blocking trays now avoid an earlier path | New scenario; scheduler suite with recordings check; fill run |
| d | **Order instead of forbid:** order each blocking tray's move after earlier events that occupy or pass through its destination, and register the root tray's path poses as occupied by the root move | `AssignTrays` in `tray_assignment.cpp` (`:340-367` blocking moves, `:393-411` root move) | ~20-30 lines | The missing edge itself, for any two jobs in one plan; keeps all bays in one plan; does not take node 170 away from b21 near full, it only makes b21's tray wait | Likely a few: new edges where moves really did conflict (`RemoveRedundantEdges` prunes the rest) | New scenario; scheduler suite with recordings check; fill run |

Why d over c: c forbids node 170 for the whole plan, although it is free once t175 has gone by. Near full that can
leave b21's blocking tray nowhere to go (the SW2-1220 failure mode), and when the last-resort retry drops the
illegal poses the bug comes back. c also leaves the destination-ordering gap for every other pair of moves. d is
the same size and fixes the cause. Risk of d: more edges could close a cycle ("Tray assignments introduced a
loop", `:420`), which would then fail cleanly; the recordings check shows how many plans change.

### Test that proves b, c or d (as SW2-1215 and SW2-1220 did)
- `src/planner/scheduler/test/scenarios/initial_states/5675_pecos_all/<near_full_bays_ready_to_retrieve>.yaml`,
  built from the stalled state of a failing fill run (`../SW2-1215_e82nd_drain_hang/scripts/replay_poses.py` on the
  launch log). A `5675_pecos_all` layout exists (`src/config/site_config/layouts/5675_pecos_all.yaml`); scenario
  folders already exist for `5675_pecos_combined` and `5675_pecos_showcase`.
- Plan scenario with `jobs: [REBALANCE_GARAGE]` and `scheduler: target_insert_ready_bay_fraction: ...` (the YAML
  harness supports both, `test/src/scenarios/yaml.cpp:36,58`). For d also a variant with two READY_FOR_INSERT
  jobs (b148, b21): it hits the same gap without rebalance, which shows the fix is general.
- Expected: fails on main with "Cannot find path from 175@90 to 148@90"; passes with the fix. Then the whole
  scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`.

## Parallel work: file by file

Merge bases: stack and SW2-1172 at `c34d2778b` (main); SW2-1190 at `c555fb28c` (older main).

| Option | Motion planner stack (tip `jmg/SW2-1171/motion-failure-reasons`) | `jmg/SW2-1190/evict-agvs...` | `jmg/SW2-1172/scheduler-rclcppx` (uncommitted: `scheduler_component.cpp`, `scheduler_ros.hpp/.cpp`) | Start from |
|---|---|---|---|---|
| a `dispatch.cpp` | Not touched (stack has no `src/central` changes) | Not touched | Not touched | **main**, now. No conflict. Open PRs: none touch `dispatch.cpp` |
| b `job_expansion.cpp` `ExpandRebalanceGarageJob` | File touched (107 lines), but not this function: nearest hunk ends ~17 lines above (`@@ -621` adds the renamed clear-waypoints code). Probably a clean rebase | Not touched | Not touched | main is fine; trivial rebase |
| c / d `tray_assignment.cpp` `AssignTrays` | **Conflicts.** The stack rewrites the root path search and its type (`@@ -184..-372`: `root_path` becomes steps with `.vertex`, `.blocking_trays_so_far`), the exact loops c and d change | **Conflicts.** Adds AGV evictions at `@@ -387`, moving `ChainTrayEvent` in the root-move block d edits | Not touched | **Stack tip**, after the stack merges; coordinate with SW2-1190 (whichever lands second rebases) |

`TrayAssignmentState` is defined in `tray_assignment.cpp` (not a header), so c and d need no `scheduler.hpp`
change. None of the options touch the files SW2-1172 holds.

### Trial merge of option d (2026-11-16, files only, outside the repo)
Jon chose the long-term fix (d, with a). To size the conflicts, a 12-line sketch of d against main
(`out/option_d_sketch_on_main.patch`, not compiled, not run) was three-way merged with `git merge-file` on copies of
`tray_assignment.cpp` in the scratchpad, never in the workspace:
- d with the stack tip: clean. d with SW2-1190 (first carried onto main, also clean): clean. All three together:
  clean, and in the merged file d's root-path registration sits just before SW2-1190's eviction block, as intended.
- One semantic fix on the stack: d's loop reads `it->first.vert`; on the stack the path steps are `it->vertex`.
  The compiler catches it.
- Behaviour to recheck after SW2-1190: its AGV evictions add edges from earlier tray events; d adds occupancy
  edges. They should not fight, but the SW2-1190 tests plus the recordings check settle it.
- Recorded scenarios: the stack renames `clean_garage_job/` scenarios; starting d from the stack tip avoids
  re-recording twice.
So the conflicts are small: none textual, one rename. Writing d on the stack tip is still the cleaner order.

## Plan for option d (outline, 2026-11-16)

Principle: every tray move `AssignTrays` adds waits for earlier events at every pose it touches (its path and its
destination) and records those poses as its own. Today the code does that only partly:

| Move | Ordered on its path | Ordered on its destination | Registers its path |
|---|---|---|---|
| Blocking tray, `AssignTrays` (`:323-367`) | no: uses the root tray's path instead | no | root path only |
| Root tray, `AssignTrays` (`:393-411`) | no | yes | no (start pose only) |
| Blockers from `AssignDestinationAndUnblockingMoves` (`:552-581`) | yes | yes (last path pose) | yes |
| Root tray, `AssignDestinationAndUnblockingMoves` (`:583-595`) | no | no | no |

The trial-merge sketch fixes only rows 1 (destination) and 2 (path), enough for this ticket. The full fix
closes the rest:
- `ResolveBlockingTrays` also returns the path to `dest` (new field in `TrayDestinationPlan`, `scheduler.hpp:53`;
  `OpenSpaceSearchResult` keeps the path). On the stack tip `FindPathToOpenSpace` already returns that path, so this
  is a few lines there and awkward on main.
- One helper, e.g. `ClaimPoses(ctx, state, event, collision_id, poses)`, that does order-after-prior-occupants then
  add-occupant for each pose; use it for all four rows instead of the three copies of that loop today.

Steps:
0. Before the checkout: Jonathan agrees to the handover; get his logs or branch. Ticket stays SW2-1121.
1. Branch `jmg/SW2-1121/order-tray-moves-by-occupancy` from `origin/jmg/SW2-1171/motion-failure-reasons` (stack
   tip). Rebase onto main as the stack merges.
2. Reproduce (needs the simulator): `system_fill_garage layout:=5675_pecos_all n_agvs:=3 real_time_factor:=20`;
   keep the log; find which function prints "failed to get topological ordering".
3. Red tests (scheduler only, no simulator):
   - initial state `test/scenarios/initial_states/5675_pecos_all/<stalled_state>.yaml` from the log
     (`../SW2-1215_e82nd_drain_hang/scripts/replay_poses.py`);
   - `plan/rebalance_garage_job/ReadiesAllBaysWhenFillPathsCross.yaml` (REBALANCE_GARAGE, readiness fraction set);
   - `plan/bay_job/TwoReadyForInsertWithCrossingFillPaths.yaml` (b148 + b21, shows the gap is not rebalance-only);
   - test cases in a new `rebalance_garage_job_tests.cpp` and in the bay job tests. Both fail on the branch tip with
     "Cannot find path from 175@90 to 148@90".
4. Fix: the helper and the four rows above, plus the path in `TrayDestinationPlan`. Minimal comments.
5. Green: new tests pass; full scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`. For each changed recording,
   check the new edges join moves that really share a pose; re-record only with Jon's approval. Any "Tray
   assignments introduced a loop" is a stop-and-look, not a re-record.
6. `volley-in-container tidy` on the committed tip; clang-format.
7. Simulator: pecos_all fill 36/36, then the seven nightly groups (as SW2-1220 pass 4), comparing fill and drain
   times: the extra edges serialise some moves, so watch for slower plans.
8. PR: base the stack tip branch while the stack is open (or main after). Merge order note: after the stack; with
   SW2-1190, whoever is second rebases (trial merge was clean). Closes SW2-1121, unblocks SW2-1120.

In parallel, separate PR from main: option a in `dispatch.cpp` plus a dispatch test (needs only a build and the
central tests).

## Recommendation and order
1. Ask Jonathan whether Jon takes the ticket, and for `jpl/tmp/rebalance-requeue` (push it, or the diff and the
   fill logs with the stalled state).
2. **Now, in parallel with everything:** option a as its own small PR from `main` (central only). It turns any
   future rebalance failure from a permanent stall into a retry. Needs nothing from the checkout except one build
   and the dispatch tests, so it waits only for a free container slot.
3. **After the motion planner stack merges:** option d on a branch from the stack tip (or main once merged), with
   the 5675_pecos_all scenario. If SW2-1190 is still open then, agree with it who rebases.
4. Only if SW2-1120 (nightly) cannot wait for 3: ship b with a as the stopgap Jonathan proved, and revert b when d
   lands.

## Needs the checkout or the simulator (wait for the turn)
- Reproduce on main: `system_fill_garage layout:=5675_pecos_all n_agvs:=3 real_time_factor:=20`, keep the launch
  log, and confirm the validation message names t175 and node 170.
- Extract the stalled state into a scenario; confirm the scenario fails on main the same way.
- Whether the two-READY_FOR_INSERT variant also fails (cheap check that the gap is general).
- "failed to get topological ordering": which function prints it, from the log.
- Whether a failed rebalance plan also fails an insert planned with it (`fail_all_jobs` fails every job in the
  plan, and a failed insert is not retained unless an AGV is charging). The ticket saw no stuck car, so probably
  not, but the plan-request strategy decides; check the dispatch log.
- How many recorded scenarios change with d (`SCHEDULER_CHECK_RECORDINGS=1`), and a full fill run for d (and a,
  alone, to see a retry loop end in "Max requeue" instead of a silent stall).
