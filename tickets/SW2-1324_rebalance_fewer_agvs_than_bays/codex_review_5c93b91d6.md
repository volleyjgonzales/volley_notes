# Codex review of PR #1108 at 5c93b91d640c (pasted by Jon, 2026-12-02)

1. [P1] BLift restriction misses the reciprocal heading at an upper stop. `CollectBliftLifts()` builds
   `other_floor_stops` from `node.headings`; the motion graph has both the configured heading and its reciprocal.
   At 190 the collection has 190@90, not 190@-90. Static mask, SIPP reservations and lift-occupant check all use it.
   Repro: `AgvToBLiftUpperStopOnlyWhenItsBayIsIdle.ready_to_insert` with start and destination headings -90: plans
   `MOVE r2 to floor 1` then the drive onto 190 while BL148 is READY_TO_INSERT (dispatch rejects it). Also
   `TransitionToInsertWaitsForAgvOffLift` with destination reciprocal heading, AGV starting at 197@-90: bay
   transition and the move onto the carriage both planned. Suggested fix: populate each stop with
   `GarageGraph::GetVerticesAtGarageNode(node)`; exercise both headings in the upper-stop and occupied-carriage tests.
2. [P1] A BLift transition can become a prerequisite for the AGV leaving its carriage. `GetLiftFreeTime()` counts
   cross-floor edges and stationary motions on upper stops, not a same-floor edge leaving an upper stop; the
   projected state shows the AGV at its destination, so `FindLiftOccupant()` clears the transition. When the action
   graph processes the bay command first, the bay command becomes a parent of the later AGV exit. Repro: a1 on
   190@90, r2 on floor 1, BL148 ready to retrieve, one request: move a1 to 199@90 and transition BL148 to insert.
   BL148 command has no parents; the 190->197 exit depends on it. The bay state machine requires the lift at the
   insert floor before accepting the transition (bay_state_machine.cpp ~215-233), so the plan gates the exit on a
   command the bay can reject. Suggested fix: include the same-floor exit in the carriage's occupied time; assert in
   the action DAG that the exit is an ancestor of the closing command.
3. [P2] A patron arrival can pick up another car's insert job. `PatronArrivalEvent` treats the tracker's first new
   TYPE_INSERT as proof; tracker matches type and unseen GUID and starts before the request. Repro: unrelated insert
   report with no ready bay -> handled=True with zero service requests. Also the bay polling timer stays active in
   the intended later-bay case. Suggested fix: match the request's `payload.id` to `SchedulerJob.payload_id`, cancel
   the bay timer when the matching job is seen; keep `wait_for_job_completion`. Tests: unrelated insert before the
   request; correct insert in a bay that opened after the request.

Cleanup (behavior-preserving): rename `parallel_fill_job_indices` (e.g. `jobs_skipping_other_bay_openings`) and
`FindBayDeparture()` (e.g. `FindMoveForTrayInitiallyInBay()`); comment the two event DAGs at the hold point in
`ApplyNonTrayRootEvents()`; extract the shared bay-state AGV eligibility predicate (expansion and assignment); reuse
the existing `IsDependentOn()` test helper instead of two new parent walks; assert C14 eviction precedes the loaded
departure. Keep route-eviction scoped. PR text: record the one-AGV system fill as timed out parking the last car.
