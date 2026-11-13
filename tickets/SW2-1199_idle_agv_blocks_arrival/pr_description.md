Title: [SW2-1199] Give a ready tray move to the AGV standing under that tray

Branch: `jmg/SW2-1199/idle-agv-under-tray` (one commit on `main` c555fb28, not pushed)

# What

The scheduler decides which AGV carries each tray move. Before this PR it could pick badly in one situation: an AGV is parked under a tray, that tray needs to move, and the scheduler sends a different AGV to fetch it. The second AGV cannot drive onto a node the first one is still standing on, so the whole plan fails.

With this PR, an AGV that is already standing under a tray is the one that moves it. All other AGVs and tray moves are assigned the way they were before.

The PR also makes the assignment repeatable. Until now the same planning request could produce different plans from one run to the next, because the choice between equally good options depended on memory addresses. It now depends on the order of the tray moves, so the same request always gives the same plan.

All of the code change is in `agv_assignment.cpp`, as two file-local functions. No header or interface changes.

![Without the fix a2 is sent from the mezzanine for the tray a1 stands under; with the fix a1 moves it](figures/01_agv_under_tray.png)

*Figure: the test's garage state on Pecos Showcase. Top: without the fix, a2 rides lift 2 down to the bay to fetch t130 while a1, standing under it, is sent elsewhere. Bottom: with the fix, a1 moves t130 itself.* (Jon attaches `figures/01_agv_under_tray.png` when creating the PR.)

Tests:

- `RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay` (new): a state rebuilt from the Nov 10 Pecos Showcase drain, with an AGV under the empty tray in bay 148. It fails on every run without the fix. It is the first scheduler scenario on the Showcase layout.
- `MoveJob.TwoTrayMovesWithAgvUnderOneTray` (existing, re-recorded): now asserts that the AGV under tray 1 moves tray 1. Its old recorded plan had that AGV drive away to fetch the other tray.

### Known limits

- An idle AGV that is in the way but not under the tray being moved still fails the plan ("aN is idle there with no scheduled departure"). That needs the scheduler to plan a move for it.
- Large requests from the same drain still fail a different check: "Pre-motion planning sanity check failed ... Cannot find path" for a tray destination. This PR does not touch it.
- The exact request that failed the Nov 10 nightly (a single retrieve) did not reproduce in a scenario test. Three earlier failures of the same job that morning did, and those are what the new test covers.

# Why

The Nov 10 Pecos Showcase nightly dropped its last retrieve after 10 failed requeues ("a1 cannot arrive at node 148: a2 is idle there with no scheduled departure"). The AGV matching minimises only the largest cost and returns any matching under that threshold, so it has no reason to prefer the AGV already under the tray. It was also keyed on pointers, so the same request could plan differently from run to run, which is why the failure shows up on some nights only.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] scheduler 212 tests, also with `SCHEDULER_CHECK_RECORDINGS=1`
- [x] Without the fix, the new test fails 16 of 16 runs
- [x] Added CI time measured: about 2.7 s on a dev machine, estimated 5 s on a PR runner (the first six-retrieve version cost about 40 s and was cut down)
- [ ] Pecos Showcase fill and drain with the fix
- [ ] Other sites' fill and drain scenarios
- [ ] CI passes

Refs: SW2-1199
