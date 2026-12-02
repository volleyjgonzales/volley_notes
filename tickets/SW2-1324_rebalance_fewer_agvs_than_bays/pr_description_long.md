# What

A rebalance at the start of a fill readies every bay in one plan. On 5675_pecos_all with fewer AGVs than bays (1 or 2 AGVs, 3 bays), that plan failed with "Failed to assign AGVs: no AGV has a cost for any tray move", and the fill never inserted a car. This PR lets one AGV fill several bays in turn and keeps an AGV free for the first insert:

- **A bay's empty-tray move waits only for its own bay** (`ExpandReparkTrayJob`, `job_expansion.cpp`). Each fill move was ordered after every leaf of the job, including the previous bay's transition to insert, so the bays formed a chain: move to BL148, BL148 opens, move to B21, B21 opens, move to B7. A fill move now skips other bays' transitions to insert, so all bays' tray moves are ready together. It also waits for the planned move of the tray that stands in its bay, so an INSERT and the REBALANCE_GARAGE that Auto dispatch sends with it plan together.
- **A bay opens only after the AGV inside it has driven out** (`ApplyNonTrayRootEvents`, `agv_assignment.cpp`). AGV assignment applied a bay's transition to insert while the AGV that filled it still stood there, and an AGV in a bay that is not ready to retrieve gets no cost. The transition is now held while that AGV can take another move and is ordered after its next move away from the bay.
- **One AGV waits on a charger after the rebalance** (`ApplyNonTrayRootEvents`). When, on the bay states the plan leaves, no assignable AGV is free for a tray move (outside a bay or in one ready to retrieve, the rule tray matching uses) while a bay ready to insert has no AGV, one AGV drives to the nearest free charger before its bay opens, so the first insert at a bay without an AGV has an AGV. A held transition is decided when it is about to apply, so an AGV that moves into its bay earlier in the same pass is seen. This also runs for a rebalance whose bays already hold their empty trays and so plans no tray move; a manual transition to insert still opens its bay alone. Eligibility for matching, holding and standby comes from one set of assignable AGVs, so an unassignable AGV that drives to charge does not count as free.
- **A pickup trip waits on a parked tray only when that keeps the event graph acyclic** (`OrderAfterTraysOnPath`). An AGV without a tray drives under the parked tray, as the existing guard for the moved tray already assumes.

`FindBayOpenedForInsert` and `FindMoveDestination` (`move_events.hpp`) serve both files. The new helpers are queries that return values (`ProjectBayStates`, `FindStandbyMove`, `FindTransitionReleasedBy`, `FindFillMovePredecessors`, `FindBayDeparture`); the callers apply their results, and `Scheduler` gains one method, `ApplyNonTrayEvent`.

Recorded plans on 5675_pecos_all:

- one AGV on C10: a1 carries t5 to B7, t23 to B21 and t173 to BL148, then drives to C156; each bay opens after a1 has left it.
- two AGVs on C10 and C12: a2 fills B7 and BL148, a1 fills B21 and stays under t23; a2 then drives to C156.

New tests:

- `BayJob.RebalanceReadiesThreeBaysWithOneAgv`, `...WithTwoAgvs`, `...WithOneAgvFillingTheFirstBayFirst` (a1 starts on C156 next to BL148, the first bay in the chain), `BayJob.StartupReadiesThreeBaysWith34TraysOneAgv` and `...With35TraysTwoAgvs` (the sim's startup request, CLEAN_GARAGE and REBALANCE_GARAGE, with stalls P2 and P5 free as in the sim-in-cloud runs). Each checks that all three bays transition to insert and that an AGV ends outside the bays. The four that match the sim fail on `main` with the ticket's error; the C156 one fails with the job-expansion change alone, and all five fail the outside-the-bays check without the standby move.
- `InsertJob.AfterStartupWithOneAgv` and `...WithTwoAgvs`: the first INSERT at B7 from the state those plans leave; `...WithOneAgvAndRebalance` and `...WithTwoAgvsAndRebalance` plan it with the REBALANCE_GARAGE Auto dispatch adds, and check that B7's refill waits for t5 to leave (both fail without that dependency).
- `BayJob.RebalanceReadiesTwoBaysWithAgvInProcessingBay`: a2 is busy under a car in B21 while it processes an insert; a1 fills B7 and BL148 and then waits on a charger (fails without the shared eligibility rule).
- `InsertJob.AfterRebalanceOfFilledBaysWithAgvInBay`: t5, t23 and t173 already in the bays and a1 in BL148; CLEAN_GARAGE and REBALANCE_GARAGE move a1 out before BL148 opens, and the first INSERT at B7 then plans (fails without the change: no AGV move is planned).
- `InsertJob.AfterRebalanceWithUnassignableAgvCharging`: a2 is unassignable and drives from P19 to charge; a1 fills the bays and waits on a charger, and the B7 insert plans with a2 still unassignable (fails while a2's charge move makes it count as free).
- `BayJob.TransitionToInsertLeavesAgvInBay`: a manual TRANSITION_BAY_TO_INSERT of BL148 with a1 inside and B7 ready to insert plans one bay command and leaves a1 in BL148.
- `AgvAssignment.HeldBayTransitionDoesNotWaitOnItself`: a held transition, a tray on W8 that moves after it, and a pickup through W8; fails with "Failed to get the topological ordering" without the `OrderAfterTraysOnPath` guard.

### Scope

- Two existing recordings change, `BayJob.RebalanceReadiesTwoBaysNearFull` and `BayJob.RebalanceParksBlockingTrayAfterEmptyTrayLeaves`: B21's fill move drops its parent "BL148 opens", and "B21 opens" gains it as a direct parent. Same moves, AGVs and durations.
- With three AGVs on three bays every bay keeps its own AGV, so no standby move is added.
- The standby move needs a reachable free charger. With none, the rebalance still readies the bays and the AGV stays in its bay; a fallback is a separate change.
- Related: SW2-1210 reports the same error on 5675_pecos_combined; the rebalance requeue in the Arkona stack is a separate recovery change.

# Why

The 5675_pecos_all fill from empty hangs at startup with one or two AGVs (SW2-1324): the startup rebalance fails, nothing queues another, and the bays stay ready to retrieve. Sim-in-cloud v1 hung in all six fills with 34, 35 or 36 trays and one or two AGVs. With this PR the rebalance readies all three bays and leaves an AGV free for the first insert.

# Testing

- [x] `prek` and `clang-tidy` pass
- [x] scheduler 219 tests, also with `SCHEDULER_CHECK_RECORDINGS=1`
- [x] the new tests fail without their fix and pass with this PR
- [ ] `system_fill_garage layout:=5675_pecos_all n_agvs:=1` and `n_agvs:=2`
- [ ] CI passes

Refs: SW2-1324
