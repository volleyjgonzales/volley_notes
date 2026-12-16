# Implement: two-layer swap interfaces on top of `jmg/tray-move-decisions`

The owner approved this design (your rounds 1-2 plus an independent review). Implement it in THIS worktree as
uncommitted edits. Do not commit. Builds/tests only in your own scratch area in the container, as before;
never modify `/home/jon-gonzales/volley`.

## Design (function types, no classes, no factory, no ROS parameter)
Layer 1, stage:
- `tray_assignment::AssignTraysFn`, `agv_assignment::AssignAgvsFn`: `std::function` of the existing stage
  signature. `struct AssignmentStageFns { assign_trays_fn = AssignTrays; assign_agvs_fn = AssignAgvs; }` passed
  to the `Scheduler` constructor (defaulted), used at the two call sites in `Scheduler::Plan`. An empty
  callable is rejected at construction.
Layer 2, decisions (knobs of the default strategies only):
- AGV: `SolveAgvTrayMoveMatchingFn` (problem -> `Expected<AgvTrayMoveMatching>`), default
  `SolveAgvTrayMoveMatching`; `ValidateAgvTrayMoveMatching(problem, matching)` (forced pairs kept, each AGV and
  move at most once, only pairs with a cost) applied to whatever the function returns before binding.
  `struct AgvDecisionFns`; default strategy takes it; `AssignAgvs(services, input, logger)` keeps working and
  uses defaults; `MakeAssignAgvsFn(AgvDecisionFns)` builds a stage function.
- Tray: `ChooseEmptyTrayFn` (default `ChooseEmptyTray`) and a parking decision (default today's behaviour),
  in `struct TrayDecisionFns`; `MakeAssignTraysFn(TrayDecisionFns)`.
- SHARED, the owner's explicit choice: the tray decisions must be the same object for every caller, not only
  the tray stage. Today `ChooseEmptyTray` is also called from `job_expansion.cpp` (~649) and
  `FindTrayParkingPlan` from `job_expansion.cpp` (~501, ~602), `root_path.cpp` (~155), `agv_eviction.cpp`
  (~90, ~239) and recursively in `blocking_trays.cpp`. One swap must change the answer at every call site that
  is the same DECISION (job expansion's feasibility prediction must agree with what the stage will do).
  You decide the cleanest mechanism and the exact seam (`FindTrayParkingPlan` vs `ChooseTrayParkingPlan`, or
  both), and where the struct is held (note `garage_services.hpp` is included by the tray headers, so mind
  include cycles). Recursion inside the default search that is part of the default algorithm may stay direct;
  say which call sites you routed through the seam and which you left, and why.
- Prescribed routing (`PlanTrayRoute`) stays fixed.

## Tests (each seam must be proven real)
- Stage: port from `origin/jmg/SW2-1461/assignment-solver-interface:src/planner/scheduler/test/src/stages/planning_solvers_tests.cpp`
  the four Plan-level cases as lambdas (injected tray stage failure fails all jobs; injected AGV stage failure
  fails all jobs; blank tray move rejected; unassigned move rejected); empty callable rejected; pass-through
  lambda equals default.
- AGV: a function that swaps the pairs on a 2x2 changes the assigned AGV ids; one that drops a forced pair or
  returns an out-of-range/duplicate pair is rejected by the validator.
- Tray: an injected empty-tray chooser and an injected parking decision each change the emitted destination on
  a hand-built plan and the plan still stores; an error propagates; a test that job expansion and the stage
  call the SAME injected function.
- Defaults: scheduler tests pass with `SCHEDULER_CHECK_RECORDINGS=1` exactly as on the base commit (no
  recording changes).

## Constraints
- Smallest correct change; behaviour identical by default.
- House style: verb-first function names; callables `..._fn`, callback types named by role; booleans
  `is_`/`has_`; no bool function arguments; required borrowed members are const references with deleted
  copy/move assignment; designated initialisers end with a trailing comma; no `*optional` (use `.value()` or
  `->` inside a short checking `if`); one `std::format`/LOG call per message; no comments unless the code
  cannot say it, never tickets/history; clang-format the touched files; follow `.clang-tidy` naming.
- Keep the work splittable into three commits by hunk: (1) stage functions on the scheduler + ported tests,
  (2) tray decisions shared, (3) AGV round matching + validator. Tell me which files belong to which.

## Report (under 500 words)
Files per commit, the declarations as implemented, which parking/empty-tray call sites go through the seam,
build warnings, test counts with the recordings check, anything you could not do or are unsure about.
