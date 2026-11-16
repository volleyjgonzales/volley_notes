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
