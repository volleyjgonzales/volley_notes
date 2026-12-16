For the default single-pass pipeline, the DAG copy and tray pointer rebinding appear to preserve the old behavior apart from the intended failure isolation and edge ordering. The new solver seam can accept plans that drop required work or fail outside the normal error path. The devcontainer and clangd were unavailable, so I used source search and did not run the ROS2 tests.

Full review comments:

- [P2] Reject tray plans that drop required input events — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:491-496
  **Bug.** `StoreAssignedPlan` checks only entries the solver returns in `last_event_by_entity`. If a solver drops an input event and its map entry, the check passes; an empty successful result can erase an expanded insert and leave it reported as executing with no actions. Before changing `ctx`, verify that every input event resolves to a vertex in the returned DAG, and test rejection with both the event and its index entry removed. The [tray solver contract](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/SW2-484_tray_assignment_plan/plan.md#L103-L106) requires preserving input events.

- [P2] Reject incomplete AGV assignments before motion planning — /home/jon-gonzales/volley/src/planner/scheduler/src/scheduler.cpp:192-195
  **Bug.** An injected AGV solver can return the tray DAG unchanged as a successful result. `agv_assignment::StoreAssignedPlan` accepts that DAG, and `ValidateEventSequence` checks tray IDs and destinations but not AGV IDs. Motion planning then calls `GetAgvId().value()` on the unassigned move in `event_trajectory_planner.cpp:654`. Reject any successful AGV result with an unset or unknown AGV ID on a tray move, and add a passthrough-solver regression test.

- [P2] Reject null solvers when constructing the scheduler — /home/jon-gonzales/volley/src/planner/scheduler/src/scheduler.cpp:102-104
  **Bug.** Moving `PlanningSolvers` into the scheduler correctly transfers ownership, but an explicitly null field or a reused moved-from configuration bypasses the member defaults. The next request that reaches assignment dereferences a null pointer. Reject null entries in the constructor with a stage-specific error, or define null as selecting the default and normalize both fields there.

- [P2] Report a null last-event entry without dereferencing it — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:492-495
  **Bug.** A solver can leave a null value in `last_event_by_entity`, for example by default-inserting an entry. When the DAG does not contain that value, the rejection path itself dereferences it through `event->ToString()`. Check for null explicitly and report the entity key, then verify that a rejected store leaves the context unchanged.

- [P2] Validate eviction events before handing them to AGV assignment — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:497-502
  **Bug.** If an injected tray solver lists a bay transition or an AGV lift change as an eviction, the store accepts it. AGV assignment then casts the former to `AgvMove` in `CopyInputPlan` or calls `SetSourcePose` on the latter in `ApplyNonTrayEvent`; both can throw. At store time, require every eviction to be a DAG member and an AGV pose move.

- [P3] Preserve existing eviction markers or reject a second tray pass — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:499-502
  **Should-fix.** For a context that already contains tray assignment output, the old in-place stage retained its eviction markers. The new stage copies the AGV move vertices but starts with an empty `agv_evictions` set, then overwrites the context set. AGV assignment consequently treats those moves as ordinary moves and no longer rebases their source poses. The normal pipeline starts fresh; either copy and remap the existing markers or enforce a fresh-context precondition instead of silently dropping them.

- [P3] State the borrow and mutation contract on both solver interfaces — /home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/tray_assignment/solver.hpp:20-21
  **Should-fix.** Both call sites pass a temporary `Input` to a solver that outlives the request. An implementation that caches the input or its references can outlive `PlanContext`, and `const Input&` still exposes mutable events through `EventDag::GetEvent`. State on both `Solve` declarations that request data is borrowed for the duration of the call and that solvers must clone any event they modify. This makes the existing [copy-on-entry contract](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/SW2-484_tray_assignment_plan/plan.md#L76-L82) visible to authors of replacement solvers.

- [P3] Name the charger search for the eligibility it checks — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:89-90
  **Nit.** `FindFreeChargers` suggests collision-free chargers, but its delegate defines unoccupied as having no AGV on the charger node and returns candidates in travel-time order. Use `FindEligibleChargersByTravelTime` to distinguish this filtered search from a collision check, following the [shared-vocabulary rule](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/review_rules.md#L75-L77).

- [P3] Require occupancy when committing a root tray move — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:229-232
  **Should-fix.** Both callers pass a populated `RootOccupancy`. The optional advertises a mode that commits a root move without ordering or recording its occupancy, even though no caller uses that mode. Take `const RootOccupancy&` and remove the conditional, as specified in the [tray-assignment plan](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/SW2-484_tray_assignment_plan/plan.md#L115-L117).

- [P3] Return only the result from the tray stage test helper — /home/jon-gonzales/volley/src/planner/scheduler/test/include/scheduler/test/task_planning/tray_assignment.hpp:22-32
  **Should-fix.** Every caller of `AssignTraysAndStore` reads only `.result`; none uses `PlanEvent`. The helper still allocates and fills a pointer map on success and fills an identity map on failure. Return `stdx::Result` directly and keep the input immutability assertions; the map is useful in the AGV helper because its tests actually inspect mapped events.

- [P3] Check that every moved tray has a first event — /home/jon-gonzales/volley/src/planner/scheduler/test/include/scheduler/test/task_planning/tray_assignment.hpp:105-108
  **Should-fix.** `ExpectFirstEventsByTray` iterates only entries the solver supplied, so it accepts an empty map and accepts an entry that is unordered relative to another move of the same tray. `OrderPickupAfterBlockingTrays` relies on this map and skips the pickup dependency if a tray is absent. Derive the moved tray IDs from the DAG, require an entry for each, and assert that its first event precedes all other moves of that tray. This covers the [returned-plan invariant](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/SW2-484_tray_assignment_plan/plan.md#L103-L106).

- [P3] Test blocker edge insertion order before sorting the snapshot — /home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:170-175
  **Should-fix.** `DescribePlan` sorts the edges, so the repeatability test cannot detect the exact behavior changed in the first commit: different insertion orders for the same blocker edges. Add a fixture with multiple prior occupants in one blocker query and assert their relative parent order by DAG vertex without sorting the observed result. Keep the canonical comparison if you also want the broader [determinism check](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/review_rules.md#L186-L187).

- [P3] Exercise failure after a tray move has been assigned — /home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:201-208
  **Should-fix.** The single event in `LeavesInputUntouchedOnFailure` fails in root-path search, before any tray assignment is written, and `AddEvent` leaves the last-event index empty. The test can therefore pass even if earlier successful moves would leak changes on a later error. Put a resolvable move with a blank field before the failing event, index it with `AddChainedEvent` where applicable, and assert both the specific later error and the unchanged input.

- [P3] Give the empty-tray test a loaded alternative — /home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:303-307
  **Should-fix.** All trays in `kTrayAtP2066State` are empty, so `FillsBlankTrayWithEmptyTray` passes even if the solver never checks for a payload. Use a fixture with an otherwise eligible loaded tray that would be preferred without the empty-tray filter, and assert that the empty candidate is selected.

- [P3] Exercise failure propagation with multiple expanded jobs — /home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:58-61
  **Should-fix.** Both `FailsAllJobs` tests submit exactly one job. They verify the stage-specific error but would still pass if `fail_all_jobs` handled only the first expanded job. Submit two independently expandable jobs and assert the injected error and non-retryable status for both GUIDs.

- [P3] Consolidate the tray test setup helpers — /home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:86-99
  **Nit.** `MakeCaseTrayMove` repeats the setters in `MakeMove`, and `Assign` repeats the service and logger setup in `AssignInput`. Use `MoveSpec` in `TrayMoveCase` and route every assignment through one helper. Rename `P2066Pose` and `BayPose` to `MakeP2066Pose` and `MakeBay2068Pose` if those helpers stay, so they describe what they construct.

- [P3] Mark the fixture accessors nodiscard — /home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:50-51
  **Nit.** `GetSuccessfulCases`, `GetFailingCase`, and `GetGarage` all return values meant to be consumed. Add `[[nodiscard]]` to the accessors that remain after test setup cleanup, per the [value-returning function rule](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/review_rules.md#L58-L60).

- [P3] Use explicit optional access in tray assignment — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:279-284
  **Nit.** `RecordTransitionOccupancy` checks `.has_value()` but then dereferences `transition_pose`. Use `.value()` there and use `.has_value()` for the optional `events`, tray ID, and destination checks in `AssignTrays`, in line with the [optional-access rule](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/review_rules.md#L58-L60).

- [P3] Format assignment error messages consistently — /home/jon-gonzales/volley/src/planner/scheduler/src/scheduler.cpp:174-183
  **Nit.** The new assignment failure branches concatenate the stage prefix with the error, while this file already uses `std::format` for motion-planning failures. Use one `std::format` call for each response message and `.has_value()` for both solver-result checks so the tray and AGV paths follow the same pattern and the [message-formatting rule](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/review_rules.md#L165-L167).

- [P3] Add the trailing comma to the parking hooks initializer — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:313-319
  **Nit.** The multiline `ParkingHooks` designated initializer ends with `.logger = logger};`. Add the trailing comma and put `};` on its own line, matching the requested initializer style.

- [P3] Remove unused includes from the moved tray stage — /home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:11-17
  **Nit.** The extracted file does not directly use declarations from `discrete_garage_state_utils.hpp`, `discrete_payload_state.hpp`, `motion_planner/interval.hpp`, or `motion_planner/static_path_planning.hpp`. Remove those includes and retain the headers for the types and functions the stage actually names, per [include what you use](/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/review_rules.md#L67-L69).
