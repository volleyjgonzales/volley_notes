# [SW2-1284] Keep trays in bays that are waiting for a patron

## What

A bay that is not ready to retrieve is reserved for the patron: it is ready to insert, with an empty tray waiting for a payload, or a payload has just been inserted and waits for its insert job. However, when such a tray blocked the route of another job's tray, tray assignment could plan to move it out of the bay.

The draft 203_arkona_court layout exposed this. Each stop of a BLift's VRC on the storage floors shares the BLift's position, so a tray standing in one BLift blocks every route through that VRC, and an insert or retrieve at the other BLift planned to move it. AGV assignment does not give work to an AGV standing in such a bay, so it sent another AGV, which could not reach the tray, and the plan failed: "a3 cannot arrive at node 2: a2 is idle there with no scheduled departure".

With this PR, tray searches leave a tray in a bay that is not ready to retrieve where it is: they do not move it, plan a route through it, or take it as the empty tray for another bay. A job still moves the tray out of its own bay, because the job first makes that bay ready to retrieve. The change applies to every layout; no recorded plan changes.

## Scope

This PR removes the invalid move. On the Arkona layout the affected requests still fail, now in pre-motion validation: while both BLifts hold a tray, both VRC platforms stay at the insert floor, so no AGV can reach the storage floor where the plan needs one. [SW2-1287](https://volleyautomation.atlassian.net/browse/SW2-1287) will make those requests plan, and [SW2-1288](https://volleyautomation.atlassian.net/browse/SW2-1288) will make AGV assignment detect the unreachable floor instead of pre-motion validation.

## Why the tray was moved

Blocking-tray resolution finds a destination for each tray on a job's route. On the Arkona layout, the route of the inserted payload's tray had an ordinary tray in the way on a storage floor. The routes considered for that tray ran through the other BLift's VRC, where the BLift's tray blocked them, so the resolution planned to move the BLift's tray:

```
unblock for t131: move t133 from 2@90 (bay state 3) to 131@90     (fill, insert at BL1)
unblock for t213: move t323 from 2@90 (bay state 3) to 506@90     (drain, retrieve into BL1)
```

The AGV under t133 (a2) has no cost for any move while its bay is not ready to retrieve, so another AGV was matched. The rule from #1065 (SW2-1199), which gives a tray's move to the AGV standing under it, applies only to AGVs that have a cost; here the move itself should not have been planned.

## Change

`tray_assignment.cpp` collects the trays standing in bays that are not ready to retrieve and adds them, except the job's own tray, to the set of trays a search may not move or drive through:

- in `ResolveBlockingTrays`, which every blocker path goes through (open space, explicit destinations, AGV eviction and the recursion);
- for the explicit-destination path in `AssignTrays`;
- in the empty-tray search, together with the set from #1075 of trays in other bays. That set already covers these trays; this keeps them covered once SW2-1272 narrows it.

When a search fails while such trays are held, the reason names them, for example "Failed to find path for t199 from ... to ... (trays held in bays: t148 in b148 STATE_READY_TO_INSERT Enabled)". Other failure messages are unchanged.

## Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] `SCHEDULER_CHECK_RECORDINGS=1`: 151 scheduler tests pass, no recorded plan changes
- [x] New tests in `tray_assignment_tests.cpp` on `5675_pecos_all`, where BL148 is the only link between floors and is ready to insert with an empty tray: the tray stays in BL148, it can be moved once BL148 is ready to retrieve, a job's own tray still leaves its bay, and a move that needs BL148's tray fails with a reason naming it. Two of these fail without the fix.
- [x] The failing Arkona plan requests, replayed on the scheduler alone: no tray leaves the other BLift; the two requests that planned before keep their plans.

## Follow-ups

- [SW2-1287](https://volleyautomation.atlassian.net/browse/SW2-1287): plan an insert or retrieve while both BLifts hold a tray.
- [SW2-1288](https://volleyautomation.atlassian.net/browse/SW2-1288): AGV assignment and pre-motion validation disagree on whether a VRC can be used.
- SW2-1272: narrow the empty-tray rule from #1075; this PR keeps bays that are waiting for a patron protected when it does.

Refs: SW2-1284
