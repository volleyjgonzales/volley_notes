# SW2-1324: Fill hangs at startup on 5675_pecos_all with fewer AGVs than bays

Ticket: https://volleyautomation.atlassian.net/browse/SW2-1324 (Bug, To Do, reporter jonathan). Related: SW2-1363
(Pecos_all fill/drain failing on Nightly since 11-24), SW2-1210 (same error text, paula).

Branch: `jmg/SW2-1324/rebalance-bays-in-parallel` (pushed; draft PR #1108 https://github.com/VolleyAutomation/volley/pull/1108, base #1099, no reviewers), one commit `9264b0686` (pushed; on main f575320c1 after #1099 merged, 2026-11-30; PR #1108 now targets main; earlier f7609766c, 81a91d196, 749c958b9, rebased 2026-11-30 onto SW2-1203 85bf4cfd4 on main 41ec7f592; was b1eb544c7, amended from
e3b14ca9d with the Codex follow-up and a refactor, 2026-11-30) on top of
`jmg/SW2-1203/tray-assignment-module` (9d3d55988, PR #1099). Its own branch: SW2-1203 is a behaviour-neutral refactor
under review, and the fix changes `ExpandReparkTrayJob` next to SW2-1203's rewrite of it. No other local or remote
branch touches the job-expansion code; the AGV-assignment part merges cleanly with SW2-1288/1311/1312 and conflicts
trivially (both add code after `namespace {`) with SW2-1313 and test/arkona-fixes, -lift-chain, -stash-stopgap.
The earlier empty branch `jmg/SW2-1324/pecos-fill-no-agv-cost` (= main) was deleted.

Figures (from `python3 scripts/build_figure.py`, run in this folder; layout at origin/main, initial states and
recorded plans from the ~/volley working tree at e3b14ca9d):
- `figures/01_one_agv.png`: one AGV on C10. A1 initial state, A2/A3 the logged rounds on main, B the recorded fix plan.
- `figures/02_two_agvs.png`: AGVs on C10 and C12. A2 rounds 1-2 on main (AGVs unlabelled: not logged), B the recorded
  fix plan.
Node sequences are set in the kit's JetBrains Mono with `calt` kept, so `->` renders as its arrow ligature (the kit keeps
only `kern` for mono).

## Symptom (ticket)
- 1 or 2 AGVs on pecos_all (3 bays), fill from empty: no car is ever inserted. 3 AGVs pass (~25 min).
- Startup REBALANCE and CLEAN fail in AssignAgvs: `Failed to assign AGVs: no AGV has a cost for any tray move`.
- Nothing queues another rebalance; the bays stay ready to retrieve.

## Reproduction (2026-11-30, on the branch)
- New state `scenarios/initial_states/5675_pecos_all/empty_trays_in_every_stall_one_agv_on_charger_10.yaml`: 36
  empty trays (one per stall), B7 / B21 / BL148 ready to retrieve, a1 stopped on C10, VRCs idle.
- New scenario `scenarios/plan/bay_job/RebalanceReadiesThreeBaysWithOneAgv.yaml`: one REBALANCE_GARAGE at
  `target_insert_ready_bay_fraction: 1.0`. Test `BayJob.RebalanceReadiesThreeBaysWithOneAgv` in `bay_job_tests.cpp`
  (helper renamed `ExpectRebalanceReadiesBays(int bay_count)`).
- `volley-in-container gtest scheduler bay_job_tests 'BayJob.RebalanceReadies*'`: fails with the ticket's message, 0
  of 3 bays transition to insert. No recorded output yet (recording needs `volley-in-container record-reference`).
- Controls, 1 AGV (fraction is ceil'd: `bay_rebalancing.cpp:60`): 0.33 -> 1 bay plans; 0.34 / 0.67 -> 2 bays fail;
  1.0 -> 3 bays fail. One AGV can do the first tray move, never a second.

## Cause
Within one `Plan()` call, AGV assignment matches AGVs to tray moves in rounds: one round is one pass of the
`while(!pending_events.GetRootEvents().empty())` loop in `Scheduler::AssignAgvs` (`agv_assignment.cpp:249`), and
gives each AGV at most one move.

1. `Scheduler::AssignAgvs` (`agv_assignment.cpp:207`) plans in rounds; each round matches every AGV to at most one
   root tray move (`MatchAgvsToTrayMoves`).
2. The rebalance expands one bay at a time (`ExpandRebalanceGarageJob` -> `ExpandReadyForInsertJob`). Each bay's
   empty-tray move comes from `ExpandReparkTrayJob`, which orders it after every leaf of the job
   (`OrderAfterJobLeafEvents`, `job_expansion.cpp:378`). Those leaves include the previous bay's TRANSITION_TO_INSERT,
   so the DAG is a chain: move to BL148 -> BL148 opens -> move to B21 -> B21 opens -> move to B7 -> B7 opens.
3. Round 1: only the move to BL148 is a root. a1 (C10) carries t173 into BL148, lowers it and stays under it.
4. Before round 2, `ApplyNonTrayRootEvents` (line 251) applies BL148's transition: the working state has BL148
   READY_TO_INSERT with a1 in it. Only then does the move to B21 become a root.
5. Round 2: `ComputeAgvAssignmentEdgeCosts` skips an AGV standing in a bay that is not READY_TO_RETRIEVE
   (`agv_assignment.cpp:374-377`). a1 is the only AGV -> empty `edge_costs` -> the error at line 263.
- With 3 AGVs each round has a fresh AGV, so each AGV ends in one bay and the chain completes. With 1 or 2 AGVs it runs
  out. Drains need no tray moves; Showcase has 1 bay.

Confirmed 2026-11-30 with temporary logging (since removed) on the one-AGV repro: round 1 roots = [t173 -> 148@90],
a1 at 10@90; round 2 roots = [t23 -> 21@90], a1 at 148@90, "skip a1: bay 148 state 3"; job fails.

## AGV count
The ticket hangs with 1 AGV (on C10, or on C14) and with 2 AGVs (C10 and C12); 3 pass. With 2 AGVs and 3 bays both
AGVs end round 1 in the bays they filled, both bays open, and the third move has no eligible AGV. Second repro:
`BayJob.RebalanceReadiesThreeBaysWithTwoAgvs`, state `empty_trays_in_every_stall_agvs_on_chargers_10_and_12`.

## Sim runs from Jon L (ticket comment, 2026-11-30)
Six sim-in-cloud runs on 5675_pecos_all v1 (CloudWatch `/aws/batch/sim-in-cloud`; scenarios in
`s3://volley-sim-in-cloud/5675_pecos_all/v1/scenarios/5675_pecos_all_empty_start_in_auto_{34,35,36}_trays_{1,2}_agvs.yaml`):
- a1 on C10 (and a2 on C12), empty trays in every stall except P2 and P5 (34) or P2 (35), readiness 1.0, VRC 2 floor 0.
- The 36-tray runs match `RebalanceReadiesThreeBaysWith{One,Two}Agv(s)` exactly.
- The first startup plan holds CLEAN_GARAGE and REBALANCE_GARAGE together; both fail with the same error (4 failures in
  the 1-AGV runs, 6 in the 2-AGV runs). New scenarios mirror it: `StartupReadiesThreeBaysWith34TraysOneAgv`,
  `StartupReadiesThreeBaysWith35TraysTwoAgvs`.
- All four repro tests fail on main with the ticket's error.

## First fix attempt (2026-11-30): hold the bay in AGV assignment alone - did not work
`agv_assignment.cpp` (uncommitted on the branch): hold a TRANSITION_TO_INSERT root while an assignable AGV is in the bay
and a tray move is a root, and order it after that AGV's first move away (`ChainAgvEvent`). Built and run: all four
repro tests still fail. The hold never applies, because the next bay's tray move is not a root while this bay's
transition is pending (step 2 above); holding it as designed would wait on itself.

## Fix (committed e3b14ca9d, 2026-11-30)
1. `job_expansion.cpp`, `ExpandReparkTrayJob`: a fill move (no tray id yet, with a destination) is ordered after the
   job's leaves except other bays' TRANSITION_TO_INSERT (`OrderFillMoveAfterJobLeafEvents`, `IsOtherBayOpening`). It
   still waits for its own bay's events (`OrderAfterBayAndChargerEvents`). All bays' tray moves are ready together.
2. `agv_assignment.cpp`: a TRANSITION_TO_INSERT whose bay holds an assignable AGV is held while tray moves are ready,
   and ordered after that AGV's first move away (`ChainAgvEvent`); only tray moves go to costing and matching.
- Both are needed. Unchaining alone passes with a1 on C10 only because a1 fills B7 (last in the chain) first; with a1
  on C156 next to BL148 it still fails (`RebalanceReadiesThreeBaysWithOneAgvFillingTheFirstBayFirst`).
- Recorded plan, 1 AGV on C10: a1 C10->P5->B7 (t5), B7->P23->B21 (t23), B21->P173->BL148 (t173); then BL148, B21 and
  B7 open (the openings stay chained in priority order). Every departure from a bay precedes that bay's opening in all
  five new recordings.
- Changed recordings (reviewed by diff): `RebalanceReadiesTwoBaysNearFull`, `RebalanceParksBlockingTrayAfterEmptyTrayLeaves`:
  a2's carried leg to B21 drops its parent "BL148 opens", and "B21 opens" gains "BL148 opens" as a direct parent.
  Same moves, AGVs and durations.
- Checks: `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test scheduler` 210 tests, 0 failures; clang-tidy on the
  commit's lines (`volley-in-container tidy jmg/SW2-1203/tray-assignment-module`) 0 findings; build 0 warnings.
- Not done: sim run of the six pecos_all fills; Arkona stacks at readiness 0/0.5/1.0 with this on top.

## Codex review of e3b14ca9d (2026-11-30) and follow-up (amended into b1eb544c7)
- P1, confirmed: after the rebalance every AGV stood in an insert-ready bay, so the first INSERT at a bay without an AGV
  failed with "no AGV has a cost for any tray move" (reproduced: a1 in BL148, insert at B7). With a1 on any charger the
  same insert plans.
  Fix: `Scheduler::MoveOneAgvToStandby` (agv_assignment.cpp). When the held transitions are released and every
  assignable AGV would stay in a bay that is or will be ready to insert (counting all pending TRANSITION_TO_INSERT, not
  just roots) while some such bay has no AGV, one held AGV drives to the first unoccupied charger, by travel time, that
  passes the same check as pre-motion validation (`ValidateAgvMoveDestinationAndPath`, new in validation.cpp). The move
  is chained before its bay's transition. Held transitions are recorded before the move so the departure edge exists
  even for a bay whose transition only became a root after the last tray move.
  Recorded: one AGV ends with a1 BL148->C156 (C156 start: a1 B7->C10); two AGVs end with a2 BL148->C156, a1 in B21.
- P2, confirmed: the departure edge (pickup trip -> bay opens) plus `OrderAfterTraysOnPath` (first move of a tray on the
  route -> trip) closed a cycle when that tray's move follows the bay's opening. Stage test
  `AgvAssignment.HeldBayTransitionDoesNotWaitOnItself` (a1 in B7, tray on W8 moving after B7 opens, a pickup through
  W8) fails with "Failed to get the topological ordering" without the fix.
  Fix: `OrderAfterTraysOnPath` also skips an edge that would close a cycle through the trip itself (as it already did
  through the tray move); an AGV without a tray drives under the parked tray.
- Regressions: the five startup/rebalance tests assert an AGV ends outside the three bays (all five fail with the
  standby step disabled); `InsertJob.AfterStartupWithOneAgv` / `AfterStartupWithTwoAgvs` plan the first insert at B7
  from the post-startup states those plans leave.
- Checks: `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test scheduler` 213 tests, 0 failures. Only this ticket's
  scenarios re-recorded (5 changed by the standby move, 3 new). Trial merges: no conflict beyond those of e3b14ca9d.
- Not done: Pecos and merged Arkona sim runs; SW2-1210 (Pecos Combined) may be the same availability problem.

## Refactor after Jon's review (amended into b1eb544c7, behaviour unchanged)
- `move_events.hpp/.cpp`: `FindBayOpenedForInsert(event)` (bay a transition to insert opens) and `FindMoveDestination(event)`
  (where an AGV or tray move ends; `AgvMove::GetDestination` is already nullopt for lifts), used by job_expansion
  (`IsOtherBayOpening`) and agv_assignment (hold, departure, standby). No existing helper covered these; utils.hpp is
  state/pose only, move_events already builds schedule events.
- agv_assignment: the `apply` lambda is now `Scheduler::ApplyNonTrayEvent`; `MoveOneAgvToStandby` is split into
  `CollectBaysOpenedForInsert`, `IsBayReadyForInsertAfterPlan`, `IsAgvNeededOutsideBays` (file-local) and the members
  `FindStandbyCharger` and `ScheduleStandbyMove`; long expressions are named variables; optional access by `.value()`.
- bay_job_tests: one `CountTransitionsToInsert` replaces two copies of the same lambda.
- Checks: 213 scheduler tests with recording checks, 0 failures; clang-tidy 0 findings (fixed `long` -> `int64_t`);
  trial merges unchanged.
- Figure 02 now has A2, the logged main run with each AGV's paths (a1 C10->P173->BL148, a2 C12->P23->B21; colours per
  AGV, offset to separate lanes) and t5's curved arrow kept, A3 the round-3 failure, B the fix plan in the same colours.

## Functional-style rework after Jon's review (amended into 3e700a84b, behaviour unchanged)
- `Scheduler` gains one method instead of five: `ApplyNonTrayEvent(ctx, state, event)` (was the `apply` lambda; it needs
  the existing members `ComputeAgvMoveDuration` and `OrderArrivalAfterPriorOccupant`). Removed: `MoveOneAgvToStandby`,
  `FindStandbyCharger`, `ScheduleStandbyMove`, `ValidateAgvMoveDestinationAndPath` (validation.cpp is back to the base).
- New helpers are file-local queries that return values: `SplitNonTrayRoots(state, roots)` -> ready events and held
  transitions; `FindStandbyMove(state, held, find_charger)` -> the standby AgvMove (charger search passed in as a
  function, composed in the caller with `FindUnoccupiedChargerWithShortestTravelTime`); `FindTransitionReleasedBy(state,
  agv, event)`; `FindFillMovePredecessors(ctx, tray_move, dest)` in job_expansion. Each caller does the one mutation.
- The standby move is applied like any other AGV move (`ApplyNonTrayEvent`), so its departure edge and arrival order come
  from the same code. The validation filter was redundant: an AGV without a tray has the generic AGV collision id the
  charger search already routes with; all recordings unchanged.
- Comments I had added are gone (the `OrderAfterTraysOnPath` comment is the existing one, shortened).
- `ApplyNonTrayEvent` sits after `ApplyNonTrayRootEvents` so SW2-1312 keeps its hunk context: merges match the pushed
  commit for every Arkona branch.
- Wider direction (assessment, 2026-11-30):
  1. Most `Scheduler` methods are members only to reach `layout_`, `motion_graph_`, `collision_table_` and `cost_model_`.
     SW2-1203 already bundles these as `GarageServices`; passing `const GarageServices&` lets charger search, travel
     duration, move validation and AGV-move duration become free functions, and then `ApplyNonTrayEvent` too.
  2. Keep queries and commands apart: queries return values or `stdx::Expected`, and one place per stage applies them.
  3. Next step: assignment steps return a delta (events and edges to add) and one function applies it to the DAG; the
     steps then test without a `Scheduler`, and each step has one input and one output.
  4. Longer term: `ScheduleEvent::ApplyTo` mutates a `DiscreteGarageState`; a returning variant would let
     `AgvAssignmentState` evolve by value. That is a planner_core change.
  5. Composition: pass behaviour as functions (as `find_charger` here) and services as values, not more members.
  6. SW2-1205 (agv_assignment module under task_planning/) is where 1 and 3 fit; the helpers here are file-local so they
     move as they are.

## Codex second review (2026-11-30), fixed in 81a91d196
- P1, reproduced: INSERT at B7 plus the REBALANCE_GARAGE Auto dispatch registers with it (dispatch.cpp:1441-1455) both
  failed: B7's refill (empty tray in) was not ordered after t5 leaving, the AGV took the refill first, and t5's move then
  had no valid start. Pre-existing on the SW2-1203 base. Fix: `FindBayDeparture(ctx, bay)` (job_expansion) = first
  planned move of the tray standing in the bay at plan start; a fill move into that bay is ordered after it. Tray
  assignment sets destinations on the same move object (`SetDestination`), so the edge survives blocker moves.
  Tests: `InsertJob.AfterStartupWithOneAgvAndRebalance` / `...TwoAgvsAndRebalance` (fail without the edge).
- P2, reproduced: a2 under a car in B21 (PROCESSING_INSERT) counted as free for the standby check, so a1 stayed in
  BL148 and B7 opened with no eligible AGV. Fix: `ProjectBayStates(working_state, pending_events)` applies the pending
  bay transitions to a copy; `IsAgvFreeForTrayMoves` uses matching's rule (no bay or READY_TO_RETRIEVE) on it.
  Test: `BayJob.RebalanceReadiesTwoBaysWithAgvInProcessingBay` (fails with the old rule). The matching code itself is
  untouched to keep SW2-1312/1313 merges unchanged.
- Snapshot (code review, not reproduced): held transitions are now decided per root just before applying, as in the
  first version; `SplitNonTrayRoots` is gone.
- Checks: 216 tests with recording checks, no existing recording changed; clang-tidy 0; merges match the pushed commit.

## Third review (Motion failure reasons refactor review session, 2026-12-01), amended into 138653ec3
- P1, confirmed: `AssignAgvs` returned before any hold or standby when the plan had no tray moves. With t5, t23, t173
  already in the bays and a1 in BL148, CLEAN_GARAGE + REBALANCE_GARAGE planned three bay transitions and no AGV move,
  so the first INSERT at B7 failed with "no AGV has a cost for any tray move". Fix: the early return now also needs
  `!OpensBayWithAssignableAgv(state, event_dag)`, checked after the eligible set is filled; "No available AGVs" is
  reachable only with tray moves. Plan now: a1 BL148 -> C156, then BL148, B21, B7 open in that order.
- P2, confirmed: eligibility was read as membership in `busy_duration_by_agv`, and `ApplyNonTrayEvent` adds an entry
  for any AGV it moves, so an unassignable a2 charging from P19 to C134 counted as the free AGV outside the bays.
  Fix: `AgvAssignmentState::assignable_agv_ids`, filled once in `AssignAgvs`; `FindAssignableAgvInBay` and
  `IsAgvNeededOutsideBays` read it. The timing map stays for durations.
- Tests (insert_job, two scenario files each, `.rebalance` and `.insert`):
  `InsertJob.AfterRebalanceOfFilledBaysWithAgvInBay` (departure from BL148 is an ancestor of BL148's opening, an
  assignable AGV ends outside the bays, then the B7 insert plans) and
  `InsertJob.AfterRebalanceWithUnassignableAgvCharging` (same outside-the-bays check with a2 unassignable, then the B7
  insert with a2 still unassignable). The insert halves start from state files equal to what the rebalance leaves:
  P1 reuses `after_startup_car_in_b7_agv_on_charger_156`, P2 adds
  `after_startup_car_in_b7_a1_on_charger_156_a2_on_charger_134`. Each test fails only with its own fix reverted;
  the insert halves alone would not catch a regression, the outside-the-bays check does.
- Checks: 218 tests with `SCHEDULER_CHECK_RECORDINGS=1`, no existing recording changed. clang-tidy waits for the
  commit (it lints committed lines).

## Fourth review (same session, 2026-12-01), amended into b94f99982
- Regression, confirmed: the transition-only gate (`OpensBayWithAssignableAgv`) also caught a manual
  TRANSITION_BAY_TO_INSERT. With B7 ready to insert and a1 in BL148, opening BL148 alone planned 8 actions and sent a1
  to C156 first; 9264b0686 planned one bay command.
- Fix: with no tray moves, enter the loop only when an assignable AGV exists and a planned insert transition belongs to
  a REBALANCE_GARAGE job (`HasRebalanceOpeningBay`, job type via `ctx.scheduled_jobs[event.GetJobIndex()]`). Bay
  occupancy is left to the loop, which also covers an AGV that enters a bay earlier in the same plan. The index is
  bounds-checked: stage tests build contexts without `scheduled_jobs` (segfault in tray/agv_assignment_tests without it).
- Test: `BayJob.TransitionToInsertLeavesAgvInBay` (state `empty_trays_in_bays_b7_ready_to_insert_a1_in_bl148`):
  exactly one action, TRANSITION_TO_INSERT for BL148. Fails with the old gate (8 actions).
- Checks: 219 tests with recording checks, no existing recording changed; clang-tidy 0.
- Known gap (reviewer's replay, not fixed here): standby needs a reachable free charger. With every charger disabled
  the prefilled rebalance succeeds, a1 stays in BL148, and the first B7 insert fails. Fallback policy is a separate
  change.

## Test trim after Codex's coverage review (amended into 972cbcc44, 2026-12-01)
- Removed `InsertJob.AfterStartupWithOneAgv`, `...WithTwoAgvs`, `...WithTwoAgvsAndRebalance` (identical input/output to
  kept tests, AGV ids aside) and `BayJob.RebalanceReadiesThreeBaysWith{One,Two}Agv(s)`, plus their three states.
  BayJob helpers take the run so each test plans once. 214 tests with recording checks, tidy 0; force-pushed.
- Coverage of Jon L's six sim runs (S3 `initial_conditions` diffed tray for tray against the test states): 34 t / 1 AGV
  and 35 t / 2 AGVs match the kept Startup tests exactly. The removed 36 t / 1 and 2 AGV tests matched exactly too, so
  only 2 of 6 runs remain mirrored; 34 t / 2 AGVs and 35 t / 1 AGV never had one. Not run in sim (local or cloud).
- Figure 01 rebuilt (2026-12-01) for the PR from Jon L's 34-tray / 1 AGV run: state
  `empty_trays_p2_p5_free_one_agv_on_charger_10`, panel B read from the recording
  `StartupReadiesThreeBaysWith34TraysOneAgv` (CLEAN a1 C10->P6; t15->B7, t23->B21, t173->BL148; standby BL148->C156).
  Panels A2/A3 stay examples (main fails before planning paths). Figure 02 (36 trays, 2 AGVs) is no longer built; the
  old png is from e3b14ca9d. Script backup before the change: scratchpad `build_figure.py.bak`.
- Local sim replay (2026-12-01, on 972cbcc44, full stack rebuilt): S3 v1 layout == repo layout; scenario, fill events
  and batch flags from S3; launch flags as in `src/sim_metrics/scripts/run_batch_job.sh` minus recording/vis.
  Script `run_fill.sh` (scratchpad `sw2_1324_sim/`, copied to container `/tmp/sw2_1324_sim`); events found by name via
  an `AMENT_PREFIX_PATH` overlay so nothing is written into install/.
- Result, 34 trays / 1 AGV (2026-12-01): startup CLEAN + REBALANCE planned (main failed here), 29 inserts completed,
  0 failed jobs, 0 "no AGV has a cost". Stalled on insert 30 (B21, around sim time 1796173235): a1 drove empty into BL148
  heading -90 to ride BLift r2 to floor 1 for tray 199, but BL148 had been ready to insert (bay state 3) since early in
  the fill (bay log line 2848), so every VRC r2 command is refused: "VRC r2 command blocked: b148 is not in an idle state
  (state 3)" (3,700+ times). The plan had no bay command for 148 before the VRC move. Not yet known whether main has
  the same BLift-as-bay vs BLift-as-VRC conflict (main never gets past startup with 1 AGV; compare a 3-AGV 34-tray fill
  on main and on the branch). Logs: container /tmp/sw2_1324_sim/out/{sim,events}.log (lost on container restart).
- Comparison, 34 trays / 3 AGVs (a1 C10, a2 C12, a3 C14@-90), same S3 inputs, 2026-12-01:
  - main base f575320c1: 34/34 inserts SUCCESS, 0 failed jobs, 0 BLift blocks; floor 1 reached via VRC r1 only (13x).
    BL148 took 1 car, then sat ready to insert like on the branch.
  - branch 972cbcc44: REGRESSION. Startup CLEAN + REBALANCE fail twice in motion planning, "a2 Src 6@90 Dst 173@90:
    No collision-free trajectory found". The parallel fill moves go to three AGVs in one round (a3 t15->B7, a1 t23->B21,
    a2 P6->P173 for t173 fails). Nothing re-queues, so no bay opens. Main chains the bays, one move per round.
  - 1-AGV BLift stall (above): the plan routed a1 P170->floor 1 (t199) through BLift r2 while BL148 was ready to insert.
    The PR doesn't touch routing; main 3-AGV never routed through r2. Pre-existing or not still unproven.
  - Logs: container /tmp/sw2_1324_sim/out_{branch_34t_1a,branch_34t_3a,main_34t_3a}/. Checkout back on 972cbcc44, rebuilt.

## Fix for the 3-AGV regression (uncommitted on 972cbcc44, 2026-12-01)
- Repro: `BayJob.StartupReadiesThreeBaysWith34TraysThreeAgvs` (state `empty_trays_p2_p5_free_agvs_on_chargers_10_12_and_14`,
  Jon L's 34-tray / 3-AGV run): failed on 972cbcc44 with the sim's exact error (SIPP 6@90 -> 173@90, 5M expansions).
- Cause: unchained fill moves let matching hand all three moves out in one round (a3 under t15 takes it, a2 sent
  P6 -> P173@90); SIPP cannot route a2 through the others' reservations. Main assigns one bay per round.
- Fix: `ExpandRebalanceGarageJob` marks the job in `PlanContext::parallel_fill_job_indices` only when
  `CountAgvsFreeForTrayMoves` (not disabled, not unassignable, not held in a bay that isn't ready to retrieve; same rule
  as `IsAgvFreeForTrayMoves`) < bays to fill. `ExpandReparkTrayJob` unchains fill moves only for marked jobs; the bay
  departure edge stays for every fill move. With enough AGVs the plan is main's.
- Effect: 3-AGV test plans main's assignment (a3 t173->BL148, a2 t23->B21, a1 t15->B7). The two recordings the PR had
  changed (`RebalanceReadiesTwoBaysNearFull`, `RebalanceParksBlockingTrayAfterEmptyTrayLeaves`) are back to byte-identical
  with main. 215 tests with recording checks, 0 failures.
- Sim, 34 trays / 3 AGVs on the fix: 34/34 SUCCESS, 0 failed jobs, 0 BLift blocks (logs container
  /tmp/sw2_1324_sim/out_fix_34t_3a). 1 AGV not rerun: same code path as before the fix (1 < 3 bays), so the BLift
  stall at insert 30 is still open.

## Compatibility with pending branches (f75cc8713, 2026-12-01)
- Amended + pushed f75cc8713 (comment removed, commit body names the AGV-count rule); tidy 0. PR body updated (3-AGV test,
  no recording changes, 215 tests, 3-AGV sim).
- Merge + build + this PR's tests (13 BayJob, 3 InsertJob, HeldBay stage) on each of 16 local branches
  (scratchpad `compat.sh`, results `compat_results.txt`): 15 pass. SW2-1313, arkona-fixes, -lift-chain, -stash-stopgap
  need the union resolution of the `namespace {` insertions. `jmg/agv-trip-order-after-blocking-trays` (rebased onto
  3b0e46408 at 19:41 by someone else) does not build on its own: passes a `TraversabilityMask` where `FindPosePath`
  takes a pointer (agv_assignment.cpp OrderAfterTraysOnPath).
- Business-logic review (subagent, git objects only): no branch conflicting. Worth action:
  1. `ChainAgvEvent` adds `event -> released transition` (agv_assignment.cpp:110) without `WouldCreateCycle`; SW2-1312's
     looping-pair filter only checks `last_event_by_agv -> root`. No concrete cycle found. Guard it.
  2. Standby charger (`FindUnoccupiedChargersByTravelTime`) excludes only chargers with an AGV in the working state, not
     destinations of pending AGV moves (SW2-1190 evictions, charge jobs) -> same charger, validation failure. Needs a
     rebalance + MOVE_TRAY eviction in one plan.
  3. SW2-1288 `CollectAgvsHeldInBays`, the fix's `IsAgvFreeForTrayMoves` and `CountAgvsFreeForTrayMoves` repeat one rule.
  4. arkona requeue commit (03628185e) retries failed rebalances, which can hide new failures in sim metrics.
  5. Arkona sim at 0/0.5/1.0 on fix + 1287 + 1309 + 1313 still to do.

## BL148 stall: trace and fix (2026-12-01, uncommitted on f75cc8713)
- Trace (fix_34t_1a, first refused command at sim.log 41576): plan for INSERT at B21 + refill. a1 carries t193 B21 ->
  P170@-90, then a1 P170 -> P199 (floor 1, t199) through BL148 on VRC r2, then t199 -> B21. BL148 READY_TO_INSERT
  since early in the fill; dispatcher `GarageSafetyChecker::IsSafe` (garage_safety_checker.cpp) lets a VRC with a BLift
  move only while the bay is READY_TO_RETRIEVE or VEHICLE_INSERTED, so it refuses forever; zero failed jobs.
- Planner had no such rule: SIPP blocked a non-RTR bay's ODP volume only; static bays go through the traversability
  mask (`BlockBays`), changing bays through `AvoidMotionIn` (`GetBaysChangingAfter`).
- Pre-existing: new test `MoveJob.AgvToFloorOneAvoidsBLiftReadyToInsert` (state `a1_on_p170_bl148_ready_to_insert`,
  MOVE_AGV a1 P170 -> P199) fails on main f575320c1 the same way (VRC r2 command, a1 through 148).
- Fix (motion_planner): `IsBayStateLiftSafe`, `CollectLiftEdgesByBliftId` in traversability_mask.{hpp,cpp};
  `MaskBuilder::BlockBays` blocks a non-lift-safe BLift's VRC_TRANSITION edges; `AgvPlanner::AvoidMotionIn` blocks them
  for every footprint during a bay motion that is not lift-safe (curr and next). Test now routes via r1 (131 -> 185).
  Both assertions fail with the fix stashed.
- Checks: motion_planner 89, scheduler 216 (recording checks), scheduler_advanced_tests 7, all pass; no recording
  changed. Fable review session started (read-only). Sim matrix fix2 (34:3, 34:1, 34:2, 35:1, 35:2, 36:1, 36:2) running.

## Fable review rounds on the BLift fix and the harness race (2026-12-01)
- Round 1 findings acted on: (1) ordering of BLift lift accesses vs bay commands at run time: `PlanBayTransition` waits
  `GetLiftFreeTime`; `InsertVrcActionsIntoDag` orders bay commands and lift accesses in planned order (cycle -> error);
  (2) other-floor stops (190) blocked with the edges (`BliftLift{edges, other_floor_stops}`); (4) transitions not
  lift-safe (`curr == next && safe`). Tests: `MoveJob.AgvToFloorOneRidesBLiftOnlyWhenItsBayIsIdle` (4 states),
  `MoveJob.AgvToBLiftUpperStopOnlyWhenItsBayIsIdle`, `BayJob.TransitionToInsertWaitsForLiftRide`; all fail without the
  fix. Suites: motion_planner 89, scheduler 218 (recordings), advanced 7.
- Round 2: `GetLiftFreeTime` ignored an AGV/tray left on 190 and rides from the initial timeline. Edit (built after the
  matrix): `FindLiftOccupant` fails the close with a reason; lift wait also scans the initial timeline. Test
  `BayJob.TransitionToInsertWaitsForAgvOffLift`.
- Open, flagged to Jon: carriage left on floor 1 after a ride; Arkona at 1.0 (never filled on main).
- Matrix fix3 (C++ before round 2): 34t_3a PASS 34/34. 34t_1a "stalled" at event 1, but the insert job succeeded:
  harness race in `PatronArrivalEvent` (scenario/events/patron_arrival_event.py): it watches only the bays ready when it
  sent the request (BL148 at 897.4); the sim seated the patron in B21, opened at 897.96, 0.08 s later; BL148 never
  changes, so the event never counts as handled. Parallel openings make this likely; main opens bays ~30 s apart.
  Fix: also count the event handled once its INSERT job appears (job tracker). Same harness runs in sim-in-cloud.

## Matrix fix3 results and the route-blocking eviction (2026-12-01)
- fix3 (BLift fix round 1, harness fix live from case 4): 34t_3a PASS 34/34; 34t_1a harness race (insert ok); 34t_2a
  PASS 34/34; 35t_1a PASS 35/35 (first full one-AGV Pecos fill); 35t_2a FAIL: INSERT at B21 dropped after 3 tries,
  "Pre-motion planning sanity check failed: ... TRAY_MOVE t24 Dest 17@-90 ... Cannot find path from 21@90 to 17@-90".
  Stopped there to fix.
- Cause: the PR's standby had parked a1 on C14 (B7 -> C14 after refilling B7). Chargers sit under stalls: C14 under
  P15, the only way into P17. Tray assignment ignores all AGVs (`BuildImmobileTrayMask`), skipped P15 (parked AGV
  overlaps it), chose P17; eviction (`FindParkingPlanByEvictingAgvs`) only covers AGVs overlapping the destination.
  Validation treats a1 as an obstacle -> fail. Gap exists on main (production charging parks AGVs on chargers); the
  standby makes the fill hit it.
- Fix: `ChooseTrayParkingPlan` (tray_assignment/agv_eviction.cpp): a non-waypoint plan that `AreTrayMovesReachable`
  rejects tries `FindParkingPlanByEvictingRouteBlockers`: route found with all AGVs ignored, evictable parked AGVs
  overlapping it (not the tray's AGV or the one under it) go to chargers off the route via
  `PlanAgvEvictionsToChargers`, which replans the destination and rechecks reachability. Reachable plans unchanged.
- Test `InsertJob.StallReachedPastAgvOnCharger` (state `car_in_b21_p15_p17_free_a1_on_charger_14`): fails without
  the fix with the sim's exact error; with it a1 C14 -> C10 and the car parks on P15.
- Round-2 occupant check built: `BayJob.TransitionToInsertWaitsForAgvOffLift` (plan refused "b148 cannot close its
  lift while a1 on 190"); fails without.
- Suites: motion_planner 89, scheduler 220 (recordings, none changed), advanced 7. Matrix fix4 running.

## Existing eviction branches vs the route-blocker eviction (checked 2026-12-01, after Jon asked)
- jmg/SW2-1190/evict-agvs-from-explicit-tray-destination (2a3440ee3, on 3b0e46408): evicts parked AGVs overlapping a
  MOVE_TRAY job's fixed destination (`FindAgvEvictionsForDestination`, `PlanEvictionsForDestination`,
  `EvictionSearch::fixed_destination`). Destination only, not the route; same functions as change C.
  Trial merge with the working tree: one positional conflict in agv_eviction.cpp (both insert functions at the same
  spot); keep both. `fixed_destination` defaults to nullopt, so change C's call behaves the same. Complementary.
- jmg/SW2-1310/open-space-destination-fallback: blocking trays, not AGVs.
- origin/jra/SW2-106-recursively-unblock-trays (May, src/scheduler/core): old layout, superseded by main's eviction.
- Should have checked before writing change C; nothing there covers route blockers.

## Fable pass 3 on change C (2026-12-01)
- C acts only on plans validation would reject; existing scenarios unaffected (220 recordings unchanged).
- Open, not changed (no reproduction, per Codex): (1) standby and C's eviction choosing the same charger in one plan;
  mitigated: evictions skip AGVs with pending moves (`CollectAgvsWithPendingMoves`), and AGV assignment applies ready
  non-tray moves before choosing standby. (2) park/evict churn on C14 across plans: extra AGV move, not a livelock.
  (3) route ignores `plan.tray_moves`: falls back to the old plan (no regression). (6) `FindLiftOccupant` conservative.
- Checked: explicit destinations do not go through `ChooseTrayParkingPlan` (only `AssignDestinationAndUnblockingMoves`
  for moves without a destination); SW2-1190 uses `FindAgvEvictionsForDestination`.

## Final state (2026-12-02)
- Branch at 05b608eb1 (pushed, fast-forward): f75cc8713 (rebalance), ed280719e (BLift), f8f8328ed (route eviction),
  3af17c9bd (harness), 5a3163620 + 05b608eb1 fixups (move `BlockLift` next to `BlockBays`, the route helper into the
  first anonymous namespace, so SW2-1350 and SW2-1190 merge cleanly). The wrapper refuses rebase; fold with
  `git rebase -i --autosquash f75cc8713` at review.
- Matrix fix4 (final code): 34t_3a, 34t_1a, 34t_2a, 35t_1a, 35t_2a, 36t_1a, 36t_2a all PASS (every insert SUCCESS, 0
  failed jobs, 0 refused VRC commands, exit 0). Logs: container /tmp/sw2_1324_sim/out_fix4_*.
- Suites at 05b608eb1: motion_planner 89, scheduler 220 (recordings), advanced 7; tidy 0.
- Pending branches (compat_results2.txt + manual reruns): 15 pass this PR's tests merged (SW2-1313 and arkona-fixes,
  -lift-chain, -stash-stopgap need the union of the `namespace {` insertions); SW2-1190 and SW2-1350 now merge
  cleanly and pass (incl. repark tests); agv-trip-order-after-blocking-trays does not build on its own.
- PR body updated (4 commits, tests, sim matrix).
- Open: Arkona sim at 0/0.5/1.0 (no main baseline; only test/arkona-lift-chain filled); carriage left on floor 1
  after a BLift ride (pre-existing); standby/eviction same charger (unreproduced); Jira not updated.

## Commands
Triage (read-only):
```bash
rg -n "no AGV has a cost for any tray move" src                       # agv_assignment.cpp:263
sed -n 205,420p src/planner/scheduler/src/agv_assignment.cpp           # AssignAgvs rounds, costs, skip at 374-377
rg -n "PlanContext::AddChainedEvent|OrderAfterJobLeafEvents" src/planner/scheduler   # chaining
aws logs filter-log-events --region us-west-2 --log-group-name /aws/batch/sim-in-cloud \
  --log-stream-names sim-in-cloud/default/<id> --output text --query 'events[].[message]' > <run>.log
grep -n -m1 'no AGV has a cost' <run>.log                               # first failure: CLEAN_GARAGE + REBALANCE_GARAGE
aws s3 cp s3://volley-sim-in-cloud/5675_pecos_all/v1/scenarios/5675_pecos_all_empty_start_in_auto_36_trays_1_agvs.yaml .
```
Reproduce and confirm:
```bash
volley-in-container build scheduler
volley-in-container gtest scheduler bay_job_tests 'BayJob.*Agv*'        # fails on main: no AGV has a cost
volley-in-container sh 'SCHEDULER_TEST_LOG=1 build/scheduler/bay_job_tests \
  --gtest_filter=BayJob.RebalanceReadiesThreeBaysWithOneAgv'            # with temporary DBG1324 logs: rounds, skip a1
```
Verify the fix:
```bash
volley-in-container record-reference scheduler bay_job_tests 'BayJob.*Agv*'
volley-in-container record-reference scheduler insert_job_tests 'InsertJob.AfterStartup*'
volley-in-container record-reference scheduler agv_assignment_tests 'AgvAssignment.HeldBayTransitionDoesNotWaitOnItself'
SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test scheduler
git merge-tree --write-tree --name-only --no-messages $(git stash create) <arkona-branch>   # conflict check
volley-in-container tidy jmg/SW2-1203/tray-assignment-module
```

## Overlap with the local Arkona branches (all rebased on 8fef241f1, 2026-11-30)
- None touches `ApplyNonTrayRootEvents` or `ChainAgvEvent`, where the fix lives.
- SW2-1288 (`agv-assignment-parked-agvs`), in every test/arkona-* stack: `FailAgvAssignment` replaces the error returns
  in `AssignAgvs` and treats AGVs held in bays (bay not ready to retrieve) as obstacles. Compatible: held transitions
  keep the bay ready to retrieve, so the AGV counts as movable, which it is. The root-event filter is 4 lines above
  their edit at the `ComputeAgvAssignmentEdgeCosts` call; expect a clean merge or a trivial conflict.
- SW2-1312 (skip looping pairs) and SW2-1313 (route around standing AGVs) change `ComputeAgvAssignmentEdgeCosts`; the
  fix does not touch it. With SW2-1313 the AGV left in a bay is an obstacle for the others' routes until it moves.
- `f1cef4b47 fix(central): requeue failed rebalance jobs up to the retry limit` (Arkona stack) addresses the other
  symptom, nothing re-queuing the failed rebalance. Complementary, not a substitute.
- SW2-1311 and `agv-trip-order-after-blocking-trays` change `OrderAfterTraysOnPath`; no overlap.
- Arkona has BLifts as its only VRCs: a held BLift transition delays the bay opening until the AGV leaves. Test at
  bay readiness 0, 0.5 and 1.0 once merged into a test/arkona-* stack.

## Open questions
- The sim's real fill-from-empty setup for pecos_all (tray placement, readiness ratio) is assumed; no pecos_all sim
  scenario is on main (batch configs come from S3).
- Same root cause as SW2-1210?

## PR figures for every fix (2026-12-02)
- `scripts/build_fix_figures.py` (imports build_figure.py's kit) -> figures/02_blift_lift, 03_route_eviction,
  04_patron_arrival (.svg/.png); 01_one_agv unchanged; 02_two_agvs is stale and not in the PR.
- PR #1108 body: one `<!-- figure: ... -->` slot per commit for Jon to replace with uploads; commit 3 text now says
  a1 sits under P15 and tray assignment picked P17.

## Nightly system tests locally (2026-12-02)
- Replay of .github/workflows/.call-site-scenario-tests.yml in the container (scratchpad nightly.sh -> container
  /tmp/sw2_1324_nightly/run.sh, tests.txt): 16 nightly fill/drain + pecos_all fill n_agvs 1 and 2.
- 05b608eb1: 16/16 nightly PASS. pecos_all 2 AGVs PASS (4 retried "Failed to find empty tray to move to 148").
  pecos_all 1 AGV FAIL (timeout 6 sim-h): generated full-stall scenario, ratio 0.5 (launcher params.yaml), patrons
  queued; rebalance refills BL148 with a1, which stays inside; patron in B21 (PROCESSING_INSERT, then
  VEHICLE_INSERTED) gets no AGV -> "no AGV has a cost for any tray move" loop. Sim-in-cloud (ratio 1.0, one patron
  per ready bay) never reaches it.
- Fix (uncommitted, for a fixup of f75cc8713): `IsAgvNeededOutsideBays` counts bays taking a car
  (TRANSITIONING_TO_INSERT, READY_TO_INSERT, PROCESSING_INSERT, VEHICLE_INSERTED) via `IsBayTakingCar`.
  Test `InsertJob.AfterInsertWithPatronInOtherBayAndOneAgv` (state car_in_bl148_patron_in_b21_full_stalls_a1_on_charger_14,
  ratio 0.5): fails without (a1 left in BL148), with it a1 -> C156 before BL148 opens. scheduler 221 (recordings,
  none changed), advanced 7.
- Also seen, recovered by dispatcher retry: pecos_all 3-AGV fill one INSERT+REBALANCE SIPP failure (a1 6@-90 ->
  173@-90); transient "Safety check failed ... not safe to apply" in sandbox fills. Main's CI logs hold only
  launch.log, so a local main comparison is still to do.
- Rerun of all 18 on the fix: container /tmp/sw2_1324_nightly_fix.
- Rerun on the fix (container /tmp/sw2_1324_nightly_fix): 16/16 nightly PASS; retried failed-job counts same or
  lower than 05b608eb1 per test. pecos_all 2 AGVs PASS (12 min). pecos_all 1 AGV: all 36 inserts placed, only 2
  failed jobs ("Failed to find empty tray to move to 148@-90", garage full), but the test's 21600 sim-s limit
  (RTF 20 -> 1080 s wall) ran out while a1 carried the last car out of B21. Jon (2026-12-02): counts as pass,
  no extended rerun.
- Branches: 16 others rebased onto origin/main 89e7f969e in scratchpad worktree rebase-wt3 (arkona stack kept via
  --update-refs), local only; Jon: push only branches with PRs. Remote: SW2-1324 (#1108), SW2-1350 (#1098,
  rebased, pushed), SW2-1190 (restored to old tip 2a3440ee3). Jira: SW2-1287/1288/1290/1309-1313 -> To Do.
- main 89e7f969e (#1122) removes the bay-commanded VRC moves / lift bridge; garage_safety_checker BLift rule
  (RTR or VEHICLE_INSERTED) unchanged. SW2-1324 not yet rebased onto it.
- Sim-in-cloud 7 fills on the fix running: container /tmp/sw2_1324_sim/out_fix5_*.

## Review fixes (Codex + fable, 2026-12-02), pushed 89f458bbd
- Codex review saved as codex_review_5c93b91d6.md; fable session confirmed all three findings.
- P1 reverse heading: `CollectBliftLifts` other_floor_stops from `GetVerticesAtGarageNode` (190@-90 included).
  Tests: facing_west variants of `MoveJob.AgvToBLiftUpperStopOnlyWhenItsBayIsIdle` and
  `BayJob.TransitionToInsertWaitsForAgvOffLift`.
- P1 exit off the carriage: `GetLiftFreeTime` counts edges starting or ending on an upper stop. Test
  `BayJob.TransitionToInsertWaitsForAgvToLeaveLift` (a1 on 190, r2 on floor 1).
- P2 harness: `SchedulerJobTracker.require_payload`/`set_payload_id`; patron arrival matches by payload, stops the
  bay timer. src/scenario/test/test_patron_arrival_event.py (2 cases). All new tests fail without their fix.
- Comments: 9 of 10 removed; kept `// Mirrors the dispatcher's garage_safety_checker.`
- Suites: motion_planner 89, scheduler 222 (recordings), advanced 7, scenario 2; tidy 0. Rebased pecos_all fills on
  5c93b91d6: 2 AGVs pass; 1 AGV 36/36 placed, timed out parking the last car.
- Not done: Codex renames/helper extraction; fable minor findings (carriage return, cycle guards, standby gate).

## Greptile P1: route eviction replays plan.tray_moves (pushed 5d00e063b, 2026-12-02)
- Repro (Codex): StallReachedPastAgvOnCharger + empty t504 on W22, P19 free -> on 3e3c58884 the insert failed
  "Cannot find path from 21@90 to 17@90". Test `InsertJob.StallReachedPastAgvOnChargerAfterBlockingTrayMove`
  (state car_in_b21_tray_on_w22_p15_p17_p19_free_a1_on_charger_14).
- Fix: `AddRouteBlockers` per leg + `FindParkingPlanByEvictingRouteBlockers` replays plan.tray_moves on a copy,
  then the car's leg; evictions still planned on the original state. Plan: a2 moves t504 to P19, a1 C14->C10, car
  to P15. No existing recording changed; scheduler 227 (only main's 3 stale recordings fail with checks), tidy 0.
- pecos_all fills on the replay build: 2 AGVs PASS 36/36, 0 failed jobs; 1 AGV 36/36, timed out parking the last car.
- Bay-state port to main #1081 (aa1121aed): IsVrcMovableInBayState uses AWAITING_INSERT_JOB; IsBayTakingCar lists
  the new insert states; test states renumbered. Main's own recordings FailsWhenBayTransitionTrapsAgv,
  OrdersLiftsAroundBayTransitions, UsesAgvFreedByBayTransition are stale on main (text only).
- Greptile reply drafted in greptile_reply_route_eviction.md for Jon.

## 2026-12-03: rebase onto main 86310aafb
- #1108 rebased cleanly (main added only sim_metrics/docs) and pushed as 889d9d830; PR body note updated.
- All 16 other local branches rebased; arkona-fixes conflict in dispatch_tests.cpp (both sides added a test) resolved by keeping both; lift-chain, stash-stopgap, m12-fill05 restacked onto it. Local branches unbuilt.
- Pushed also SW2-1350 (#1098, 3ef3fb6ab) and SW2-1190 (no PR, already on remote, 65536b4ce).
- 2026-12-03: route-eviction refactor folded (AddRouteBlockers -> FindRouteBlockers + MergeRouteBlockers, move_blockers/plan_blockers); 37/37 targeted tests, tidy 0; pushed fcdc6acda; PR body note updated.
- 2026-12-03: bool naming pass: overlaps_route->is_blocking_route, IsCarriedLeg->IsLoadedAgvMove, is_lift_use->is_bl148_lift_node; folded and pushed (13f2e221b), build ok, insert/bay_job/eviction tests pass, tidy 0.
- 2026-12-03: all branches rebased onto main 26bdf1eee (central_api only); pushed #1108 3737eaf51, #1098 7c9cde298, SW2-1190 e31ef07e2.
- 2026-12-03: Jon L comment (traversability_mask.cpp:43): moved IsVrcMovableInBayState to common_ros discrete_garage_state_utils, dispatcher uses it; folded into the VRC commit, pushed 92bdce2b0. common_ros 274, motion_planner 89, bay_job 16, move_job 7 pass; tidy 0. Draft reply: jlessner_reply_vrc_idle_state.md.
- 2026-12-03: posted reply to Jon L (idle-state list). New Jon L comments: (1) nit shared "free AGV" helper job_expansion CountAgvsFreeForTrayMoves vs agv_assignment IsAgvFreeForTrayMoves; (2) does BLift fix cover SW2-1361 (Broadway stocking AGV stuck in BLift 300 after transition-to-insert)? FindVrcOccupant only checks non_bay_stops, not an AGV on the bay node itself; TransitionToInsertWaitsForAgvToLeaveVrc has a1 on 190 (non-bay stop), not the bay node. Needs repro/scenario before claiming. Review worktree: scratchpad pr1108-wt @92bdce2b0.
- 2026-12-03: shared helper change made (uncommitted) in worktree pr1108-wt: IsAgvFreeForTrayMoves moved to scheduler/utils.{hpp,cpp}, CountAgvsFreeForTrayMoves calls it. Formatted via container clang-format; unbuilt (container mounts only ~/volley); not committed (hooks need the container).
- 2026-12-03: shared helper folded into rebalance commit, pushed 1c42915db (base main e4f76ef08; another session had rebased to 355aa1479). agv_assignment 9, bay_job 16, insert_job 26, bay_rebalancing 14 pass; tidy 0. ~/volley switched back to SW2-1350. Draft reply: jlessner_reply_free_agv_helper.md.
- 2026-12-03: Jira sweep. Proposed: SW2-667 closed by harness commit (bay snapshot removed, payload/candidate-bay match); SW2-1248 relates (route eviction only for scheduler-chosen destinations, not rebalance fill to an explicit bay; unevictable AGVs excluded); SW2-1361 relates pending bay-node scenario; SW2-809 relates (shared IsVrcMovableInBayState = its option c); SW2-1210, SW2-1288, SW2-1121(done), SW2-1284(done), SW2-1190, SW2-1355, SW2-1273, SW2-1187 relate. Not linked yet.
- 2026-12-03: applied 11 Relates links from SW2-1324 via acli (667,1248,1361,809,1210,1288,1121,1284,1355,1273,1187); no comments or transitions.
- 2026-12-03: created SW2-1417 (Task, parent SW2-1068) for dispatch refused-command timeout; linked Relates to SW2-1324, 1361, 809, 1187. Reply to Jon L drafted: jlessner_reply_refused_command_ticket.md (not posted).
- 2026-12-03: posted SW2-1417 reply on #1108.
- 2026-12-03: SW2-1417 reworded (dispatcher in central, command from the scheduler plan, dispatcher fails the job or raises a fault); summary now "Dispatcher: fail a job, or raise a fault, when the safety checker keeps refusing a command from its plan". #1108 CI 39 pass/3 skipped at 1d6266ef4.
- 2026-12-03: SW2-1361 tested with Jon L's repro (scenario_readiness_1.0_deadlock.yaml, RTF 5, 6 min): main 9871a429c 888 VRC r1 refusals, a4 stuck at 206; #1108 1d6266ef4 0 refusals, a1/a2/a4 on chargers, a3 stays in BL300 under t206, its CHARGE_AGV fails "No available charge nodes" (222 unreachable while b300 ready_to_insert). Broadway scheduler scenario (worktree sw2-1361-wt, unrecorded) assertions pass. First #1108 run invalid (stale libscheduler from SW2-1350). ~/volley back on SW2-1350 f0a510466; install/ now holds main's build. Draft reply: jlessner_reply_sw2_1361.md.
- 2026-12-03: figures 01/03/04 regenerated from PR head 1d6266ef4: identical. 02 regenerated: only footnote text changed (test renamed to AgvToFloorOneRidesBl148VrcOnlyWhenItsBayIsIdle; "checked by running this test without the fix on main f575320c1"). SW2-1361 reply shortened with plain ros2 commands.
- 2026-12-03: posted SW2-1361 results reply on Jon L thread.
- 2026-12-03: PR body: added "Also resolves SW2-1361 ... and SW2-667" under Scope (kept Jon's uploaded images 01-03). Figure wording rewritten (no "rounds", "eligible", "cost evaluation", "working state", traversability mask/SIPP, action graph; "vehicle inserted" -> "awaiting insert job"); 01-04 regenerated from 1d6266ef4; 01-03 need re-upload. 02_two_agvs stale, not in PR.
- 2026-12-03: rebased 16 local branches onto main 87b6b0497 (central_api only); pushed #1108 4b3fc75c2 (patch-identical). Skipped SW2-1350 (#1098): checked out in ~/volley by its session. SW2-1190 no longer on remote; rebased locally only.
- 2026-12-03: rebased SW2-1350 (#1098) in ~/volley onto 87b6b0497, pushed 6cccb7ae3 (patch-identical); informed its session.
- 2026-12-03: SW2-1417 updated with the AGV path (send_ready_agv_adaptor.cpp, IsVrcAccessSafe/Apply) per Jon L comment; replied on Jira.
