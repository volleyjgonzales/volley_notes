Title: [SW2-1220] Stop the blocking-tray search when tray arrangements repeat

# What

When a tray is blocked by other trays, the scheduler moves the blocking trays aside one at a time until the way is clear. That search had no end condition other than success or running out of places: it could move the same tray back and forth between two spots forever, and the scheduler stopped answering.

This PR makes the search remember every tray arrangement it has produced. If a move brings back an arrangement it has already seen, the search stops and the request fails like any other tray assignment failure. The dispatcher then retries with a simpler request, as it already does for those failures.

- The search depends only on where the trays stand, so a repeated arrangement always means the search would repeat forever. Requests that plan today are not affected.
- A new scenario test replays the request that hung: three retrieves on 175 E 82nd with five trays left and an empty tray in the bay. On `main` it does not return (stopped after 60 s); with this PR it returns in about 0.25 s with the three jobs in `STATE_ERROR`.

### Scope

- This PR only ends the search when it cycles. Which destination the search picks for a blocking tray is unchanged, so the request that cycles still fails; it now fails promptly instead of hanging.
- The defect is on `main` and does not depend on #1061 (SW2-1215) or #1065 (SW2-1199). The nightly does not reach it today; with #1061 and #1065 merged together, the 175 E 82nd drain does.

# Why

Testing #1061 and #1065 together locally, the 175 E 82nd drain hung until the test timed out. The scheduler was inside `ResolveBlockingTrays`, moving tray t10 between two waypoints without end (about 40,000 moves in 8 s when replayed in a unit test). Neither PR hangs on its own, but together they let the drain reach the tray arrangement that triggers the loop.

A planning request must always return. Ending the search on a repeated arrangement guarantees that without changing any plan the scheduler produces today.

# Testing

- [x] `prek` and `clang-tidy` pass
- [x] scheduler 212 tests, also with `SCHEDULER_CHECK_RECORDINGS=1`; no existing recording changes
- [x] `RetrieveJob.ReturnsWhenBlockingTraysCycle` does not return on `main` and passes with this PR
- [x] With #1061 and #1065 applied on top, all seven nightly site groups pass locally, fill and drain (175 E 82nd, Pecos eng, QA, combined and Showcase, 550 W 21st, 38 Gramercy). The 175 E 82nd drain retrieves all eight payloads in 291 s; the search is stopped three times there and nowhere else
- [x] CI passes

Refs: SW2-1220
