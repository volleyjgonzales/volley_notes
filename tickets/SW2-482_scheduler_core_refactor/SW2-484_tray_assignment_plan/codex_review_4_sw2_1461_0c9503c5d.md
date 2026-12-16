## Findings

**[P2] Reject incomplete solver output before the next stage — [agv_assignment.cpp:625](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp:625)**  
An injected AGV solver can return a tray move with an AGV ID and no tray ID. The store accepts it, `TrayMove::ApplyTo` treats it as a no-op, and `ValidateEventSequence` throws on `GetTrayId().value()` instead of returning a failed-job response. Validate non-null events, in-range job indices, and the tray fields required at each stage before committing either result. Add an injected-result test that checks the stage error reaches the response. [Pre-motion validation](/home/jon-gonzales/volley/src/planner/scheduler/src/validation.cpp:91)

**[P2] Preserve input job events during AGV assignment — [agv_assignment.cpp:620](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp:620)**  
The store checks only the last event for each entity. An injected solver can drop an earlier move for the same AGV and still pass storage, and `Plan` marks every expanded job executing if the remaining graph plans successfully. Require each input job event to survive as itself or a distinct replacement for the same job. Keep the vertex-renumbering test by having it remove a solver-added event. [Job status update](/home/jon-gonzales/volley/src/planner/scheduler/src/scheduler.cpp:246) · [Vertex-removal test](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/agv_assignment/agv_assignment_plan_tests.cpp:152)

**[P3] Make the ROS tests distinguish the two parameter keys — [scheduler_ros_tests.cpp:99](/home/jon-gonzales/volley/src/planner/scheduler/test/src/scheduler_ros_tests.cpp:99)**  
Swapping the two keys in `LoadParameters` would pass both rejection tests because their assertions accept either stage’s diagnostic. Assert the stage-specific error in each case, and add a startup case that explicitly sets both parameters to `default` alongside the existing omitted-parameter case.

**[P3] Share the default name between parsing and ROS declaration — [scheduler_ros.cpp:184](/home/jon-gonzales/volley/src/planner/scheduler/src/scheduler_ros.cpp:184)**  
Each factory owns the name-to-kind mapping, while ROS independently supplies the literal `"default"` for each stage. Define the default name alongside each factory’s default kind and reuse it in the name table and ROS declaration. Name the parse results `tray_assignment_solver_or` and `agv_assignment_solver_or` so they read as `Expected` values.

**[P3] Apply the include and test naming rules to the new code — [planning_solvers_tests.cpp:4](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:4)**  
Remove unused `<cstddef>` and use quoted includes for the scheduler headers added in the ROS source and header. Shorten the two overlong test names to `RejectsUnassignedTrayMove` and `RejectsMoveWithoutAgv`, and add `[[nodiscard]]` to `LoadParameters` while touching its declaration. [ROS source](/home/jon-gonzales/volley/src/planner/scheduler/src/scheduler_ros.cpp:13) · [ROS header](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/scheduler_ros.hpp:32) · [Store test](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/agv_assignment/agv_assignment_plan_tests.cpp:198)

**[P3] Qualify the commit’s solver-extension and job-failure claims — [planning_solvers.cpp:5](/home/jon-gonzales/volley/src/planner/scheduler/src/planning_solvers.cpp:5)**  
The name, enumerator, and switch-case recipe covers a solver that needs no additional ROS configuration. Say that solver-specific ROS options also need parameter-loading and factory wiring. Describe the failure test as covering every job that reached assignment, since jobs rejected during expansion already have their own error and retry status. [Assignment failure handling](/home/jon-gonzales/volley/src/planner/scheduler/src/scheduler.cpp:157)

No CMake linkage or package dependency findings.

## Added comments

Paths in the table are relative to `src/planner/scheduler`, except for the launcher YAML. All 26 added comment lines are listed. CMake and Python added none.

| File and line | Verdict |
|---|---|
| [launcher/params/params.yaml:89](/home/jon-gonzales/volley/src/launcher/params/params.yaml:89) | Remove. The key and value already say this, and the parser lists valid names. |
| [launcher/params/params.yaml:90](/home/jon-gonzales/volley/src/launcher/params/params.yaml:90) | Remove. The key and value already say this, and the parser lists valid names. |
| [include/scheduler/planning_solvers.hpp:28](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/planning_solvers.hpp:28) | Keep. Matches the namespace-closing convention. |
| [include/scheduler/task_planning/agv_assignment/solver.hpp:20](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/agv_assignment/solver.hpp:20) | Trim to `/// Borrow input for the call and clone shared events before editing.` |
| [include/scheduler/task_planning/agv_assignment/solver.hpp:33](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/agv_assignment/solver.hpp:33) | Keep. Matches the namespace-closing convention. |
| [include/scheduler/task_planning/agv_assignment/solver_factory.hpp:22](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/agv_assignment/solver_factory.hpp:22) | Keep. Matches the namespace-closing convention. |
| [include/scheduler/task_planning/solver_names.hpp:28](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/solver_names.hpp:28) | Remove. The call sites and diagnostic show how `stage` is used. |
| [include/scheduler/task_planning/solver_names.hpp:40](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/solver_names.hpp:40) | Keep. Matches the namespace-closing convention. |
| [include/scheduler/task_planning/tray_assignment/solver.hpp:20](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/tray_assignment/solver.hpp:20) | Trim to `/// Borrow input for the call and clone shared events before editing.` |
| [include/scheduler/task_planning/tray_assignment/solver.hpp:33](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/tray_assignment/solver.hpp:33) | Keep. Matches the namespace-closing convention. |
| [include/scheduler/task_planning/tray_assignment/solver_factory.hpp:22](/home/jon-gonzales/volley/src/planner/scheduler/include/scheduler/task_planning/tray_assignment/solver_factory.hpp:22) | Keep. Matches the namespace-closing convention. |
| [src/planning_solvers.cpp:12](/home/jon-gonzales/volley/src/planner/scheduler/src/planning_solvers.cpp:12) | Keep. Matches the namespace-closing convention. |
| [src/task_planning/agv_assignment/solver_factory.cpp:15](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/solver_factory.cpp:15) | Keep. Marks the end of the anonymous namespace. |
| [src/task_planning/agv_assignment/solver_factory.cpp:29](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/agv_assignment/solver_factory.cpp:29) | Keep. Matches the namespace-closing convention. |
| [src/task_planning/tray_assignment/solver_factory.cpp:15](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/solver_factory.cpp:15) | Keep. Marks the end of the anonymous namespace. |
| [src/task_planning/tray_assignment/solver_factory.cpp:29](/home/jon-gonzales/volley/src/planner/scheduler/src/task_planning/tray_assignment/solver_factory.cpp:29) | Keep. Matches the namespace-closing convention. |
| [test/src/stages/planning_solvers_tests.cpp:42](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:42) | Remove both commented-out parameter names. |
| [test/src/stages/planning_solvers_tests.cpp:43](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:43) | Remove the commented-out `logger` name. |
| [test/src/stages/planning_solvers_tests.cpp:51](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:51) | Remove both commented-out parameter names. |
| [test/src/stages/planning_solvers_tests.cpp:52](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:52) | Remove the commented-out `logger` name. |
| [test/src/stages/planning_solvers_tests.cpp:60](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:60) | Remove the commented-out `services` name. |
| [test/src/stages/planning_solvers_tests.cpp:61](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:61) | Remove the commented-out `logger` name. |
| [test/src/stages/planning_solvers_tests.cpp:123](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:123) | Keep. Marks the end of the anonymous namespace. |
| [test/src/stages/planning_solvers_tests.cpp:172](/home/jon-gonzales/volley/src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp:172) | Keep. Matches the namespace-closing convention. |
| [test/src/task_planning/agv_assignment/agv_solver_factory_tests.cpp:31](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/agv_assignment/agv_solver_factory_tests.cpp:31) | Keep. Matches the namespace-closing convention. |
| [test/src/task_planning/tray_assignment/tray_solver_factory_tests.cpp:31](/home/jon-gonzales/volley/src/planner/scheduler/test/src/task_planning/tray_assignment/tray_solver_factory_tests.cpp:31) | Keep. Matches the namespace-closing convention. |

## Verdict

**Not ready for human review.**

1. Validate the event fields each stage hands to the next.
2. Preserve input job events through AGV assignment and test removal of a non-last event.
3. Make the ROS tests catch a swap of the parameter keys.