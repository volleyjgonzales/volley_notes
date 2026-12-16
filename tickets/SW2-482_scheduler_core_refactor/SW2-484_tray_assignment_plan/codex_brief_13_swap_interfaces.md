# Design task: swap interfaces for the scheduler's assignment decisions

Read-only round: do not edit files. You are designing; implementation comes after the owner agrees.

## Where things are
- This directory is a git worktree at `jmg/tray-move-decisions` (tip of a local stack:
  `jmg/SW2-484/tray-assignment-returned-plan` (PR 1) -> `jmg/SW2-1461/assignment-cleanup` ->
  `jmg/agv-round-problem` -> `jmg/tray-move-decisions`; `git log --oneline -6`, diff each step).
- Code: `src/planner/scheduler/{include/scheduler,src}/task_planning/agv_assignment/` (see
  `agv_tray_move_matching.hpp/.cpp`, `matching.cpp`, `bottleneck_assignment.hpp`) and
  `.../task_planning/tray_assignment/` (see `tray_assignment.cpp`: `MakeTrayParkingRequest`,
  `ChooseTrayParkingPlan` in `blocking_trays.hpp`, `PlanTrayRoute`, `TrayRoutePlan`, `ChooseEmptyTray` in
  `empty_tray.hpp`, `TrayDagWriter::Add...ToPlan`).
- History of the design discussion (read what you need):
  `/home/jon-gonzales/repos/volley_notes/tickets/SW2-482_scheduler_core_refactor/SW2-484_tray_assignment_plan/`
  (`pr2_design_final.md`, `codex_design_both_stages_r1.md`, `_r2.md`, `codex_review_5_solver_seam_design.md`).
  Earlier experiments behind narrower seams are on local branches `jmg/agv-lookahead-allocator` and
  `jmg/tray-stall-cost` (`git log`/`git show` them); they showed no measured gain and are parked.

## What the owner wants (his words, today)
"We still want to have an interface to swap algorithms; we don't need to have other algorithms prepared now
per se, but the interface should be ready so that we can. The interface probably doesn't need to be at the
stage level, probably lower, but not absent either."

Background: the first PR 2 had stage-level abstract `Solver` classes with factories and ROS parameters; that
was judged too wide (a second solver would repeat ~80% orchestration). The current stack instead names each
decision as plain data + a function, with no way to substitute one. That is now judged too little.

## Design the interfaces
For each stage, say which decisions get a swap interface and which do not, and for each interface give:
1. The exact C++ declaration (types, signature, header it lives in) and what the default implementation is
   (existing code, behaviour unchanged, recorded plans identical).
2. What an alternative algorithm would receive and return, with one concrete textbook example that fits it
   (name it; do not implement it) and one that does NOT fit and why. Be honest where a decision is inherently
   sequential/greedy and the interface only allows a different per-step rule.
3. Form: free-function type alias / `std::function` member in a small struct vs abstract base class. Pick one
   per interface and justify (testability, state, lifetime, house style below). The owner first imagined
   abstract base classes; do not choose them or reject them by default.
4. Wiring: where the chosen implementation is held and passed (e.g. a struct of decision functions on the
   stage input or on `GarageServices`), who constructs the default, and how a future second algorithm would
   be selected. No ROS parameter and no factory until there is a second algorithm, unless you argue otherwise.
5. Tests: what proves the interface is real (e.g. a test that injects a trivial alternative and sees it used)
   without adding production alternatives.
6. Commit plan on top of this stack: smallest sequence, each commit building and keeping recorded plans.

House style: functions start with a verb; callables are named `..._fn` and callback types are named by role;
booleans `is_`/`has_`; no bool function arguments (input struct); required borrowed members are const
references with deleted copy/move assignment; designated initialisers end with a trailing comma; comments
only where the code cannot say it; no reference to tickets or review history in code.

Also say what you would NOT make swappable and why, and name the weakest point of your own design.

Answer in under 900 words plus the declarations.
