# What

On 5675_pecos_all with fewer AGVs than bays, the startup rebalance failed with "Failed to assign AGVs: no AGV has a cost for any tray move" and the fill never inserted a car. With that fixed, the fill ran into two older gaps that one or two AGVs reach, so this PR fixes those too. Four commits:

1. **Let one AGV fill several bays in a rebalance** (`job_expansion.cpp`, `agv_assignment.cpp`)
   - When a rebalance has fewer AGVs free for tray moves than bays to fill, each bay's empty-tray move waits only for its own bay instead of the previous bay opening. With enough AGVs the bays stay chained, as on main.
   - Every fill move waits for the tray leaving its bay, and a bay opens only after the AGV inside it drives out.
   - One AGV waits on a charger when no assignable AGV would otherwise be free for the next insert.
   - A pickup waits on a parked tray only if the event graph stays acyclic.

   <!-- figure: 01_one_agv.png (one AGV on main vs the recorded plan) -->

2. **Keep AGVs off a BLift's lift while its bay is not idle** (`motion_planner`, `action_graph.cpp`)
   - The dispatcher moves a BLift's carriage only while its bay is ready to retrieve or holds a car. The planner routed AGVs through that lift in any state, and the dispatcher refused the command forever (a sim fill stalled at insert 30 with no failed job). This was already the case on main.
   - In other bay states, the lift's floor changes and its stops on other floors are now blocked, both in the traversability mask and in SIPP.
   - A BLift bay leaves an idle state only after the AGVs planned on its lift are off it, and refuses to while an AGV or tray stays on the lift. The action graph keeps its bay commands and lift accesses in planned order.

   <!-- figure: 02_blift_lift.png (main rides BL148 while it is ready to insert; the fix takes VRC 1) -->

3. **Move parked AGVs off the only route to a stall** (`tray_assignment/agv_eviction.cpp`)
   - Chargers sit under stalls. An AGV parked on C14, under P15, blocked the only way into P17. Tray assignment ignores AGVs when it searches routes and moved only those on the stall itself, so it picked P17, validation failed and the insert was dropped. This was already the case on main.
   - When the chosen stall can't be reached past parked AGVs, those on the tray's route now move to chargers off the route first. Reachable plans are unchanged.

   <!-- figure: 03_route_eviction.png (main picks P17 past a1 on C14; the fix moves a1 to C10 first) -->

4. **Sim harness: count a patron arrival as handled once its insert job appears** (`scenario`)
   - With bays opening within a second of each other, the sim can seat the patron in a bay that opened just after the request. The event then never counted as handled, although the insert finished.

   <!-- figure: 04_patron_arrival.png (timeline of BL148, B21 and the patron_arrival event) -->

### Tests

- `BayJob.StartupReadiesThreeBaysWith34TraysOneAgv` and `...35TraysTwoAgvs`, plus `RebalanceReadiesThreeBaysWithOneAgvFillingTheFirstBayFirst`: all three bays open and an AGV ends outside them.
- `BayJob.StartupReadiesThreeBaysWith34TraysThreeAgvs`: with three AGVs, the startup plans as on main.
- `BayJob.RebalanceReadiesTwoBaysWithAgvInProcessingBay` and `TransitionToInsertLeavesAgvInBay`, plus `InsertJob.AfterStartupWithOneAgvAndRebalance`, `AfterRebalanceOfFilledBaysWithAgvInBay` and `...WithUnassignableAgvCharging`, plus `AgvAssignment.HeldBayTransitionDoesNotWaitOnItself`.
- `MoveJob.AgvToFloorOneRidesBLiftOnlyWhenItsBayIsIdle`: an AGV rides BL148 when the bay is ready to retrieve or holds a car, and goes via r1 when it's ready to insert or transitioning.
- `MoveJob.AgvToBLiftUpperStopOnlyWhenItsBayIsIdle`, `BayJob.TransitionToInsertWaitsForLiftRide` and `BayJob.TransitionToInsertWaitsForAgvOffLift`.
- `InsertJob.StallReachedPastAgvOnCharger`: the AGV on C14 moves to C10 and the car parks.

Each new test fails without its fix.

### Scope

- No existing recording changes.
- Standby needs a reachable free charger. A fallback for when none exists is a separate change.
- After an AGV rides a BLift up, nothing brings the carriage back before the bay closes; this was already the case on main.
- Related: SW2-1210 (same error on 5675_pecos_combined).

# Why

The 5675_pecos_all fill from empty hung at startup with one or two AGVs: sim-in-cloud v1 hung in all six such fills.

# Testing

- [x] `prek` and `clang-tidy` pass
- [x] motion_planner 89, scheduler 220 (also with `SCHEDULER_CHECK_RECORDINGS=1`), scheduler_advanced_tests 7
- [x] Sim, sim-in-cloud v1 inputs: 34/35/36 trays with 1 or 2 AGVs, plus 34 trays with 3 AGVs. All seven fills complete with every insert successful, no failed jobs and no refused VRC commands. On main, only the 3-AGV fill completes.
- [x] This PR's tests pass when merged with each of the 15 pending scheduler branches that build on their own (`jmg/agv-trip-order-after-blocking-trays` does not)
- [ ] CI passes

Refs: SW2-1324
