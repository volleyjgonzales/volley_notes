**Issue**

The scheduler checks AGV reachability twice while it builds a plan. AGV assignment estimates, for each AGV, the cost of driving to each tray it may carry, and gives the move to the cheapest AGV. Pre-motion validation then checks every AGV move of the finished plan against the garage state before motion planning. Both checks route an AGV through the garage graph, including the VRC stops on every floor, but neither knows on which floor a VRC platform currently is. They can therefore disagree: assignment can give a move to an AGV that validation then finds has no path. The plan fails late, with a message that names the AGV move but not the cause.

Found while replaying the plan requests behind SW2-1284 and SW2-1287 (Jon Lessner's fill on the draft 203_arkona_court layout):

- The layout has two BLifts (customer bays built into a VRC) on the insert floor, BL1 on VRC 1 and BL2 on VRC 2, and no other VRC. AGVs reach the storage floors 1 to 5 only through these two VRCs; there is no AGV travel on the insert floor.
- In the failing request (an insert at BL1), both BLifts hold a tray: BL1 the patron's car on tray t408, with AGV a3 under it; BL2 an empty tray, t133, waiting for the next patron, with AGV a2 under it. Both VRC platforms are therefore at the insert floor. The other AGVs are on storage floors: a1 on floor 4, a4 on floor 3, a5 on floor 5. No AGV is on floor 2.
- Tray assignment plans two trays on floor 2 out of the insert's way before the loaded tray t408 rides up VRC 1 (SW2-1284's fix keeps t133 in BL2).
- AGV assignment gives the first of those moves to a1 on floor 4, with a cost of 34 s, as if a1 could ride a VRC from floor 4 to floor 2.
- Pre-motion validation rejects the plan: "Pre-motion planning sanity check failed: Invalid destination for ... AGV_MOVE a1 |Src: 408@90 |Dst: 233@90: Cannot find path from 408@90 to 233@90".

Validation's answer is the correct one: with both platforms held at the insert floor, no AGV can change floors at that moment. Assignment's answer comes from the obstacle map it routes on, in which an AGV with its lift down collides only with the legs of a tray (`traversability_mask.cpp`), so a1's route passes the VRC stop above BL1 or BL2 as if the platform were there. Neither check represents the platform's floor; they differ only in how the tray standing on the platform is counted.

SW2-1287 is about making such requests plan at all. This ticket is about the two checks agreeing, so that a plan that cannot work is rejected where the AGVs are assigned, with a reason that names the VRC.

**Proposed fix**

One rule for VRC availability, read by both checks: a VRC stop is usable only on the floor where the platform is, or after the plan has moved the platform to that floor. Build it into the obstacle map the motion planner provides (the traversability mask), from the VRC states in the garage state, so that AGV assignment, validation and the tray searches route on the same map. When no AGV can reach a move because of it, AGV assignment should fail with a reason that names the VRC and the floor its platform is on.

**Scope**

- Motion planner (`src/planner/motion_planner`): the traversability mask and its inputs.
- Scheduler (`src/planner/scheduler`): AGV assignment's cost and failure reason; pre-motion validation should need no change beyond reading the same mask.
- Related: SW2-488 ("Represent VRC in collision table for deconfliction") covers VRC modelling in general and may absorb this; SW2-271 (VRC costs), SW2-315 (VRC tests) and SW2-1187 (dispatch moving the BLift VRC away) are in the same area.

**Tests**

- Unit test of the mask: a VRC stop on a floor other than the platform's is not usable; it becomes usable once a VRC move to that floor is applied.
- The SW2-1287 request (insert at BL1 with both BLifts holding a tray): no AGV off floor 2 gets a cost for a floor-2 pickup, and the plan fails in AGV assignment with the VRC reason, until SW2-1287 makes it plan.
- Existing scheduler scenarios keep their recorded plans (`SCHEDULER_CHECK_RECORDINGS=1`).

**Notes**

- The failing plan request and a replay harness that runs the scheduler alone on it are kept with SW2-1284; they reproduce the disagreement in seconds.
- This concerns AGVs with their lift down. A loaded AGV routes with the tray's footprint, which already collides with a tray standing on a VRC platform.
