# PR 2 text for SW2-1461 (posted on #1155, 2026-12-12)

Title: `[SW2-1461] Run tray and AGV assignment through injectable solvers`

Stacked on #1153; review that one first. This PR is the last commit.

# What

Tray assignment and AGV assignment each get a `Solver` interface with one `Solve(services, input, logger)` method, a `DefaultSolver` that calls today's stage function, and a factory that builds a solver from a name. `Scheduler` takes both solvers in a `PlanningSolvers` struct. The scheduler node picks them from two new parameters.

# Why

A second solver for either stage becomes one name, one enumerator and one `case`, selected in `params.yaml` with no change to `Scheduler`. Tests can inject a solver, which is how the new tests check that `Plan()` reports a solver's error and fails every pending job.

# Design

- **Per stage:** `solver.hpp` (`Solver`, `DefaultSolver`) and `solver_factory.hpp` (`SolverKind`, `ParseSolverKind(name)`, `MakeSolver(kind)`), in the stage's library.
- **`PlanningSolvers`:** the two solvers `Scheduler` runs; defaults to the default solvers. `MakePlanningSolvers(kinds)` builds it from the parsed parameters.
- **Parameters:** `scheduler.tray_assignment_solver` and `scheduler.agv_assignment_solver`, both `"default"` when unset. An unknown name stops the node at startup with the list of valid names.
- **Solver parameters:** none yet. A solver that needs them takes them in its constructor.
- **Checks on a solver's output:** because a solver can now come from outside the stage, both stores validate the returned events before writing them (`ValidatePlanEvents`). `validation.cpp` moves to the `scheduler_utils` library so both stage libraries can call it.

# Behaviour changes

Plans are unchanged: each stage has one solver, and it calls the same function as before. Four things are new:

- **Two optional parameters**, listed above. Existing parameter files keep working.
- **Startup error** on an unknown solver name, for example: `Unknown tray assignment solver "foo"; valid: default`.
- **`Scheduler` constructor** takes a trailing `PlanningSolvers` and throws `std::invalid_argument` on a null solver.
- **Rejected solver output.** A plan with a null event, a tray move without a known tray and a destination, an AGV move for an unknown AGV, or a missing input event fails the jobs with an error. The default solvers do not produce such plans.

# Testing

Run in the devcontainer:

| What ran | Result |
|---|---|
| Build | ✅ 0 compiler warnings |
| clang-tidy on changed lines | ✅ 0 findings |
| `scheduler`, `planner_core`, `scheduler_advanced_tests` with `SCHEDULER_CHECK_RECORDINGS=1` | ✅ pass |
| `planner_core` and `scheduler` tests under ASan and UBSan | ✅ pass, no reports |
| 12-hour 1-AGV fill of `5675_pecos_all` | ✅ pass |
| Nightly test list run locally (17 fill and drain tests) | ✅ 17 pass |
| Sim-in-cloud fills of `5675_pecos_all` (7 cases) | ✅ 7 pass, all inserts completed |

The sanitizer, fill, nightly and sim runs were done before the last review fixes, which added the checks on a solver's output.

Refs: SW2-1461
