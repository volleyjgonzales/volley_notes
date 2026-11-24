# SW2-1171: report why motion planning failed, clean up the motion planner

Branch `jmg/SW2-1171/motion-failure-reasons`, from `origin/jmg/SW2-1170/event-application-result` at 8d106cc8
(2026-11-11; PR #1056 still open). **Rebase onto `main` after #1056 merges.** The user's local
`jmg/SW2-1170/event-application-result` had diverged from origin (origin was rebased onto newer main); branched
from origin's.

## Decisions

- Class name: `EventTrajectoryPlanner` (user, 2026-11-11). Files `event_trajectory_planner.hpp`,
  `event_trajectory_planner.cpp`, `event_trajectory_planner_sequential.cpp`, test `event_trajectory_planner_tests`.
- Commit themes (one commit each, in this order):
  1. feat: carry motion-planning failure reasons to the plan response; `[[nodiscard]]` on `ApplyTo`.
  2. fix: dispatch VRC transitions, fail unhandled events (+ test).
  3. refactor: remove CBS and commented-out code.
  4. refactor: rename Chugg and its members; Node fields; GetEventEntity doc.
  5. refactor: ScopeExit for the restores; drop unread replays.
  6. refactor: static_graph_filtering collectors and structs.
  7. AGV-vs-AGV TRAY footprint: document or fix.
- `ApplyTo` discards in chugg_common.cpp:
  - `GetVexenMovingAfter`: replay never read; removed (ticket).
  - `SolveInitialization`: replay never read either (only event fields are read); removed too. Judgement call, flag.
  - `MakeRootNode`, `GetTraysMovingAfter`: read the replayed state. The constructor's `InitializeEventOrder` already
    replays the same events from the same state and throws on failure, so a later failure is an invariant
    violation: throw `std::logic_error` like `InitializeEventOrder`, rather than plumb an unreachable `Result`.
- No recorded scenario contains "CHUGG failed" (rg over `src/planner`), so the recording diff is expected empty.
- Nothing in the scheduler creates `VrcTransition` (rg `make_shared<VrcTransition`): dispatching VRC events cannot
  change recordings.

## Caller list

- `Chugg::SolveSequential`: `scheduler.cpp` `PlanMotions`; `chugg_tests.cpp` x4.
- `Scheduler::PlanMotions`: `scheduler.cpp` `Plan()`; `tray_assignment_tests.cpp` x2.
- `ScheduleEvent::ApplyTo`: all callers outside chugg_common.cpp already check the result.

## Theme 1 (failure reasons), 2026-11-11

- Plan() message: `Motion planning failed: <reason>` (was `CHUGG failed to find a solution, event dag may be infeasible`).
- PlanNodeSequential wraps a per-event failure as `Failed to plan event <event->ToString()>: <text logged today>`,
  so the message names the event. ApplyTo failure keeps `Failed to apply event: <event> : <error>`.
- Collision text keeps its words; the two `\n` around "and" dropped (single-line response message). Flag.
- The per-event ERRORS logs are gone; PlanMotions logs the reason once.
- chugg_cbs.cpp gets `.has_value()` on PlanNodeSequential so the commit builds; theme 3 deletes the file.
- The four replay discards and the `ApplyTo` `[[nodiscard]]` went into theme 1 (nodiscard cannot land before them).
- The empty `BAY_TRANSITION` branch in MakeRootNode left for theme 3.

## Test results

- Theme 1: build scheduler 0 warnings; motion_planner 82, planner_core 24, scheduler 206 pass;
  scheduler with SCHEDULER_CHECK_RECORDINGS=1 206 pass, no change under test/scenarios;
  scheduler_advanced_tests 15 pass. Committed f1949a51 (user approval relayed by the parent session). Tidy with base `jmg/SW2-1170/event-application-result` (the bare name; `origin/...` fails the hook's fetch): 0 findings.

## Theme 2 (VRC dispatch, unhandled events), 2026-11-11

- Before starting: #1056 merged; the user had rebased this branch onto main and pushed (theme 1 = 09c59dca).
  The shared checkout was on jmg/SW2-1215/retrieve-tray-putaway-check (clean, no session running); switched back
  with the user's go-ahead.
- PlanNodeSequential is a switch over ScheduleEventType; VRC_TRANSITION dispatched; default fails with
  `No planner for event type <n>`.
- Test `TriplePickLotFixture.UnhandledEventFails` with a test-only `UnplannableEvent` (type 0). Verified it fails
  with the default branch removed and passes with it.
- No VRC planning test: the motion_planner test layouts have no VRC. Possible follow-up.
- motion_planner 83 tests pass, 0 warnings. Scheduler unaffected (it creates neither VRC nor other event types);
  full scheduler/recording run at the end.
- Committed 07a26f35, tidy flagged `clang-analyzer-optin.core.EnumCastOutOfRange` on the test's cast; NOLINT with
  reason amended in on the user's word -> 2f6700da; tidy (base main) 0 findings.

## Theme 3 (remove CBS and dead code), 2026-11-11

- Deleted chugg_cbs.cpp and its CMake line; SolveCbs, ResolveCollisions, ResolveAgvAgvCollision, BranchNode,
  the two comparators, next_node_id_, n_nodes_pushed_.
- Node keeps trajectories and planners only: node_id, the parent-copy constructor, operator==, makespan and
  flowtime were CBS-only (makespan/flowtime were written by PlanNodeSequential and never read; that block removed).
- Also unused, removed (judgement call; the ticket listed GetStaticConstraintsCopy for renaming): 
  GetStaticConstraintsCopy, AddStaticPoseConstraints, the CollisionId alias.
- Removed commented-out code, banners, keyless TODOs/NOTEs in the header, the empty BAY_TRANSITION branch and the
  empty VECS branch in MakeRootNode. Log line "(not CBS)" dropped.
- Header comment now describes sequential planning.
- build scheduler 0 warnings; motion_planner 83 pass.
- Committed c95c4ec7 on the user's word; tidy (base main) 0 findings.

## Theme 4 (renames), 2026-11-11

| Old | New |
|---|---|
| `Chugg`, `chugg.hpp` | `EventTrajectoryPlanner`, `event_trajectory_planner.hpp` |
| `chugg_sequential.cpp` (Solve, per-event planning) | `event_trajectory_planner.cpp` |
| `chugg_common.cpp` (constructor, initialisation, helpers) | `event_planning.cpp` (final name of the helper file; theme 4b moves the class methods out) |
| `chugg_tests.cpp` / `chugg_tests` | `event_trajectory_planner_tests.cpp` / `event_trajectory_planner_tests` |
| `SolveSequential` | `Plan` |
| `PlanNodeSequential` / `PlanEventSequential` | `PlanEvents` / `PlanEvent` |
| `geometry_`, `init_traj_` (ctor params `geometry`, `initial_trajectories`) | `collision_table_`, `initial_state_` |
| `EntityCurrentTime` | `GetEntityEndTime` |
| `GetUpdatedContinuousState` | `AppendToInitialState` |
| `InitializeEventOrder` | `OrderAndValidateEvents` |
| `GetBaysMovingAfter`, `GetVexenMovingAfter` | `GetBaysChangingAfter`, `GetEvChargersChangingAfter` (user: Vecs unclear; README maps VECS to EV charger) |
| `GetEventEntity` | `GetTrajectoryEntity` (documented: the AGV for a tray move) |
| `Node::trajectories`, `Node::planners` | `planned_trajectories`, `agv_planners` |

- Messages/logs: `EventTrajectoryPlanner::PlanEvent(AgvMove) no traj_segment...` -> `No trajectory segment. Failed to
  plan event for {}`; logs `CHUGG: Solving...` -> `Planning event trajectories`, `CHUGG cost audit` -> `Motion cost
  audit`, `Chugg Planning` -> `Planning`.
- CHUGG mentions in comments (continuous_state, sipp_agv.hpp, sipp_agv_tests, safe_interval_path_planning,
  coalesce_trajectory_tests, cost_functions motion_run.cpp) updated; CBS-branch remarks in sipp_agv.hpp dropped.
  docs/deprecated/ left as is.
- Tests' local `chugg` -> `planner`. Fixture `TriplePickLotFixture` kept (renaming tests out of scope).
- build scheduler 0 warnings; motion_planner pass (88 reported: the stale chugg_tests result XML in build/ is
  still counted), scheduler 206 pass.

### Theme 4 review round (user, 2026-11-11)
- "Vecs is not clear": planner identifiers spelled out as ev_charger (locals, GetEvChargersChangingAfter, audit label
  "EV charger transition"); message types and fields (VecsTransition, .vecs_id, params vecs_transition) unchanged.
- Comments the names make redundant removed in the rename commit (user asked; noise like ":thonk:" too).
- User dislikes the class split over two .cpp files: helpers that only read inputs become free functions in their own
  header + source (`event_planning.hpp/.cpp`), separate commit after the rename (theme 4b, user's choice).
  The rename commit already names chugg_common.cpp `event_planning.cpp` so history follows.
- Theme 4 committed ce354dcf on the user's word.
- Tidy on ce354dcf: 9 findings, all old code on lines the renames touched (6x avoid-const-or-ref-data-members on the
  reference members, 3x unchecked-optional-access on `.value()`), and clang-tidy died with signal 7 (SIGBUS) on
  event_planning.cpp, so that file's findings are unknown. Rerun after the next commit.

## Theme 4b (helpers as free functions), 2026-11-11

- `event_planning.hpp/.cpp` (namespace volley): OrderAndValidateEvents (returns the order, still throws),
  GetMovableAgvs, GetEarliestAgvStart, GetTraysMovingAfter, GetBaysChangingAfter, GetTrajectoryEntity(const
  ScheduleEvent&), GetEntityEndTime, GetDependencyCompletionTime, AppendToInitialState, DeconflictAgvs. The four
  that took Node take its fields.
- Class (ctor, Plan, PlanEvents, PlanEvent x5, SetEventSafeIntervals, MakeRootNode, SolveInitialization) all in
  event_trajectory_planner.cpp. event_order_ initialised in the member-init list.
- GetEvChargersChangingAfter removed: SolveInitialization computed it and never read it. Flag (ticket listed it for
  renaming).
- GetDependencyCompletionTime: unused `event_entity` local dropped; `planned_trajectories[dep]` (inserting) became a
  find on the const map; a missing entity throws "Dependency has no completion interval" as before.
- Tidy: moving code makes every moved line "changed", and the moved code has many `.value()` calls. Precedent:
  src/planner/scheduler/.clang-tidy turns bugprone-unchecked-optional-access off with the reason; copied to
  motion_planner. Reference members: one NOLINTBEGIN/END block. Open: these belong in 4b or as a fixup into
  ce354dcf (asked the user).
- build scheduler 0 warnings; motion_planner and scheduler pass. No unit tests for the free functions yet.
- 4b committed dbb07697 (tidy fixes kept in 4b, user's choice). Tidy (base main) at the tip: no crash this time;
  1 finding, modernize-use-integer-sign-comparison in DeconflictAgvs (uint16 id vs int map key). Fixed with
  std::cmp_equal + <utility>, unstaged; amend into dbb07697 pending the user's word.
- cmp_equal fix amended on the user's word -> 9444b3de; tidy (base main) 0 findings.

## Theme 5 (ScopeExit), 2026-11-11

- Plan: `const stdx::ScopeExit clear_audit {[this] { audit_ = nullptr; }};` replaces the AuditScope struct.
- New private PlanAgvSegment(node, event_id, working_state, agv_state, tray_id, start): sets the event safe intervals,
  restores them with ScopeExit (lambda owns the saved table), returns SippAgv::PlanEvents. Restore still happens right
  after PlanEvents (the return value is built before the guard runs). Used by both the AgvMove and TrayMove handlers.
  Uses agv_state.id for the planner key (GetAgv(agv_id) returns the state of that id).
- build scheduler 0 warnings; motion_planner and scheduler pass.
- Theme 5 committed 2d63a297 on the user's word; tidy (base main) 0 findings.

## Theme 6 (static_graph_filtering), 2026-11-11

- User chose IgnoredObstacles in the public signatures (designated initialisers) over internal-only. 30 call sites
  rewritten by script: motion_planner src/tests, scheduler agv_assignment, job_expansion, scheduler.cpp,
  tray_assignment, validation. Empty sets dropped; `std::unordered_set<uint16_t>({x})` -> `{x}`.
- Fields default-initialised (`{}`) because GCC's -Wmissing-field-initializers (-Werror) rejects designated
  initialisers that omit fields otherwise.
- static_graph_filtering.cpp: anonymous-namespace BlockedGraphLocations (poses, edges, Add(query tuple)),
  CollectDisabledNodeIds(state) (disabled nodes + nodes of disabled trays/agvs/bays, before and independent of the
  ignore check, as before), CollectObstacleExclusions, CollectDisabledNodeExclusions, CollectOversizeExclusions;
  BuildStaticObstacleFilters uses a local add_filter_if_missing. Blocked sets are unordered, so collection order
  does not change the result.
- build scheduler 0 warnings; motion_planner 88 (83 real), scheduler 206 pass; scheduler with
  SCHEDULER_CHECK_RECORDINGS=1 206 pass, no change under test/scenarios.
- Theme 6 committed db398bd1 on the user's word; tidy (base main) 0 findings.

## Theme 7 (AGV obstacle footprint), 2026-11-11

- Rule since Scheduler V2 (537ba1ab, 2024-09): `collision_id >= AGV` -> query the parked AGV with TRAY. The original
  comment justifies it for payloads only ("AGV would collide with the outer perimeter of a tray (legs) before it
  would hit the payload"). SippAgv::AddDeconflictConstraints queries AGV vs AGV directly. Reads as an off-by-one
  for `>= PAYLOAD`.
- Cached collision tables in the container (~/.cache/volley, script /tmp/sw2-1171/cmp_agv_tray.py): AGV-vs-AGV and
  AGV-vs-TRAY blocked poses are identical at every AGV pose in every production layout (275_sunrise_b, 38_gramercy,
  5675_pecos_*, tiny_lot, 1355_fulton, 576_eccles*, 550_w21st, 175_e82nd, corridors_3_10, ...). Only layout_test
  (common_ros/test/test_layout.yaml) differs: AGV at 6@0/6@180 -> TRAY adds 7@0, 7@180; AGV at 7@0/7@180 -> TRAY
  adds 6@0, 6@180.
- Fix: `>= PAYLOAD`, comment says payload only. Test StaticFilteringTest.AgvChecksParkedAgvAsAgv parks AGV 3 at 7@0
  (all else ignored): every AGV-vs-AGV pose blocked, the TRAY-only poses enabled. Fails on the old rule (6@0, 6@180),
  passes on the fix.
- Recording diff: none. scheduler 206 and scheduler_advanced_tests 15 pass with SCHEDULER_CHECK_RECORDINGS=1 and the
  fix. motion_planner 89 pass.
- Awaiting the user's choice: fix (recommended) or document as intended.
- User chose the fix; committed 1b1e19ec.

## Final state, 2026-11-11

Branch jmg/SW2-1171/motion-failure-reasons on main (31b0b28f), 8 commits, not pushed past 09c59dca:
09c59dca feat report failure reasons; 2f6700da fix VRC dispatch + unhandled events; c95c4ec7 remove CBS and dead code;
ce354dcf rename to EventTrajectoryPlanner; 9444b3de helpers as free functions (+ .clang-tidy, NOLINT block);
2d63a297 ScopeExit; db398bd1 static filter split + IgnoredObstacles; 1b1e19ec bare AGV vs parked AGV.
- Tip: build 0 warnings; motion_planner 89 (84 real + 5 stale chugg_tests XML in build/), planner_core 24,
  scheduler 206, scheduler_advanced_tests 15 pass; scheduler and advanced with SCHEDULER_CHECK_RECORDINGS=1 pass,
  no change under test/scenarios; tidy (base main) 0 findings.
- Note: ce354dcf alone has 9 tidy findings (fixed in 9444b3de, the user's choice).
- Follow-ups not done: a VRC planning test (no VRC in motion_planner test layouts); unit tests for event_planning.hpp;
  docs/deprecated still say CHUGG.

## Codex review (2026-11-11), assessed

- Prompt: review_prompt.md. Codex's outputs: ~/Documents/Codex/2026-11-11/review-the-sw2-1171-branch-and/outputs/.
- Finding 1, VRC: confirmed. PlanEvent(VrcTransition) records one IDLE(floor a) -> IDLE(floor b) motion;
  DiscreteGarageState::ApplyEvent(VrcStateChanged) rejects it ("vrc1 is already in target state",
  discrete_garage_state.cpp:1244), so Plan() succeeds and GetEndState() fails. The working state uses
  VrcTransition::ApplyTo (IDLE -> MOVING -> IDLE, carries AGV and tray to the other floor); the trajectories carry
  neither the two steps nor the carried entities' floor change. Commit 2's VRC dispatch made it reachable; the
  scheduler creates no VRC events. Not fixed by Codex. Options: (a) fail VRC transitions as unsupported in this PR,
  real support as its own ticket; (b) implement here.
- Finding 2, SetSafeIntervalTable copied an rvalue: confirmed by reading; Codex made it `noexcept` move. Kept.
- Finding 3, nested "Failed to plan event ... Failed to plan event for a1": Codex changed both inner texts to
  "No collision-free trajectory found" and added tests BlockedAgvNamesEvent, BlockedTrayNamesEvent
  (motion_planner) and MotionPlanning.PreservesEventFailureReason (new scheduler stages/motion_planning_tests.cpp).
- Verified on top of 1b1e19ec + Codex's edits: format clean; build 0 warnings; motion_planner 91 (86 real),
  planner_core 24, scheduler 208, scheduler_advanced_tests 15 pass; SCHEDULER_CHECK_RECORDINGS=1 for scheduler and
  advanced pass, no change under test/scenarios. Tidy runs only on committed lines: pending.
- Placement if kept: message/tests -> commit 1 (failure reasons); SetSafeIntervalTable -> commit 6 (ScopeExit).
  That needs fixups and an autosquash rebase (the user's call).

## Naming review (user, 2026-11-11)

User reviews by walking the call stack and questioning every class and variable name; e.g. SIPP is not obvious.
Walk and candidates: naming_review.md. Found dead code on the way (SippAgv::AddLandmarkGoal, GetInitialTime,
GetInitialPose; AddAvoidConstraint and PlanTrajectory test-only; SafeIntervalTableString unused).
- User 2026-11-11: rename in this PR. Principle: where code implements Safe Interval Path Planning, spell the
  algorithm out (no "Sipp"); where it does not, name it for what it is. Asked which shared types would change and
  what the VRC issue is (answered in chat; VRC decision still open).
- User: fail VRC; SIPP names in a namespace, not repeated prefixes ("volley::motion_planning::safe_interval_path_planning
  would be better, you can judge"). Chose volley::motion_planner::safe_interval_path_planning (package name, like
  volley::scheduler). Rest of motion_planner stays in volley (moving it touches every scheduler file).
  Shared renames approved: Motion::action_id -> event_id, Motion::delta -> state_change,
  GraphFilterProperties -> TraversabilityMask.
- Folding review fixes into commits 1/2/6 would conflict (those predate commit 4's file renames), so new commits:
  6565bc0d fix: name each planning failure once (Codex's edits, unchanged), e053c591 fix: fail VRC transitions as
  unsupported (handler removed, test VrcTransitionFails, vrc_interfaces test_depend, three comments citing the
  handler reworded). Tidy (base main) 0 findings.

## Theme 10 (SIPP namespace), 2026-11-11

- volley_add_library globs src/ non-recursively, so files stay flat; the namespace carries the structure.
- SippEnvironment -> Search, SippState -> State, SippGoal -> Goal, SippSolution -> Solution, SippStateString ->
  ToString, SippAgv -> AgvPlanner, SafeIntervalTable into the namespace. Files: sipp_agv.* ->
  safe_interval_agv_planner.*, tests sipp_agv_tests -> safe_interval_agv_planner_tests, safe_interval_planning_tests ->
  safe_interval_path_planning_tests. Members: geometry_ -> collision_table_, sit_ -> safe_interval_table_,
  all_goals_ -> goals_, all_events_ -> events_by_id_, all_collision_ids_ -> collision_ids_.
- Outside: volley::AgvPlanners alias (event_planning.hpp); EventTrajectoryPlanner has class aliases HeuristicMap
  and SafeIntervalTable; scheduler.cpp local `motion_planner` -> `planner` (would shadow the new namespace).
- Dead code removed: AddLandmarkGoal, GetInitialTime, GetInitialPose, SafeIntervalTableString,
  std::to_string(SafeIntervalTable). With AddLandmarkGoal gone nothing sets Goal::landmark_interval; the landmark
  handling in Search is now unreachable (left; flag). AddAvoidConstraint and PlanTrajectory kept: test-only, but
  their tests exercise the search.
- Comments still say "SIPP" where they cite the algorithm; the planner header spells it out once.
- build scheduler 0 warnings; motion_planner (101 incl. stale XML) and scheduler 208 pass.

### AgvPlanner deep naming scan (user, 2026-11-11), folded into theme 10
- User: why `geometry`? too many comments; double-check graph_, collision_table_, edge_costs_, heuristics_,
  initial_state_, initial_time_, wheel_turn_time_, motion_params_.
- Finding: initial_state_/initial_time_ only served the test-only whole-plan PlanTrajectory; the live path
  (PlanEvents) took its own start state and time. Merged into one PlanTrajectory(event_ids, start_state,
  start_time, static_obstacle_filters); constructor takes agv_id. MakeRootNode no longer computes the AGV's start.
- Renames: graph -> motion_graph (scheduler's name), geometry -> collision_table, edge_costs -> edge_durations,
  heuristics/HeuristicMap -> shortest_durations/ShortestDurations, wheel_turn_time -> wheel_turn_duration (it is a
  Duration), motion_params -> motion_cost_params, goals_ (pair) -> event_goals_ (struct EventGoal{goal, event_id}),
  AddDeconflictConstraints -> AvoidMotion, AddAvoidConstraint -> BlockMotionLocation, AddLocationConstraint ->
  BlockLocation, agv_reciprocal -> reciprocal. SolutionToTrajectory takes const refs (copied two maps before).
  GraphConstraints -> StaticObstacleFilters, defined once in static_graph_filtering.hpp (Build*Filters return it).
  Search: same member/param names; constraints_ -> static_obstacle_filters_, safe_intervals_ -> safe_interval_table_.
  Test fixtures: GetHeuristicMap -> GetShortestDurations, GetEdgeCosts -> GetEdgeDurations.
- Comments in the header cut to a class line, the PlanTrajectory precondition and the AvoidMotion behaviour; the
  .cpp keeps three why-comments.
- build scheduler 0 warnings; motion_planner, scheduler 208, scheduler_advanced 15 pass; recordings identical.
- Theme 10 committed 7d9f325a on the user's word. Tidy (base main): 6 findings on renamed lines (EventGoal::event_id
  not initialised; Search's five reference members). Fix unstaged: `size_t event_id {};` and a NOLINTBEGIN/END
  block on Search's references, same reason as AgvPlanner. Builds 0 warnings, motion_planner passes. Amend pending.
- Amended -> 9ea05b7b; tidy (base main) 0 findings.

## Theme 11 (event trajectory planner internals), 2026-11-11
- Node -> PlanState (fields planned_trajectories, agv_planners), MakeRootNode -> MakeInitialPlanState,
  SolveInitialization -> InitializePlanning, SetEventSafeIntervals -> ReserveRestingEntities, dynamic_entities_ ->
  moving_entities_, working_state -> state_before_event in PlanEvent*/PlanAgvSegment/ReserveRestingEntities (the
  evolving state in PlanEvents keeps working_state), node/root/solution_node -> plan_state.
- initial_state_ -> initial_trajectories_ (it is a ContinuousState; scheduler builds it as initial_trajectories).
  Supersedes theme 4's "initial_state_ to match the scheduler". event_planning's ContinuousState params too.
- Ctor: graph -> motion_graph, edge_costs -> edge_durations (type Search::EdgeDurations), heuristics ->
  shortest_durations. graph_ -> motion_graph_, edge_costs_ -> edge_durations_. Redundant volley:: aliases dropped;
  class aliases AgvPlanner, EdgeDurations, ShortestDurations, SafeIntervalTable.
- Comments: header to class doc + 4 one-liners; source from ~45 comment blocks (Ring 3b essays, keyless TODOs,
  restatements) to 12 one-line reasons. The made-up 60 s process-retrieve bay duration keeps "Placeholder duration."
- build 0 warnings; motion_planner, scheduler 208, advanced 15 pass; recordings identical.
- Theme 11 committed 104a1f87 on the user's word; tidy (base main) 0 findings.

## Theme 12 (shared renames), 2026-11-11
- Motion: GetActionId -> GetEventId, action_id(_) -> event_id(_); GetDelta -> GetStateChange, delta(_) ->
  state_change(_); to_string prints "event_id:" (not in any recording, rg over scheduler test data).
  GraphFilterProperties -> TraversabilityMask. 20 files in motion_planner and scheduler (action_graph, agv/tray
  assignment, scheduler.hpp, plan_context.hpp). Nothing outside src/planner uses these names.
- build scheduler_advanced_tests 0 warnings; motion_planner, planner_core 24, scheduler 208, advanced 15 pass;
  recordings identical.
- Theme 12 committed c6fd1ee6 on the user's word; tidy (base main) on the whole branch: 0 findings.

## Branch state, 2026-11-11 (end of naming pass)
13 commits on main (09c59dca..c6fd1ee6); only 09c59dca was pushed earlier (the user pushes). motion_planner real
count 87 (colcon reports 101: stale chugg_tests 5, sipp_agv_tests 3, safe_interval_planning_tests 6 results remain
in build/). pr_description.md rewritten for the 13 commits, with "Not in this PR" (VRC planning, footprint
rename, motion_planner-wide namespace).

## Theme 13 (Search deep scan, user 2026-11-11)
- Goals in use: AgvPlanner makes only Goal(collision_id, optional target vertex) and Goal(collision_id, nullopt, wait);
  tests the same (rg). Landmark intervals and edge targets were CBS-only -> Goal{collision_id, target: optional<Vertex>,
  wait_duration}. GoalIsCompletable (landmark-only, else true) removed; CompletesGoal/GetHeuristic/AddWaitForGoalNeighbor
  lose landmark and edge branches. Goal::ToString moved to the .cpp.
- AddWaitForTraversalNeighbors: the min_element wait_cost (with "TODO(Gunther): doesn't make any sense") was always
  overwritten before use -> removed; the empty-traversals early return is subsumed by the loop.
- parent_type 99 magic -> std::optional<TransitionType>; is_drive takes the optional; extends_run requires
  parent_type == transition.type (nullopt never equal, as parent_edge_opt guarded before).
- kMagicPredecessorCost -> kStepCost; GetTraversableEdges -> GetTraversals (Traversal alias); neighbor_goal_idx ->
  goal_index; goal_idx_ -> goal_index_; num_predecessors_ -> predecessor_count_; State operator== defaulted;
  State() delegates; Search copy ctor (member-wise) and AgvPlanner's special members dropped (implicit ones match);
  redundant aliases (GarageGraph, Transition, TransitionType) dropped; ctor validation one check.
- Comments: header to class docs + 3 one-liners; source to 7 one-line reasons (no "Ring 3b").
- Verified function by function against the old code; build 0 warnings; motion_planner, scheduler 208, advanced 15
  pass; recordings identical (the search's choices unchanged). Net -370 lines.
- Theme 13 committed c4177cda on the user's word; tidy (base main) 0 findings. pr_description.md: 14 commits.

## Theme 14 (path_search sweep, user 2026-11-11)
- OnDiscovery/OnUpdate/OnTermination removed (all overrides empty except path_search_tests' verbose logging);
  OnUpdate was called with neighbor.second (step cost) where the doc said new cost -> moot.
- SearchMetaData -> SearchStats {open, closed, discovered, updated}; GetMetaData -> GetStats; std::formatter
  specialisation (NOLINT block for format()); src/path_search.cpp and std::to_string(SearchMetaData) deleted;
  path_search_tests CMake entry drops the source. Tests print with std::format("{}", stats).
- SearchSolution: Predecessor{state, step_cost, closed} replaces tuple<State, Cost, bool>; ctor moved the map's
  rvalue into a copy (`predecessors_(predecessors)`) -> std::move; GetPath(const State&); std::ranges::reverse
  (<algorithm> was missing).
- SingleSourceSearch: g_val/f_val -> cost_so_far/expected_cost; inner `iter` shadowing outer renamed; expansion cap
  loop identical count; PushOpenSet lambda (NOLINT) -> open.
- Includes trimmed (iostream, queue, memory, unordered_set, common/types gone).
- build scheduler 0 warnings; motion_planner, scheduler 208 pass.

## Motion_planner quality scan (read-only, 2026-11-11)
- String concatenation with to_string: event_trajectory_planner 10, static_graph_filtering 4, safe_interval_path_planning 3,
  safe_interval_agv_planner 2, garage_graph_pathing 2, interval 1. stringstream: interval 5, safe_interval_path_planning 1.
- Stream log macros (INFOS/ERRORS = RCLCPP_*_STREAM, common_ros/roslog.hpp): event_trajectory_planner 13,
  safe_interval_agv_planner 3. rclcppx/logging.hpp has LOG_INFO/LOG_ERROR(logger, fmt, ...) (scheduler uses them).
- find()==end(): safe_interval_table.hpp 5, event_trajectory_planner 1, event_planning 1. make_pair in emplace: 2.
- Magic event ids: 99999 (event_trajectory_planner x5), 999999 (continuous_state, event_trajectory_planner).
- Comment-heavy files: blocking_tray_search.cpp 37/202, continuous_state.cpp 36/291, safe_interval_table.hpp 34/203,
  interval.cpp 31/248, blocking_tray_search.hpp 29/157, trajectory.hpp 27/196, garage_graph_pathing.cpp 25/215, ...
- User feedback (saved as memory volley-whole-string-format): build the whole message with one std::format /
  LOG_* call; no streams or + with a formatted piece. Applied in theme 14: AgvPlanner failure log -> one LOG_ERROR
  (rclcppx/logging.hpp) with goals joined; Goal::ToString already prints the target pose, the extra vertex/pose
  suffix dropped. safe_interval_path_planning_tests: the five "Info print. TODO (mark): could remove this" blocks and
  their high_resolution_clock timing removed (assertions unchanged). Build 0 warnings; motion_planner, scheduler pass.
- Theme 14 committed 2c9b4b18 (first attempt failed the gersemi hook: it rewrote path_search_tests' volley_add_gtest
  to one line; staged and recommitted). Tidy (base main) 0 findings.

## Theme 15 (std::format sweep of motion_planner sources), 2026-11-11
- Converted: event_trajectory_planner (13 INFOS -> LOG_INFO from rclcppx/logging.hpp; 7 audit labels; per-entity
  segment log now one message with a line per motion), interval (Interval ctor exception, to_string(Interval),
  DateString via localtime_r + std::format), trajectory to_string(Motion), garage_graph_pathing run description,
  static_graph_filtering 4 exceptions, safe_interval_path_planning ToString(State)/Goal::ToString,
  safe_interval_agv_planner exception, continuous_state/agv_hiding_search raw prints.
- std::println is C++23; the workspace builds C++20 (volley_cmake CXX_STANDARD), so the two raw prints write one
  std::format string to cout/cerr.
- Removed unused DurationToSecondsString, TimepointToSecondsString, IntervalToSecondsString,
  IntervalToNanosecondsString (only caller was the removed test print).
- CollisionEntityId_t is uint8_t: std::format prints it as a number, like std::to_string.
- Not converted yet: tests (56 sites: safe_interval_agv_planner_tests 14, event_trajectory_planner_tests 12,
  blocking_tray_search_tests 9, continuous_state_tests 8, garage_graph_pathing_tests 7, path_search_tests 4,
  static_graph_filtering_tests 2), mostly debug prints of trajectories.
- build scheduler_advanced_tests 0 warnings; motion_planner, scheduler 208, advanced 15 pass; recordings identical.
- Theme 15 committed 70444053 on the user's word; tidy (base main) 0 findings. pr_description.md: 16 commits.

## Theme 16 (test sweep) and 17 (Motion/Trajectory), 2026-11-12
- Tests: fixture/trajectory/path prints removed; "checked visually" TODOs turned into assertions in
  safe_interval_agv_planner_tests (all four events planned; avoided motion absent; deconflict path differs with equal
  duration); continuous_state_tests' EXPECT_EQ(collisions.size()) carry DescribeCollisions(); path_search_tests loses
  verbose and to_string(TestGridState); commented-out prints in garage_graph_pathing_tests, blocking_tray_search_tests
  removed. Note: event_trajectory_planner_tests' four Sequential* tests now assert only success (they only printed).
- trajectory: private delegating ctor; operator== defaulted (is_idle_ is a function of the other fields, so equal);
  GetLastMotion replaces rbegin/rend (6 callers); RemoveMotion(Iterator), FindInInterval, CreateHasher/PoseHasher/
  EdgeHasher removed; MotionHasher inline with identical hash values (scheduler uses it for ordering -> recordings
  identical confirms). AddMotion rewritten as two neighbour checks (checked case by case against the old branches).
- Both: build 0 warnings; motion_planner, scheduler 208, advanced 15 pass; recordings identical.
- Redesign doc assessment: motion_model_redesign_assessment.md (this folder).
- Themes 16/17 committed on the user's word: a1c22e27 (Motion/Trajectory; garage_graph_pathing_tests split so it carries only the GetLastMotion line, checked no removed API is used at that commit) and 5e0be201 (tests). Tidy (base main) 0 findings. pr_description.md: 18 commits.

## Themes 18-22 (2026-11-12): fixes, dead code, interval, msgs, includes
- Worked as five snapshots (patches in the scratchpad: 1_fixes, 2_dead_code, 3_interval, 4_msgs, 5_includes); verified
  that applying them in order to HEAD in a scratch index gives exactly the working tree (same tree hash). Unstaged
  for review; to commit, `git apply --cached` each patch in order and commit.
- 18 fixes: AddMotion returns insert().second; GetEndState vector + stable_sort by end, idle/no-change filtered up front.
  Tests RejectsMotionStartingWithAnother, EndStateKeepsSimultaneousChanges; both fail on HEAD, pass on the fix.
- 19 dead code: CoalesceTrajectory (+tests, CMake target, WithInterval); MotionCostModel::WheelTurnDuration; the
  cost_functions CMake comment no longer names coalesce_trajectory.
- 20 interval: ToString (declared, never defined), Contains, MergeInterval, RemoveInterval, RemoveOverlappingIntervals,
  IntervalSet(begin,end) removed; RemoveOverlappingIntervals test removed, AddRemoveMerge test -> AddIntervals,
  CarveInterval test checks contents via Intervals(set); == defaulted; GetDuration no cast; AddInterval like AddMotion;
  iterator types from the set's own alias (std::set<Interval>::const_iterator only worked because libstdc++ shares it).
- 21 msgs: 17 *Msg aliases -> interfaces::msg::X across 25 files, per-file <interfaces/msg/x.hpp>;
  motion_planner_msgs.hpp deleted. First clang-format run silently skipped (deleted file in its arg list); reran.
- 22 includes: misc-include-cleaner (LLVM 21, -Wno-unknown-warning-option) on src, test and headers; 31 removals;
  rclcpp.hpp -> rclcpp/logger.hpp (2); direct includes added where transitive ones went: event_trajectory_planner.cpp,
  continuous_state_tests.cpp, safe_interval_agv_planner.cpp, and scheduler agv_assignment/job_expansion/
  tray_assignment/validation (CollisionEntityIdFrom*State). Rerun: zero "not used directly".
- Final: build of scheduler_advanced_tests + agvhito_tools (all motion_planner dependents) 0 warnings; cost_functions 30,
  motion_planner 101, planner_core 24, scheduler 208, advanced 15 pass; recordings identical. Tidy pending (committed lines only).
- Themes 18-22 committed on the user's word via the five patches: ab28fa2a, 39ddb6b7, fe153df7, f8c30daa, d056db8f. Working tree clean. Tidy (base main) 0 findings. pr_description.md: 23 commits.

## Themes 23-25 (2026-11-12): continuous_state, blocking tray, formatters
- Patches 6_continuous_state, 7_blocking_tray, 8_formatters (scratchpad/patches); verified they rebuild the tree.
- 23 continuous_state: rest() helper; kNoEventId (trajectory.hpp, 999999) replaces 999999 and the planner's 99999 (99999
  motions only go to AvoidMotion, never stored; the tray's resting motion keeps 999999); GetEndState ->
  stdx::Expected (no cout); GetTrajectoryMap -> non-const GetTrajectories; CheckMotionCollision: one bay branch (bay as
  fixed resource, swap), legs substitution then one query (checked branch by branch); BayPose helper.
- 24 blocking tray: vert -> vertex (tests, tray_assignment), filters -> traversability, size_t -> CollisionEntityId_t,
  kBlockingTrayCost, GetChargePayload/GetCostModel removed, duplicate zero heuristics removed, LOG_ERROR.
- 25 formatters: std::formatter<Interval>, <Motion> (format() defined in the .cpp), SearchStats same style;
  to_string(Interval/Timepoint/Motion) removed; Timepoint can't take a std::formatter (std already formats sys time
  points) -> volley::ToClockString. Callers found by compiler: event_trajectory_planner, safe_interval_path_planning,
  continuous_state_tests, scheduler action_graph (12).
- FOUND: 104a1f87's regex rename node -> plan_state hit three strings ("same node as AGV" x2, "Proposed solution node
  contains collision"); restored in 25. No comments affected (rg).
- to_string review beyond motion_planner: common_ros/print_utils.hpp 24 overloads for interfaces messages (+4 in
  collision_geometry.hpp, 1 discrete_garage_state.hpp), planner_core 4 (ScheduleEvent, AgvMove, BayTransition, TrayMove);
  std::to_string call sites: central 303, common_ros 160, scheduler 55, planner_core 48, motion_planner 45, agvhito 29,
  bay 25, ... Precedent for std::formatter: bay/inbox.hpp, agvhito/topics/state.hpp, modbus. Recommend its own ticket.
- All: build scheduler_advanced_tests + agvhito_tools 0 warnings; motion_planner 101, scheduler 208, advanced 15 pass;
  recordings identical.
- Themes 23-25 committed on the user's word: 48664ebe, efe7f40e, 90463ffe. Tree clean. Tidy (base main) 0 findings. pr_description.md: 26 commits.

## Themes 26-31 (user review, 2026-11-12)
- Patches 9_operators .. 14_namespace; verified they rebuild the tree; unstaged.
- 26 operators: 3 alternative tokens (agv_hiding_search, bay_rebalancing, retrieve_job_tests); task_planner has 5 but is
  outside the branch.
- 27 bindings: only agv_hiding_search's loop; the scheduler's .first/.second loops iterate yaml-cpp nodes (no bindings).
- 28 switch: GetTrajectoryEntity (5 types) and InitializePlanning's moving-entity loop (4); two-way AGV/tray checks kept as
  if/else. Default return needs interfaces::msg::GarageEntityId() (explicit ctor; `{}` fails -Werror).
- 29: readability-convert-member-functions-to-static found nothing but formatter parse/format; the user's example was a
  virtual override -> SearchEnvironment::GetHeuristic defaults to Cost{}; zero overrides removed (AgvSearch,
  GarageGraph, BlockingTray). ComputeEdgeMarginalDurations, ConvertPosePathToTrajectory's audit + RunLabel removed
  (redesign doc 3.4). "Fun optimization" TODO removed (user asked; not needed). GetSortedDestinations -> GetDestinations.
- 30 rename: files, CMake targets, suite StaticFilteringTest -> TraversabilityMaskTest. A clang-format run on the
  changed-file list mangled CMakeLists.txt (restored from the index + sed rename). git mv staged the moves, so patch 13
  was rebuilt from tree snapshots.
- 31 namespace: motion_planner -> volley::motion_planner, tests -> volley::motion_planner::test (incl.
  test_motion_cost_params.hpp), std specialisations qualified; scheduler qualifies 122 uses (script outside strings
  and comments; counts matched the pre-scan). Shortening motion_planner::safe_interval_path_planning:: inside the
  namespace briefly broke the std::hash specialisation; fixed.
- Final: build scheduler_advanced_tests + agvhito_tools 0 warnings; cost_functions 30, motion_planner 112 (stale XML of
  renamed binaries), planner_core 24, scheduler 208, advanced 15 pass; recordings identical. Tidy pending.
- Themes 26-31 committed: 67d6ca87, 254b8616, 4b850529, acbc9d45, 22bb852a, bb9acbd7. Tidy (base main): 1 finding, bugprone-optional-value-conversion in FindPosePath (acbc9d45): pass target_vertex itself; fix unstaged, builds, tests pass; placement (fixup into acbc9d45 vs on top) asked.
- User chose amend into the tip: bb9acbd7 -> 2713eb6f (carries the FindPosePath optional fix). Tidy (base main) 0 findings. Tree clean.

## 2026-11-12: review round (refs, Goal, ContinuousState, OrderAndValidateEvents)
- Committed 29047228, 9bc2529f, 08110be7, cb6a735d (36 commits on main). Tidy 0 findings.
- Build 0 warnings; tests 30/112/24/208/15 pass; recordings identical.
- Goal stays a function: a formatter cannot reach the graph for the pose.
- Review scan (subagent) bugs, not fixed (behaviour changes, need Jon's call):
  1. Empty IntervalSet dereferenced in SafeIntervalTable (AddConstraint/FindSafeInterval/IsIntervalConstrained) once CarveInterval empties a key; plausibly reached by tray rest [min,start] then [start,max].
  2. GoalFromDiscreteChange passes nullopt target for an unknown pose -> goal any stay completes (confirmed in code).
  3. Bay door wait (event_trajectory_planner ~466-488) not re-checked after moving to next_safe.
  4. GetTrayOnNode(...).value() at ~273 makes the later null check dead.
  5. blocking_tray_search checks edge mask only, not target vertex.
  6. AddMotion false ignored in AppendToInitialState and ConvertPosePathToTrajectory.
- Also: dead code (GetInitialState, SearchSolution::GetSource, BlockMotionLocation, RemoveInInterval), abbreviations in event_planning/event_trajectory_planner/garage_graph_pathing/traversability_mask, safe_interval_table comments, enum if-chains, bare NOLINTs in tests.

## 2026-11-15: PR split proposal
- Branch at `c52422a83`, 78 commits on main `96e125cbe` (origin still `7450890ca`, no PR). Proposal in
  `pr_split_plan.md`: rebuild from the final tree rather than reorder (names churn across commits; git detects 2 of
  ~30 file renames). 18 candidate PRs: behaviour (3) → dead code → scripted renames/namespace → sweep → structure
  bottom-up. Recommended: two-commit "next PR + everything else" stack, carving lazily. Nothing rewritten yet;
  three open questions for Jon at the end of the plan.
- Revised the same day on Jon's word: treat the branch as one change (main → `c52422a83`), ignore the commits.
  `pr_split_plan.md` now has 11 PRs: dead code, `GarageGraph` ranges, clear waypoints, scripted file/type renames,
  namespace move, then in-place component rewrites bottom-up along the final include graph (intervals/search →
  Motion/Trajectory → masks → path searches → SIPP → timeline + event planner + failure reasons). Behaviour changes
  ride with their component. Each PR = final files checked out from `jmg/SW2-1171/final` plus minimal adapters.
- History rewrite plan (`history_rewrite_plan.md`): 11 commits on `96e125cbe`, built on `jmg/SW2-1171/split` from a
  frozen `jmg/SW2-1171/final` (+ tag, bundle). Commit 11 = `git restore --source=final :/`, so the tip equals the
  final tree by construction; check tree hash `77e2d2d8ac78ba6fb183291416ce998eda636e1e`. Not started; two decisions
  open (bundle location / push final; approval per commit or per series).
- Rewrite started 2026-11-15 (Jon: approval for the whole series). Phase 0 done: branch `jmg/SW2-1171/final` and tag
  `sw2-1171-final` at `c52422a83`, bundle `~/volley-backups/sw2-1171-final-c52422a8.bundle` (verified; not pushed),
  `original_commits.md`. Work branch `jmg/SW2-1171/split` from `96e125cbe`:
  1 `e9f833b96` dead code (CBS, CoalesceTrajectory, WheelTurnDuration, ComputeEdgeMarginalDurations; TimeAtDistance
    stays: ConvertPosePathToTrajectory still uses it on main's code); 2 `caf49ec8c` GarageGraph ranges;
  3 `110821746` clear waypoints (3-way applied from a2f108736, MoveAgvsUnderTrays with the old function name);
  4 `8999cf706` renames by `rename_files_and_types.sh` (26 renames detected, 81-100%), plus motion_planner/.clang-tidy
    and two test names (tidy flagged renamed lines). Each: build 0 warnings, tests green, recordings identical, tidy 0.
  Stale gtest XMLs of renamed binaries removed from build/motion_planner/test_results (they inflated the count).
- Rewrite done 2026-11-15: `jmg/SW2-1171/split` = 10 commits on `96e125cbe`, tree `77e2d2d8` == `c52422a83` (hash
  checked; `git diff final HEAD` empty). 5 `72d953a31` namespace + *Msg aliases (qualify script; NOLINT on a const
  member); 6 `894eecc6b` masks (final traversability_mask; IgnoredObstacles call rewrite; AGV-as-AGV behaviour);
  7 `bbae77cf2` AgvMove GetDiscreteChange -> GetStateChange (planner_core, split out because the final scheduler files
  use it); 8 `0d86234ef` search side (best_first_search, static_path_planning, tray_path_search, arrangement,
  planning_inputs, TimeAtDistance; final scheduler stage files except PlanMotions; adapter in old SIPP +91/-193);
  9 `c3fc9ffc3` cost_functions ContinuesRun/VelocityLimitsFor; 10 `6e533d432` core by `git restore --source=final :/`
  (interval, SIT, SIPP, Motion/Trajectory, timeline, event planner, failure reasons; +2579/-4761).
  Core could not be split without large throwaway rewrites of the old event planner (trials: final Interval+Trajectory
  alone = 851 errors; SIPP+Interval = 190, AGV planner needs final Motion). Tip: build 0 warnings; common_ros 233,
  cost_functions 27, motion_planner 75, planner_core 24, scheduler 221, advanced 15; recordings identical; tidy 0.
  Original branch untouched (still `c52422a83`); swap and force-push on Jon's word.
- 2026-11-15: on Jon's word, `jmg/SW2-1171/motion-failure-reasons` moved to `6e533d432` (the ten commits) and checked
  out. Origin still `7450890ca`; Jon force-pushes with lease. `final`, tag and bundle kept.
- 2026-11-16: Jon rebased the ten commits onto main `2eddd348e` and pushed: tip `29e7b1d64` (origin matches).
  Range-diff: all ten patches identical; `git diff <merge-base> HEAD` is byte-identical to `git diff 96e125cbe
  c52422a83`. From here review changes go straight into the ten commits; `final` is no longer the source of truth
  (different base). Proposed: delete `split` and `final`, keep tag `sw2-1171-final` and the bundle until merged.
- 2026-11-16: local `split` and `final` deleted on Jon's word; tag `sw2-1171-final` and the bundle kept until merge.
- 2026-11-16: reviewability pass on the ten commits. pr_description.md rewritten for them (reading guide per commit,
  behaviour changes, testing); review_prompt.md updated for Codex (ten commits, commit-structure goal). Suggested to
  Jon: split commit 6's AGV-as-AGV change into its own fix commit; fix commit 10's stale "ContinuousState is
  GarageTimeline" wording; per-commit build/test of 5-9 not recorded here (1-4 and tip were). Small cleanups found:
  optional `*`/`->` outside checks (traversability_mask.cpp 128/151/153/155, garage_timeline.cpp 36, sipp.cpp 93/97,
  event_trajectory_planner.cpp 727), AgvPoseChanged built in two sources, Trajectory::Append's double negative.
- 2026-11-16: step 1 of the review plan done on Jon's approval: two behaviour fixes split out, 12 commits on
  `2eddd348e`, tip `851e83f75`, tree byte-identical to `29e7b1d64` (tree hash compared; `git diff --stat` empty).
  New: 6' `9f29e9eba` masks without the AGV-as-AGV change; `e3e310308` fix: bare AGV against a parked AGV
  (BlockAgvs + AgvChecksParkedAgvAsAgv; tree = old 6); 7-9 `5d12cfe7c` `c001c4986` `3008f852c` (trees and messages
  identical to old); `2897b1e12` fix: GetEndState stable-sorts changes by end, AddMotion returns insert().second
  (port of fa0e98cac, 2 tests); 10' `851e83f75` reworded (GarageTimeline line, append-in-time-order bullet).
  Verified at 6', fix A, fix B, tip: build 0 warnings, all tests pass, recordings identical; tidy on tip 0.
  Tip counts: cost_functions 27, planner_core 24, motion_planner 75, scheduler 221, advanced 15, agvhito 15.
  Backup tag `sw2-1171-before-fixes` = `29e7b1d64`. Not pushed (local ahead 7 / behind 5 of origin).
  Mechanics: the wrapper refuses cherry-pick, so 7-9 were `git cherry-pick --no-commit` + `volley-in-container
  git commit -C`; message files must sit inside ~/volley for the container (used .git/, removed after).
- 2026-11-16: step 2 (unstaged, folds into the best-first search commit `c001c4986` in step 4): three tests in
  best_first_search_tests.cpp on a `WeightedGraph` environment (out-edge lists, goal, optional heuristic):
  LowersCostOfOpenVertex (4 vertices; path 0-1-2-3; discovered 4, expanded 3, lowered 1, open 1),
  ConsistentHeuristicExpandsFewerStates (5 vertices; path 0-1-4 both ways; expanded 4 without, 2 with; lowered 1),
  UnreachableGoal (3 vertices; no path; discovered 2, expanded 2, open 0). Costs chosen so no two open states tie
  on f (the heap order of ties is unspecified). Build 0 warnings; all six packages pass (motion_planner 78),
  recordings identical. Tidy only reads commits; a direct clang-tidy run fails on GCC-only flags in
  compile_commands, so tidy for this waits for step 4.
- 2026-11-16: step 3 (unstaged, folds into the last commit in step 4), motion_planner only, no behaviour change:
  interval.hpp doc (touching intervals do not overlap; SafeIntervalTable counts both ends as inside);
  Trajectory::Append one positive bool `is_starting_after_last` (IsBefore && last.begin < begin: equal to the old
  test because last.begin <= last.end <= begin) + header states the zero-duration case; kStepCost comment = path
  length penalty; State::IsStart -> IsZeroDurationWait; GetMotionsToAvoid -> BuildEventReservations (locals
  `reservations`), the rule stated once on Commit's declaration, the three "Appended, not committed" comments
  removed; throw docs fixed (doc, not code): tl::bad_expected_access when the initial timeline has no end state;
  optional access at the listed sites plus the two `*collision_id` in BuildEventReservations; AgvPoseChange
  inline in trajectory.hpp (the arrangement test target compiles sources directly and has no trajectory.cpp; an
  out-of-line definition failed to link). Build 0 warnings; six packages pass, recordings identical.
  Follow-up (not this PR): BuildEventReservations copies other AGVs' committed motions that Commit already
  reserved, so they are carved twice.
- 2026-11-16: step 4 done on Jon's approval. Review comment shortening first (interval.hpp class line, IsWithin
  line in safe_interval_table.hpp, Append one sentence, kStepCost one line). Fold: step 2 into the best-first
  search commit, step 3 into the last commit (cherry-pick --no-commit + container commit -C; the wrapper refuses
  rebase). Checks: new tip minus `851e83f75` == the saved working diff; 8', 9', fix B' differ from the old ones by
  best_first_search_tests.cpp only. Backup tag `sw2-1171-before-fold` = `851e83f75`; patches in the session
  scratchpad. New list: 409391bb2 e1e435333 55e901e2c a7ec30526 a7ccad5ba 9f29e9eba e3e310308 5d12cfe7c
  151f09f57 cefa12d7c 441d59392 d2f8f541f. Every commit: build 0 warnings, six packages pass, recordings
  identical (git status clean); tidy on tip 0. motion_planner counts in the per-commit run (127-131) are
  inflated by stale gtest XMLs of binaries from other commits; other packages exact. Not pushed (ahead 7 /
  behind 5 of origin).
- 2026-11-16: on Jon's word, backup tags `sw2-1171-before-fixes` (29e7b1d64) and `sw2-1171-before-fold`
  (851e83f75) deleted. Kept: tag `sw2-1171-final` and the bundle until merge. No temporary branches remain.
- 2026-11-16: Jon pushed the 12 commits (origin = d2f8f541f). On his word tag `sw2-1171-final` deleted; the original
  78-commit history (c52422a83) now lives only in `~/volley-backups/sw2-1171-final-c52422a8.bundle` (verified
  before deleting). To restore: `git fetch ~/volley-backups/sw2-1171-final-c52422a8.bundle
  jmg/SW2-1171/final:refs/tags/sw2-1171-final`.
- 2026-11-16: step 5 on Jon's word: pr_description.md edited in place for the twelve commits at d2f8f541f: commit
  table with hashes, reading order for the last commit (7 layers), behaviour change -> test table (serialise
  failure untested: only when ROS serialisation throws; the `Motion planning failed:` prefix itself not
  asserted), rename script rerun commands, "Not in this PR" extended with the six review items, Testing updated
  (motion_planner 78 at tip; per-commit run; tidy 0). common_ros 233 is still from 6e533d432.

- 2026-11-16: split the twelve commits into five stacked PRs (1-3, 4-5, 6-8, 9, 10-12). Local branches `jmg/SW2-1171/1-planner-cleanup`, `2-motion-planner-renames`, `3-traversability-mask-builder`, `4-best-first-search` created at `55e901e2c`, `a7ccad5ba`, `5d12cfe7c`, `151f09f57`; PR 5 uses `jmg/SW2-1171/motion-failure-reasons`. Per-PR texts in `pr_descriptions_stacked.md`. Tip `d2f8f541f` rebuilt and tested with the recordings check (pass). Branches 1-4 not pushed and no PR opened yet.
- 2026-11-16: five stacked PR drafts and Jira (relayed from Jon by the guide session). acli read-only: SW2-1171,
  SW2-482 children and an open-ticket text search; nothing adaptable for groups 1-4 (near: SW2-1248, 1209, 1207,
  397, 427 are bugs this stack does not fix). Recommended: keep SW2-1171 for the last PR (Summary -> "Report why
  motion planning failed", new description) and four new Tasks SW2-AAAA..DDDD under SW2-482, chained by Blocks,
  DDDD blocks SW2-1171, CCCC relates to SW2-1248. Drafts in jira_ticket_drafts.md (nothing created).
  pr_descriptions_stacked.md edited: no "n/5" numbering, each text stands alone with a "Based on ... merge after
  it" line, ticket placeholders in titles and Refs, table with local and proposed branch names. Claims checked
  against the commits; corrected: boost heap is NOT removed (fibonacci_heap still included before and after
  151f09f57), there was one search before (SingleSourceSearch), not two; one scenario description sentence
  changed, not two; rename-script check needs clang-format after the script, and commit 4 also has one
  hand-written NOLINTNEXTLINE (verified by rerunning the script on 55e901e2c, detached, then `git switch -f`
  back; a chained `git reset -q` ran by mistake during that check, index only, on the detached throwaway state).
  Local branches renamed without numbers: jmg/SW2-1171/{planner-cleanup, motion-planner-renames,
  traversability-mask-builder, best-first-search}. Proposed fifth name: jmg/SW2-1171/report-motion-planning-failures
  (not renamed: it is pushed and checked out). pr_description.md (single PR) still says "two search
  implementations" in Why: wrong, left for its owner.

- 2026-11-16: rebased the five local branches on main `7fb7b9a3c` with `git rebase --update-refs`; new tips: planner-cleanup `53bb93426`, motion-planner-renames `3ad22f198`, traversability-mask-builder `5b102052b`, best-first-search `e23211285`, motion-failure-reasons `37cfa8635` (build 0 warnings, tests and recordings pass at the tip; not pushed). The commit hashes in `pr_descriptions_stacked.md` and `jira_ticket_drafts.md` are the pre-rebase ones and need updating before the PRs open. Rewrote the four new ticket texts in plainer words for the whole team (format advice from the SW2-1215 session: bold section labels, ADF via its `md_to_adf.py`, preview before posting): `jira/SW2-AAAA.md` to `jira/SW2-DDDD.md`, ADF and `preview.html` in `jira/out/`. `jira_ticket_drafts.md` keeps the longer first drafts and the SW2-1171 rewrite. Nothing created in Jira yet.

- 2026-11-16: created SW2-1249 (planner cleanup), SW2-1250 (renames), SW2-1251 (mask builder), SW2-1252 (best-first search): Tasks under SW2-482, Medium, label Scheduler_and_Dispatcher. Links read back from both sides: 1249 blocks 1250 blocks 1251 blocks 1252 blocks 1171; 1251 relates to 1248. Local branches renamed to `jmg/SW2-1249/planner-cleanup`, `jmg/SW2-1250/motion-planner-renames`, `jmg/SW2-1251/traversability-mask-builder`, `jmg/SW2-1252/best-first-search`. Ids and rebased hashes filled into `pr_descriptions_stacked.md` and `jira_ticket_drafts.md`. SW2-1171 summary and description not edited yet. Nothing pushed, no PR opened.

- 2026-11-16: pushed `jmg/SW2-1249/planner-cleanup` and opened draft PR #1071 against main with the first text of `pr_descriptions_stacked.md`. Folder tidied: `README.md` added; the single-PR description and the two superseded plans moved to `archive/`; the throwaway `jira/out/` (ADF, create payloads, preview) removed.

- 2026-11-16: review of #1071 (Dan, Paula). Fix commit `a1da58083` on `jmg/SW2-1249/planner-cleanup` (after rebase): removes the duplicate Sipp meta data todo in chugg.hpp and the unused `site_config` test dependency of motion_planner. `rclcppx` stays: motion_planner uses its LOG macros from the best-first-search branch on. `WheelTurnDuration` deletion kept: it had no caller on main; wheel turns are applied in `AddTraversalNeighbors` (safe_interval_path_planning.cpp) from `agv.wheel_turn_time`, before and after the stack. Open question for the cost model: the deleted function treated STRAFE <-> ROTATION as free, the search charges it. Whole stack rebased on main `474e595b3` (13 commits; tips: 1249 `a1da58083`, 1250 `b86c149b1`, 1251 `589765e40`, 1252 `8d25d6ae5`, 1171 `515f5cc82`); build 0 warnings, tests and recordings pass at the tip. NOT pushed yet (force push was blocked; needs Jon). Hashes in `pr_descriptions_stacked.md` are now stale again.
- 2026-11-16: PR #1071 (SW2-1249): on Jon's word, rclcppx removed from motion_planner's package.xml (unused there)
  and folded into the chore commit: a1da58083 -> a7c4790e9, "remove a duplicate todo and unused dependencies";
  the message says rclcppx comes back with the change that uses its logging macros (the best-first-search PR
  must add it back). Build 0 warnings, six packages pass, recordings identical. Not pushed: needs
  `git push --force-with-lease`. Draft replies in pr1071_replies.md.
- 2026-11-16: on Jon's word, the stack rebased twice: first onto the folded chore commit a7c4790e9 (rclcppx back in
  the best-first-search commit, message says so), then all 13 commits onto main c34d2778b (#1063, central_api
  only; no planner change, so every commit's src/planner tree is unchanged). Tips: SW2-1249 f0021c833,
  SW2-1250 9e011f226, SW2-1251 0ea3152bd, SW2-1252 0736a0877, SW2-1171 a5734e13b. None pushed (1249 and 1171
  need --force-with-lease). CI on a1da58083 failed from a lost runner during common_ros's coverage upload
  (tests passed); coverage then failed its -2% diff rule without common_ros's data. Not a code fix: the push
  reruns CI.
- 2026-11-16: Jon pushed all five branches; local == origin for SW2-1249 f0021c833, SW2-1250 9e011f226, SW2-1251
  0ea3152bd, SW2-1252 0736a0877, SW2-1171 a5734e13b, main c34d2778b; each origin branch sits on the one before.
  Verified on the new base: f0021c833 and 0ea3152bd (0 warnings, six packages pass, recordings identical).
  pr1071_replies.md reply 1 names the search (safe interval path planning).
- 2026-11-16: 0736a0877 (SW2-1252, rclcppx back) verified on the new base too: 0 warnings, six packages pass,
  recordings identical. Checkout back on jmg/SW2-1249/planner-cleanup, clean.
- 2026-11-16: on Jon's word, posted the three #1071 replies (wheel-turn thread r4591641125, duplicate todo thread
  r4591641547, dependencies issuecomment-6929509390) and removed the CLEAN_GARAGE "Not in this PR" line from the
  PR body (and from pr_descriptions_stacked.md).

## 2026-11-16: WheelTurnDuration review thread (Justin, Paula)

- Paula asks to keep `WheelTurnDuration`; Justin notes `MotionCostModel` is used outside SIPP. Jon: restore it with a TODO for Paula.
- History: added in #650 (b7e081b1a) with SIPP's own flat charge, never called; 473ba1d82 (June, Paula) made strafe <-> rotate free in the function only, so it never reached plans.
- Justin is right: `Scheduler::ComputeTravelDuration` (agv_assignment.cpp; AGV assignment and charger trips) times routes via FindPosePath + ConvertPosePathToTrajectory with `MotionCostModel` and adds no wheel-turn time.
- Ticket draft jira_wheel_turn_ticket.md covers both callers; reply 4 drafted in pr1071_replies.md.
- Restore not applied: the checkout is on jmg/SW2-1172/scheduler-rclcppx for the sw2-1172-rclcppx session. Restore = put back the two hunks 13689fb14 removed (header + cpp, no tests existed), plus the TODO, folded into 13689fb14; then rebase the four stacked branches.
- Jon: Paula makes the ticket (jira_wheel_turn_ticket.md stays as reference only); reply 4 names no reviewer, TODO has no ticket key.
- MotionCostModel outside scheduler/motion_planner: none. Only those two packages depend on cost_functions; bay and vrc mention it in comments only.
- Restore applied (Jon approved): 13689fb14 rebuilt as 3f78b17b8 with WheelTurnDuration back plus `// TODO(paula): use this in the AGV path search and ComputeTravelDuration.`; message drops WheelTurnDuration. All later commits replayed; each differs from its original by exactly those 26 lines. New tips: 1249 255986856, 1250 dc1842856, 1251 bd3cc2c6c, 1252 d58b34f35, 1171 d36afa735 (old: f0021c833, 9e011f226, 0ea3152bd, 0736a0877, a5734e13b).
- Verified 1249 and 1171 tips: build 0 warnings, six packages pass with recordings checked, tidy 0. Not pushed (Jon force-pushes). Reply 4 not posted.
- Reply 4 posted: https://github.com/VolleyAutomation/volley/pull/1071#discussion_r4592921460
- 2026-11-16: #1071 body rewritten in plain style (as #1065/#1074); copy in pr1071_body.md. Greptile P2 on the TODO asks for a ticket key; Jon left the ticket to Paula, not answered.
- Greptile TODO reply posted: https://github.com/VolleyAutomation/volley/pull/1071#discussion_r4592980924 (ticket left to Paula; ask her for the key)

## 2026-11-17: #1071 merged (merge commit a6ee111d7); stack rebased
- 1250 d69ac82e8, 1251 a4ddd5f89, 1252 68598f23f, 1171 1bb378468: every replayed commit has the same tree as before, so no re-verification needed.
- SW2-1172 (#1074) rebased too: one conflict in scheduler_ros.cpp (clear_waypoints_cli_ rename meets node -> node_), now 2e81572f8. Verified build (scheduler, scheduler_advanced_tests, agvhito_tools, launcher), tests with recordings, tidy.
- Not pushed; Jon force-pushes.

## 2026-11-17: #1076 (SW2-1250) opened as a draft
- Head db5387976 on main a6f77631d (#1074): same patches as d69ac82e8; no Claude attribution. No reviewers or assignees requested.
- Body cut to the renames at Jon's request: no rename script or rerun steps (the script still reproduces commit 1 apart from .clang-tidy, one NOLINTNEXTLINE and two test names; checked in a container clone). Testing boxes left for after the build.
- Verified db5387976: build 0 warnings, six packages pass with SCHEDULER_CHECK_RECORDINGS=1 (cost_functions 30, planner_core 24, motion_planner 127, scheduler 226, scheduler_advanced_tests 15, agvhito_tools 15), tidy 0; boxes ticked in #1076. Checkout switched back to jmg/SW2-1121/order-tray-moves-by-occupancy.
- Main moved to 779912287 (#1070, agvhito/yasminx; no file overlap). Rebased at Jon's request: 1250 34e3166e1, 1251 fd0b0438a, 1252 cc8797135, 1171 9652036e2 (--update-refs), 1121 6a7071bc2; range-diff: every patch identical. 1171 and 1121 tips: build 0 warnings, six packages pass with recordings. Not pushed.
- Pushed all five rebased branches (force-with-lease, Jon approved).
- SW2-1190 (jmg/SW2-1190/evict-agvs-from-explicit-tray-destination, no PR) rebased de93b9563 -> 378d3f687, patch identical; build 0 warnings, six packages pass with recordings; pushed (Jon approved).
- Main moved to e6b4378ad (#1064, central_api; no overlap). Rebased again: 1250 92abf4ba4, 1251 0ebc1a5af, 1252 3d3cb713b, 1171 9fcf07387, 1190 c1538442e; patches identical. 1121 was already on e6b4378ad (7b482e417). Not pushed; Jon pushes.
- #1076 CI passed on 92abf4ba4 (41 pass, 2 skipped: publish-pages, matrix.description); CI box ticked.
- Main moved to d3a2d9714 (#1075 merged). Rebased: 1250 597f7d2b0, 1251 937d66d2a, 1252 ee2496d18, 1171 2c2c1ef1e, 1190 cbc652525. 1252 had a text conflict in AssignEmptyTrayToMove (kept FindNearestEmptyTray with #1075's trays_in_other_bays) and a semantic one: #1075's new path loop used it->first.vert; fixed to it->vertex, folded into the 1252 commit (Jon approved). All five tips build with 0 warnings and pass six packages with recordings. #1076 marked ready by Jon; reviewers volleyjabel, volleydambrosio. Not pushed; Jon pushes.
- Main moved to c034ab8cf (#1067, #1077). Rebased: 1250 b1cfa9568, 1251 d5769e1e6, 1252 771ffa4b3, 1171 f0367024d, 1190 8c5cd326c; patches identical; all five build with 0 warnings and pass six packages with recordings (fresh result dirs). 1121 and 1274 merged. Not pushed; Jon pushes.
- 2026-11-17: rebased SW2-1250/1251/1252/1171, SW2-1190 and SW2-1211 onto main 63a162f1b (#1078); resolved one include conflict (main dropped geometry_visualization.hpp); all six tips build with 0 warnings and pass tests; Jon given the force-push command.
- 2026-11-18: opened #1083 (SW2-1251) as a draft, no reviewers, on f4467a869 (main 38dfe352a). Testing boxes unticked: no build/test run on this tip yet. Overlaps: no text conflict with SW2-1284 (d18cf7cb7), SW2-1190 or #1080; SW2-1284 conflicts with 1252 (BuildImmobileTrayFilter -> BuildImmobileTrayMask rename). #1073 (SW2-1255) changes collision geometry: recheck the parked-AGV claim after either merges.
- 2026-11-18: reran on #1083 tip f4467a869: build 0 warnings; cost_functions 30, planner_core 24, motion_planner 77, scheduler 147, scheduler_advanced_tests 6, agvhito_tools 15 pass with SCHEDULER_CHECK_RECORDINGS=1; prek (origin/main..HEAD) and tidy (0 findings) pass. First two Testing boxes ticked. Checkout switched back to SW2-1284 (d18cf7cb7).
- 2026-11-18: #1083 CI passed on f4467a869 (run 44386973999). structures unit-tests first failed only at "Upload coverage data" (cancelled, runner lost; colcon test had passed); rerun passed. CI box ticked.
- 2026-11-18: Jon marked #1083 ready for review (no reviewers requested; CODEOWNERS added none); SW2-1251 moved to In Review.
- 2026-11-18: opened #1085 (SW2-1252) as a draft, no reviewers, on 6e2138616 (main 5511e291b). Body has "How to review" and "Pending rebases" (after SW2-1284/1287/1288 and #1080). Testing boxes unticked: build, six packages with SCHEDULER_CHECK_RECORDINGS=1, prek and tidy not yet run on this tip (parity was shown on an earlier base with the same patch). Conflicts: #1080 8 files/15 hunks (static_path_planning.cpp hard; #1080's tests call removed ConvertPosePathToTrajectory/ComputeAllPairsShortestPathCosts); SW2-1284 3, SW2-1288 3+2, SW2-1287 4 hunks in tray_assignment/agv_assignment. 1252 removes max_blocking_trays (and SearchTestFail), which SW2-1287 uses: add back to OpenSpaceOptions on rebase. Details: side-session notes SW2-1252_pr_prep.md.
- 2026-11-19: #1085 CI passed on 6e2138616 (run 44426493867: 40 pass, 3 skipped, including Triple pick); CI box ticked. Build/recordings/tidy boxes still open (not run locally on this tip).
- 2026-11-19: on 6e2138616 (checkout lent by the SW2-1284 session, returned on SW2-1290 e40e7afde): build 0 warnings; cost_functions 27, planner_core 24, motion_planner 77, scheduler 147, scheduler_advanced_tests 6, agvhito_tools 15 pass with SCHEDULER_CHECK_RECORDINGS=1; prek (origin/main..HEAD) and tidy (0 findings) pass. All three Testing boxes in #1085 ticked.
- 2026-11-19: #1085 rebased to f50eef4e1 on main 68e537071 (range-diff: patch identical), marked ready, reviewers volleyjabel, volleypvancamp. CI prek job FAILURE with all steps passing except Post Checkout cancelled (runner flake). volleyjlessner: thread on Inputs::traversability_mask null vs FindPosePath's null=no mask (tidy forbids reference members, so null=no mask is the fix); comment asking for tickets for the three follow-ups (kMaxExpansions looks like unreachable). No replies posted.
- 2026-11-19: created SW2-1322 (tray route search keeps one route per position) and SW2-1323 (cheaper route keeps the first stored state) from jira_followups_1085.md; both Relates SW2-1252 and each other. SW2-1317 already covered the stop reason. #1085 body's "Not in this PR" now links all three. No reply posted to volleyjlessner.
- 2026-11-19: Jon chose reference members + deleted copy/move assignment for tray_path_search::Inputs (answers volleyjlessner's null-mask thread; avoid-const-or-ref-data-members does not fire when assignment is deleted). Amended 1252 f50eef4e1 -> 6211037b0 (4 files +44/-42 vs f50eef4e1): build 0 warnings, six packages pass with recordings (27/24/77/147/6/15), prek and tidy 0. NOT pushed; 1171 not rebased yet. Checkout returned on test/arkona-fixes c9b7d95d0.
- 2026-11-19: Jon force-pushed 1252 as 9cf9c4515 (6211037b0 rebased on main 482e0a947, patch identical). At Jon's request, posted both replies to volleyjlessner on #1085 (thread r4635937236 on Inputs references; issue comment 7023939012 listing SW2-1317/1322/1323). Thread left unresolved.
- 2026-11-19: comment sweep on 1252 at Jon's request: amended 9cf9c4515 -> 797a2618f (local, not pushed), comments only (9 files, +4/-30). Build 0 warnings and six packages with recordings passed on the first cut (before Jon's final 6 removals/rewrite); the final amend was not rebuilt (Jon: low risk). Checkout returned on test/arkona-fixes 56231f0dc.
- 2026-11-19: force-pushed 1252 9cf9c4515 -> 797a2618f (Jon approved; --force-with-lease). 1171 not rebased.
- 2026-11-19: rebased 1171 onto 797a2618f in a scratch worktree (shared checkout untouched): 5ece5bdc0 -> 08bff1480 (c346d0a52, c3fb165d8, 08bff1480); range-diff all '='; tip diff vs 5ece5bdc0 is the comment sweep only. Not built, not pushed.
- 2026-11-19: force-pushed 1171 5ece5bdc0 -> 08bff1480 (Jon approved; --force-with-lease).
- 2026-11-19: volleyjabel review on #1085 (5 threads). Created SW2-1332 (static route search: precomputed durations + heuristic), SW2-1333 (tray search: collision ids once), SW2-1334 (move path sets instead of copy); all Relates SW2-1252. Replies drafted, not posted.
- 2026-11-19: at Jon's request posted 5 replies to volleyjabel on #1085 (r4637040827..r4637041677). Updated SW2-1334 (both options: equality type in BestFirstSearch, or move) and SW2-1323 (volleyjabel's rebuild-blockers-from-edges alternative). Threads left unresolved.
- 2026-11-20: #1080 merged (main b2c77c45d, re-recorded scenarios). Rebased 1252 onto it in a scratch worktree: 8 conflicted files resolved (TimeAtDistance still removed; #1080's IsRestrictedVertex/Edge + MakeRunEdge kept in static_path_planning; restricted flag in ComputeEdgeDurations, static search and tray search; ComputePathDuration reproduces ConvertPosePathToTrajectory timing incl. wheel turns from initial_wheel_mode (default LOCOMOTE), VRC gates, same rounding; #1080 static + 3 SIPP tests ported to ComputePathDuration/BestFirstSearch). Local tip e51b7af1a (not pushed). Build 0 warnings; six packages with SCHEDULER_CHECK_RECORDINGS=1 pass (cost_functions 32, planner_core 24, motion_planner 82, scheduler 147, sat 6, agvhito_tools 15) after setting wheel turn 0 in PathDurationIsNoLongerThanStoppingAtEachEdge; prek and tidy pass. 1171 NOT rebased (needs #1080 SIPP/event-planner port). Checkout returned on test/arkona-lift-chain 4ab565b98.
- 2026-11-20: force-pushed 1252 797a2618f -> e51b7af1a (Jon approved; --force-with-lease).
- 2026-11-20: #1085 body updated for the #1080 rebase (ComputePathDuration carries #1080 timing; 35 files +1235/-2106; ported tests named; 'Pending rebases' -> 'Open work in the same files' with only the scheduler fixes; CI box unticked until CI passes on e51b7af1a).
- 2026-11-20: rebased 1171 onto 1252 e51b7af1a (post-#1080) and ported #1080 into the rebuilt SIPP/event planner: State gains entry speed (not in ==/hash) and wheel mode (in ==/hash); wheel turn via IsWheelTurnRequired with mode carried through waits/VRC; run extension cost = RunEdgeEndTimes delta (replaces CruiseDuration), entry speed as #1080; VRC gate time in FindEarliestTraversal; start wheel mode via GetWheelMode(planned else initial trajectory) -> AgvPlanner::PlanTrajectory -> FindSafeIntervalPath; free VelocityLimitsFor carries #1080's restricted logic; #1080 SIPP tests ported. Local tip b6cd1845d, 7fa458dba, 93ab40150 (not pushed). Build 0 warnings; six packages with recordings pass (32/24/83/149/6/15); prek and tidy 0. Checkout returned on test/arkona-lift-chain 4ab565b98.
- 2026-11-20: force-pushed 1171 08bff1480 -> 93ab40150 (Jon approved; --force-with-lease).
- 2026-11-20: #1085 CI (62d225481, Jon's rebase on main 932080264, patch = e51b7af1a) fails only system-tests 'Triple pick retrieve': VRC 7th goal to floor 1 twice ('Already at floor 1'), the action_graph InsertVrcActionsIntoDag ordering bug from the #1080 review. Not 1252's code: lm/SW2-1283 (1005caeda, central_api only, has #1080) fails identically; main and SW2-1211/1284 heads pass; plans vary run to run. Reran failed jobs of run 44786137810. Proposed a separate session to ticket and fix the root cause.
- 2026-11-20: Jon chose to fix the VRC stall inside #1085 (no reruns as a fix). Findings so far: completion fix site = ExecutionState::SendReadyVrcCommand (both execution paths); ordering = InsertVrcActionsIntoDag processes AGV commands in boost topological order and skips cycle edges; action nodes are inserted in planned-start order. The first plan request differs run to run on the same code (31 events in failing e51/1283 runs vs 14 in passing fd0996f25), so a deterministic repro needs the actual failing planning request; the motion planner does not model the VRC carriage, so a timed plan may itself require an impossible VRC order (then ordering can only fail the plan). Card task_03832e1a dismissed.
- 2026-11-20: refreshed the SW2-1171 PR body as pr_body_sw2_1171.md (old pr_descriptions_stacked.md untouched). Branch 0b38f4f25 = 3 commits on 62d225481, range-diff all '=' vs 93ab40150; 41 files +2746/-4923 over 1252. No CI runs and no PR for the branch; nothing built or tested on 0b38f4f25 (all Testing boxes unticked). Not in this PR cites SW2-1317, SW2-1318, SW2-1338; the other six items have no ticket (none found by JQL). Conflicts with #1095 (action_graph.cpp, 2 hunks); #1081 merges clean; #1084's conflict is 1252's tray_assignment.cpp.
- 2026-11-20: at Jon's request built and tested 1171 in a detached worktree in container /tmp (shared checkout untouched; worktree removed after): tip 0b38f4f25 build 0 warnings; six packages with SCHEDULER_CHECK_RECORDINGS=1 pass (32/24/83/149/6/15); prek (62d225481..HEAD) and tidy vs jmg/SW2-1252/best-first-search 0 findings. a4cc9d22c (32/24/82/148/6/15) and c5607402f (32/24/84/148/6/15) each build with 0 warnings and pass. Opened draft #1097 on base jmg/SW2-1252/best-first-search (3 commits, 41 files +2746/-4923); first three Testing boxes ticked, CI box open. delete_branch_on_merge is on, so GitHub retargets #1097 to main when #1085 merges.
- 2026-11-20: #1097 CI passed on 0b38f4f25 (40 pass, 2 skipped). At Jon's request rewrote the #1097 body shorter and for readers new to the planner (example failure message, plain-language reading order); "Not in this PR" keeps only ticketed items (SW2-1317, SW2-1318, SW2-1338) because Greptile flags untracked ones. Dropped untracked items, still without tickets: RestAnywhere for a destination outside the graph; traversal not rechecked after wheel turn/run cost; SIPP times runs unloaded; closed safe intervals; PlanningInputs null pointers; BuildEventReservations repeats committed motions. Body updated on GitHub.
- 2026-11-20: drafted tickets for the six follow-ups dropped from #1097 in jira_followups_1097.md (Drafts F-K, not created). K (closed safe intervals) not recommended: no failure found; H/F/G are the same on main.
- 2026-11-20: revised jira_followups_1097.md after the Codex review: file F (wheel turn, Relates SW2-1209 as possible cause), G (loaded speeds, Relates SW2-1219/1332), H, I (low), K (rewritten: exact-fit wait window + VRC gate time in wait step); hold J (tray-rest commit broke TwoAgvsThreeTrayMoves; decide with SW2-1340). Overlap: local branch jmg/SW2-1309/sipp-flat-step-cost (not pushed) edits the same SIPP functions as F/K and must be ported onto #1097. Codex repros are scratch tests, not in the repo. Nothing created in Jira.
- 2026-11-20: 1171 restacked by the parent session onto approved 1252 a1547e14b (main f3a9e723c, #1095 merged): 9cd0fbd11, 8dd02722d, d4de6ebbb; range-diff '=' '=' and '!' (action_graph.cpp includes only); same sizes. Not built or tested on d4de6ebbb; CI started. pr_body_sw2_1171.md updated locally (hashes, #1095 scope line, Testing boxes unticked); PR #1097 body on GitHub NOT updated yet (still shows 0b38f4f25 hashes and ticked boxes).
- 2026-11-20 evening: #1085 merged (main 42582db9d); #1097 retargeted to main, head 39b46d024 (patches = d4de6ebbb). CI build fails: #1095's new vrc_insertion_cycle_tests.cpp (scheduler_advanced_tests) uses the old timeline API (GarageTimeline ctor with collision table, Trajectory::AddMotion, old Motion ctor, SetTrajectory). Port prepared (diff in session scratchpad, worktree /tmp/sw2-1171-wt in container at 39b46d024 with the edit applied, formatted); waiting for Jon's review before building; plan to fold into commit 3 and force-push after approval. Shared checkout is on test/arkona-lift-chain (untouched).
- 2026-11-20: Jon approved fix + amend: ported VrcInsertionCycle.ParallelRoutesUseCarriageInMotionOrder (#1095) to the new timeline API, amended into commit 3 in container worktree /tmp/sw2-1171-wt: b2803ee92, b3a04fa2e, 824ec5608 (42 files +2752/-4929 over main 42582db9d). All three build 0 warnings and pass six packages with recordings (tip 32/24/83/149/7/15; VrcInsertionCycle both OK); prek and tidy 0. NOT pushed; local and origin branch still 39b46d024. pr_body_sw2_1171.md updated (hashes, #1095 line, boxes); #1097 body on GitHub not updated.
- 2026-11-20: force-pushed 1171 39b46d024 -> 824ec5608 (Jon approved; --force-with-lease from host), local branch ref moved to 824ec5608, #1097 body updated (new hashes, #1095 test line, three boxes ticked; CI box open). Container worktree removed. CI running on 824ec5608.
- 2026-11-20: assessed Codex review of #1097 @824ec5608. None of the correctness findings is a regression: P1 wheel turn (=F), waits only at edge windows when arrival is blocked (new; same function as K), RestAnywhere (=H), zero-duration lift (MotionCostParams defaults lift times to 0; scheduler sets them), Timepoint::min/max duration overflow (P3, UBSan) and setup throws (GetLiftedTray etc.; main threw the same 11) all exist on main. Initial-timeline reservations: removed in e80f5be8d because on the old code they ran before goals were registered and carved nothing; seeding after AddEventGoals is the real fix (new ticket). Design: OperateBay/OperateEvCharger take the change's id separately from tags (new factories; cheap check possible in PR); kNoEventId=999999 replaces main's 99999 literals; PlanningInputs = I; Plan-level message test hard to reach (pre-motion validation rejects first). Codex repros not rerun.
- 2026-11-20: Jon asked to include small fixes from the Codex review in #1097. Prepared (not built, not committed) in container worktree /tmp/sw2-1171-wt at 824ec5608: OperateBay/OperateEvCharger id check, Interval::GetDuration saturates for unbounded intervals, AddEventGoal returns errors (destination outside graph replaces RestAnywhere; lift duration must be positive), initial motions ending after planning start reserved for other AGVs; 5 new tests; diff in session scratchpad fix.diff. Waiting for Jon's review. Drafts: H fixed, K extended (arrival-blocked waits), new L (setup throws) and M (final check vs initial motions).
- 2026-11-20 (after host restart; container worktree survived): built and tested the review fixes on 824ec5608: 0 warnings, six packages with recordings pass (32/24/88/149/7/15). AvoidsInitialMotionsOfOtherAgvs rewritten (a1 6@0->13@0 crosses node 10 while a2 waits there 0-60 s); verified it FAILS with ReserveInitialMotions disabled and passes with it. Committed as 72f689f6c (fix(motion_planner): fail on unknown destinations and avoid other agvs' initial motions; hooks pass, no tool names, no trailer), tidy vs main 0. Branch now b2803ee92, b3a04fa2e, 824ec5608, 72f689f6c (42 files +2897/-4925 over main). NOT pushed; local and origin branch still 824ec5608. pr_body_sw2_1171.md updated (4th commit, two behaviour rows, net 2028 lines fewer); GitHub body not updated.
- 2026-11-20: pushed 72f689f6c (fast-forward from 824ec5608, Jon approved), local branch synced, #1097 body updated (4th commit, behaviour rows; CI box open), container worktree removed. CI running.
- 2026-11-20: Jira searched (no existing ticket for F/G/I/K/L/M); created SW2-1343 (F), 1344 (G), 1345 (I), 1346 (K, summary widened), 1347 (L), 1348 (M) with Relates links (read back on SW2-1171). No existing issue is fixed outright by #1097: SW2-1209 (already Relates) gets only its message fixed; SW2-1207/1248/1290 fail in the scheduler's pre-motion check. pr_body_sw2_1171.md 'Not in this PR' lists the new tickets; GitHub body NOT updated yet.
- 2026-11-20: #1097 body on GitHub updated with SW2-1343..1348 under 'Not in this PR' (kept the Jira-appended SW2-1317 reference).
- 2026-11-23: comment/rule sweep of #1097 against review_rules.md (no Greptile review or teammate threads on #1097 yet; only the coverage bot: 74.0%, patch 94.5%). Prepared in container worktree /tmp/sw2-1171-wt at 72f689f6c (not built, not committed): 13 restating/stale comments cut or fixed; optional *x/->x replaced with .value()/bound names (event_order, segment_opt, lifted_tray_opt, interval, wait_duration, destination_opt, tray_opt, event); bools renamed is_*; 'Motion planning failed' built with std::format; tests renamed AvoidsOtherAgvsInitialMotions, IsIdleWhenStateKept. Diff: session scratchpad sweep/sweep.diff. Plan: fixups into commits 3 and 4, after Jon's review.
- 2026-11-23: Jon approved build and fold. Sweep built (0 warnings) and tested (32/24/88/149/7/15 with recordings) on the tip; split into fixups (commit 4: interval.hpp, destination_opt in safe_interval_agv_planner.cpp, test rename, ReserveInitialMotions comment; commit 3: the rest) and autosquashed: b2803ee92, b3a04fa2e, b89212992, c95d342f3; tip tree identical to the tested one; messages unchanged. b89212992 alone: 0 warnings, 32/24/83/149/7/15 pass. prek (42582db9d..HEAD) exit 0, tidy vs main 0. NOT pushed (origin still 72f689f6c). pr_body_sw2_1171.md hashes updated.
- 2026-11-23: force-pushed 72f689f6c -> c95d342f3 (Jon approved; --force-with-lease from host), local branch synced, #1097 body updated (new hashes, sizes, renamed test), worktree removed.
- 2026-11-23: #1097 body replaced with Jon's approved rewrite (full sentences, top-down How to review, ~800 words); CI box still open (coverage/report pending; 38 pass). pr_body_sw2_1171.md now holds this version. Not marked ready yet.
- 2026-11-23: CI passed on c95d342f3 (40 pass, 2 skipped); CI box ticked; #1097 marked ready for review (no reviewers requested, at Jon's request). Interface-changes table drafted in pr_body_sw2_1171_draft.md, not pushed.
- 2026-11-23: Jon approved six renames (CarveInterval->SubtractInterval(removed), AddConstraint->BlockInterval(blocked), private FindSafeIntervals->LookUpSafeIntervals, GetAllSafeIntervals->GetSafeIntervals, private AvoidMotion overload->AvoidMotionIn, ArriveGoal->MakeArriveGoal; incl. test names). Applied by script to commit 3 (amend -> 390439f77) and to commit 4 (rebuilt on top with -C c95d342f3 -> 22b0f0b9c); messages unchanged; tip diff vs c95d342f3 is renames plus two comment rewordings. Both commits: 0 warnings, six packages with recordings pass; prek 0, tidy 0. NOT pushed (origin c95d342f3). PR body texts updated locally (hashes, SubtractInterval).
- 2026-11-23: force-pushed c95d342f3 -> 22b0f0b9c (Jon approved), #1097 body updated with the interface-changes table and new hashes (CI box unticked for the new run). Shared checkout's local branch still at c95d342f3 (checked out there; not moved). Greptile reviewed c95d342f3 at 16:47Z: one P1 on EndTrayRest (tray rest starts at planning_start_ even when the tray's initial trajectory ends later -> Append throws in ExtendTimeline). Being assessed; no reply posted.
- 2026-11-23: Greptile P1 assessed as correct (API-only, not reachable from scheduler). Fix prepared in container worktree on 22b0f0b9c (not built): EndTrayRest rest begins at max(planning_start_, tray's initial end), omitted if not before lift_start; test LiftsTrayRestingPastStart. Diff in scratchpad greptile/greptile_fix.diff; reply draft in pr1097_greptile_replies.md. Waiting for Jon's review.
- 2026-11-23: parent session rebased 1171 onto main 791a99dad (#1092, CI workflow only) and force-pushed: 0b78a774f, e61868fe7, 7af6fe588, 108482bc0 (range-diff all '=' vs b2803ee92..22b0f0b9c). pr_body_sw2_1171.md hashes updated locally (GitHub body still shows old hashes). Container worktree moved to 108482bc0 carrying the uncommitted EndTrayRest fix.
- 2026-11-23: EndTrayRest fix (rest begins at the tray's initial end; skipped if not before the lift) + test LiftsTrayRestingPastStart (AGV 1 busy until 12 s, tray rests until 10 s, AGV 2 free at 0 s); test throws 'does not start after the end of its trajectory' without the fix, passes with it. Found while testing: a lift due before its tray's initial rest ends fails cleanly ('No collision-free trajectory found') because a wait goal cannot wait for its pose; same family as SW2-1346 (not changed). Amended into commit 4 with one added sentence in its message: e84090cf9 (on 7af6fe588). Six packages pass with recordings (motion_planner 89); prek 0, tidy 0. NOT pushed (origin 108482bc0). PR text and Greptile reply draft updated.
- 2026-11-23: force-pushed 108482bc0 -> e84090cf9 (Jon approved; --force-with-lease), #1097 body updated (hashes, tray-rest sentence, LiftsTrayRestingPastStart; CI box unticked for the new run). Worktree removed. Greptile reply draft ready in pr1097_greptile_replies.md for Jon to post.
- 2026-11-23: Jon approved references in EventTrajectoryPlanner (event_dag_, initial_timeline_) and SafeIntervalEnvironment (motion_graph_, edge_durations_, goal_, safe_interval_table_, traversability_masks_), with copy/move construction and assignment deleted; applied by script to commit 3 (776a4a0e0) and commit 4 rebuilt (45650ccb9), messages unchanged. Both: 0 warnings, six packages with recordings pass (tip 32/24/89/149/7/15); prek 0; tidy 0 (reference members accepted). Force-pushed e84090cf9 -> 45650ccb9 (Jon approved), body hashes updated, CI box unticked. Worktree removed.
- 2026-11-23: #1097 body: net line count corrected to 2003 (PR is +2930/-4933 after the fixes and references). Everything else verified current against 45650ccb9.
- 2026-11-23: CI passed on 45650ccb9 (40 pass, 2 skipped); CI box ticked in #1097.
