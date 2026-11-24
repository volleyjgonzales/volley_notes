# Jira ticket (created 2026-11-17; this file is the source text)

Created as **SW2-1273** (Bug, relates to SW2-1121; Time of Occurrence 2026-11-16 17:00 PT; parent not set by acli, set SW2-1082 in Jira).

- **Project / type:** SW2 / Bug
- **Parent:** SW2-1082 (Project 0 Simulation), as SW2-1121 (to confirm; SW2-1067 if dispatcher improvements fit better)
- **Issue links (create with the ticket, then read them back):**
  - relates to [SW2-1121](https://volleyautomation.atlassian.net/browse/SW2-1121) (PR #1075)
- **Priority:** Medium (to confirm): any rebalance that fails to plan can stop a garage from accepting inserts
- **Assignee:** Jon Gonzales (to confirm)

## Summary

Dispatch drops a rebalance that fails to plan; no bay is readied for insert again until the next insert or idle period

## Description

**Issue**

When a `REBALANCE_GARAGE` job fails to plan, dispatch completes it in error and keeps nothing: "Job was not retained"
(`Dispatch` in `src/central/src/dispatch.cpp`, the job-error branch). Only retrieves, and inserts while an AGV is
charging, are requeued. A new rebalance is queued only after the next insert (bay `VEHICLE_INSERTED`) or once per idle
period (`queued_idle_rebalance_`).

If every bay is ready to retrieve at that point, no insert can arrive, so nothing readies a bay for insert again. The
failure is only a warning in the log; nothing tells an attendant to step in. On 5675_pecos_all this turned every
planning failure of SW2-1121 into a stalled fill (28 or 29 of 36 inserts). Jon Lessner raised it on PR #1075.

PR #1075 fixes the two planning failures found there; this ticket makes any other failure recoverable.

**Proposed fix**

- Requeue a failed `REBALANCE_GARAGE` the way retrieves are requeued, under the same `kMaxRequeueRetries` limit. A later
  plan can succeed once AGVs and trays have moved.
- When the retries run out, make it visible (to discuss how: an error that reaches the attendant,
  rather than a log line).
- Alternative considered: re-arm `queued_idle_rebalance_` after a failed rebalance, so the next idle period queues a
  fresh one. Simpler, but it waits for idle and retries without a limit.

**Scope**

Central dispatch only (`src/central`): `dispatch.cpp` and its tests (`src/central/test/dispatch_tests.cpp`). No
scheduler change.

**Tests**

- Dispatch unit test: a rebalance whose plan fails is requeued, and errors out after `kMaxRequeueRetries`.
- Fill run on 5675_pecos_all with PR #1075: unchanged (36/36). Optionally, with PR #1075 reverted, the fill should no
  longer stall silently: the rebalance retries, and gives up visibly.

**Notes**

- Jon Lessner's proof-of-fix branch `jpl/tmp/rebalance-requeue` (not on origin) did the requeue together with "one bay
  per rebalance"; fill passed 36/36 with both.
