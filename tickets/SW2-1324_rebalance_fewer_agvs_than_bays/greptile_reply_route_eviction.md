Thanks, this was a real gap: the route-blocker search started from the original tray positions, so a tray the plan
moves first (here an empty tray stashed on W22) hid the parked AGV on C14 and the insert was dropped.

Fixed in the route-eviction commit: the search now replays the plan's tray moves and collects the AGVs and chargers
on each move's route, then the car's final route. Evictions are still planned against the original state, since
they run before the tray moves, and the existing reachability recheck still gates the result.

Regression test: `InsertJob.StallReachedPastAgvOnChargerAfterBlockingTrayMove` (empty tray on W22, P19 free, a1 on
C14). It failed before with "Cannot find path from 21@90 to 17@90"; now a1 leaves C14 first, the tray moves to P19,
and the car parks. No existing recording changed.
