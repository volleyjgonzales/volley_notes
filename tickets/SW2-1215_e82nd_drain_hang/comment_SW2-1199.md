# Comment for SW2-1199 (draft for review)

The two nightly failures are different bugs:

| Night | Job | Failure | Cause | Regression? | Ticket |
|---|---|---|---|---|---|
| Nov 10 (`1c5b0473`) | Pecos Showcase | "aN cannot arrive at node 148: aM is idle there with no scheduled departure" | An idle AGV is left in bay 148 and nothing moves it out | No: timing-dependent, passed again Nov 11 | [SW2-1199](https://volleyautomation.atlassian.net/browse/SW2-1199) (this ticket) |
| Nov 11 (`649f95cf`) | 175 E 82nd | "Failed to find open space for t11" | A retrieve plan boxes in its own tray | Yes, caused by #1036 ([SW2-905](https://volleyautomation.atlassian.net/browse/SW2-905)) | [SW2-1215](https://volleyautomation.atlassian.net/browse/SW2-1215) |

Both jobs hang until the step's 20-min timeout (normal: 14–16 min Showcase, 11 min 82nd).

**Findings (Showcase, Nov 10)**
- a2 finished an order and stopped in bay 148 with nothing scheduled. a1's retrieve needed bay 148, failed its 10
  requeues within 0.6 s and was dropped, so the drain never finished.
- Not a code regression: no scheduler code changed between `2252c8a9` and `1c5b0473`. The message comes from
  `Scheduler::OrderArrivalAfterPriorOccupant` (`agv_assignment.cpp`), unchanged since May.
- Passing runs hit the same warning 22–26 times and recover once the idle AGV gets an order; this time it never did.

**Fix direction**
- When an idle AGV blocks an arrival, plan a move for it (relocate it or send it to a charger) instead of failing.
  SW2-905's eviction-to-charger planning is a starting point.
- Space out requeue retries: all 10 fire within about a second, which turns a transient block into a dropped job.
  This also applies to [SW2-1210](https://volleyautomation.atlassian.net/browse/SW2-1210) and SW2-1215.

**How to check**
```
gh run list --repo VolleyAutomation/volley --workflow "Nightly Tests" --created 2026-11-07..2026-11-11 \
  --json databaseId,headSha,createdAt,conclusion --jq '.[]|[.databaseId,.headSha[0:8],.createdAt,.conclusion]|@tsv'
gh api repos/VolleyAutomation/volley/actions/jobs/129674806415/logs | grep -c 'no scheduled departure'
git diff --stat 2252c8a9 1c5b0473 -- src/planner
```
