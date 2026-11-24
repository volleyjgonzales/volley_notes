**Issue**

On a layout whose only VRCs are BLifts (customer bays built into a VRC), the scheduler cannot plan an insert or a retrieve while both BLifts hold a tray. The fill and drain then stall.

A BLift that holds a tray keeps its VRC platform at the insert floor: the tray is either the empty tray waiting for the next patron, or the patron's car waiting for its insert job. While every BLift holds a tray, no VRC can move between floors, so no AGV can change floors. The only exception is the AGV standing under a job's own tray in a BLift: the job switches that BLift to retrieve and the AGV rides up the VRC with the tray. The scheduler does not use that ride. It plans the moves that clear the tray's route first, and those moves need an AGV on a storage floor that no AGV can reach.

Found in Jon Lessner's fill and drain on the draft 203_arkona_court layout (local sim on main 48b1856b):

- The layout has two BLifts on the insert floor, BL1 on VRC 1 and BL2 on VRC 2, storage floors 1 to 5, five AGVs, and no other VRC. There is no AGV travel on the insert floor: every AGV in a BLift arrived by riding its VRC down with a tray.
- The fill stalls after 16 inserts and the drain after 28 retrieves, at the first moment both BLifts hold a tray. Every later plan request fails the same way, and the dispatcher's retries do not change the state.
- Example, the fill's insert at BL1: BL1 holds the patron's car on tray t408, with AGV a3 under it; BL2 holds the empty tray t133 for the next patron, with AGV a2 under it. Both VRC platforms are at the insert floor. The other AGVs are on floors 3, 4 and 5; none is on floor 2. The plan sends t408 up VRC 1 to a parking spot on floor 2, after moving two trays on floor 2 out of its way. Those two moves need an AGV on floor 2 before t408 has left BL1, and the only AGV that can reach floor 2 is a3, riding up with t408.
- The same happens for the insert at BL2 and for retrieves while both BLifts hold an empty tray.

With SW2-1284's fix, these plans fail in pre-motion validation ("Cannot find path" for the AGV sent to floor 2). Before that fix they failed earlier, because the scheduler planned to take the tray out of the other BLift. SW2-1288 covers why AGV assignment does not reject the move itself.

**Proposed fix**

Let the AGV under the job's tray do the first moves: lift the tray in the BLift, ride the VRC up, set the tray down on that floor (on a free parking spot, or on a waypoint as a temporary stash), clear the route with the same AGV, then carry the tray to its destination. This frees the BLift's VRC as soon as the AGV has left it.

Tray assignment already has a step that moves the job's tray part of the way and retries, but it runs only when a blocking tray has nowhere to go. One option is to trigger that step when the job's tray starts in a BLift and no AGV can reach the floor of the blocking trays. The other is to make tray assignment aware of which AGVs can reach which floor, so that it prefers a destination whose blocking moves an available AGV can make. The choice belongs in the design; both need the reachability rule from SW2-1288 to decide which floors an AGV can reach.

**Scope**

- Scheduler (`src/planner/scheduler`): tray assignment, and AGV assignment for the order of the riding AGV's moves.
- Depends on SW2-1288 for VRC availability. No change to dispatch, interfaces or site configuration expected.

**Tests**

- The plan requests from Jon Lessner's bags (the fill's inserts at BL1 and BL2, and a drain retrieve), replayed on the scheduler alone: they plan, and the plan moves no tray out of the other BLift. Two requests from the same runs that plan today keep their plans.
- A scenario on a checked-in layout: 5675_pecos_all with VRC 1 closed (its stops disabled), so BL148's VRC is the only link between floors, BL148 holding a car, and blocking trays on floor 1 with no AGV on floor 1.
- SW2-1284's tests and the recorded scheduler scenarios keep passing (`SCHEDULER_CHECK_RECORDINGS=1`).

**Notes**

- The failing plan requests and a replay harness that runs the scheduler alone on them are kept with SW2-1284; each request reproduces in seconds.
- Site side, not verified: a bay readiness ratio of 0.5 on a two-BLift site keeps one BLift without a readiness tray more often, so one VRC is usually free; a separate lift between floors avoids the case. Jon Lessner's runs used 1.0, set by the scenario.
- The out-of-memory failure of the fully loaded drain in the same report is a separate issue.
