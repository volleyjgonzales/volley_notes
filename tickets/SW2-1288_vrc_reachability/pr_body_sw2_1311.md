Title: [SW2-1311] Do not order an AGV's trip after the tray it starts under

# What

AGV assignment orders an AGV's trip to a pickup after the first move of every tray standing on its route
(`OrderAfterTraysOnPath`). It skipped the pickup tray's node, but not the AGV's own starting node. A
route can leave the start and pass back through it (drive out, turn around, drive back under the same
tray), so the tray the AGV started under counted as standing in its way. When another AGV was given that
tray, its pickup waited for the first AGV to leave, and the first AGV's trip waited for that tray's move:
the event graph had a cycle and the plan failed with "Failed to get the topological ordering while
ordering AGV moves".

With this PR, dependency construction skips every occurrence of the AGV’s start node, as it already skips
the pickup node. This includes returning to the start node after leaving it.

### Scope

Scheduler: `OrderAfterTraysOnPath` in `agv_assignment.cpp`. This changes event ordering, not collision
checks. Motion planning must still find collision-free trajectories for the resulting event graph.

# Why

The tray over the AGV's start node can only be moved after this AGV has left that node, so a trip that
waits for that tray's move can never start. Found in the Arkona fill at bay readiness ratio 0.5 (request
197): a4 starts at 127@-90 under t123, drives to waypoint 165, turns, and returns through 127@90 on its
way to t119.

A narrower version, which skipped the start node only while the route first stays on it, still fails this
request, because the second pass comes after the AGV has left.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] `SCHEDULER_CHECK_RECORDINGS=1`: 147 scheduler tests pass, no recorded plan changes
- [x] Arkona plan requests replayed on the scheduler alone (local replay): request 197 plans (102
  commands); the other requests checked are unchanged.
- No scenario test: the case needs an AGV parked under a tray that another AGV is given, sent to a pickup
  whose route returns through its own node; no checked-in layout produced it in a sweep of two layouts.

[Before review: shorten the code comment to one line.]

Refs: SW2-1311
