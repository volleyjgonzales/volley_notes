# New Jira ticket (draft for review, not created)

- **Project / type:** SW2 / Bug
- **Parent:** SW2-1067 ([NRI] Scheduler/Dispatcher Improvements), the same parent as SW2-1215 and SW2-1199 (to confirm)
- **Issue links (create with the ticket, then read them back):**
  - relates to [SW2-1215](https://volleyautomation.atlassian.net/browse/SW2-1215) (PR #1061)
  - relates to [SW2-1199](https://volleyautomation.atlassian.net/browse/SW2-1199) (PR #1065)
  - relates to [SW2-905](https://volleyautomation.atlassian.net/browse/SW2-905) (PR #1036, the waypoint stash; to confirm)
- **Priority:** High (it blocks merging #1061 and #1065 together: the nightly 175 E 82nd drain would time out)
- **Assignee:** Jon Gonzales (to confirm)
- **Placeholder:** the ticket number is not assigned yet. Folder `SW2-1220_...` and branch
  `jmg/SW2-1220/bound-blocking-tray-search` carry placeholders to rename.

## Summary

Scheduler never returns from Plan(): blocking-tray resolution moves a tray between two waypoints forever

## Description

**Issue**

`Scheduler::Plan` can enter an infinite loop. The scheduler stops answering plan requests and the dispatcher waits
forever, so nothing in the garage moves again.

It was found on 2026-11-12 in a local run of the nightly 175 E 82nd drain with two open PRs applied together:

- [PR#1061: [SW2-1215] Reject a retrieve whose tray could not leave the bay afterwards](https://github.com/VolleyAutomation/volley/pull/1061), ticket [SW2-1215](https://volleyautomation.atlassian.net/browse/SW2-1215)
- [PR#1065: [SW2-1199] Give a ready tray move to the AGV standing under that tray](https://github.com/VolleyAutomation/volley/pull/1065), ticket [SW2-1199](https://volleyautomation.atlassian.net/browse/SW2-1199)

The drain retrieves five of eight payloads, then the next plan request never returns and the test times out. Each PR
alone does not reach it on any of the seven nightly sites.

**Cause**

`Scheduler::ResolveBlockingTrays` (`tray_assignment.cpp`) moves blocking trays aside in a loop: find a destination
for the tray, and if another tray blocks it, move that tray somewhere and search again. The loop has no limit and
does not notice when it returns to an arrangement it has already tried.

In the failing request the empty tray t8 has to leave bay B1 and tray t10 stands on waypoint W3 in its way. No stall
is free for t10, so it is moved to waypoint W2, where it blocks t8 again, so it is moved back to W3, and so on
(40,752 moves in 8 seconds).

**Fix**

`ResolveBlockingTrays` records the tray arrangement after each move it plans and stops when one repeats. The request
then fails like any other tray assignment failure and the dispatcher retries with a smaller request.

**Results**

- The replayed request returns in about 0.25 s; it never returned before.
- Scheduler unit tests with `SCHEDULER_CHECK_RECORDINGS=1`: 212 tests, 0 failures, no existing recording changes.
- All seven nightly site groups with both PRs above and the fix: 14 of 14 pass. The 175 E 82nd drain retrieves all
  eight payloads in 291 s; the loop is stopped three times there and nowhere else.

**Tests**

- New scenario test `RetrieveJob.ReturnsWhenBlockingTraysCycle`, which replays the failing request.
