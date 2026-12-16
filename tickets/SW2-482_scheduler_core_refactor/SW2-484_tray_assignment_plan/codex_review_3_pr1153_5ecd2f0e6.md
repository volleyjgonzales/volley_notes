Reviewed `main..5ecd2f0e6` and all seven commit messages. No files changed, and no builds or tests ran. No P1 findings.

## Findings

**[P2] Store can silently drop an input dependency — [tray_assignment.cpp:377](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:377)**

`StoreAssignedPlan` checks that the current context’s events are present in the result, then replaces the graph. Adding an edge between two existing events after `AssignTrays` returns passes that check and loses the edge at store time. Check that the result preserves each input event at its vertex and every current input edge before moving any fields, and add a test that verifies a rejected store leaves the context intact.

**[P2] Unknown transition IDs escape the assignment error path — [tray_assignment.cpp:275](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:275)**

An unknown bay ID throws through `MakeBayInboundPose`, and an unknown VECS ID throws through `GetNodeById(...).value()`. These unchecked lookups carry over from the member implementation into the standalone `Expected<AssignedPlan>` API. Check both lookups and return an error naming the transition and its ID.

**[P3] The prior-occupant test can pass with the sort removed — [tray_assignment_plan_tests.cpp:562](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:562)**

The test records the three transitions in vertex order, and the unordered blocker traversal can happen to return that same order. Give the ordering check an explicitly shuffled input, or arrange the integration fixture so the raw blocker order differs from vertex order and assert that precondition. The repeated-plan test at line 595 uses the same event objects on both calls, so it does not cover pointer-dependent ordering across independently built plans.

**[P3] Test metadata produced by an actual eviction — [tray_assignment_plan_tests.cpp:421](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:421)**

The second-pass test seeds an eviction, and the invariant helper checks only DAG membership for `last_event_by_entity`. Commit `b1c703465` overstates that check when it says the helper verifies “maps that describe the graph.” Use the existing Pecos eviction fixture with production keep-out masks and assert that assignment creates the eviction, updates the AGV’s last event, and orders the eviction before the tray move. Narrow the commit message to the invariants the helper actually checks.

**[P3] Make the invariant checks fail cleanly — [test/task_planning/tray_assignment.hpp:88](/home/jon-gonzales/volley/src/planner/scheduler/test/include/scheduler/test/task_planning/tray_assignment.hpp:88)**

The helper snapshots the input after assignment, so deleting an edge from both the input and output can pass its preservation check. Its map diagnostics also dereference a null event while trying to report a bad entry. Pass in a pre-assignment snapshot and guard event pointers before formatting them.

**[P3] Share entity chaining and tighten the move helper — [tray_assignment.cpp:82](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:82)**

`AddChainedEvent` duplicates `PlanContext::AddChainedEvent` and its last-event update. Put the operation over `EventDag` and the entity index in one shared implementation. At line 289, take a `TrayMove&` for destination assignment so the caller can pass the move it has already identified and the helper can drop the second cast.

**[P3] Apply the house style at the new boundary — [scheduler.cpp:175](/home/jon-gonzales/volley/src/planner/scheduler/src/scheduler.cpp:175)**

Use `.has_value()` for the new `Expected` and `Result` checks and one `std::format` for each tray-assignment failure message. Drop the unused `garage_node.hpp` include and forward-declare `PlanContext` and `GarageServices` in the public tray-assignment header. Shorten the new test names to five words or fewer, starting with `FailsToStoreEvictionThatIsNotAnAgvMove`, which can be `RejectsNonAgvEviction`.

**[P3] Preserve the viewer’s layout filter — [garage.py:125](/home/jon-gonzales/volley/src/planner/scheduler/tools/plan_viewer/garage.py:125)**

Commit `5ecd2f0e6` also drops the `name` guard, so a YAML file with `nodes` but no `name` or `edges` now reaches `data["edges"]` and raises `KeyError`. Keep the filename stem as the lookup key and preserve the existing layout filter. Update the `--layouts` help to say “filename stem.”

No CMake linkage findings or other unsupported commit-message claims.

## Comment list

Line numbers refer to `5ecd2f0e6`. The list includes comments carried over in the relocated C++ source.

| File and line | Verdict |
|---|---|
| [tray_assignment.hpp:54](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/tray_assignment/tray_assignment.hpp:54) | **Keep.** Identifies the closing namespace in the repository’s format. |
| [tray_assignment.cpp:205](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:205) | **Remove.** The pruning policy is already explained at the pruning call. |
| [tray_assignment.cpp:240](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:240) | **Trim to** `// A tray leaving a bay must wait for its transition.` |
| [tray_assignment.cpp:284](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:284) | **Trim to** `// Root moves query transitions with the generic tray collision ID.` |
| [tray_assignment.cpp:409](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:409) | **Keep.** Marks the end of the anonymous namespace before the public functions. |
| [tray_assignment.cpp:552](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp:552) | **Keep.** Identifies the closing namespace in the repository’s format. |
| [event_dag_snapshot.hpp:33](/home/jon-gonzales/volley/src/planner/scheduler/test/include/scheduler/test/task_planning/event_dag_snapshot.hpp:33) | **Keep.** Identifies the closing namespace in the repository’s format. |
| [test/task_planning/tray_assignment.hpp:155](/home/jon-gonzales/volley/src/planner/scheduler/test/include/scheduler/test/task_planning/tray_assignment.hpp:155) | **Keep.** Marks where `detail` ends before the public test helper. |
| [test/task_planning/tray_assignment.hpp:175](/home/jon-gonzales/volley/src/planner/scheduler/test/include/scheduler/test/task_planning/tray_assignment.hpp:175) | **Keep.** Identifies the closing namespace in the repository’s format. |
| [tray_assignment_plan_tests.cpp:242](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:242) | **Keep.** Marks the end of the fixture helpers before the tests. |
| [tray_assignment_plan_tests.cpp:635](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp:635) | **Keep.** Identifies the closing namespace in the repository’s format. |
| [garage.py:121](/home/jon-gonzales/volley/src/planner/scheduler/tools/plan_viewer/garage.py:121) | **Trim to** `"""Load layouts by filename stem to match initial-state folders."""` |

No added CMake or YAML comments.

## Verdict

**Not ready for human review.** The three things most worth doing are:

1. Reject a store that would discard a dependency.
2. Return assignment errors for unknown bay and VECS transition IDs.
3. Make the prior-occupant test reliably catch removal of the vertex sort.