**Issue**

Tray assignment orders the moves of one plan by occupancy: a move waits for earlier moves whose trays stood on, or pass through, poses that collide with its own route. It records those occupants in an occupancy history as it plans each move. Of the two paths that place a job's own tray, only one records the tray in that history:

- A tray with an explicit destination (`AssignTrays`, since #1075 / SW2-1121) is ordered after the prior occupants of its source and destination, and records itself as occupant of its source and of every pose on its route.
- A tray sent to an open space (`AssignDestinationAndUnblockingMoves`, used when the scheduler chooses the destination) is chained after the tray's earlier events, but it neither waits for the prior occupants of its source and destination nor records itself as an occupant of them.

So when a later move in the same plan routes through a pose that collides with the open-space tray's starting pose, tray assignment plans that route on a working state in which the tray has already left, but adds no dependency on its departure. Any execution order the plan allows is valid for the dispatcher, and pre-motion validation applies the events in such an order: it meets the tray still standing there and rejects the plan.

Found while replaying the plan requests behind SW2-1284 (Jon Lessner's drain on the draft 203_arkona_court layout, request #78, a retrieve into BL1):

- Both BLifts hold an empty tray waiting for a patron: t510 in BL1 (with AGV a4 under it) and t323 in BL2 (with a3). Both VRC platforms are at the insert floor.
- The retrieve makes BL1 ready to retrieve, so t510 must leave; it is sent to an open space (127).
- The retrieved payload's tray t209 then needs a route into BL1. One of the trays in its way, t127, is moved to floor 5, and one of t127's own blockers, t108 on floor 2, is moved to 506 on floor 5. That route rides VRC 1, whose stops are stacked above BL1.
- Nothing orders t108's move after t510's departure from BL1. Validation: "Pre-motion planning sanity check failed: Invalid destination for ... TRAY_MOVE Tray ID: 108 Dest: 506@90 ... Cannot find path from 227@90 to 506@90".

The plan itself is executable once the dependency exists: t510 leaves BL1 first, then VRC 1 is free for t108.

**Proposed fix**

Give the open-space root move the same occupancy records as the explicit-destination root move: order it after the prior occupants of its source and its destination, and record it as occupant of its source and its destination. The existing route ordering of later moves (`OrderAfterPriorOccupants` over each pose they pass) then finds it. The open-space search does not return the root tray's route, so its intermediate poses are not recorded; the source is what a later move must wait for.

**Scope**

- Scheduler (`src/planner/scheduler`): `tray_assignment.cpp`, `AssignDestinationAndUnblockingMoves`.
- Related: SW2-1121 / #1075 added the same records to the explicit-destination path; SW2-1288 (AGV assignment and validation agree on parked AGVs); SW2-1287 (plan while both BLifts hold a tray), which covers request #28, a different case with no valid order.

**Tests**

- A plan scenario in which a tray sent to an open space leaves a spot (or bay lift) that a later move in the same plan routes through: the later move depends on the departure.
- The #78 request replayed on the scheduler alone plans, or fails in AGV assignment rather than pre-motion validation.
- Existing scheduler scenarios keep their recorded plans (`SCHEDULER_CHECK_RECORDINGS=1`), or each change is reviewed.

**Notes**

- The failing request, the replay harness and the trace of the tray destinations are kept with SW2-1284 and SW2-1288.
