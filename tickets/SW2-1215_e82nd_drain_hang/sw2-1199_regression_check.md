# SW2-1199: regression check (2026-11-12)

Pecos Showcase nightly results, with counts of the warning "cannot arrive at node N: aM is idle there with no scheduled departure":

| Night | Commit | Result | Warnings |
|---|---|---|---|
| Nov 12 | 31b0b28f | pass | 18 |
| Nov 11 | 649f95cf | pass | 22 |
| Nov 10 | 1c5b0473 | **FAIL** | 58 |
| Nov 9 | 2252c8a9 | pass | 26 |
| Nov 8 | 2252c8a9 | pass | 30 |
| Nov 7 | 2252c8a9 | pass | 28 |
| Nov 6 | cd8b32d0 | pass | 28 |
| Nov 5 | 8ebf0762 | pass | 18 |
| Nov 4 | bf59774c | pass | 40 |
| Nov 3 | 58bd75a3 | pass | 30 |
| Nov 2 | 5d5d7b39 | pass | 18 |
| Oct 29 | dd96ed86 | pass | 28 |

- Logs from Oct 28 and earlier have expired (each comes back as one line), so the warning can't be traced further back.
- The warning text has been in the code since May (d609b569). It moved in 7d2dd4a6, a file split with no behaviour change.
- Between 2252c8a9 (last pass) and 1c5b0473 (fail), src/planner has only plan_viewer tool changes. The one
  change that affects motion is the Pecos layout (ee5eb65f, #1050): four edges through the columns are removed
  (153-154, 154-155, 159-160, 160-161), and nodes 154, 155, 160 and 161 become STANDARD. After it, the warning
  counts (22, 18) are inside the earlier range, and Showcase passes on Nov 11 and Nov 12.
- Nov 10 timeline (job 129674806415): a2 reaches 148 carrying t182 at 06:55:17.5. The retrieve of payload 16
  (job ...0018D7D0CB00) runs its requeues 1/10 to 10/10 between 18.88 and 19.34 (about 0.46 s), then is dropped.
  a2 leaves 148 at 23.6. The same job had already failed earlier with "AGV Assignments post matching: Failed to
  apply Task" (06:50:21, 06:50:39, 06:52:05).
- Conclusion: a latent timing bug, not caused by a code change. The layout change can't be excluded as shifting
  the odds around 148, but there is no evidence that it did. It fails in 1 of 12 runs with logs.
- To settle the question: run the Showcase drain about 10 times on 2252c8a9 and 10 times on 1c5b0473 (or swap only
  the layout) and compare failure rates.
- Fix options:
  - A, requeue spacing in the dispatcher (quick mitigation): a2 left 4.3 s after the drop.
  - B, plan a move for the idle occupant in AssignAgvs, reusing #1036's eviction (the root fix, larger).
- It needs its own patch: the SW2-1215 check runs after AssignAgvs and does not touch the idle-occupant failure.

## Correction (2026-11-12, later)

- The warnings counted in the table are not all the same failure. In the passing runs checked (Nov 9, 11, 12)
  every one is the fill-phase variant (INSERT + REBALANCE_GARAGE, "tray-move destination arrival infeasible"),
  which recovers through the dispatcher's smaller-request retry and never uses the requeue counter. The retrieve
  variant that failed Nov 10 (pickup at node 148) appears in none of them.
- So "passing runs hit the same blocker and recover" does not hold for the retrieve variant, and option A (requeue
  spacing) is less certain to help than stated above. The same wording is in the comment posted on SW2-1199.
- Cause and proposal: `../SW2-1199_idle_agv_blocks_arrival/proposal.md`.
