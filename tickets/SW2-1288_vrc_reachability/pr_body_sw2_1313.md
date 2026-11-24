Title: [SW2-1313] Cost an AGV's route around the AGVs still standing in its way

# What

AGV assignment estimates the cost of giving each tray move to each available AGV. For the trip to the
pickup, a traversability mask describes the poses and edges the AGV may use while other obstacles remain
in place. That mask ignored every AGV that assignment may give work to, as if it had already left, even
before it moves. Pre-motion validation checks routes with the other AGVs where they stand, so assignment
could give a move to an AGV whose route passed an AGV still standing in the way, and the plan failed in
validation with "Cannot find path".

With this PR the pickup route is first costed with every other AGV treated as stationary in the
assignment working state. This uses the same obstacle assumption as validation, although validation may
reach a different working state. Only when there is no such route is it costed as before, plus a 600 s
penalty (`kPassingOtherAgvsPenalty`), so no pairing is removed but routes through standing AGVs are
strongly disfavoured.

### Scope

Scheduler: `ComputeAgvAssignmentEdgeCosts` in `agv_assignment.cpp`. It edits the same function as
SW2-1288; whichever merges second needs a small merge (SW2-1288 narrows the old mask to the AGVs not held
in bays).

The penalty is a preference, not a guarantee: a blocked route plus 600 s can still beat a clear but much
longer one. When such a pairing is chosen, nothing yet orders the move after the blocking AGV leaves;
that is SW2-1316.

[Before review: build the standing-AGV mask once per AGV per round; reword the code comment ("last
resort" overstates the penalty).]

# Why

On the draft 203_arkona_court layout, both vertical reciprocating conveyors (VRCs) are bay lifts: the
same platform serves the patron bay and carries trays between floors. At bay readiness ratio 1.0 both
bays are almost always occupied, each with an AGV on its lift's stop. When a bay transitions, its AGV
counts as free to move, so assignment routed other AGVs through that lift while the AGV was still on it.
The Arkona fill at ratio 1.0 stopped at 23 of 123 inserts: a1 509@90 (floor 5) -> 331@90 (floor 3)
rejected. On that state the route exists only with a5 (on the lift's stop) ignored, not with the loaded
tray ignored.

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] `SCHEDULER_CHECK_RECORDINGS=1`: 147 scheduler tests pass, no recorded plan changes
- [x] Arkona simulation (local), on the full stack (#1084, SW2-1288, SW2-1290, SW2-1309 to SW2-1312, and a test-only dispatch retry of failed rebalances): the fill at ratio 1.0 completes 123/123
  inserts, with no job dropped (the earlier run stalled at 23). Some plan requests still fail validation
  and require retries.
- [x] Arkona plan requests replayed on the scheduler alone (local replay): ratio-0.5 fill and drain show
  no new failure (a few plans change shape); of 370 failing requests of the ratio-1.0 drain, 305 now
  plan.
- [ ] Stage test of AGV assignment with an AGV standing on a lift's stop: the move goes to an AGV with a
  clear route, and the penalised pairing is still offered when there is none. [To add before review.]

Open before merge: in the passing ratio-1.0 fill, some insert plans appear to move the bay lift with a
loaded tray still resting on its platform, before an AGV lifts the tray (first count: 29 of 123, by
schedule order; to be confirmed from the plan's dependencies or the run's timestamps). Hardware needs to
confirm that a bay lift's platform may leave the insert floor with a payload on its tray before an AGV
has lifted the tray.

Refs: SW2-1313
