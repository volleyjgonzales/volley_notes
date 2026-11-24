# What

<img width="2868" height="2765" alt="01_tested_scenarios" src="https://github.com/user-attachments/assets/a46161b7-422d-465b-b9b5-f8f2543864b3" />

A rebalance readies every bay that needs it in one plan. On 5675_pecos_all, with half of the three bays to be ready to insert, one rebalance brings an empty tray to the bay VRC BL148 and another to bay B21. Near full, those two fills undid each other in two ways, and this PR fixes both in `AssignTrays` and `AssignEmptyTrayToMove` (`tray_assignment.cpp`):

- **An empty tray in a bay stays there.** The empty-tray search for B21 found t175 inside BL148, where the same plan had just put it, and took it back out. The search now treats trays standing in other bays as immobile, so it picks another empty tray.
- **A blocking tray parks on a node only after the trays that drive through it.** BL148's tray t175 drives out through P170; B21's blocking tray t199 was parked on P170 with no dependency on t175's move, so a valid order had t199 there first and t175 had no path. A blocking tray's move is now ordered after earlier moves that occupy its destination, and a tray's move records the poses on its path as occupied.

Two scenario tests replay the states a pecos_all fill reached when it stalled on `main`:

- `BayJob.RebalanceReadiesTwoBaysNearFull` (new initial state `5675_pecos_all/near_full_bays_ready_to_retrieve`): fails on `main` with "a2's destination pose 148@90 is on the same node as a1"; plans with this PR, both bays transition to insert.
- `BayJob.RebalanceParksBlockingTrayAfterEmptyTrayLeaves` (`5675_pecos_all/near_full_empty_tray_behind_loaded_tray`): fails with only the first fix with "assigned event cost is infeasible"; plans with this PR. In the recorded plan, t199 leaves P150 only after t175 is lowered in BL148.

### Scope

- No existing recorded plan changes.
- Skipping trays in other bays relies on bays being dead ends; every Bay and BLift on `main` has at most one layout edge.
- Merge before SW2-1251/SW2-1252, which rewrite `AssignEmptyTrayToMove`; the stack then needs one rebase.
- Follow-ups: dispatch requeuing a failed rebalance, and BL148's early bay command after VRC deliveries.

# Why

The pecos_all fill stops short of 36 inserts with every bay ready to retrieve (SW2-1121, blocking SW2-1120). Each failed rebalance plan is rebuilt the same way on retry and dispatch drops it, so no bay becomes ready to insert again. On `main` (`a6ee111d7`) the fill stalls at 28 inserts on the first defect; with only the first fix it stalls at 29 on the second, which is the one the ticket describes. With both, every bay can be readied in one plan.

# Testing

- [x] `prek` and `clang-tidy` pass
- [x] scheduler 227 tests, also with `SCHEDULER_CHECK_RECORDINGS=1`
- [x] both new tests fail without their fix and pass with this PR
- [x] `system_fill_garage layout:=5675_pecos_all n_agvs:=3 real_time_factor:=20` locally: 36/36 inserts, `OK` in 745 s, no dropped jobs (`main`: stalls at 28)
- [x] CI passes

Refs: SW2-1121



