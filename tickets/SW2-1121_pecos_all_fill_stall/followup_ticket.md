# Jira ticket (created 2026-11-17; this file is the source text)

Created as **SW2-1272** (Task, parent SW2-1082, relates to SW2-1121).

- **Project / type:** SW2 / Task (improvement; nothing fails on today's layouts)
- **Parent:** SW2-1082 (Project 0 Simulation), as SW2-1121 (to confirm; SW2-1067 if scheduler improvements fit better)
- **Issue links (create with the ticket, then read them back):**
  - relates to [SW2-1121](https://volleyautomation.atlassian.net/browse/SW2-1121) (PR #1075)
- **Priority:** Low (to confirm): no layout on `main` reaches the case
- **Assignee:** Jon Gonzales (to confirm)

## Summary

Empty-tray search: skip only trays the plan has already placed, not every tray standing in another bay

## Description

**Issue**

[PR#1075](https://github.com/VolleyAutomation/volley/pull/1075) ([SW2-1121](https://volleyautomation.atlassian.net/browse/SW2-1121))
stops one rebalance plan from taking back an empty tray it has just put in a bay: `Scheduler::AssignEmptyTrayToMove`
(`tray_assignment.cpp`) now treats every tray standing in another bay as immobile in its search.

That rule is broader than the bug. It also rules out a tray that was already in a bay before the plan started. In a
layout with more than one bay where the only lift between floors is a bay lift (BLift), an empty tray waiting in that
bay lift sits on the lift platform; the search can no longer plan to move it aside, so another bay's fill that needs
a tray from the other floor fails with "Failed to find empty tray". Jon Lessner raised this on PR #1075.

No layout on `main` has that combination today: 38_gramercy and 360_w_broadway have a bay lift as their only VRC but a
single bay each, and the Pecos layouts have VRC 1 besides BL148.

**Proposed fix**

Skip only trays that an earlier move of the same plan placed, and drop the "in another bay" rule:

- `AssignEmptyTrayToMove` gets the set of trays already moved by the plan (for example from the plan context's tray
  moves, or collected in `AssignTraysToBayFillMoves` as it assigns each fill) and passes it as the immobile set of
  `BuildImmobileTrayFilter`.
- Trays that were in a bay before the plan stay candidates, as before PR #1075.
- This also removes the assumption that bays are dead ends in the graph, which the current rule relies on.

**Scope**

Scheduler package only (`src/planner/scheduler`). No change to dispatch (`src/central`), the motion planner, interfaces
or site config:

- `scheduler.hpp`: the `AssignEmptyTrayToMove` signature takes the set of trays the plan has already moved.
- `job_expansion.cpp`: `AssignTraysToBayFillMoves` collects that set as it assigns each fill and passes it.
- `tray_assignment.cpp`: `AssignEmptyTrayToMove` uses it as the immobile set; the "in another bay" rule goes. The
  other caller, in `AssignTrays`, passes the trays it has already moved.
- Tests under `src/planner/scheduler/test/`. After the motion planner stack, `FindNearestEmptyTray` still takes the
  traversability mask the scheduler builds, so `src/planner/motion_planner` stays untouched.

**Tests**

- The two SW2-1121 scenarios (`BayJob.RebalanceReadiesTwoBaysNearFull`,
  `BayJob.RebalanceParksBlockingTrayAfterEmptyTrayLeaves`) keep passing with their recordings.
- New scenario: a two-floor layout with two bays whose only lift is a bay lift holding an empty tray; readying the other
  bay with an empty tray from the other floor plans (fails with the current rule). No new layout needed: a
  5675_pecos_all initial state with disabled trays on VRC 1's stops (131, 184) leaves BL148's lift as the only way
  between floors.

**Notes**

- `AssignEmptyTrayToMove` takes only `working_state` today, so this is a signature change; the motion planner stack
  (SW2-1251, SW2-1252) rewrites the same function (`FindNearestEmptyTray`), so do it after the stack merges.
- Related cleanups from the PR #1075 review, as separate tickets or folded in: one helper for the
  order-then-record loop in `AssignTrays`; the root move in `AssignDestinationAndUnblockingMoves` recording its path
  and destination in the occupancy history.
