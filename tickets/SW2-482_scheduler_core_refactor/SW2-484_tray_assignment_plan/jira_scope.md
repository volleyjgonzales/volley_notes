# Jira texts for the two PRs (posted 2026-12-11: SW2-484 updated, SW2-1461 created)

One ticket per PR (Jon, 2026-12-11). Proposed mapping: PR 1 (#1153) keeps SW2-484, rescoped; PR 2 gets a new ticket under the epic SW2-482.

---

## SW2-484 (existing; PR #1153): new summary and description

Summary: `Return the assigned plan from tray assignment`

## Objective

One of the goals of this epic is one algorithm for planning tray moves across job types. As a first step, make tray assignment a function from a read-only input to a returned plan, in its own library, so it can be tested without a scheduler and later run behind a solver interface (SW2-1461).

## Scope

* `AssignTrays(services, input, logger)` takes a const `Input` and returns an `AssignedPlan`; `MakeInput` and `StoreAssignedPlan` connect it to the plan context, the same way AGV assignment works (SW2-1205).
* The stage moves out of `Scheduler` into the `scheduler_tray_assignment` library (from SW2-1203). The legacy members are deleted.
* One behaviour fix: when several events occupied one pose, the order of a move's ordering edges followed pointer hashes and could differ between runs. They are added in event DAG vertex order.
* Re-record one `MoveJob` plan that was out of date on `main`.

## Definition of Done

* `Plan()` keeps its failure contract and the `"Failed tray assignments: "` prefix. A failed assignment leaves the plan context untouched.
* Tray assignment is tested on hand-built plans without a `Scheduler`: a clear move, a blank destination, a blank tray, a blocker on the path, a bay transition before a move into the bay, and two runs on the same input giving equal plans.
* The recorded scenarios are identical, except the re-recorded one.
* `scheduler`, `scheduler_advanced_tests` and `planner_core` tests pass. Tidy is clean.

## Changed from the original ticket

* The boundary is the event DAG in and a plan out, not plain data by id. Since the ticket was written the stage gained eviction moves, AGV moves as steps and a cycle check against the DAG; the by-id boundary is deferred to the whole-scheduler formulation.
* The `Solver` class, its injection and the fake-solver test move to SW2-1461.
* The second fix (a move without a destination not registering its occupancy) was already done before this ticket; a test confirms it.

## Out of scope

* The solver interface and factories (SW2-1461).
* A second solver, and the benchmarks (SW2-487).

---

## SW2-1461 (PR 2): Task under epic SW2-482

Summary: `Run tray and AGV assignment through selectable solvers`

## Objective

Let another tray assignment or AGV assignment algorithm be added and selected without changing `Scheduler`, so solvers can be tried against the same tests and benchmarks (SW2-487).

## Scope

* Per stage, a `Solver` interface with one `Solve(services, input, logger)` method and a `DefaultSolver` that calls today's stage function (SW2-484 for trays, SW2-1205 for AGVs).
* Per stage, a factory: `SolverKind`, `ParseSolverKind(name)` and `MakeSolver(kind)`.
* `Scheduler` takes its solvers in a `PlanningSolvers` constructor parameter and rejects a null solver.
* The scheduler node reads `scheduler.tray_assignment_solver` and `scheduler.agv_assignment_solver`, both `"default"` when unset, and fails at startup on an unknown name.

## Definition of Done

* A fake solver injected in a test shows its error reported by `Plan()` and every pending job failed, for both stages.
* The factories and the two parameters are tested, including the startup error for an unknown name.
* Recorded scenarios are identical.
* `scheduler`, `scheduler_advanced_tests` and `planner_core` tests pass. Tidy is clean.

## Out of scope

* A second solver for either stage, and the benchmarks (SW2-487).
* Per-solver parameters: a solver that needs them takes them in its constructor.
* A solver interface for the whole scheduler.
