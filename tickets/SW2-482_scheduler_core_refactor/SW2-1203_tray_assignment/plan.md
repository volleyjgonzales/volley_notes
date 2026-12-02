# SW2-1203 plan: extract tray assignment's decisions into a tray_assignment module

Status: **approved by Jon on 2026-11-23** with the answers in section 7 (Q3 pending the parent session's advice). Survey and
today's names: `code_notes.md`. This replaces phase C1 of `PROMPT.md` (sections 5, 6.1-6.3), which
was written before SW2-1135's split, SW2-905's eviction and the `volley::scheduler` namespace.

Branch after approval: `jmg/SW2-1203/tray-assignment-module` from `origin/main`. PR title
`[SW2-1203] Extract tray assignment's decisions into a tray_assignment module`.

## 1. Target layout

```
src/planner/scheduler/
├── include/scheduler/
│   ├── garage_services.hpp                 # GarageServices (volley::scheduler)
│   └── task_planning/tray_assignment/      # volley::scheduler::task_planning::tray_assignment; never includes scheduler.hpp or plan_context.hpp
│       ├── headings.hpp                    # PreferredRetrievalHeading, ParkingHeading, IsParkingWithoutBayOrCharger
│       ├── masks.hpp                       # BuildImmobileTrayMask, TrayCollisionId
│       ├── empty_tray.hpp                  # TrayChoice, ChooseEmptyTray
│       ├── blocking_trays.hpp              # PlannedTrayMove, TrayDestinationPlan, ResolveRequest, ResolveBlockingTrays
│       ├── agv_eviction.hpp                # PlannedAgvMove, AgvEvictionPlan, ChargerCandidates, ResolveByEvictingAgvs
│       └── root_path.hpp                   # ResolveDestinationHeading, RootTrayPath, FindRootTrayPath, TraysBlockingPath, ChooseParkingSpot
├── src/
│   ├── tray_assignment.cpp                 # Scheduler::AssignTrays and the DAG-writing members: stays (SW2-484 replaces it)
│   └── task_planning/tray_assignment/*.cpp # one per header; static library scheduler_tray_assignment
└── test/src/task_planning/tray_assignment/<topic>_tests.cpp   # one binary per header, linking scheduler_tray_assignment and scheduler_initial_states only
```

The module never writes a `ScheduleEventDag` and returns no events: trial moves inside a search are
applied to a private state copy through temporary `TrayMove`/`AgvMove`s (planner_core), but results
are plain data (`tray_id`, poses). All DAG writes stay in `tray_assignment.cpp` on `Scheduler`.

### GarageServices

```cpp
struct GarageServices {
  const GarageGraph* motion_graph;
  const CollisionTable* collision_table;
  const cost::MotionCostModel* cost_model;
  const Layout* layout;
  rclcpp::Logger logger;
};
// Scheduler: [[nodiscard]] GarageServices Services() const;  (built on each call; see Q3)
```

Const pointers per the house rule (no reference members). Module functions take
`const GarageServices&`.

## 2. Interface (names checked against main; bodies move verbatim unless the commit body says so)

```cpp
// headings.hpp
[[nodiscard]] std::optional<int16_t> PreferredRetrievalHeading(const GarageServices&, uint32_t node_id,
    const std::optional<DiscretePayloadState>& payload);          // was FindPreferredTrayHeadingForRetrieval
[[nodiscard]] bool IsParkingWithoutBayOrCharger(const GarageServices&, const DiscreteGarageState&, uint32_t node_id);
[[nodiscard]] GaragePose ParkingHeading(const GarageServices&, const DiscreteGarageState&, GaragePose dest,
    int16_t tray_heading, const std::optional<DiscretePayloadState>& payload);
    // the block duplicated in ExpandReparkTrayJob and AssignDestinationAndUnblockingMoves

// masks.hpp
[[nodiscard]] motion_planner::TraversabilityMask BuildImmobileTrayMask(const GarageServices&,
    CollisionEntityId_t, const DiscreteGarageState&, const std::set<uint16_t>& immobile_trays);
[[nodiscard]] CollisionEntityId_t TrayCollisionId(const GarageServices&, const DiscreteGarageState&, uint16_t tray_id);

// empty_tray.hpp
struct TrayChoice { uint16_t tray_id; GaragePose destination; };
[[nodiscard]] stdx::Expected<TrayChoice> ChooseEmptyTray(const GarageServices&, const DiscreteGarageState&,
    const GaragePose& destination);                                // error texts of AssignEmptyTrayToMove

// blocking_trays.hpp
struct PlannedTrayMove { uint16_t tray_id; GaragePose destination; std::vector<GaragePose> occupied_poses;
                         std::optional<GaragePose> source_pose_if_applied = std::nullopt; };
struct TrayDestinationPlan { std::optional<GaragePose> dest; std::vector<PlannedTrayMove> required_moves; };
struct ResolveRequest { /* fields unchanged */ };
[[nodiscard]] TrayDestinationPlan ResolveBlockingTrays(const GarageServices&, const DiscreteGarageState&,
    const ResolveRequest&);                                        // job_index dropped: results hold no events
// FindDestinationForRootTray, FindBlockingTrayResolution, OpenSpaceSearchResult, BlockingTrayResolution,
// CollectIllegalPosesOfParkedAgvs, TrayArrangement: file-local in blocking_trays.cpp

// agv_eviction.hpp
struct PlannedAgvMove { uint16_t agv_id; GaragePose source; GaragePose destination; };
struct AgvEvictionPlan { std::vector<PlannedAgvMove> agv_moves; TrayDestinationPlan tray_plan; };
using ChargerCandidates = std::function<std::vector<GaragePose>(const DiscreteGarageState&,
    const DiscreteAgvState&, const std::unordered_set<uint32_t>& excluded_charge_nodes)>;
[[nodiscard]] stdx::Expected<AgvEvictionPlan> ResolveByEvictingAgvs(const GarageServices&,
    const DiscreteGarageState&, const ResolveRequest&, const ChargerCandidates&);
// PlanAgvEvictionsToChargers, AreTrayMovesReachable, IsTrayDestinationReachable: file-local

// root_path.hpp
[[nodiscard]] stdx::Expected<GaragePose> ResolveDestinationHeading(const GarageServices&,
    const motion_planner::TraversabilityMask&, uint16_t tray_id, const GaragePose& dest);
struct RootTrayPath { std::vector<PathStep> steps; std::vector<uint16_t> blocking_trays;   // first-discovery order
                      VertexCollisionIdMap illegal_poses; };
[[nodiscard]] stdx::Expected<RootTrayPath> FindRootTrayPath(const GarageServices&, const DiscreteGarageState&,
    const motion_planner::TraversabilityMask&, uint16_t tray_id, const GaragePose& dest);  // today's error text
[[nodiscard]] std::vector<uint16_t> TraysBlockingPath(const GarageServices&, const DiscreteGarageState&,
    uint16_t tray_id, CollisionEntityId_t root_footprint, std::span<const PathStep> remaining);
    // the re-scan; the fallback's "next pose blocked" check is the same query on one step
struct ParkingSpotChoice { TrayDestinationPlan plan; std::optional<stdx::Expected<AgvEvictionPlan>> eviction; };
[[nodiscard]] ParkingSpotChoice ChooseParkingSpot(const GarageServices&, const DiscreteGarageState&,
    const ResolveRequest&, const ChargerCandidates&);
    // resolve; on a waypoint stash also try the eviction. The caller keeps the WouldCreateCycle veto (needs the DAG).
```

What stays on `Scheduler` (in `tray_assignment.cpp`): `AssignTrays`, `TrayAssignmentState`,
`RecordTransitionOccupancy`, `OrderAfterPriorOccupants`, `ChainTrayEvent`, the shell of
`AssignDestinationAndUnblockingMoves`, the new `EmitMoveChain` / `CommitRootMove` (commit 6), and
`FindUnoccupiedChargersByTravelTime` (job expansion and AGV costs; wrapped into a `ChargerCandidates`
lambda at the call site).

## 3. Commits (each builds, passes `scheduler`, `scheduler_advanced_tests`, `planner_core`, and
`SCHEDULER_CHECK_RECORDINGS=1` with `git status` clean under `test/scenarios/`)

Ordered so the commits that conflict least with the open fix branches come first.

1. `refactor(scheduler): add garage services and a tray_assignment library for the heading helpers`
   - `garage_services.hpp`, `Scheduler::Services()`; CMake: static `scheduler_tray_assignment`
     (PIC, linked into `${PROJECT_NAME}`), `scheduler_initial_states` split out of the test support
     library (with `SCHEDULER_SCENARIO_DIR`), and the module test binaries outside the
     `scheduler_tests` loop.
   - `headings.hpp` and `masks.hpp`; callers in `job_expansion.cpp`, `scheduler.cpp` and
     `tray_assignment.cpp` updated; members `FindPreferredTrayHeadingForRetrieval`,
     `IsParkingWithoutBayOrCharger`, `BuildImmobileTrayMask`, `ComputeTrayCollisionId` deleted.
   - Tests: retrieval heading with and without payload and with `reciprocal_to_tray`; parking heading
     on a parking node, a bay and a VECS; the mask leaves immobile trays blocked.
2. `refactor(scheduler): choose the empty tray for a move in a free function`
   - `ChooseEmptyTray`; `AssignTrays` and `AssignTraysToBayFillMoves` apply the choice
     (`SetTrayId`, `SetDestination` only when the heading changed, as today). Delete the member.
   - Tests: nearest empty tray chosen; loaded tray skipped; trays in other bays immobile; no empty
     tray gives today's text.
3. `refactor(scheduler): make blocking-tray resolution a free function with plain results`
   - `blocking_trays.hpp`; the three members and two private structs leave `Scheduler`;
     `PlannedTrayMove` holds a tray id and destination instead of a `TrayMove`; emitters create
     the `TrayMove`s with `MakeTrayMove(job_index, …)` where they add them; the main loop's advance
     move becomes a `PlannedTrayMove` with `source_pose_if_applied`.
   - Callers: `ExpandChargePayloadJob`, the retrieved-tray check (`scheduler.Services()`), eviction,
     both emission copies.
   - Tests: the two direct tests move from `stages/tray_assignment_tests.cpp` to the module test;
     add the waypoint-stash tier, `immobile_trays`, and the arrangement-cycle stop.
4. `refactor(scheduler): move the agv eviction search into the tray_assignment module`
   - `agv_eviction.hpp`; `AgvEvictionPlan` holds `PlannedAgvMove`s; the caller makes the
     `AgvMove`s (`MakeAgvPoseMove`) where it adds them; `ChargerCandidates` built from
     `FindUnoccupiedChargersByTravelTime` with the plan context bound.
   - Tests: eviction to a stubbed charger list; no eligible AGV; disabled, carrying or unevictable
     AGVs skipped; a destination still unreachable after eviction fails with today's text.
5. `refactor(scheduler): extract the main-loop decisions of tray assignment`
   - `root_path.hpp`: `ResolveDestinationHeading`, `FindRootTrayPath`, `TraysBlockingPath`,
     `ChooseParkingSpot`. Fallback 1 stays inline in `AssignTrays` but uses `TraysBlockingPath` on
     the next step. `with_prior_dests` stays a lambda. Call order and recorded paths unchanged.
   - Tests on `275_sunrise_b`: a disabled or occupied destination fails with the exact text; the
     reversed pose is used when only it is in the graph; the root path lists blockers in path order;
     `TraysBlockingPath` finds a tray that collides by footprint, not node; `ChooseParkingSpot` for
     an empty and a loaded tray, and a waypoint stash that triggers an eviction.
6. `refactor(scheduler): emit tray move chains through one function`
   - `EmitMoveChain(ctx, state, moves, job_index, EmitOptions)` and `CommitRootMove(...,
     CommitOptions)` in `tray_assignment.cpp`, still writing the DAG; the table in `code_notes.md`
     lists the differences the options keep (source footprint, destination ordering, AGV move edges,
     root tail registration, the point where `last → root` is added). The dead
     `blocking_tray_set` clear inside the loop goes if still dead; said in the body.
   - Riskiest commit; alone. Tests: the scenario suite with the comparison on; no new unit test
     (it writes the DAG; SW2-484 tests the recorded result).

Rough size: +1100 / −750, most of it moved code and tests. Tidy after commits 3 and 6.

## 4. Left to later tickets

- **Moved into this PR (Jon, 2026-11-24):** `FindTrayParkingPlan` returning `stdx::Expected`, and the
  main loop's blocker clearing extracted from `Scheduler::AssignTrays` (`skills_review.md` items 12, 13).

- **SW2-484:** solver interface, `DefaultSolver`, adapter, `Scheduler::AssignTrays` through an injected
  solver; deleting `TrayAssignmentState`, `RecordTransitionOccupancy`, `OrderAfterPriorOccupants`,
  `AssignDestinationAndUnblockingMoves`, `EmitMoveChain`, `CommitRootMove`; the two behaviour fixes
  (occupancy order by id, occupancy of destination-less moves); upgrading `ResolveBlockingTrays` to
  return its reason as `stdx::Expected`.
- **SW2-1204:** a folder and library per remaining stage, moving the rest of `tray_assignment.cpp`
  into `src/tray_assignment/`, the include-boundary check (the rule "tray_assignment/ never includes
  scheduler.hpp" is kept by hand here and enforced there).
- **SW2-1205:** `FindUnoccupiedChargersByTravelTime` and `ComputeTravelDuration` move to
  `agv_assignment`; then `ChargerCandidates` can call it directly. Reuses `GarageServices`.

## 5. Open questions (recommendation first)

- **Q1 When to start.** The ticket is blocked by SW2-1190 (one local commit, pushed, no PR) and
  SW2-1192 (not started). PR #1084 (SW2-1284) and local 1288, 1290, 1310 also change the functions
  this ticket moves. *Recommend:* merge #1084 and SW2-1190 first, decide 1290/1310 (merge or park),
  and drop SW2-1192 as a blocker (it can call the module's `ResolveByEvictingAgvs` afterwards).
  Alternative: start commits 1-2 now (they touch few lines those branches touch) and pause before 3.
- **Q2 Location and namespace.** *Recommend* `include/scheduler/tray_assignment/`,
  `src/tray_assignment/`, `volley::scheduler::tray_assignment` (not PROMPT's `task_planning/`, which
  reads like the `task_planner` package).
- **Q3 GarageServices ownership.** *Recommend* `Scheduler::Services()` building the bundle on each
  call (const pointers, nothing dangles if a `Scheduler` is copied or moved). The ticket says "owned
  by Scheduler"; a `services_` member would need `Scheduler`'s copy and move deleted.
- **Q4 Eviction's charger list.** *Recommend* an injected `ChargerCandidates` callable; the charger
  search needs the plan context's keep-out mask and AGV travel costs, which belong to SW2-1205.
- **Q5 Ticket text.** The "EV charging" heading helper no longer exists. *Recommend* Jon edits the
  scope line (draft below) and the PR body says so.
- **Q6 ResolveBlockingTrays result.** *Recommend* keep `TrayDestinationPlan` with an optional
  destination and today's logging (behaviour-neutral); SW2-484 adds reasons.
- **Q7 Module tests.** *Recommend* one binary per header under `test/src/tray_assignment/`, named
  `tray_<topic>_tests`, linking a new `scheduler_initial_states` static library.
- **Q8 Allocation-order risk.** If a recording changes only because event creation moved (pointer-hash
  order of occupants), *recommend* stopping and asking whether to pull SW2-484's "occupancy order by
  id" fix forward as its own commit with its reviewed diff.

## 6. Draft for the ticket's scope line (Q5; Jon pastes)

> As free functions that return their result instead of editing a move: the tray heading helpers
> (retrieval heading, parking heading) and the empty-tray choice (today `AssignEmptyTrayToMove`).

## 7. Jon's answers (2026-11-23)

- Q1: start now from `origin/main`; do not wait for #1084 (Jon merges it tomorrow) or SW2-1190.
  Resolve the merge conflicts when they land (rebase this branch onto the new main).
- Q2: **rejected.** Keep `task_planning/` with the stage folders inside: the scheduler is divided into
  three big sections, task planning, motion planning and the action graph. Paths
  `include/scheduler/task_planning/tray_assignment/`, `src/task_planning/tray_assignment/`,
  `test/src/task_planning/tray_assignment/`; namespace `volley::scheduler::task_planning::tray_assignment`.
  The `task_planner` package may be deleted later, or the affected files moved there.
- Q3: parent advised (a) on 2026-11-23: a `services_` member, Scheduler's copy and move explicitly
  deleted, logger kept, nothing else in the bundle, a `Services()` accessor only when an outside
  caller needs one (commit 3, the retrieved-tray check). Applied in commit 1; Jon confirms in review.
  Earlier note: New fact: `Scheduler` already cannot be copied or
  moved (`std::atomic<float>` and `const bool` members), so a `services_` member with const pointers
  is safe; leaning to the member with copy and move explicitly deleted.
- Q4-Q7: as recommended.
- Q8: be careful: check the recordings after every commit and stop on any change.
