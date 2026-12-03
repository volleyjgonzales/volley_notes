# What

On 5675_pecos_all with fewer AGVs than bays, the startup rebalance failed with "Failed to assign AGVs: no AGV has a cost for any tray move" and the fill never inserted a car. With that fixed, the fill ran into two older gaps that one or two AGVs reach, so this PR fixes those too. Four commits:

1. **Let one AGV fill several bays in a rebalance** (`job_expansion.cpp`, `agv_assignment.cpp`)
   - When a rebalance has fewer AGVs free for tray moves than bays to fill, each bay's empty-tray move waits only for its own bay instead of the previous bay opening. With enough AGVs the bays stay chained, as on main.
   - Every fill move waits for the tray leaving its bay, and a bay opens only after the AGV inside it drives out.
   - One AGV waits on a charger when no assignable AGV would otherwise be free for the next insert, also when that insert's bay is still taking the patron's car.
   - A pickup waits on a parked tray only if the event graph stays acyclic.

   <!-- figure: 01_one_agv.png (one AGV on main vs the recorded plan) -->

2. **Keep AGVs off a BLift's lift while its bay is not idle** (`motion_planner`, `action_graph.cpp`)
   - The dispatcher moves a BLift's carriage only while its bay is ready to retrieve or holds a car. The planner routed AGVs through that lift in any state, and the dispatcher refused the command forever (a sim fill stalled at insert 30 with no failed job). This was already the case on main.
   - In other bay states, the lift's floor changes and its stops on other floors are now blocked, both in the traversability mask and in SIPP.
   - A BLift bay leaves an idle state only after the AGVs planned on its lift are off it, and refuses to while an AGV or tray stays on the lift. The action graph keeps its bay commands and lift accesses in planned order.

   <!-- figure: 02_blift_lift.png (main rides BL148 while it is ready to insert; the fix takes VRC 1) -->

3. **Move parked AGVs off the only route to a stall** (`tray_assignment/agv_eviction.cpp`)
   - Chargers sit under stalls. An AGV parked on C14, under P15, blocked the only way into P17. Tray assignment ignores AGVs when it searches routes and moved only those on the stall itself, so it picked P17, validation failed and the insert was dropped. This was already the case on main.
   - When the chosen stall can't be reached past parked AGVs, those on the routes of the plan's tray moves now move to chargers off those routes first. Reachable plans are unchanged.

   <!-- figure: 03_route_eviction.png (main picks P17 past a1 on C14; the fix moves a1 to C10 first) -->

4. **Sim harness: count a patron arrival as handled once its insert job appears** (`scenario`)
   - With bays opening within a second of each other, the sim can seat the patron in a bay that opened just after the request. The event then never counted as handled, although the insert finished.
   - The arrival now counts once its insert job appears: matched by payload, or by a bay that was ready at or after the request, so externally confirmed inserts finish too.

   <!-- figure: 04_patron_arrival.png (timeline of BL148, B21 and the patron_arrival event) -->

### Scope

- No existing recording changes.
- Standby needs a reachable free charger. A fallback for when none exists is a separate change.
- After an AGV rides a BLift up, nothing brings the carriage back before the bay closes; this was already the case on main.
- Related: SW2-1210 (same error on 5675_pecos_combined).

# Why

The 5675_pecos_all fill from empty hung at startup with one or two AGVs: sim-in-cloud v1 hung in all six such fills.

# Testing

| Category | What ran | Result |
|---|---|---|
| Static analysis | `prek`, `clang-tidy` on changed lines, Pylint, mypy | ✅ 0 findings, Pylint 10/10 |
| Unit and scenario tests | motion_planner 89, scheduler 227 (with `SCHEDULER_CHECK_RECORDINGS=1`), scheduler_advanced_tests 7, scenario 5, task_planner 12, common_ros 273, central 253, sim 25, system_tests 4 | ✅ 974/974 |
| Nightly system tests, run locally | the 16 fill and drain tests of `nightly-tests.yml` (pecos sandbox_eng, sandbox_qa, combined, showcase, all; 175_e82nd; 550_w21st; 38_gramercy) | ✅ 16/16, each within its CI time limit |
| Extra system tests | `system_fill_garage` on 5675_pecos_all with 2 AGVs, and with 1 AGV (12-hour sim limit; the test's 6 h ends while the last car parks) | ✅ 36/36 parked, bays ready, in both |
| Sim-in-cloud v1 inputs, run locally | 5675_pecos_all fills: 34 trays with 1, 2 and 3 AGVs; 35 and 36 trays with 1 and 2 AGVs | ✅ 7/7: every insert succeeds, 0 failed jobs, 0 refused VRC commands |
| CI | GitHub Actions | ✅ 40 passed, 2 skipped |
| Greptile | | ✅ 5/5, both findings addressed |

Everything above ran on `f54eb4be9` with the three re-recorded recordings committed after it. Since then the branch was rebased onto main `26bdf1eee` (which adds only `sim_metrics`, `central_api` and docs changes), and the route-eviction commit got a behavior-preserving refactor (`FindRouteBlockers` returns each tray move's blockers), checked with the scheduler build, `insert_job_tests`, `tray_assignment_tests` and `tray_agv_eviction_tests` (37/37, recording checks on) and clang-tidy (0 findings).

### Tests for each fix

Each new test fails without its fix.

1. **One AGV fills several bays**
   - `BayJob.StartupReadiesThreeBaysWith34TraysOneAgv` and `...35TraysTwoAgvs`, plus `RebalanceReadiesThreeBaysWithOneAgvFillingTheFirstBayFirst`: all three bays open and an AGV ends outside them.
   - `BayJob.StartupReadiesThreeBaysWith34TraysThreeAgvs`: with three AGVs, the startup plans as on main.
   - `BayJob.RebalanceReadiesTwoBaysWithAgvInProcessingBay` and `TransitionToInsertLeavesAgvInBay`, `InsertJob.AfterStartupWithOneAgvAndRebalance`, `AfterRebalanceOfFilledBaysWithAgvInBay` and `...WithUnassignableAgvCharging`, `AgvAssignment.HeldBayTransitionDoesNotWaitOnItself`.
   - `InsertJob.AfterInsertWithPatronInOtherBayAndOneAgv`: every stall holds a tray, a car waits in BL148 and a patron drives into B21. a1 refills BL148 and drives to a charger before BL148 opens, so the insert at B21 has an AGV. Found by the nightly pecos_all fill with one AGV.
   - Before: sim-in-cloud v1 hung at startup in all six fills with one or two AGVs. After: all four rerun fills complete; the nightly `system_fill_garage` on pecos_all places all 36 cars with one AGV and completes with two.
2. **AGVs stay off a BLift's lift while its bay is not idle**
   - `MoveJob.AgvToFloorOneRidesBl148VrcOnlyWhenItsBayIsIdle`: an AGV rides BL148 when the bay is ready to retrieve or holds a car, and goes via VRC 1 when it is ready to insert or transitioning.
   - `MoveJob.AgvToBl148UpperStopOnlyWhenItsBayIsIdle` and `BayJob.TransitionToInsertWaitsForAgvOffVrc`, each also with the AGV facing the reverse of the stop's configured heading, and `BayJob.TransitionToInsertWaitsForVrcRide`.
   - `BayJob.TransitionToInsertWaitsForAgvToLeaveVrc`: an AGV on the upper stop drives off before BL148 transitions to insert.
   - Before: a sim fill with one AGV stalled at insert 30 on a refused VRC command. After: no refused VRC commands in any run above.
3. **Parked AGVs move off the only route to a stall**
   - `InsertJob.StallReachedPastAgvOnCharger`: the AGV on C14 moves to C10 before the car leaves B21, and the car parks.
   - `InsertJob.StallReachedPastAgvOnChargerAfterBlockingTrayMove`: the same, with an empty tray on W22 that has to move to P19 first. The AGVs blocking the route are found after each earlier tray move in the plan, not only on the car's route from the start.
   - Before: the 35-tray two-AGV fill dropped an insert ("Cannot find path from 21@90 to 17@-90"). After: no dropped inserts.
4. **Sim harness**: `test_patron_arrival_event.py`: after an accepted request, the arrival takes the insert job with its payload, or else a new insert in a bay that was ready at or after the request (an externally confirmed insert brings its own payload ID). An insert seen before the request, one in another bay, or a rejected request does not count. Before, the 34-tray one-AGV fill waited forever on its first patron although the insert succeeded.

One AGV fills pecos_all slowly: the one-AGV system fill planned and placed all 36 cars with no failed jobs, then hit the test's six-hour sim limit while parking the last car. The test also requires every tray parked and every bay ready, so it reports a failure; a rerun with a longer limit was not done.

Refs: SW2-1324
