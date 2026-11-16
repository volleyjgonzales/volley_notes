# What

The scheduler can plan a retrieve that delivers the payload but leaves the empty tray stuck in the bay. To reach the payload it moves other trays aside, and it can put them where the empty tray would later need to go. Every later retrieve then fails, because it first has to move that tray out of the bay.

This PR adds a check at the end of planning. For each retrieve in the plan, it asks whether the tray could be put away once its payload is out, using the same destination search the next plan would run. If the tray would have nowhere to go, the plan is rejected and the dispatcher retrieves something else first.

- A tray that is only blocked by actions still in progress is not treated as stuck, since those clear by themselves.
- Three scenario tests on 175 E 82nd cover it: retrieving t9 then t11 is rejected, retrieving t9 then t6 plans, and a retrieve whose tray is blocked only by an AGV move in progress plans.

### Scope

- This PR only adds the check at the end of planning. How trays and AGVs are assigned, and how the dispatcher retries, are unchanged.
- #1065 (SW2-1199) is separate and changes AGV assignment only: an AGV already standing under a tray that has to move is the one that moves it.

### Merge order

1. [PR#1066: [SW2-1220] Stop the blocking-tray search when tray arrangements repeat](https://github.com/VolleyAutomation/volley/pull/1066)
2. [PR#1061: [SW2-1215] Reject a retrieve whose tray could not leave the bay afterwards](https://github.com/VolleyAutomation/volley/pull/1061) (this PR)
3. [PR#1065: [SW2-1199] Give a ready tray move to the AGV standing under that tray](https://github.com/VolleyAutomation/volley/pull/1065)

PR#1066 goes first: without it, the 175 E 82nd drain hangs once the other two are both merged.

# Why

Since #1036, the nightly 175 E 82nd drain hangs on its second retrieve (t11). #1036 changed how tray destinations are chosen, which exposed an existing gap: nothing verified that a retrieved tray could leave the bay afterwards.

This PR resolves the hang with a contained change. Plans that would strand a tray are rejected before execution, and tray assignment is not modified. Preventing the scheduler from producing such plans requires changes to tray destination selection, which affects planning on every site and warrants separate validation. That work is tracked as a follow-up in SW2-1215; once it is complete, this check can be removed.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] scheduler 214 tests, also with `SCHEDULER_CHECK_RECORDINGS=1`
- [x] 175 E 82nd fill and drain pass locally on this commit (drain 282 s, no dropped retrieves); the check rejects the request that holds t9 and t11 together, once
- [x] Cost of the check, timed in local site runs: under 1 ms per drain (Pecos combined drain 0.2 ms in total, Pecos Showcase drain 0.8 ms in total, slowest single call 0.4 ms)
- [x] The nightly's other six site groups pass locally on this commit, fill and drain (Pecos eng, QA, combined and Showcase, 550 W 21st, 38 Gramercy); the check rejects nothing on those sites
- [x] With #1065 and #1066 applied as well, all seven nightly site groups pass locally, fill and drain
- [x] CI passes

Refs: SW2-1215



[SW2-1220]: https://volleyautomation.atlassian.net/browse/SW2-1220?atlOrigin=eyJpIjoiNWRkNTljNzYxNjVmNDY3MDlhMDU5Y2ZhYzA5YTRkZjUiLCJwIjoiZ2l0aHViLWNvbS1KU1cifQ
