# What

The scheduler decides which AGV carries each tray move. Before this PR it could pick badly in one situation: an AGV is parked under a tray, that tray needs to move, and the scheduler sends a different AGV to fetch it. The second AGV cannot drive onto a node the first one is still standing on, so the whole plan fails.

With this PR, an AGV that is already standing under a tray is the one that moves it. All other AGVs and tray moves are assigned the way they were before.

The PR also makes the assignment repeatable. Until now the same planning request could produce different plans from one run to the next, because the choice between equally good options depended on memory addresses. It now depends on the order of the tray moves, so the same request always gives the same plan.

All of the code change is in `agv_assignment.cpp`, as two file-local functions. No header or interface changes.

<img width="1554" height="1931" alt="01_agv_under_tray" src="https://github.com/user-attachments/assets/9aa8a5a5-a86e-462e-8d63-7b8d9ca99b14" />

*Figure: the test's garage state on Pecos Showcase. Top: without the fix, a2 rides lift 2 down to the bay to fetch t130 while a1, standing under it, is sent elsewhere. Bottom: with the fix, a1 moves t130 itself.*

Tests:

- `RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay` (new): a state rebuilt from the Nov 10 Pecos Showcase drain, with an AGV under the empty tray in bay 148. It fails on every run without the fix. It is the first scheduler scenario on the Showcase layout. The state comes from an earlier failure of the same retrieve that morning; the final request, with a single retrieve left, did not reproduce in a scenario test.
- `MoveJob.TwoTrayMovesWithAgvUnderOneTray` (existing, re-recorded): now asserts that the AGV under tray 1 moves tray 1. Its old recorded plan had that AGV drive away to fetch the other tray.

### Scope

This PR fixes the case where the AGV in the way is the one standing under the tray. Two other problems seen in the same nightly are tracked separately: an idle AGV that blocks a node without being under the tray, in [SW2-1210](https://volleyautomation.atlassian.net/browse/SW2-1210), and a tray-destination failure in very large requests, in [SW2-1215](https://volleyautomation.atlassian.net/browse/SW2-1215).

# Why

On Nov 10 the Pecos Showcase nightly was retrieving payloads through its single bay. An AGV had just delivered a payload and was still parked in the bay, under the tray it had brought. That tray, now empty, had to be moved out before the next payload could come in. The scheduler gave the job to a different AGV, which could not drive into the bay while the first was standing in it, so no plan could be made. The retrieve was retried 10 times within half a second, failed the same way each time, and was dropped ("a1 cannot arrive at node 148: a2 is idle there with no scheduled departure").

The scheduler picked the wrong AGV for two reasons:

- When several trays have to move at the same time, the scheduler decides all the pairings together (which AGV goes to which tray) by solving a [linear bottleneck assignment problem](https://en.wikipedia.org/wiki/Linear_bottleneck_assignment_problem). It does not pick the best AGV for each tray one at a time. The scheduler's rule for a set of pairings is to make the longest drive any AGV has to its tray as short as possible; the shorter drives are not considered. The AGV parked under the tray needs no drive at all. But if another tray needs a long drive anyway, sending a far-away AGV to the bay does not make the longest drive any longer, so the scheduler scores both sets of pairings the same.
- When two sets of pairings score the same, the scheduler takes whichever one it comes across first in a lookup table. The order of that table is derived from memory addresses, so with exactly the same garage and requests, the first one could be the right pairing on one run and the wrong one on the next. That is why the nightly fails only now and then.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] scheduler 212 tests, also with `SCHEDULER_CHECK_RECORDINGS=1`
- [x] Without the fix, the new test fails 16 of 16 runs
- [x] Added CI time measured: about 2.7 s on a dev machine, estimated 5 s on a PR runner (the first six-retrieve version cost about 40 s and was cut down)
- [x] Together with #1061 (SW2-1215): scheduler 214 tests pass with `SCHEDULER_CHECK_RECORDINGS=1`; one conflict to resolve in `retrieve_job_tests.cpp`, where both PRs add tests
- [x] CI passes
- [ ] Pecos Showcase fill and drain with the fix
- [ ] Other sites' fill and drain scenarios

Refs: SW2-1199






[SW2-1210]: https://volleyautomation.atlassian.net/browse/SW2-1210?atlOrigin=eyJpIjoiNWRkNTljNzYxNjVmNDY3MDlhMDU5Y2ZhYzA5YTRkZjUiLCJwIjoiZ2l0aHViLWNvbS1KU1cifQ
