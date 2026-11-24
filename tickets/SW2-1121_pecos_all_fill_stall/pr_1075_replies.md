# PR #1075 replies

Feedback rescanned 2026-11-17 (all threads, no time filter): no review threads; Jon Lessner APPROVED at 18:22 UTC;
comments: Code Metrics, Greptile 5/5 (no actionable issues), and three from Jon Lessner (18:06, 18:22, and 18:23
"Looks good. Thanks for the quick turnaround.", which needs no reply).

Follow-up tickets created 2026-11-17: SW2-1272 (scheduler, empty-tray rule), SW2-1273 (dispatch requeue). Both relate
to SW2-1121, assigned to Jon, parent SW2-1082 (SW2-1273's set by Jon in Jira).

## 1. Reply to Jon Lessner, 18:06 (upstairs/downstairs with only a bay lift): POSTED 18:44 UTC on Jon's request

https://github.com/VolleyAutomation/volley/pull/1075#issuecomment-6957511336

> I worry a little bit about this solution as something that might make upstairs/downstairs solutions infeasible in
> future layouts, if we have ones were there's no non-bay lift. Good enough solution for now, but may need to be
> revisited later.

Agreed, and I've opened SW2-1272 for it.

The case is a layout with more than one bay where the only lift between floors is a bay lift. An empty tray waiting in
that bay lift can then no longer be moved aside for another bay's fill. No current layout has that combination:
38_gramercy and 360_w_broadway have a bay lift as their only lift but a single bay, and Pecos has VRC 1.

I kept this PR to the narrower rule for a few reasons. The exact rule, skipping only trays that an earlier move of
the same plan placed, changes the signature of `AssignEmptyTrayToMove` and its callers, which the motion planner refactor
PR stack (SW2-1251, SW2-1252) also rewrites, and it needs a dedicated test with a bay lift as the only lift. The narrower rule
stays inside one function, so it can merge ahead of that stack and unblock the pecos_all nightly (SW2-1120). SW2-1272
covers the exact rule once the stack lands.

## 2. Reply to Jon Lessner, 18:22 (ticket for the dispatch requeue): POSTED 18:44 UTC on Jon's request

https://github.com/VolleyAutomation/volley/pull/1075#issuecomment-6957511746

> Is there a ticket for the dispatch requeue follow-up (listed under `Scope`)? Until that's in, any other rebalance
> failure still only logs a warning, and no bay gets readied for insert again until a new insert or retrieve comes in.
> Nothing tells an attendant they need to step in.

Yes, SW2-1273. It requeues a failed rebalance the way retrieves are requeued, under the same retry limit, and raises
something a garage operator can see when the retries run out, rather than only a log warning. The change is confined
to the dispatcher in the central package, so I kept it separate from this PR, which fixes the two scheduler planning
failures behind the stall.

## 3. Reply to Justin Abel (volleyjabel), 18:27 and 18:37: POSTED on Jon's request

https://github.com/VolleyAutomation/volley/pull/1075#issuecomment-6958777601

Evidence: temporary scenarios in `out/justin_two_bay_case/` (A = his case, B = bay marked ready to insert without a
tray), run with the PR and with the in-another-bay rule disabled: identical results. A: B21 transitions to insert with
its own tray. B: "Failed to rebalance b7 to READY_TO_INSERT: ... bay state is not READY_TO_RETRIEVE"; only B21's tray
is cleared (to W41). Tests removed afterwards; 7/7 BayJob pass with recordings.

> If we have a full garage with 2 bays and one has a tray and the other doesn't (...) so the rebalance job will need
> to move the only empty tray from one bay to the other, then the job will now fail, right? (...)
> Actually, I think I'm wrong about this. The Rebalancing seems to just pass in this case even if it doesn't fit the
> `bay_prioritization`

Thanks, glad the figures helped. I checked your case with a scheduler scenario on 5675_pecos_combined: all ten stalls
hold cars, B21 is ready to retrieve with the only empty tray in it, and B7 is empty and ready to retrieve. B7 ranks
higher for inserts (`prioritization_value: 1`).

The rebalance readies B21 for insert with the tray it already holds and leaves B7 ready to retrieve, with or without
this PR. With one empty tray and two bays, it wants one bay ready to insert and one ready to retrieve.
`ComputeBayRebalancingActions` first keeps bays that already match a wanted state, even against `bay_prioritization`,
so B7 stays ready to retrieve. That leaves B21 to become ready to insert, and it already holds an empty tray. No tray
moves between bays, so the empty-tray search this PR changes never runs.

The only way a bay would need another bay's empty tray is if it were marked ready to insert without a tray. Rebalancing
doesn't handle that state today (it only readies bays that are ready to retrieve), so this PR doesn't change it either.
