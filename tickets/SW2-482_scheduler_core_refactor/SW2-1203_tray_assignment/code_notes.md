# SW2-1203 code notes: tray assignment on main `e63b9195b` (survey, 2026-11-23)

What the code looks like today, so the plan's names and line numbers can be checked. The phase C1
text in `PROMPT.md` (section 5, 6.1-6.3) predates SW2-1135's split, SW2-905's eviction and the
namespace move; where it disagrees with this file, this file wins.

## Where things are

- `src/tray_assignment.cpp` (972 lines), all `Scheduler` members unless noted:
  - file-local: `TrayAssignmentState` (working state, last event by tray, `occupancy_history`
    `GarageOccupancyChecker<ScheduleEventSPtr>`, pending AGV move counts), `TrayPlacement` /
    `GetTrayArrangement`, `ChainTrayEvent`, `CollectLastTrayEvents`, `CollectAgvsWithPendingMoves`,
    `ApplyToWorkingState`, `CollectIllegalPosesOfParkedAgvs`, `IsWaypoint`.
  - `AssignTrays` 125-435: the loop over the topological order. AGV moves apply and count down;
    bay/VECS transitions go through `RecordTransitionOccupancy` then apply; a tray move with no tray
    goes through `AssignEmptyTrayToMove`; with no destination through
    `AssignDestinationAndUnblockingMoves` (then `continue`); otherwise the main loop body:
    `ResolveDestinationHeading`, `tray_path_search::FindPath`, first blocker list (first-discovery
    order, vector plus set), the blocker loop with the advance fallback, emission copy 1, the
    re-scan of blockers by footprint, then the root move's tail (order after destination and source
    occupants, register source with `TRAY`, register remaining path with the root footprint, apply,
    chain). Ends with the `GetTopologicalOrdering` check.
  - `RecordTransitionOccupancy` 437, `AssignEmptyTrayToMove` 454, `AssignDestinationAndUnblockingMoves`
    501 (resolve, waypoint stash → try `ResolveByEvictingAgvs`, veto by `WouldCreateCycle`, AGV
    moves added, parking heading fix, emission copy 2, root apply and chain),
    `BuildImmobileTrayMask` 611, `ResolveDestinationHeading` 628, `ResolveBlockingTrays` 650,
    `ResolveByEvictingAgvs` 723, `PlanAgvEvictionsToChargers` 763, `AreTrayMovesReachable` 810,
    `IsTrayDestinationReachable` 826, `ComputeTrayCollisionId` 846, `OrderAfterPriorOccupants` 851,
    `FindPreferredTrayHeadingForRetrieval` 869, `FindDestinationForRootTray` 881,
    `FindBlockingTrayResolution` 916.
- `include/scheduler/scheduler.hpp`: public `PlannedTrayMove` (holds `shared_ptr<TrayMove>`,
  `occupied_poses`, `source_pose_if_applied`), `TrayDestinationPlan`, `AgvEvictionPlan` (holds
  `shared_ptr<AgvMove>`), `ResolveRequest` (tray, immobile trays, illegal poses, unevictable AGVs,
  `is_retrieval_heading_enforced`, `is_waypoint_stash_allowed`, `is_parked_agv_overlap_allowed`);
  `ResolveBlockingTrays` is public (job expansion's validation helper calls it through a
  `const Scheduler&`); `AssignTrays` is public (four direct tests).
- Callers outside `tray_assignment.cpp`:
  - `job_expansion.cpp`: `ResolveCarriedTrayDestination` (retrieval heading),
    `CheckRetrievedTraysCanLeaveBays...` (`scheduler.ResolveBlockingTrays`), `ExpandReparkTrayJob`
    (retrieval heading, `IsParkingWithoutBayOrCharger`, `KeepTrayHeadingIfEquivalent`: the same
    parking heading fix as `AssignDestinationAndUnblockingMoves`, gated on
    `is_reciprocal_heading_allowed`), `ExpandChargePayloadJob` (`ResolveBlockingTrays` for a VECS),
    `AssignTraysToBayFillMoves` (`AssignEmptyTrayToMove`, logs and defers on failure),
    `FindUnoccupiedChargersByTravelTime` (eviction's charger list; needs `ctx.FindKeepOutMask` and
    `ComputeTravelDuration`, an AGV-assignment cost member).
  - `scheduler.cpp`: `IsParkingWithoutBayOrCharger`, `MakeBayInboundPose`.
  - `utils.hpp`: `IsSameOrOppositeHeading`, `KeepTrayHeadingIfEquivalent` (free already).
  - `move_events.hpp`: `MakeTrayMove`, `MakeAgvPoseMove` (free already).
  - Tests: `test/src/stages/tray_assignment_tests.cpp` (six `TrayAssignment` tests; two call
    `ResolveBlockingTrays` directly: `KeepsDestinationsOffParkedAgvs`,
    `ResolvesBlockerChainRecursively`). The CMake target name `tray_assignment_tests` is taken by it.
  - `tools/plan_viewer/reader.py` names `AssignTrays` in a string: keep the member's name.
- Namespace is `volley::scheduler` since SW2-1135 commit 7. There is an unrelated package
  `src/planner/task_planner` (`task_planner/assignment.hpp`): do not reuse "task_planning" as a folder
  or namespace in the scheduler, it reads like that package.
- `test/src/initial_states.cpp` includes only `common_ros` and yaml-cpp: it can be its own static
  library, so a module test can load recorded states without linking the scheduler.

## Differences between the two emission copies (main loop vs `AssignDestinationAndUnblockingMoves`)

| | main loop (blocker round) | `AssignDestinationAndUnblockingMoves` |
|---|---|---|
| apply | skipped when `source_pose_if_applied` (the advance move) | always |
| source pose registered with | generic `TRAY` id | the tray's footprint (`collision_id`) |
| ordered after destination's occupants | yes (`OrderAfterPriorOccupants(dest)`) | no |
| AGV eviction moves | none | each AGV move → each tray move |
| root move tail | orders after dest and source occupants, registers source (`TRAY`) and the rest of the root path (root footprint), applies, chains | applies, AGV moves → root, last move → root, chains; registers nothing |
| `last move → root` edge | `new_move → event` per blocker round, before the re-scan | after the root's apply |
| occupied poses of the blocker's own move | root path poses from `root_path_illegal_poses` (an `unordered_map`: iteration order is the map's) | `occupied_poses` from the search |

## Known quirks seen in the survey (kept; listed in the PR; SW2-484 or later)

1. A tray move without a destination never registers its source or destination as occupied
   (SW2-484 fix 2).
2. `GarageOccupancyChecker<ScheduleEventSPtr>` returns blockers in pointer-hash order, so edge order
   can depend on addresses (SW2-484 fix 1). **Risk for this ticket:** moving event creation changes
   allocation patterns; if a recording changes for this reason alone, stop and decide (plan, Q8).
3. The blocker's own move claims the root path in `unordered_map` order.
4. Main-loop fallback checks only trays on the next pose, not AGVs.
5. The `TODO(any)`s in the fallback and in `ResolveBlockingTrays` (retrieval heading for blocker
   destinations).
6. Ticket scope names an "EV charging" heading helper: it no longer exists (the `576_eccles` rule was
   removed in SW2-1135, commit 13 of that stage).

## Unmerged branches that touch the code to move (all rebased on `e63b9195b`)

| Branch | State | Touches |
|---|---|---|
| `jmg/SW2-1284/blift-idle-agv-deadlock` | PR #1084 open | file-local helpers, `AssignTrays` (mask with trays held in bays), `AssignEmptyTrayToMove`, `AssignDestinationAndUnblockingMoves`, `ResolveBlockingTrays` |
| `jmg/SW2-1288/agv-assignment-parked-agvs` | local, on 1284 | 1284 + `agv_assignment.cpp` |
| `jmg/SW2-1290/order-after-open-space-departure` | local, on 1284 | 1284 + more of `AssignDestinationAndUnblockingMoves` |
| `jmg/SW2-1310/open-space-destination-fallback` | local | `ResolveBlockingTrays` (search budget, excluded destinations), `FindDestinationForRootTray`, `FindBlockingTrayResolution`, header |
| `jmg/SW2-1190/evict-agvs-from-explicit-tray-destination` | local, pushed, no PR; Jira In Progress | `AssignTrays` (eviction for move tray jobs after the root path), `ResolveByEvictingAgvs` / `PlanAgvEvictionsToChargers` (fixed destination), header |
| SW2-1192 | Jira To Do, no branch | will change `ExpandChargePayloadJob` and reuse the eviction search |
| 1311, 1312, 1313 | local | `agv_assignment.cpp` only: no conflict with this ticket (they meet SW2-1205) |

## Implementation log

### Commit 1: `3c89b4d04` (committed 2026-11-23 on Jon's word)

`refactor(scheduler): add garage services and a tray_assignment library for the heading helpers`
on branch `jmg/SW2-1203/tray-assignment-module` (from `e63b9195b`, upstream unset).

- `include/scheduler/garage_services.hpp` (`volley::scheduler`), `Scheduler::services_` declared after
  `cost_model_`, built in the constructor (option (a) of Q3, as the parent advised); `Scheduler`'s copy and move
  constructors and assignments are `= delete`. Jon chose const **references** with the copy and move
  assignments deleted (the struct stays an aggregate, like `tray_path_search::Inputs`).
- `task_planning/tray_assignment/headings.{hpp,cpp}`: `PreferredRetrievalHeading` (was
  `FindPreferredTrayHeadingForRetrieval`), `IsParkingWithoutBayOrCharger`, `WithParkingHeading` (the
  plan called it `ParkingHeading`; it returns a pose, like `WithOppositeHeading`). `WithParkingHeading`
  replaces the duplicated block in `ExpandReparkTrayJob` (gated on `is_reciprocal_heading_allowed` by
  the caller) and in `AssignDestinationAndUnblockingMoves`. The comment "Tray orientation doesn't
  matter if there is no payload" is dropped.
- `masks.{hpp,cpp}`: `BuildImmobileTrayMask`, `TrayCollisionId` (was `ComputeTrayCollisionId`).
- **Deviation from the plan:** `src/utils.cpp` moved into a static `scheduler_utils` library linked by
  both `scheduler` and `scheduler_tray_assignment` (the module needs `ReverseHeading` and
  `KeepTrayHeadingIfEquivalent` and must not link `scheduler`). `move_events.cpp` will follow in
  commit 3.
- Tests: `scheduler_initial_states` static library (`initial_states.cpp` out of the test support,
  which now links it); `test/include/scheduler/test/task_planning/garage.hpp` (`Garage`: layout,
  graph, collision table, cost model, no retrieval headings stored); binaries `tray_headings_tests`
  (7 tests) and `tray_masks_tests` (2 tests) on `275_sunrise_b`.
- Checks: build 0 warnings; scheduler 160 tests plain and with `SCHEDULER_CHECK_RECORDINGS=1`, no change
  under `test/scenarios/`; scheduler_advanced_tests 7, planner_core 24 pass. Tidy found two
  function-local statics named `sunrise` (renamed `kSunrise`, amended); then 0 findings.
  `volley-in-container tidy origin/main` fails (the hook fetches the ref name): run it without an argument.

### Commit 2: `aa8c3a251` (committed 2026-11-23 on Jon's word)

`refactor(scheduler): choose the empty tray for a move in a free function`

- `empty_tray.{hpp,cpp}`: `TrayChoice`, `ChooseEmptyTray(services, state, destination)`, body of
  `AssignEmptyTrayToMove` without the move: it returns the tray and the destination (turned to the
  tray's heading when same or opposite) instead of setting them. Error texts unchanged.
- The "no tray id or dest" check moves to `AssignTrays`, the only caller that can reach it;
  `AssignTraysToBayFillMoves` skips moves without a destination before calling.
- Callers always call `SetDestination(choice.destination)`; before, it was set only when the heading
  changed. `SetDestination` is a plain assignment, so the result is the same.
- Tests `tray_empty_tray_tests` (4): tray at the destination chosen, destination turned to the tray's
  heading, a loaded tray standing on the destination is not chosen (`cars_at_p2066_p2067_...`, the
  "Failed to find empty tray" text), a pose outside the graph fails. A first "skips loaded tray" test
  aimed at bay 2068@0 with the loaded tray in it found no tray at all (the search cannot start from an
  occupied bay pose), so it proved nothing and was dropped.
- Checks: build 0 warnings; scheduler 165 tests plain and with the recording check, no change under
  `test/scenarios/`; advanced 7, planner_core 24. Tidy: `TrayChoice::tray_id` uninitialised
  (`= 0`, amended), then 0 findings.

### Commit 3: `067ccd289` (committed 2026-11-23 on Jon's word)

`refactor(scheduler): make blocking-tray resolution a free function with plain results`

- `blocking_trays.{hpp,cpp}`: `PlannedTrayMove` (now `tray_id` + `destination` instead of a
  `shared_ptr<TrayMove>`), `PlannedTrayMoves`, `TrayDestinationPlan`, `ResolveRequest` (moved from
  `scheduler.hpp`; `tray_id` gets `= 0` for tidy), `ApplyTrayMove(state, tray_id, destination)` and
  `ResolveBlockingTrays(services, state, request)`; `job_index` dropped. File-local: `TrayPlacement`,
  `GetTrayArrangement`, `CollectIllegalPosesOfParkedAgvs`, `OpenSpaceSearchResult`,
  `BlockingTrayResolution`, `FindDestinationForRootTray`, `FindBlockingTrayResolution`.
- **Log text change (failure path only):** a trial move inside `ResolveBlockingTrays` that fails to
  apply logged `Failed to apply Task ID: <job> TRAY_MOVE ... while assigning trays: ...`; it now logs
  `Failed to apply moving t<id> to <pose> while assigning trays: ...` (no job index there any more).
- Emitters create the `TrayMove`s with `MakeTrayMove(job_index, tray, destination)` as they add them;
  the main loop's advance move is still applied as an event and recorded as a plain move with
  `source_pose_if_applied`; the `blocker → root` edge uses the last emitted move (it was the same
  object as `new_move`).
- `AreTrayMovesReachable` reads the plain fields and applies with `ApplyTrayMove`; the
  "move without destination" branch is gone (a planned move always has one).
- `scheduler.hpp`: `namespace tray_assignment = task_planning::tray_assignment;` once in the header
  (the per-file aliases are removed); `AgvEvictionPlan` uses `tray_assignment::TrayDestinationPlan`
  until commit 4; public `Services()` accessor for the retrieved-tray check; the public
  `ResolveBlockingTrays` member, the two searches and two private structs are deleted.
- Tests: `KeepsDestinationsOffParkedAgvs` and `ResolvesBlockerChainRecursively` move from
  `stages/tray_assignment_tests.cpp` to `tray_blocking_trays_tests` (no Scheduler; the `Garage`
  helper stores no retrieval headings, which these requests do not enforce). New:
  `NeverMovesImmobileTray` (the free plan for the tray at P2117 moves the tray at P2118; with it
  immobile the plan still finds P2149 another way and never moves it) and `NoStashWhenNotAllowed`
  (Pecos tray 4 with the waypoint tier off). A first draft expected "no destination" with P2118
  immobile; the search found another route, so the old test comment ("reaches it only through the
  tray at P2118") was too strong and is shortened. The arrangement-cycle stop has no test: no recorded
  state reaches it. The moved Pecos test passes with the `Garage` helper (no stored retrieval headings).
- Q8: event allocation order changed (blocker moves created inside the emission loop); recordings
  unchanged.
- Checks: build 0 warnings; scheduler 168 tests plain and with the recording check, no change under
  `test/scenarios/`; advanced 7, planner_core 24; tidy 0. commitlint rejected two body lines of 101
  characters on the first try; rewrapped.

### Commit 4: `62348b386` (committed 2026-11-23 on Jon's word)

`refactor(scheduler): move the agv eviction search into the tray_assignment module`

- `agv_eviction.{hpp,cpp}`: `PlannedAgvMove` (agv, source, destination), `AgvEvictionPlan` (moved from
  `scheduler.hpp`, now plain), `ChargerCandidates` (a `std::function` over state, AGV and excluded
  charge nodes, Q4) and `ResolveByEvictingAgvs(services, state, request, charger_candidates)`.
  File-local: `PlanAgvEvictionsToChargers`, `AreTrayMovesReachable`, `IsTrayDestinationReachable`,
  `ApplyAgvMove`. Error texts unchanged.
- `IsWaypoint(services, node_id)` joins `headings.hpp` (the eviction search and the caller both use it).
- `AssignDestinationAndUnblockingMoves` binds `FindUnoccupiedChargersByTravelTime` with the plan context
  into the callable and turns the planned AGV moves into `AgvMove`s (`MakeAgvPoseMove(job_index, …)`)
  after the cycle veto; the AGV events were created inside the search before.
- **Log text change (failure path only):** a trial AGV move that fails to apply gave
  `Failed to apply Task ID: <job> AGV_MOVE ...`; now `Failed to apply moving AGV <id> to <pose> while
  assigning trays: ...`. It can reach the `LOG_INFO` "tray … remains stashed …" as the reason.
- `move_events.cpp` joins `scheduler_utils` (the module builds its trial AGV move with
  `MakeAgvPoseMove`).
- Tests `tray_agv_eviction_tests` (3) on `5675_pecos_combined/busy_garage_car_in_bay_7_agv_on_charger_14`
  with a stub charger list (free chargers in layout order): the AGV on charger 14 moves and tray 4 gets
  stall 15; no charger fails with the exact text; an unevictable AGV fails. Headings test gains
  `OnlyWaypointNodesAreWaypoints`.
- Conflicts later with SW2-1190 (fixed destination in these functions): its change ports into
  `agv_eviction.cpp` as an optional fixed destination on the request or a parameter.
- Checks: build 0 warnings; module tests pass (eviction 3, headings 8); scheduler 173 tests plain and
  with the recording check, no change under `test/scenarios/`; advanced 7, planner_core 24; tidy 0.

### Commit 5: `0d4f51b97` (committed 2026-11-23 on Jon's word)

`refactor(scheduler): extract the main-loop decisions of tray assignment`

- `root_path.{hpp,cpp}`:
  - `ResolveDestinationHeading(services, mask, tray_id, dest)`: the member's body, error texts unchanged.
  - `RootTrayPath {steps, footprint, blocking_trays, illegal_poses}` and `FindRootTrayPath(services,
    state, mask, tray_id, dest)`: the `FindPath` call, the first blocker list (first-discovery order)
    and the root-path illegal poses; error "Failed to find path for t{} from {} to {}" unchanged.
  - `TraysBlockingPath(services, state, tray_id, footprint, span<PathStep>)`: the re-scan after each
    blocker round; the fallback's "next pose blocked" check is the same call on one step (it ran to
    the first hit before; now it collects all, same answer). `blocking_tray_set` is gone from the loop.
  - `ChooseParkingSpot(services, state, request, charger_candidates, is_eviction_orderable)` returns
    `Expected<AgvEvictionPlan>`: resolve, on a waypoint stash try the eviction, apply the cycle veto
    through `is_eviction_orderable` (a callable the caller builds from the DAG, called only when an
    eviction was found, as before), log "remains stashed", fail with "Failed to find open space for
    t{}", then the final parking heading (`WithParkingHeading`).
- **Change of order inside `AssignDestinationAndUnblockingMoves`:** the parking heading is now computed
  before the evicted AGVs are applied to the working state. `WithParkingHeading` reads only the node's
  bay/VECS and the layout, which AGV moves do not change, so the result is the same.
- `AssignDestinationAndUnblockingMoves` keeps the tray checks, builds the request, turns the plan's AGV
  moves into events and emits. `with_prior_dests` and fallback 1 stay inline in `AssignTrays`.
- Tests `tray_root_path_tests` (7): usable destination kept, disabled destination fails, pose outside
  the graph fails, root path in the closed block lists distinct blockers and covers its steps,
  `TraysBlockingPath` finds the tray at P2118 and never the root tray, `ChooseParkingSpot` evicts the
  Pecos AGV when orderable and stashes on a waypoint when not.
- Checks: first build failed on `-Wmissing-field-initializers` (the package builds with `-Werror`;
  designated initialisers must name every member: `RootTrayPath` and the test's `PathStep`s); fixed.
  Then 0 warnings; `tray_root_path_tests` 7/7; scheduler 181 tests plain and with the recording check,
  no change under `test/scenarios/`; advanced 7, planner_core 24; tidy 0.

### Commit 6: `ec3b22114` (committed 2026-11-23 on Jon's word)

`refactor(scheduler): emit tray move chains through one function`

- File-local in `tray_assignment.cpp` (they write the event DAG, so they stay on the Scheduler side):
  - `EmitMoveChain(services, ctx, state, moves, job_index, predecessors, EmitOptions)` returns the last
    move. One loop for both copies: create, apply unless `source_pose_if_applied`, `AddEvent`, edges from
    `predecessors` (the evicted AGV moves; empty in the main loop), edge from the previous move, chain,
    order after and register each occupied pose with the tray's footprint, then the two options:
    `is_ordered_after_destination_occupants` (main loop only) and `is_source_registered_as_any_tray`
    (main loop: generic TRAY id; parking-spot path: the tray's footprint).
  - `CommitRootMove(services, ctx, state, event, tray_id, optional<RootOccupancy>, predecessors)`: with
    occupancy (main loop) it orders after the destination's and source's occupants and registers the
    source (TRAY) and the remaining path (root footprint); then apply, edges from `predecessors` (the
    parking-spot path: AGV moves, then the last emitted move), chain.
  - `OrderAfterPriorOccupants` becomes file-local (logs through `services.logger`, the same logger);
    the member is deleted.
- Order of DAG writes per copy is unchanged (checked against the table at the top of this file). The
  parking-spot path never sets `source_pose_if_applied` (moves from `ResolveBlockingTrays` never carry
  it), so the shared "skip the apply" branch needs no option.
- The two comments on the occupied-pose loop became one ("excess edges are pruned later").
- `agv_moves` in `AssignDestinationAndUnblockingMoves` is now `vector<ScheduleEventSPtr>` (every use
  takes the base pointer).
- No new unit test: these functions write the DAG; the recorded scenarios cover them (SW2-484 tests
  the solver's recorded output).
- Checks: 0 warnings; scheduler 181 tests plain and with the recording check, no change under
  `test/scenarios/`; advanced 7, planner_core 24; tidy 0. commitlint rejected two 101-character body
  lines on the first try; rewrapped.

### State after commit 6 (2026-11-23)

- Branch `jmg/SW2-1203/tray-assignment-module`, six commits on `e63b9195b`: `3c89b4d04`, `aa8c3a251`,
  `067ccd289`, `62348b386`, `0d4f51b97`, `ec3b22114`. Not pushed, no PR.
- DoD check: recordings identical on every commit; module tests link only `scheduler_tray_assignment`
  and `scheduler_initial_states`; scheduler, advanced and planner_core pass; tidy clean.
  **Gap:** `ApplyTrayMove` (public in `blocking_trays.hpp`) has no direct test; it is covered only
  through `ResolveBlockingTrays`. Either add a two-line test or make it file-local plus a private
  helper for `agv_eviction.cpp`.
- Still to do: the PR description (in this folder, team commands only), and the rebase over #1084
  (SW2-1284) and SW2-1190 once they merge: their changes port into `blocking_trays.cpp`,
  `agv_eviction.cpp`, `root_path.cpp` and the emission functions.

### After commit 6: `ApplyTrayMove` test and PR text (2026-11-23)

- Working tree, unstaged, not built: `tray_blocking_trays_tests` gains `ApplyMovesTrayInState` and
  `ApplyNamesTrayOnFailure` (unknown tray 99: error starts "Failed to apply moving t99 to"). Belongs in
  commit 3 (`067ccd289`, where `ApplyTrayMove` was added): fold with a fixup and a non-interactive
  autosquash rebase, on Jon's word.
- `pr_description.md` drafted in this folder (30 module tests in 6 binaries once the two are in).
- Folded on Jon's word: fixup `d7b55e264` autosquashed into commit 3 with
  `volley-in-container git rebase --autosquash e63b9195b` (git 2.53 applies `--autosquash` without
  `-i`; the wrapper refuses `rebase` through `sh`). New shas: `3c89b4d04`, `aa8c3a251`, `f51bf59d0`
  (commit 3, now with the two tests), `36580fda0`, `a658d495f`, `9d587397f`. Tip tree identical to the
  tested one; commit 3 checked out alone builds and its 6 module tests pass; tidy 0. Backup branch
  `jmg/SW2-1203/backup-ec3b22114` deleted on Jon's word (2026-11-23).
- Pushed on Jon's word (2026-11-23): `origin/jmg/SW2-1203/tray-assignment-module` at `9d587397f`, upstream set. No PR opened.
- Codex review prompt written (`codex_review_prompt.md`): read-only, open to challenging names, layout, structure and algorithms; background given as rationale only.

### Codex review 1 (2026-11-23)

Assessment per finding in `codex_review_1_assessment.md`. Fixed in the working tree (not built, awaiting
Jon's review): the swept-edge blocker rescan (finding 1, inherited bug), the test fixture's logger
lifetime (14), the header alias/include and `tray_assignment.cpp` includes (16). Deferred with reasons:
2 (best-first stale state; also touches SIPP), 3, 4, 5 (#1084), 6, 8, 9, 10, 11. Asked: 12, 13, 17.
