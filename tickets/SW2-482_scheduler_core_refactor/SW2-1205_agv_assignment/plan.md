# SW2-1205 plan: AGV assignment as a module that returns its plan

Status: approved by Jon 2026-12-08 with the answers in section 6. No code yet.
Branch `jmg/SW2-1205/agv-assignment-module`, created from `jmg/SW2-1353/job-expansion-module` at
`714d05a86` (PR #1130, open). Both rebased onto `main` `bac21cd80` on 2026-12-08: tip `ff9aca67b`
(range-diff: all eight patches unchanged). Rebased again when #1130 merges.

Surveyed on `714d05a86`: `src/agv_assignment.cpp` (1093 lines, `AssignAgvs` and 21 other `Scheduler`
members, 12 file-local functions), `stages/agv_assignment_tests.cpp` (9 tests),
`stages/assignment_cost_tests.cpp` (3 tests), the stage recorder `test/src/scenarios/stage.cpp`.

## 1. What changes against the ticket text

The ticket says `SolveInPlace(input, event_dag)` and puts a solver interface out of scope. Jon's
direction (2026-12-07, 12-08): const input, returned value ("copy on entry"), with performance
measured. A virtual solver interface stays out of scope. The Jira scope lines to re-paste are in
section 7.

## 2. Target layout

```
src/planner/scheduler/
├── include/scheduler/task_planning/agv_assignment/
│   ├── agv_assignment.hpp   # Input, AssignedPlan, AssignAgvs
│   └── costs.hpp            # ComputeAgvAssignmentCost, ComputeAgvPickupDuration, ComputeAgvLiftDuration,
│                            # ComputeAgvMoveDuration
├── src/task_planning/agv_assignment/
│   ├── agv_assignment.cpp   # the entry point and the matching loop
│   ├── costs.cpp            # the cost functions and the edge costs
│   ├── matching.cpp         # MatchAgvsToTrayMoves, AGV order DAG, blocking-pickup search   (file-local header)
│   └── move_ordering.cpp    # OrderAgvMovesAfterBlockingAgvs, OrderTransitionsAroundAgvLifts (file-local header)
└── test/src/task_planning/agv_assignment/
    ├── agv_assignment_tests.cpp      # the nine stage tests, moved
    ├── agv_costs_tests.cpp           # the three cost tests, moved
    ├── agv_input_unchanged_tests.cpp # new
    └── agv_move_ordering_tests.cpp   # new: path repair, ordering after blocking AGVs
```

| Target | Links |
|---|---|
| `scheduler_agv_assignment` (static, PIC) | `scheduler_utils` |
| `scheduler` | adds `scheduler_agv_assignment` |
| AGV assignment tests | `scheduler_agv_assignment`, `scheduler_initial_states`, `GTest::gtest` (the recorder needs `scheduler_test_support`: see Q4) |

The module includes only `agv_chargers.hpp`, `move_events.hpp`, `travel_duration.hpp`, `utils.hpp`,
`plan_context.hpp` and `garage_services.hpp` today, all in `scheduler_utils` or header-only.

## 3. Interface

```cpp
// scheduler/task_planning/agv_assignment/agv_assignment.hpp
// namespace volley::scheduler::task_planning::agv_assignment (Q1)
struct Input {                                    // borrowed by reference; copy and move assignment deleted
  const DiscreteGarageState& initial_state;
  const EventDag& event_dag;                      // after tray assignment
  const std::unordered_map<uint16_t, ScheduleEventSPtr>& first_event_by_tray;
  const std::unordered_set<ScheduleEventSPtr>& agv_evictions;
  const std::unordered_set<uint16_t>& unassignable_agvs;
  const std::vector<interfaces::msg::ScheduledJobData>& scheduled_jobs;
  const std::unordered_map<CollisionEntityId_t, motion_planner::TraversabilityMask>& keep_out_masks;
};
// Jon, 2026-12-08: references, not const pointers, for required inputs. The AGV keep-out mask is looked up in
// the map where the standby charger search needs it, so no member is optional.

struct AssignedPlan {
  EventDag event_dag;                             // an AGV on every tray move; approach, lift, lower, standby moves
  std::unordered_map<uint16_t, ScheduleEventSPtr> first_event_by_tray;   // same trays, the plan's event objects
  std::unordered_set<ScheduleEventSPtr> agv_evictions;
};

[[nodiscard]] stdx::Expected<AssignedPlan> AssignAgvs(
    const GarageServices& services, const Input& input, const rclcpp::Logger& logger);
```

Copy on entry, in one file-local function `MakeWorkingPlan(input)`:

1. Copy `input.event_dag` (shallow: the same event objects).
2. For every vertex whose event is a `TrayMove`, and every `AgvMove` in `input.agv_evictions`:
   `std::make_shared<T>(const T&)` and `Dag::Replace(old, clone)`. `Replace` keeps the vertex index, so
   every topological order is the one today's code computes.
3. Build `first_event_by_tray` and `agv_evictions` for the working plan through the same old-to-clone
   map. An entry whose event was not cloned keeps its pointer.

Everything after that is today's algorithm on the working plan: `ctx->event_dag` becomes
`plan.event_dag`, `ctx->first_event_by_tray` and `ctx->agv_evictions` the remapped ones,
`ctx->initial_state` / `unassignable_agvs` / `scheduled_jobs` the input's. The only setters,
`SetAgvId` (line 601) and `SetSourcePose` (line 490), now write to clones.

`Plan()`:

```cpp
auto agv_assignment_or = task_planning::agv_assignment::AssignAgvs(services_, MakeAgvAssignmentInput(*ctx), logger_);
if(!agv_assignment_or) { return fail_all_jobs(...); }           // message prefix unchanged
auto& assigned = agv_assignment_or.value();
ctx->event_dag = std::move(assigned.event_dag);
ctx->first_event_by_tray = std::move(assigned.first_event_by_tray);
ctx->agv_evictions = std::move(assigned.agv_evictions);
```

`ctx` stays the carrier for the later stages in this ticket (validation, motion planning and the action
graph take `PlanContext`). `last_event_by_entity` is left stale for cloned tray moves; nothing reads it
after job expansion (checked: only `job_expansion.cpp:133,568`).

Behaviour changes, all to list in the PR body:

- The four `throw std::runtime_error` (lines 555, 567, 647, 829) become returned errors with the same
  texts; `Plan()` reports them as job failures.
- A failed assignment leaves the caller's context untouched (today: possibly half-edited; `Plan()`
  discards it either way).
- Event objects of tray moves and evictions are new objects after the stage. No production reader holds
  the old ones (checked 2026-12-07).

## 4. Commits

Gate on every commit: build `scheduler` with 0 warnings; tests `scheduler`, `scheduler_advanced_tests`,
`planner_core`; `SCHEDULER_CHECK_RECORDINGS=1` on `scheduler` with `git status` clean under
`test/scenarios/`. Tidy on the committed tip after commits 2, 3 and 5. Jon reviews each diff before the
build (review before build); commit on his word.

1. `refactor(scheduler): return agv assignment failures instead of throwing`
   - `BuildAgvOrderDag` returns `stdx::Expected<Dag<uint16_t>>`; `PropagateEarliestStartToChildren`
     returns `stdx::Result`; `ScheduleAgvMoveToPickup` returns its error. Texts unchanged.
   - Tests: Q3.
2. `refactor(scheduler): assign agvs in free functions over the garage services`
   - In place in `src/agv_assignment.cpp`: the 22 members become functions over
     `(const GarageServices&, PlanContext&, AgvAssignmentState&, ..., const rclcpp::Logger&)`; bodies
     verbatim after the substitutions `layout_->` → `services.layout.`, `motion_graph_` →
     `services.motion_graph`, `collision_table_` → `services.collision_table`, `cost_model_` →
     `services.cost_model`, `logger_` → `logger`, `ctx->` → `ctx.`. Callee-first order, one anonymous
     namespace, no forward declarations (as job expansion).
   - Public: `AssignAgvs(services, PlanContext&, logger)` (still in place in this commit) and the two
     cost functions the tests call. `scheduler.hpp` loses the 22 declarations, `AgvAssignmentState`'s
     forward declaration and the edge-cost aliases; the file stops including `scheduler.hpp`.
   - The three cost tests and nine stage tests change their call only.
3. `refactor(scheduler): return the assigned plan from agv assignment`
   - Section 3: `Input`, `AssignedPlan`, `MakeWorkingPlan`, `Plan()`.
   - Stage tests: a test helper runs the stage and stores the returned plan into the test's context, so
     `ExpectStage` and the recordings are untouched; assertions that held event pointers across the
     call read the event at the same vertex of the returned DAG.
   - New `agv_input_unchanged_tests`: for each of the nine stage contexts, the input DAG document
     (`scenarios::Dag`) and every input event's `ToString` are equal before and after; once on a
     failing input.
   - Performance is measured on this commit against commit 2 (section 5).
4. `refactor(scheduler): move agv assignment into its own library` (file moves, splits, build wiring)
   - `git mv` to `src/task_planning/agv_assignment/`; split into the four files of section 2 with bodies
     verbatim; static `scheduler_agv_assignment`; tests `git mv`'d and linked to the module library.
5. `test(scheduler): test agv move ordering and path repair without a scheduler`
   - Direct tests on hand-built DAGs: a pickup route crossing a tray that moves earlier
     (`OrderAfterTraysOnPath`, including the would-create-cycle skip); an AGV move gated on a blocking
     AGV's departure, the no-departure and the deadlock cases (`OrderAgvMovesAfterBlockingAgvs`); arrival
     at a node an idle AGV holds (the "idle there with no scheduled departure" failure); the standby
     move to a charger for a rebalance-opened bay.

Rough size: +650 / −300, about 350 of it tests.

## 5. Measuring performance

No scheduler benchmark exists. A timing harness that is not committed (a scratch gtest source and one
CMake line, kept out of every commit, or in the container's `/tmp` if it can link there):

- Inputs: every `test/scenarios/plan/` scenario (89) through `Scheduler::Plan`, and the nine AGV stage
  contexts through `AssignAgvs`.
- Method: one warm-up run, then 30 timed runs per scenario with `std::chrono::steady_clock`; report the
  median and the minimum per scenario and the sum of medians. Release build flags as the team's
  `poe build` gives them; the machine otherwise idle; base and candidate measured back to back, twice
  (A B A B) to see drift.
- Compared: commit 2 (in place) against commit 3 (copy on entry), then `714d05a86` against the tip.
- Pass: the sum of medians and each of the ten slowest scenarios within the run-to-run spread of the
  two base runs. A larger difference is reported with the scenario and investigated before commit 3 is
  kept.
- The numbers go in the notes and the PR body (`# Testing`).

## 6. Questions and Jon's answers (2026-12-08)

Q1: the `agv_assignment` sub-namespace, types `Input` and `AssignedPlan`. Q2: the five open AGV branches are
rebased afterwards. Q3, Q4, Q5: as suggested (former throws listed in the PR as not reachable; the nine
recorded tests stay in `stages/`, recorder split to SW2-1204; the result is written back into `ctx`).

- **Q1 namespace.** `volley::scheduler::task_planning` with `Agv`-prefixed type names (as job expansion
  after Jon's flattening), or `...::task_planning::agv_assignment` with `Input` / `AssignedPlan` (as
  tray assignment)? Draft above assumes the first.
- **Q2 order with the open AGV branches.** SW2-1288, SW2-1311, SW2-1312, SW2-1313 and
  `agv-trip-order-after-blocking-trays` all edit `agv_assignment.cpp`. Commit 2 changes every
  signature and commit 4 moves the file. Land those first, or rebase them after (port by hand where
  the move defeats rename detection)?
- **Q3 tests for the former throws.** The ticket asks for a test per former throw. All four guard
  internal invariants (a duplicate AGV in the order DAG, a root event missing from the DAG) that no
  input reaches through `AssignAgvs`. Options: (a) test them on the file-local functions through a
  `detail` header; (b) list them in the PR as not reachable, as SW2-1353 did for its internal-error
  texts. I suggest (b), and (a) only for `BuildAgvOrderDag` if it gets a header anyway.
- **Q4 the recorder in module tests.** The nine stage tests use `ExpectStage` from
  `scheduler_test_support`, which links `scheduler`. To keep "the module test links without the
  scheduler library": move `stage.cpp` / `recording.cpp` into a small support library without the
  scheduler dependency, or leave those nine in `stages/` and put only scheduler-free tests in the
  module folder. Checked: `scheduler_test_support` links `scheduler` publicly, and the recorder's
  `file.hpp` and `yaml.hpp` include `scheduler/scheduler.hpp` for `SchedulerParams`, so a
  scheduler-free recorder means moving `SchedulerParams` to its own header first. I suggest the nine
  recorded tests stay in `stages/` (calling the free function), the cost tests and the new tests go to
  the module folder without the scheduler, and the recorder split goes to SW2-1204. The ticket's "the
  module test links without the scheduler library" then holds for the module folder's tests.
- **Q5 `ctx` after the stage.** Draft writes the three returned fields back into `ctx`. The alternative
  (later stages take the `AssignedPlan`) changes validation, motion planning and the action graph
  signatures: SW2-1204 material?

## 7. Jira scope edits (Jon pastes, after Q1-Q5)

- Scope, replace the entry-point line: "An entry point that returns the assigned plan and leaves its
  input unchanged: `AssignAgvs(services, input)` copies the event DAG, clones the tray moves and
  evictions it assigns, and returns the DAG with `first_event_by_tray` and `agv_evictions`."
- Definition of Done, add: "A test shows the input event DAG and its events unchanged after the stage.
  Planning time on the recorded scenarios is within run-to-run noise of the in-place version."
- Out of scope: "A solver interface for AGV assignment" stays; add "Tray assignment returning its plan
  (SW2-484)".
