# PR text for SW2-1353 (posted as draft PR #1130 on 2026-12-04)

Title: `[SW2-1353] Move job expansion into a job_expansion module`

Branch `jmg/SW2-1353/job-expansion-module`, eight commits on `main` `735506e60`, tip `714d05a86`
(text below updated 2026-12-04 for Jon's review edits; PR body on GitHub matches; Testing table added 2026-12-05).

---

# What

Job expansion, the stage that turns each job into events in the plan's event DAG, becomes a module of free functions with its own library and tests, next to tray assignment. Review commit by commit:

1. **Bay and AGV travel helpers as free functions** in `scheduler_utils` (`bays.hpp`, `travel_duration.hpp`, `agv_chargers.hpp`).
2. **Request callbacks at construction.** `GarageRequestCallbacks` replaces the `SchedulerRos` friend declaration, and `Plan()` sends the bay-to-insert request itself.
3. **Expansion in free functions.** The `Expand*Job` members become file-local functions behind `ExpandJob`.
4. **Its own library.** `task_planning/job_expansion/` builds as the static `scheduler_job_expansion`, which never links the scheduler library.
5. **Module tests.** Six suites expand jobs through `ExpandJob` on recorded initial states, without a `Scheduler`.
6. **Insert fix** (below).
7. **`ExpandJob` returns an expanded copy** of a const plan, which `Plan()` adopts on success. Same cost as before: one context copy per job.
8. **Validation, motion planning and three helpers off `Scheduler`.** `ValidateEventSequence` and `PlanMotions` are free functions (`validation.hpp`, `motion_planning.hpp`). `Scheduler` keeps the entry points, tray and AGV assignment and the action graph. Job expansion's helpers are simplified: a tray move takes a `TrayMoveRequest`, and the nearest-charger lookup is shared with AGV standby.

# Why

The expansion functions used `Scheduler` only to read the garage services, the readiness ratio and the logger. As free functions they can be tested per job type without planning a whole request, and the module gets a boundary the include check of SW2-1204 can enforce.

# Behaviour changes

- **Insert from a bay that is already ready to retrieve** now plans. It always added a transition to retrieve, which such a bay rejects.
- **Insert orders its tray departure with the bay's events.** `insert`, then `transition bay to insert` on the same bay in one request now plans; it failed at AGV assignment before.
- **No client on `/central/transition_bay_to_retrieve`.** Nothing sent that request.
- **`printdags`** is read into `SchedulerParams`; the parameter and the toggle service are unchanged.
- **Failure text.** A retrieve whose tray could not be reparked afterwards now fails with "Failed tray repark after retrieve: …" in place of "Failed retrieve put-away check: …".

Everything else is behaviour-neutral: the recorded scenarios are identical on every commit, and the bay-to-insert and clean-garage requests go out at the same points.

# Renames

- `GetFirstSystemFloor` → `GetBayRetrieveFloorOrError`.
- `CheckRetrievedTraysCanLeaveBays` → `CheckRetrievedTraysCanBeReparked`.
- `is_agv_loaded` → `is_agv_carrying_tray` in the scheduler, `cost_functions` and `motion_planner`.
- Job expansion and bay rebalancing are in `volley::scheduler::task_planning`.

# Testing

Run in the devcontainer.

| Category | What ran | Result |
|---|---|---|
| Static analysis | `prek run --from-ref origin/main --to-ref HEAD` | ✅ passed |
| | Pylint and mypy on `plan_viewer/records.py` | ✅ no issues |
| | `tools/clang-tidy-diff-hook --base-ref=main` | ✅ 0 findings |
| Unit and scenario tests | `SCHEDULER_CHECK_RECORDINGS=1 colcon test` on `motion_planner`, `scheduler`, `scheduler_advanced_tests`, `planner_core`, `scenario`, `task_planner`, `common_ros`, `central`, `sim`, `system_tests` | ✅ 1036 tests, 0 failures, no recording changed |
| Nightly system tests, run locally | All 17 fill and drain tests on the Pecos layouts, `38_gramercy`, `550_w21st` and `175_e82nd` | ✅ 17/17, each inside its CI limit |
| Extra system tests | `5675_pecos_all` fill with 1 AGV, 12-hour sim limit | ✅ passed in 18 min |
| Sim-in-cloud v1 inputs, run locally | `5675_pecos_all` fills: 34, 35 and 36 trays with 1 and 2 AGVs, 34 trays with 3 AGVs | ✅ 7/7, every insert succeeded, 0 failed jobs |

With the bay chaining removed, `InsertBayOrdering.*` and five `InsertExpansion.*` tests fail.

**New tests:** the shared helpers (`utils/`), the requests `Plan()` sends (`stages/garage_request_callbacks_tests`), each job type's events, ordering edges and failure texts (`task_planning/job_expansion/`), and the insert's bay ordering through `Plan()` (`stages/insert_bay_ordering_tests`).

**Removed tests:** seven `Plan()`-level tests whose single job fails during expansion, with their scenario files. Each is now asserted at the expansion level with the same failure text.

**Left for their own tickets:**

- `MakeTransitionToRetrieve` falls back to floor 0 when a bay has no retrieve floor, where the other bay transitions fail.
- `ExpandAgvChargeJob` reads the state of the bay under the AGV through an unchecked optional.
- `ExpandChargePayloadJob` fails when the nearest open space has no charger; it does not search for one.

Refs: SW2-1353
