# Jira tickets, SW2-1284 follow-ups (DRAFTS, not created; this file is the source text)

# Ticket A

- **Project / type:** SW2 / Bug
- **Parent:** SW2-1067 (scheduler), as SW2-1284 (to confirm)
- **Issue links (create with the ticket, then read them back):**
  - relates to [SW2-1284](https://volleyautomation.atlassian.net/browse/SW2-1284) (PR to come)
- **Priority:** High (to confirm): blocks the Arkona site metrics, as SW2-1284
- **Assignee:** Jon Gonzales (to confirm)

## Summary

Scheduler: plan an insert or retrieve when both BLifts hold a tray and no other VRC exists

## Description

**Issue**

A BLift that holds a tray keeps its VRC platform at the insert floor. On a layout whose only VRCs are BLifts, such as
the draft 203_arkona_court (two BLifts, no other lift), no AGV can change floors while both BLifts hold a tray, except the
AGV that rides out of a BLift with its own job's tray. The scheduler still plans moves that need an AGV on a storage
floor before that ride, so the plan fails in pre-motion validation ("Cannot find path"), and Jon Lessner's Arkona fill
and drain stall once both BLifts hold a tray.

Example, the fill's insert at BL1: the car's tray t408 must leave BL1 up VRC 1 to a spot on floor 2, after two trays on
floor 2 have moved out of its way. No AGV is on floor 2 and both VRC platforms are at the insert floor; the only AGV
that can reach floor 2 is a3, the one riding up with t408.

With SW2-1284's fix the plan no longer tries to pull the other BLift's tray out; before it, the same requests failed
earlier, in AGV assignment.

**Proposed fix**

Let the AGV riding out of the BLift make the first moves: carry the job's tray off the BLift, set it down on the storage
floor, clear the way, then finish the job. Tray assignment already moves the job's tray part of the way and retries, but
only when a blocking tray has nowhere to go; this extends that step to a job's tray that starts in a BLift. The
alternative is to have tray assignment choose only moves that an AGV able to reach that floor can make. Decide which
in the design.

**Scope**

Scheduler package (`src/planner/scheduler`): tray assignment (`tray_assignment.cpp`), possibly AGV assignment for the
ordering of the riding AGV's moves. No change to dispatch, the motion planner, interfaces or site config.

**Tests**

- The plan requests extracted from Jon Lessner's bags, replayed on the scheduler alone: fill #28 and #30 and drain #78
  plan; the working requests #25 and #76 keep their plans.
- A scenario on a checked-in layout: 5675_pecos_all with VRC 1 closed (its stops disabled), so BL148's VRC is the only
  link between floors, and an insert at BL148 whose route needs a tray moved on floor 1.
- SW2-1284's tests keep passing.

**Notes**

- Reproduction material (plan requests, replay script, instructions) is in the SW2-1284 notes; attach it here when the
  ticket is created.
- Site side, to confirm in the sim, not verified: with the bay readiness ratio at 0.5 one VRC usually stays free; a
  layout with a separate lift avoids the case.

# Ticket B (or a comment on SW2-488)

- **Project / type:** SW2 / Bug
- **Parent:** SW2-1067 (to confirm)
- **Issue links:** relates to SW2-1284 and to SW2-488 ("Represent VRC in collision table for deconfliction")
- **Priority:** Medium (to confirm): makes ticket A's failure late and unclear; not the stall itself
- **Assignee:** unassigned (to confirm)

## Summary

Scheduler: AGV assignment and pre-motion validation disagree on whether a VRC can be used

## Description

**Issue**

In the plan of ticket A, AGV assignment gives a1, on floor 4, a cost of 34 s to pick up a tray on floor 2 although both
VRC platforms are held at the insert floor. Pre-motion validation then rejects the plan: "AGV_MOVE a1 408@90 ->
233@90: Cannot find path". Neither check knows which floor a VRC platform is on: assignment lets an empty AGV pass
"under" the tray standing on the platform two floors below, and validation blocks the route by the tray's footprint.
So the plan fails late, with a message that does not say why.

**Proposed fix**

One rule that both checks read: a VRC stop can be used only on the floor its platform is on, or after the plan moves the
platform there. It belongs where the motion planner builds the map of usable nodes, fed from the VRC states in the
garage state, so that assignment and validation cannot disagree.

**Scope**

Motion planner (`src/planner/motion_planner`, the traversability mask) and its callers in the scheduler. Overlaps
SW2-488; SW2-271, SW2-315 and SW2-1187 are related.

**Tests**

- A unit test of the mask: a VRC stop on a floor other than the platform's is not usable.
- Ticket A's request: AGV assignment gives no AGV a cost for a pickup it cannot reach, and the plan fails, if it still
  fails, with a reason that names the VRC.

**Notes**

- May fit better as a comment on SW2-488 than as a ticket.
