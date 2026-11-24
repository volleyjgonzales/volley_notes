# #1097 Greptile replies (drafts; Jon posts)

## P1 "Pickup planning throws" (event_trajectory_planner.cpp, EndTrayRest), review of c95d342f3, 2026-11-23

Assessment: correct. `EndTrayRest` started a tray's pickup wait at `planning_start_`; when the tray's own initial trajectory ends later, `ExtendTimeline` appends that wait after the initial motion and `Trajectory::Append` throws (on main, `AddMotion` absorbed it). Not reachable from the scheduler today: its initial timeline is a snapshot in which every trajectory ends at the start time. Same class as the initial-motion fix in the last commit.

Draft reply (after the fix is pushed):

> Fixed in 45650ccb9: the tray's rest before a pickup now starts where its initial trajectory ends instead of at the planning start, and is omitted when the lift starts at that moment. `LiftsTrayRestingPastStart` covers it. The scheduler's own requests start from a snapshot that ends at the planning start, so they could not reach this.
