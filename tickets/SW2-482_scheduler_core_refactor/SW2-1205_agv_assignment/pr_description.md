# PR text for SW2-1205 (draft, not posted)

Title: `[SW2-1205] Move AGV assignment into an agv_assignment module that returns its plan`

Branch `jmg/SW2-1205/agv-assignment-module`, eight commits on `main` `00a8cdcbe`, tip `f4352d3d7`. Pushed as a draft PR on 2026-12-09.

# What

AGV assignment moves out of `Scheduler` into its own module, `task_planning/agv_assignment`, alongside tray assignment and job expansion. `AssignAgvs` now takes a read-only input and returns the assigned plan, so the stage no longer edits the shared plan context in place.

# Why

As a function from an input to a plan, the stage can be tested on a hand-built event DAG without a scheduler, a failed assignment leaves the caller's plan untouched, and the module has a boundary the include check can enforce. Its library links only `scheduler_utils`.

# Commits

1. AGV assignment as free functions over `GarageServices`; the stage's `throw`s become returned failures.
2. `Dag` holds its Boost graph behind a `unique_ptr`, so moving an `EventDag` no longer copies it (planner_core).
3. `AssignAgvs` copies the plan on entry and returns it; `Plan()` stores the result.
4. The module becomes the static library `scheduler_agv_assignment`, split into entry point, costs, matching and ordering, with module-level tests.
5. Fix: node ids keep 32 bits in pickup ordering and in the bay lookup at an AGV's node.
6. Fix: an AGV's pickup and loaded legs are timed to the poses they end at.
7. Fix: ordering a lift around a bay transition fails cleanly where it would create a cycle.
8. Fix: a move onto a parked tray's route waits for that tray (tray assignment).

# Behaviour changes

- Commits 1 to 4 keep every recorded plan identical. Five internal failures are returned where the stage used to throw, and seven per-pair warnings are removed.
- Commits 5 to 7 fix inherited defects. No recorded scenario changes, but commit 6 changes AGV busy times and can change a later match.
- Commit 8 closes an ordering gap that commit 6 exposed in the `38_gramercy` fill: a rebalance could stash a tray on the waypoint a car still had to cross. `main` has the same gap and avoids it by the AGV its costs pick. One recording changes: `RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay` schedules the same four jobs in 12 fewer actions.

# Testing

Everything below ran on the tip `f4352d3d7`, except the timing comparison (commits 1 to 7).

| What ran | Result |
|---|---|
| Pre-commit hooks, clang-tidy on changed lines | ✅ pass |
| Unit and scenario tests on 10 packages with `SCHEDULER_CHECK_RECORDINGS=1` | ✅ 1,102 pass |
| `planner_core` and `scheduler` tests under ASan and UBSan | ✅ 388 pass, no reports |
| Nightly list run locally, 17 fill and drain tests | ✅ 17 pass |
| 12-hour 1-AGV fill of `5675_pecos_all` | ✅ pass |
| Sim-in-cloud fills on `5675_pecos_all`, 7 cases | ✅ 7 pass, every insert completes |
| Planning time and peak memory, 105 recorded tests against the in-place version | No measurable difference |

Notes:

- One recording, `MoveJob.AgvToFloorOneRidesBl148VrcOnlyWhenItsBayIsIdle`, is stale on `main` since #1133 and mismatches there too.
- Retried jobs match `main` in the nightly tests, apart from "Failed to find empty tray" retries in two fills that vary between runs. One sim fill (35 trays, 2 AGVs) retried a planning request twice in one of two runs and still parked every car; `main` did not retry in its run.

Not run: Arkona, whose fixes are not merged yet.

# Follow-ups

- An AGV that has left a node still gates later arrivals there through its latest event. A first fix reduced retries in one nightly test and added them in another, so it needs its own ticket.
- The bay lookup by node id is still 16-bit in job expansion and tray assignment.
- AGV assignment still starts every AGV with no busy time.

Refs: SW2-1205
