# PR text for SW2-1205 (draft, not posted)

Title: `[SW2-1205] Move AGV assignment into an agv_assignment module that returns its plan`

Branch `jmg/SW2-1205/agv-assignment-module`, eight commits on `main` `00a8cdcbe`, tip `f4352d3d7`. Pushed as a draft PR on 2026-12-09.

---

# What

AGV assignment, the stage that gives every tray move an AGV and adds the AGV's approach, lift and lower events, becomes a module of free functions with its own library and tests, next to tray assignment and job expansion. It also stops editing the plan in place: `AssignAgvs` reads a const input and returns the assigned plan. Review commit by commit:

1. **Free functions that return their failures.** `AssignAgvs` and the 21 other `Scheduler` members of `agv_assignment.cpp` become free functions over `GarageServices`. The four `throw std::runtime_error` in the stage, and a tray move without a destination, return errors that `Plan()` reports as job failures. Seven warnings go from the cost function and the lift ordering, with the logger parameters only they needed.
2. **A `Dag` moves without copying its graph** (planner_core). `boost::adjacency_list` has no move operations, so a moved `EventDag` was copied. The graph now sits behind a `unique_ptr`; a moved-from `Dag` is valid and empty.
3. **Returned plan.** `AssignAgvs(services, input, logger)` copies the event DAG, replaces the tray moves and AGV evictions it will change with copies, runs the same algorithm on that private plan and returns it. `Plan()` stores the result.
4. **Its own library, with its tests.** `task_planning/agv_assignment/` builds as the static `scheduler_agv_assignment`, which links only `scheduler_utils`, in four files: the entry point and its loop, the cost functions, the matching, and the ordering passes. Two new suites run the ordering passes and `AssignAgvs` on hand-built DAGs, without a `Scheduler`.
5. **Fix: 32-bit node ids** when ordering a pickup after the trays on its route and when looking up the bay at an AGV's node (below).
6. **Fix: an AGV's pickup and loaded legs timed to the poses they end at** (below).
7. **Fix: lift ordering fails where it would create a cycle** (below).
8. **Fix: moves onto a parked tray's route wait for the tray** (tray assignment; below). Commit 6 exposed it in the nightly `38_gramercy` fill.

# Why

The stage used `Scheduler` only to read the garage services and the logger, and it wrote its result into the shared plan context, including fields of events that tray assignment had created. As a function from an input to a plan it can be tested on a hand-built DAG, a failure leaves the caller's plan as it was, and the module has a boundary the include check of SW2-1204 can enforce. Inside the module, what the stage only reads travels in one `AssignmentContext` and what its loop changes in one `AgvAssignmentState`, so a step takes the state and returns the next one. Commit 2 is what makes that hand-over free: the state holds two DAGs, and each was copied on every move.

# Behaviour changes

- **Five failures are returned where the stage threw:** the four internal checks (adding to or reading the AGV order DAG, a tray move missing from the event DAG) keep their texts; a tray move without a destination now fails with "Failed to assign AGVs: tray move has no destination".
- **A failed assignment leaves the plan context untouched.** It could be left half-edited before; `Plan()` discarded it either way.
- **Tray moves and AGV evictions are new event objects after the stage.** `first_event_by_tray`, `agv_evictions` and `last_event_by_entity` in the context are updated to name them. No later stage read the old ones.
- **Seven `LOG_WARN` lines are gone:** five in `ComputeAgvAssignmentCost`, which fired once per AGV and tray move pair for inputs it rejects, and two in the lift ordering that its only caller could not trigger. The checks still return as before.
- **Fix, 32-bit node ids.** The pass that orders an AGV's pickup after the trays on its route held each route node in 16 bits, so a tray on a node above 65535 was not found and the pickup was left unordered with that tray's move.
- **Fix, pickup pose.** The duration charged to an AGV for driving to its pickup, and the route checked for trays in the way, were computed to the tray's heading; the move itself ends at the pickup heading (the AGV's own when it is the tray's or its opposite). Both now use the pickup pose, as the matching cost already did. This can change an AGV's busy time and so a later match when the two headings are opposite. No recorded scenario changes, and this fix has no test of its own: its effect is only visible through a later match.
- **Fix, loaded leg.** A tray move keeps the AGV's 0 or 180 degree offset to the tray, so an AGV that picked the tray up reversed ends the move reversed. The time charged for carrying the tray was computed to the tray's destination heading; it now uses the pose the AGV ends in (`ComputeTrayCarryDuration`). No recorded scenario changes.
- **Fix, bay lookup.** Bays are keyed by a 16-bit id and looked up with the AGV's 32-bit node id, so an AGV on a node above 65535 was treated as standing in the bay matching the low 16 bits. `FindBayAtNode` returns no bay for such a node; `IsAgvFreeForTrayMoves` and the matching use it. The same lookup in job expansion and tray assignment is left for their own tickets.
- **Fix, lift ordering.** Ordering an AGV's lift around a bay transition added its dependency unchecked and could return a cyclic DAG. It now fails with an error naming both events.
- **`ComputeAgvPickupDuration` is removed.** Only tests called it; they call `ComputeAgvAssignmentCost` with no wait, with the same expected values.
- **Fix, parked tray's route (tray assignment).** When tray assignment chooses where a tray parks, the move's route was not recorded as occupied, so a later move could put a tray on it without waiting. On `38_gramercy` a rebalance stashed an empty tray on the one waypoint a car has to cross to turn around, and the plan failed its pre-motion check. `main` has the same gap; its costs happen to pick another AGV. The parking plan now carries the route its search found and the move's occupancy is recorded from it. One recording changes: `RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay` (same four jobs, 12 fewer actions).

Everything else is behaviour-neutral: the recorded scenarios are identical on commits 1 to 7, and commit 8 changes the one named above.

# Renames

- `ScheduleAgvMoveToPickup` → `AddAgvPickupMove`, `ScheduleAgvLiftChange` → `AddAgvLiftChange`, taking a `LiftDirection` in place of a bool.
- `OrderAfterTraysOnPath` → `OrderPickupAfterBlockingTrays`, which takes the route as an argument.
- `OrderAgvMoveAfterBlockerDeparture` and `AddNextMissingAgvMoveOrder` → `FindBlockingAgvDeparture` and `FindNextMissingAgvMoveDependency`, which only read the DAG; `OrderAgvMovesAfterBlockingAgvs` adds the edge.
- `MatchAgvsToTrayMoves` → `MatchReadyTrayMoves`; `HasTrayMoveEvents` → `IsAnyTrayMovePlanned`; `HasRebalanceOpeningBay` → `IsAnyBayOpenedByRebalance`; `ChoosePickupHeading` → `ChoosePickupPose`.
- State fields: `last_agv_by_node` → `last_occupying_agv_by_node`, `last_move_to_tray_event_by_agv` → `last_pickup_move_by_agv`.
- `assignment_cost_tests` → `task_planning/agv_assignment/agv_costs_tests`.

# Not done

- **No test per former throw.** The ticket asks for one; all four guard internal invariants that no input to `AssignAgvs` reaches. The missing-destination error is tested.
- **The nine recorded stage tests stay in `stages/`.** They use the scenario recorder, which links the scheduler library. The cost tests and the new tests link only the module.
- **The keyless `TODO` on starting every AGV with no busy time is removed** from the code; the limitation is unchanged and needs its own ticket.

# Testing

Run in the devcontainer.

| Category | What ran | Result |
|---|---|---|
| Static analysis | Pre-commit hooks over the branch | ✅ passed |
| | `tools/clang-tidy-diff-hook --base-ref=main` | ✅ 0 findings |
| Unit and scenario tests | `SCHEDULER_CHECK_RECORDINGS=1 colcon test` on `motion_planner`, `scheduler`, `scheduler_advanced_tests`, `planner_core`, `scenario`, `task_planner`, `common_ros`, `central`, `sim`, `system_tests` | ✅ 1,102 tests, 0 failures except `MoveJob.AgvToFloorOneRidesBl148VrcOnlyWhenItsBayIsIdle`, whose recording is stale on `main` since #1133 (same mismatch on `main`: duration 7.3846 recorded, 7.715 produced) |
| Sanitizers | `planner_core` and `scheduler` tests built with ASan and UBSan (before commit 8) | ✅ 386 tests, 0 reports |
| Sim-in-cloud fills | 7 fills on `5675_pecos_all` (34, 35, 36 trays × 1 and 2 AGVs; 34 × 3), `main` against commits 1 to 7 | ✅ every insert completed, 0 failed jobs on both; sim fill time within 1% |
| `5675_pecos_all`, 1 AGV, 12-hour sim limit | `system_fill_garage` | ✅ passed in 18 min |
| Nightly list, 17 fill and drain tests | run locally on all eight commits | ✅ 17 passed, each inside its CI limit; retried failed jobs per test equal to or below `main`'s |
| Time and memory of the returned plan | 105 recorded scheduler tests, 10 measured runs each, in-place version against commits 1 to 7 (runs taken at different times of one day) | Peak memory equal (294 MB on the largest binary). Sum of per-test medians 14.8 s against 14.7 s. Differences are inside the run-to-run noise of the machine, about 5%. |

Not run: Arkona (its fixes are unmerged and `main` has no baseline); the sim-in-cloud fills with commit 8. The nightly list ran one rebase before the final tip; the rebases since had no conflicts.

**New tests:** two plan requests captured from the `38_gramercy` fill, where a rebalance must stash trays only after the car has crossed their waypoint (`insert_job_tests`); moving and copying a `Dag` (`event_dag_tests`); the carry duration for a reversed pickup (`agv_costs_tests`); an AGV on a node whose id aliases a bay's (`bays_tests`); a lift ordering that would cycle; the ordering passes on hand-built DAGs, including a pickup ordered after a tray on its route at a normal and at a 32-bit node id (`agv_move_ordering_tests`); the events `AssignAgvs` adds, the input left unchanged after a success and after a failure, the returned maps, storing the plan, and the failures for no assignable AGV, a missing destination and an arrival on an idle AGV (`agv_assignment_plan_tests`). Every stage test also checks that the stage leaves its input unchanged.

Refs: SW2-1205
