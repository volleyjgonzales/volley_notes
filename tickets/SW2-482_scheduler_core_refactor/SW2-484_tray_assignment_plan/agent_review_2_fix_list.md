# Fix list from the second review round (2026-12-12)

Sources: Codex reviews 3 and 4 (this folder), then a Fable and an Opus agent that checked every Codex finding against the code at `0c9503c5d`. Neither found a correctness bug on the default path, and neither found a big change. Jon's stance: fix inside the two PRs unless the change is big.

Paths are relative to `src/planner/scheduler`. `ta.cpp` = `src/task_planning/tray_assignment/tray_assignment.cpp`, `agv.cpp` = `src/task_planning/agv_assignment/agv_assignment.cpp`.

## PR 1 (#1153)

| Id | Fix | Folds into |
|---|---|---|
| B | `RecordTransitionOccupancy` (`ta.cpp` ~271): return an error for an unknown bay or VECS id instead of throwing. Check `services.layout.GetBayInboundHeading(bay_id).has_value()` before `MakeBayInboundPose`; bind `GetNodeById(id)` and check it. Errors: `"Unknown bay in {}"` / `"Unknown VECS in {}"` with `event->ToString()`. Test `RejectsTransitionOfUnknownBay` (generalise `MakeBay2068Transition` to take a bay id): error text, context unchanged. | commit 2 or 3 (code), commit 5 (test) |
| C | `AssignDestinationAndUnblockingMoves` (`ta.cpp` ~288): the caller (~456) casts once with `std::dynamic_pointer_cast<TrayMove>`, returns `"Expected a tray move, got {}"` on null, and passes the `TrayMove`; delete the dead tray-id check and its duplicate message (~292-294). | commit 2 or 3 |
| D | `OrdersMoveAfterPriorOccupantsInVertexOrder`: make it independent of hash-set order. Build the three transitions once; one context adds them in logical order, a second adds them in reverse with `AddDependency` keeping the logical chain; assert ascending parent vertices in both. (A local mutation run on 2026-12-11 failed 12 of 12 with the sort removed, so today's test does catch it on this machine; this makes it certain.) | commit 5 |
| E | Test helper `test/include/scheduler/test/task_planning/tray_assignment.hpp`: guard null events before `->ToString()` in the failure messages (first events, last events, evictions) with `ADD_FAILURE()` and `continue`. | commit 5 |
| F | `RepeatsSamePlanForSameInput`: add each vertex's parents in `GetParents` order to `PlanStructure`, so parent order is compared. | commit 5 |
| G | Tray `ValidateAssignedPlan`: each input event resolves to a distinct plan event, and every input edge survives (`HasDependency(resolved_parent, resolved_child)`), error `"Assigned plan is missing an input dependency: {} -> {}"`. Test `RejectsRemovedInputDependency`. | commit 3 (code), commit 5 (test) |
| H | Stage test where assignment itself creates an eviction: fixture `5675_pecos_combined/busy_garage_car_in_bay_7_agv_on_charger_14` (as `tray_agv_eviction_tests.cpp:34`), blank-destination move of the empty tray; assert one eviction, it is the AGV's last event, `HasDependency(eviction, root_move)`, `ExpectValidAssignedPlan`. | commit 5 |
| A | Fold only, no new edit: the `.has_value()` and single-`std::format` form of the two tray blocks in `scheduler.cpp` (~185-194) arrives in PR 2's commit; move those hunks into commit 3, which introduces the lines. | commit 3 |
| M | Reword commit 5: "first events and evictions that describe the graph, last events that are in it". | commit 5 message |

## PR 2 (SW2-1461)

| Id | Fix |
|---|---|
| I | `ValidatePlanEvents(const EventDag&, const DiscreteGarageState& initial_state)` in `validation.cpp`, called from both stages' `ValidateAssignedPlan`: no null event; a `TrayMove` has a tray id the state knows and a destination; an `AgvMove` names an AGV the state knows. Guard the job index in `BuildActionGraph` (`action_graph.cpp` ~461). Tests: `RejectsTrayMoveWithoutTray` in `agv_assignment_plan_tests.cpp`; one injected tray solver in `planning_solvers_tests.cpp` whose bad plan yields a response starting `"Failed tray assignments: "`. |
| J | AGV `ValidateAssignedPlan` (`agv.cpp` ~619): require every input event in the plan (copy the tray loop). `RebindsLastEventAfterVertexRemoval` becomes `RejectsRemovedInputEvent`. |
| K | `scheduler_ros_tests.cpp` ~99-113: assert `Unknown tray assignment solver "no_such_solver"` and the AGV equivalent; add `StartsWithExplicitDefaultSolvers`. |
| L | Nits: one `kDefaultSolverName` in `solver_names.hpp` used by both name tables and both ROS declarations; `tray_assignment_solver_or` / `agv_assignment_solver_or`; drop unused `<cstddef>` in `planning_solvers_tests.cpp`; `InjectedAgvSolverThatAssignsNothingFailsAllJobs` -> `FailsJobsOnUnassignedMove`, `FailsToStoreTrayMoveWithoutAgv` -> `RejectsMoveWithoutAgv`; put the two factory tests into the existing `tray_assignment_tests` / `agv_assignment_tests` CMake lists. |

## Not doing

- Edge added to the context after assignment (Codex): nothing runs between solve and store.
- "Helper snapshots the input after assignment" (Codex): the input is const and the helper runs before the store.
- Viewer `name` guard (Codex): `data["edges"]` was unguarded before too.
- Quoted includes in `scheduler_ros.*`: the files use angle brackets throughout.
- AGV-side edge preservation by reachability: touches planning time; leave.
- Shared `CopyInputPlan` / `ResolveEvent` / `AddChainedEvent` between the two stages: cross-module, already named as a follow-up in the PR.
