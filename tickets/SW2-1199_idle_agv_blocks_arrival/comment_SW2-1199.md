# Comment for SW2-1199 (draft for review, not posted)

**What happened on Nov 10, in short**

The Pecos Showcase nightly was retrieving payloads one after another through its single bay. An AGV had just delivered a payload to the bay and was still parked there, under the tray it had brought. Once the payload was taken, that tray was empty, and it had to be moved out of the bay before the next payload could come in.

The scheduler gave that job to a different AGV and left the one parked under the tray with nothing to do. The second AGV could not drive into the bay, because the first was still standing in it, so the scheduler could not produce a plan. It tried again 10 times within half a second, got the same result each time, and dropped the retrieve. The test then waited until it timed out.

**Why the scheduler picked the wrong AGV**
- When several trays have to move at the same time, the scheduler decides all the pairings together (which AGV goes to which tray) by solving a [linear bottleneck assignment problem](https://en.wikipedia.org/wiki/Linear_bottleneck_assignment_problem). It does not pick the best AGV for each tray one at a time. The scheduler's rule for a set of pairings is to make the longest drive any AGV has to its tray as short as possible; the shorter drives are not considered.
- The AGV parked under the tray needs no drive at all. But if another tray needs a long drive anyway, sending a far-away AGV to the bay does not make the longest drive any longer, so the scheduler scores both sets of pairings the same.
- When two sets of pairings score the same, the scheduler takes whichever one it comes across first in a lookup table. The order of that table is derived from memory addresses, so with exactly the same garage and requests, the first one could be the right pairing on one run and the wrong one on the next. That is why the nightly fails only now and then.

**Correction to my earlier comment**

I wrote that passing nights hit the same warning 22–26 times and recover. That was wrong. The warning text is the same ("aN cannot arrive at node 148: aM is idle there with no scheduled departure"), but it comes from two different situations:

- While the garage is being filled: an insert and a rebalance are planned together, and an AGV is told to bring a tray into the bay while another AGV is still parked there. The dispatcher gets past this by retrying with a smaller request. This is the one the passing nights hit; every warning in the runs I checked (Nov 9, 11, 12) is of this kind.
- While the garage is being emptied: an AGV is told to fetch the empty tray from the bay while another AGV is parked under it. This is the one that failed on Nov 10, and it appears in none of the passing runs.

**What is confirmed and what is not**

Three earlier failures of the same retrieve that morning (06:50:21, 06:50:39, 06:52:05) reproduce in scheduler scenario tests. The final request, with a single retrieve left, did not reproduce, so for that one this cause is likely but not proven.

**Fix** (PR #1065, draft)
- An available AGV standing on a ready tray's node takes that tray's move; the rest is matched as before, now in a way that does not vary between runs.
- New test on the Showcase layout; it fails on every run without the fix.

**Not covered by this fix**
- An idle AGV that is in the way but not under the tray being moved (shared with [SW2-1210](https://volleyautomation.atlassian.net/browse/SW2-1210)).
- Retries: all 10 requeues still fire within about half a second.
- A separate failure in large requests, "Pre-motion planning sanity check failed ... Cannot find path", which looks related to [SW2-1215](https://volleyautomation.atlassian.net/browse/SW2-1215)'s follow-up.

**How to check** (in the devcontainer)
```
git switch jmg/SW2-1199/idle-agv-under-tray
poe build --packages-up-to scheduler
SCHEDULER_CHECK_RECORDINGS=1 poe test-pkg scheduler
build/scheduler/retrieve_job_tests --gtest_filter='RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay'
```
