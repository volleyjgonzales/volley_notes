# SW2-484 plan: tray assignment as a function that returns its plan, then a thin solver seam

Status: **approved by Jon 2026-12-10** ("approved, add the helper and start commit 1"). Branch
`jmg/SW2-484/tray-assignment-returned-plan` from `main` `786acabfd`. Surveyed on `main` `786acabfd`.
Supersedes `PROMPT.md` phase C2 and section 6.3 (written 2026-10-22, before SW2-905's evictions,
SW2-1203's module and SW2-1205's returned plan). Pattern followed: `SW2-1205_agv_assignment/plan.md`.

## 1. What the code is today

- The searches and decisions are already free functions in the `scheduler_tray_assignment` library
  (`task_planning/tray_assignment/`: `ChooseEmptyTray`, `PlanRootMove`, `PlanRootPathClearing`,
  `ChooseTrayParkingPlan`, the eviction search). They take `GarageServices` and a state; none sees the DAG.
- What is left on `Scheduler` is `src/tray_assignment.cpp` (417 lines): `AssignTrays(PlanContextSPtr)`,
  `RecordTransitionOccupancy`, `AssignDestinationAndUnblockingMoves`, and the file-local
  `TrayDagWriter` (`EmitMoveChain`, `CommitRootMove`, `OrderAfterPriorOccupants`).
- It edits its input in place:

| Written | How |
|---|---|
| `ctx->event_dag` | `AddEvent` for freeing tray moves and eviction AGV moves; `AddDependency` |
| the input's `TrayMove` objects | `SetTrayId`, `SetDestination` (every tray move, not only blank ones: line 280) |
| `ctx->first_event_by_tray`, `ctx->agv_evictions` | filled here; empty on entry |
| `ctx->last_event_by_entity` | through `ctx->AddChainedEvent(agv_move)` for evictions |

- It reads `initial_state`, `unevictable_agvs`, the keep-out masks (charger search) and asks the DAG
  `WouldCreateCycle` for the eviction order check.
- Five stage tests call `scheduler->AssignTrays(ctx)` (`test/src/stages/tray_assignment_tests.cpp`).
- Only one open branch touches the file: SW2-1190 (+54/−1).

## 2. What changes against the ticket text

The ticket asks for a plain-data `Input` (steps by id) and `Result` (fills, new moves, edges by id), a
`Solver` class, and an adapter to and from the DAG. Since it was written the stage gained eviction AGV
moves, AGV moves as steps with pending counts, the cycle check against the DAG, the keep-out masks and
the entity chaining. The by-id boundary would have to model all of them, and `DESIGN-REVIEW.md` already
found that state-change steps must carry the events anyway.

Proposed instead (Jon, 2026-12-10: "more functional like agv assignment"):

1. **The seam is the function**, shaped like AGV assignment: const input, returned plan, input untouched.
2. **A thin `Solver` interface over that same signature** as the last commit, with `DefaultSolver` calling
   the function and a constructor parameter on `Scheduler`. It gives the ticket's injection and
   fake-solver test for about 60 lines, and can be dropped without touching commits 1-5.
3. **The by-id plain-data boundary is deferred** to the whole-scheduler formulation
   (`scheduler_problem_formulation.md`), which the ticket already lists as out of scope.

## 3. Interface

```cpp
// scheduler/task_planning/tray_assignment/tray_assignment.hpp
// namespace volley::scheduler::task_planning::tray_assignment
struct Input {                                   // borrowed; copy and move assignment deleted
  const DiscreteGarageState& initial_state;
  const EventDag& event_dag;                     // after job expansion
  const std::unordered_map<interfaces::msg::GarageEntityId, ScheduleEventSPtr>& last_event_by_entity;
  const std::unordered_set<uint16_t>& unevictable_agvs;
  const std::unordered_map<CollisionEntityId_t, motion_planner::TraversabilityMask>& keep_out_masks;
};

struct AssignedPlan {
  EventDag event_dag;                            // every tray move has its tray and destination
  std::unordered_map<uint16_t, ScheduleEventSPtr> first_event_by_tray = {};
  std::unordered_set<ScheduleEventSPtr> agv_evictions = {};
  std::unordered_map<interfaces::msg::GarageEntityId, ScheduleEventSPtr> last_event_by_entity = {};
  std::unordered_map<ScheduleEventSPtr, ScheduleEventSPtr> cloned_event_by_input_event = {};
  [[nodiscard]] ScheduleEventSPtr ResolveEvent(const ScheduleEventSPtr& input_event) const;
};

[[nodiscard]] stdx::Expected<AssignedPlan> AssignTrays(
    const GarageServices& services, const Input& input, const rclcpp::Logger& logger);
[[nodiscard]] Input MakeInput(const PlanContext& ctx);
Input MakeInput(const PlanContext&&) = delete;
[[nodiscard]] stdx::Result StoreAssignedPlan(AssignedPlan&& assigned_plan, PlanContext& ctx);
```

Copy on entry: copy the DAG, clone every `TrayMove` with `Dag::Replace` (vertex indices kept), copy
`last_event_by_entity` through the clone map. Everything after is today's loop on the working plan.
The charger search uses the `AgvToChargerSearchInputs` overload with the mask from `keep_out_masks`,
so the stage stops needing `PlanContext`. `Plan()` keeps the `"Failed tray assignments: "` prefix.

Behaviour changes to list in the PR: a failed stage leaves the caller's context untouched; tray move
objects are new objects after the stage.

## 4. Commits

Gate on each: build with 0 warnings; `scheduler`, `scheduler_advanced_tests`, `planner_core`;
`SCHEDULER_CHECK_RECORDINGS=1` with `test/scenarios/` clean. Jon reviews each diff before the build.

1. `fix(scheduler): order a move after its prior occupants in a fixed order`
   - Ticket fix 1. `GetBlockers` returns an `unordered_set` of event pointers, so the order of the
     `AddDependency` calls follows pointer hashes. Sort the blockers by DAG vertex before adding edges.
   - First, so that cloning in commit 3 cannot shift a recording. If a recording changes: stop, show the diff.
2. `refactor(scheduler): assign trays in free functions over the garage services`
   - In place: the three members become functions over `(services, PlanContext&, state, logger)`;
     `scheduler.hpp` loses the three declarations and `TrayAssignmentState`. Tests change their call only.
3. `refactor(scheduler): return the assigned plan from tray assignment`
   - Section 3. New test: the input DAG document and every input event's `ToString` are equal before and
     after, on each stage context and once on a failing input. Timing A/B against commit 2 (`timing_ab.py`).
4. `refactor(scheduler): move the tray assignment stage into its library`
   - `git mv` to `src/task_planning/tray_assignment/tray_assignment.cpp`; the file stops including
     `scheduler.hpp`; `scheduler_tray_assignment` gains it. No new link dependency (`scheduler_utils` only).
5. `test(scheduler): test tray assignment on hand-built plans without a scheduler`
   - `ExpectValidAssignedPlan(input, plan)` (Jon, 2026-12-10), the contract any solver must meet: every tray
     move has a tray and a destination; the DAG is acyclic; the input DAG and events are unchanged; each input
     event sits at the same vertex, as itself or its clone; `first_event_by_tray`, `agv_evictions` and
     `last_event_by_entity` describe the returned DAG.
   - The ticket's list: a clear move, a blank destination, a blank tray, a blocker on the path, a bay
     transition before a move into the bay, two runs on one input giving equal plans.
6. `refactor(scheduler): run tray assignment through an injectable solver` (optional, see Q2)
   - `Solver` with one `Solve(services, input, logger)`, `DefaultSolver`, trailing `Scheduler`
     constructor parameter, a fake solver test: its error is reported and every pending job failed.

Rough size: +500 / −200, about half of it tests.

Ticket fix 2 (a destination-less move never registers its source and destination) looks already done:
both callers pass a `RootOccupancy` to `CommitRootMove`, so the `std::optional` there is never empty.
To confirm with a test in commit 5, then drop the optional and strike the line from the ticket.

## 5. Questions (recommendation first)

- **Q1 The boundary.** DAG in, plan out (section 3), with the by-id plain-data boundary deferred. The
  alternative is the ticket as written; I estimate it at two to three times the size.
- **Q2 The virtual interface.** Keep commit 6. Alternative: stop at commit 5 and retitle the ticket.
- **Q3 Shared copy-on-entry code.** `AssignedPlan`, `ResolveEvent` and the clone loop will exist twice
  (AGV and tray). Duplicate now and unify in SW2-1204. Alternative: a shared helper in commit 3.
- **Q4 Fix 1 first.** As commit 1. Alternative: last, as the ticket orders it.
- **Q5 SW2-1190.** Rebase it afterwards (its 54 lines sit in the function commit 2 rewrites).
- **Q6 Ticket text.** I draft the new scope and Definition of Done for Jon to paste once Q1 and Q2 are answered.

## 6. Jon's answers (2026-12-10)

- Q1-Q5: "I think it's fine", then "approved". Q6 still owed (ticket text draft).
- **Caller symmetry (Jon):** tray assignment and AGV assignment must look very similar from the caller:
  `MakeInput(ctx)`, `Assign<X>(services, input, logger)`, `StoreAssignedPlan(std::move(plan), ctx)`, the same
  `Input` / `AssignedPlan` / `ResolveEvent` names, the same two `fail_all_jobs` branches in `Plan()`.
  Consequence to decide at commit 6: a `Solver` on trays only would break the symmetry; either both stages
  get one or neither does.
- Overlap with SW2-1445 (PR #1145, task_planner clean-up) checked: it changes agv_assignment's bottleneck files,
  the `task_planner` package and two lines of `scheduler/CMakeLists.txt` (the agv library's source list). No
  file of this plan except `CMakeLists.txt` (commit 4, another hunk).

## 7. As built (2026-12-11, tip `8e9fdfb77` on `main` `136fc3cd9`, local only; hashes below are from the `15aba0c47` base)

| # | Commit | Note |
|---|---|---|
| 1 | `1d99f3ff4` fix occupancy edge order | no test (not observable without flakiness) |
| 2 | `b9b1ba9ac` free functions over the services | bodies verbatim |
| 3 | `ddb4d3993` returned plan | timing A/B vs commit 2: within noise; includes "require the occupancy of a root tray move" |
| 4 | `577adc00a` move into the library | also: shared `event_dag_snapshot.hpp`, tray test helper like AGV's |
| 5 | `1af6abb57` hand-built plan tests | 7 tests + `ExpectValidAssignedPlan`; confirms ticket fix 2 already done |
| 6 | `c6a95b147` injectable solvers for both stages | `Solver` / `DefaultSolver` per stage, `PlanningSolvers`, `SolverKind` factories, ROS params `scheduler.tray_assignment_solver` / `scheduler.agv_assignment_solver`; Codex review 2 findings applied |

Checked before the rebase (hashes `abe38e717` .. `4ce77ff5e` on `786acabfd`): per-commit build and tests, tidy.
The full sim run (sanitizers, 12-hour fill, 17 nightly tests, seven sim fills) ran on the older eight-commit tip
`aa0b42581`, before the factory was added. Not rebuilt on `15aba0c47`.
