# PR 1 text for SW2-484 (posted on #1153, 2026-12-12)

Title: `[SW2-484] Return the assigned plan from tray assignment`

# What

This PR refactors tray assignment to take a read-only input and return the assigned plan, instead of modifying the shared plan context in place. The stage now follows the same three-step interface as AGV assignment: `MakeInput(ctx)`, `AssignTrays(services, input, logger)` and `StoreAssignedPlan(std::move(plan), ctx)`. The implementation moves out of `Scheduler` into the `scheduler_tray_assignment` library.

# Why

- **Testability.** Tray assignment can be tested on a hand-built event DAG without constructing a `Scheduler`.
- **Failure handling.** A failed assignment leaves the caller's plan context unchanged.
- **Consistency.** `Plan()` calls tray assignment and AGV assignment in the same way.
- **Extensibility.** The function is the basis for the solver interface in the follow-up PR (SW2-1461).

# Commits

1. Fix: add a move's ordering edges to prior occupants in vertex order. The order previously depended on pointer hashes.
2. Convert `AssignTrays` and its helpers from `Scheduler` members to free functions.
3. `AssignTrays` takes a const `Input` and returns an `AssignedPlan`; `StoreAssignedPlan` checks the plan and writes it to the context.
4. Move the stage into the `scheduler_tray_assignment` library.
5. Add tests on hand-built plans.
6. Test fixes: re-record one out-of-date `MoveJob` plan and fix the test viewer's layout lookup.

# Behaviour changes

The scheduler produces the same plans as before; the recording in commit 6 was already out of date on `main`. Three differences are visible to callers:

- **Failed assignment.** The plan context is left unchanged. Previously, a failure could leave it partially modified.
- **Tray move objects.** The stage returns new tray move objects, so a pointer obtained before the stage no longer refers to the move in the plan.
- **Unknown bay or VECS.** A transition event for a bay or VECS that is not in the layout returns an error. Previously it threw.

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
| Scheduler test viewer | ✅ renders all 106 scenarios |

The sanitizer, fill, nightly and sim runs were done together with the follow-up PR's commit, before the last review fixes.

# Follow-ups

- The solver interface and factories for tray and AGV assignment (SW2-1461), in a PR stacked on this one.
- Shared helpers for the code that tray and AGV assignment now duplicate (copying the plan on entry, `ResolveEvent`, the test run helper).
- A plain-data interface that refers to moves by id, as the ticket originally proposed, is deferred to the whole-scheduler problem formulation.

Refs: SW2-484



