Title: [SW2-1290] Order later moves after the departure of a tray sent to an open space

# What

Tray assignment orders the moves of one plan by occupancy: a move waits for earlier moves whose trays
stand on, or pass through, poses that collide with its own. Since #1075, a tray with an explicit
destination is ordered after the prior occupants of its source and destination and records itself as
their occupant.

A tray sent to an open space did neither. A later move could therefore be planned through or onto the
spot that tray leaves, on a working state in which it had already left, with no dependency on its
departure; pre-motion validation then met the tray still standing there and rejected the plan.

With this PR, moves with a destination chosen by the open-space search now record source and destination
occupancy: the move waits for the prior occupants of its destination and its source (including the bay's
last transition when it leaves a bay), and records itself as occupant of both.

### Behaviour change

Like the explicit-destination path since #1075, the new dependencies follow the route tray assignment
plans, not the route motion planning later drives. In
`RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay` tray assignment routes t199 through BL148's VRC,
so a3 now starts carrying t199 only after a1 has taken t154 out of BL148. Motion planning then drives
t199 over the other VRC, so on this scenario the wait is not needed, and the plan's longest path grows
from 1343.3 s to 1389.2 s (46 s). This PR makes the two paths consistent; ordering on the driven route is
a separate question.

### Scope

The open-space search returns only the destination, so the poses the tray passes between source and
destination are still not recorded for open-space moves, unlike explicit-destination moves. SW2-1252
(#1085) returns the path from that search; recording its intermediate poses remains a follow-up. That PR
also restructures this function, so the occupancy update must be preserved when the branches are
combined.

No plan-level scenario on a checked-in layout is included: the request that exposed this needs both bay
lifts' VRCs as the only links between floors, which no checked-in layout has. The stage test covers the
rule; the Arkona replay below covers the end-to-end case.

Open before review: the checks against prior occupants use the bare `TRAY` footprint at both endpoints.
The source is also registered with that footprint, but the destination is registered with the tray’s
actual footprint, including its payload when loaded. Explain why the bare footprint is sufficient for the
ordering checks, or add a loaded-tray stage test that covers overlapping payload footprints.

Stacked on #1084 (the stage test uses its fixture); to be retargeted to main once #1084 merges.

# Why

In plan request #78 (a retrieve into BL1 on the draft 203_arkona_court layout, where both vertical
reciprocating conveyors (VRCs) are bay lifts), BL1's empty tray t510 was sent to an open space, and a
tray blocking the route of the tray carrying the retrieved payload, t108, was then moved from floor 2 to
floor 5 on VRC 1, whose stops are stacked above BL1. Nothing ordered t108's move after t510 left BL1, and
validation failed with "Cannot find path from 227@90 to 506@90". With the dependency in place the plan is
valid: t510 leaves BL1 first, then VRC 1 carries t108.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] `TrayAssignment.OrdersMoveIntoSpotAfterTraySentToOpenSpaceLeavesIt`: t148 leaves BL148 for an open
  space, then t199 is moved into BL148; the second move is ordered after the first. It fails without the
  change.
- [x] `SCHEDULER_CHECK_RECORDINGS=1`: 152 scheduler tests pass. One recording is updated
  (`QueuedRetrievesWithAgvUnderEmptyTrayInBay`): the same commands, no ordering removed, one added
  dependency, described under Behaviour change.
- [x] Arkona plan requests replayed on the scheduler alone (local replay; the layout is not in the
  repository): #25 and #76 give identical plans; #78 now plans (114 commands, every floor change on VRC
  1). #28 and #30 are unchanged by this PR: #30 is fixed by SW2-1288, which is not on this branch, and
  #28 remains unresolved on this branch.
- [x] Arkona simulations (local): two local runs include this change, on different stacks. The fill at bay readiness ratio 0.5 (m12) completed 123/123 inserts on a seven-commit stack: #1084, SW2-1288, SW2-1290, SW2-1309, SW2-1310 and two test-only commits (a dispatch retry of failed rebalances, and a malloc setting since removed). The fill at ratio 1.0 (m16) completed 123/123 on the full stack, which adds SW2-1311, SW2-1312 and [SW2-1313](https://volleyautomation.atlassian.net/browse/SW2-1313). The 0.5 fill has not been rerun on the full stack. These runs do not isolate this change.

Refs: SW2-1290
