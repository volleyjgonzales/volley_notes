Title: [SW2-1312] Do not offer an AGV a tray move ordered before its earlier work

# What

AGV assignment gives tray moves to AGVs in rounds and chains each AGV's moves in the order it assigns
them. When the event graph already ordered a tray move before an AGV's earlier events, chaining that move
onto the AGV closed a cycle, and the plan failed with "Failed to get the topological ordering while
ordering AGV moves".

With this PR, `ComputeAgvAssignmentEdgeCosts` excludes an AGV–tray-move pairing if chaining it would
close a cycle. Matching can then choose another eligible AGV. When no AGV is left for any move in a
round, assignment fails at once with "no AGV has a cost for any tray move".

### Scope

Scheduler: `ComputeAgvAssignmentEdgeCosts` in `agv_assignment.cpp` now takes the plan context to read the
event graph. This removes pairings that conflict with dependencies already in the event graph. It does
not attempt to reorder the AGV’s earlier work or guarantee that another assignment exists. Recorded
scenarios are unchanged; the replay results below apply to the combined fix stack, not a general
guarantee that every successful plan is identical.

# Why

Found on the draft 203_arkona_court layout: for example a1 was given t223 and then t221, while its trip
to t223 already had to wait for t221's move. In the Arkona fill at bay readiness ratio 0.5 such failures
happened 6 times; each was retried and planned, one only because the failed rebalance was retried
(SW2-1273).

# Testing

- [x] scheduler builds with 0 warnings; `prek` and `clang-tidy` pass
- [x] `SCHEDULER_CHECK_RECORDINGS=1`: 147 scheduler tests pass, no recorded plan changes
- [x] Arkona plan requests replayed on the scheduler alone (local replay), with the other Arkona fixes:
  all 241 fill and 159 drain requests at ratio 0.5 give no ordering failure and no new failure.
- [ ] Stage test of AGV assignment: a cyclic pairing is skipped, another AGV is chosen, and the failure
  is clear when none is left. [To add before review.]

Refs: SW2-1312
