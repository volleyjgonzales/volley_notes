Title: [SW2-1211] Check before mutating in DiscreteGarageState's event handlers

# What

Three `DiscreteGarageState::ApplyEvent` handlers modified the state before all of their checks had passed. Each now completes every check before its first write; the result of a successful event is unchanged.

- **Tray removal**: the AGV's `tray_id` was cleared before the payload and state-match checks.
- **AGV move**: the carried tray was moved before the check that the destination node is free of other AGVs.
- **AGV raise**: a tray was linked before the other trays on the AGV's node were checked.

`TrayPoseSetManually` now keeps the tray and AGV links consistent:

- A tray moved off its AGV to a pose without a lifted AGV is unlinked from that AGV.
- A lifted AGV facing the reciprocal heading is linked, as in the other handlers, and a tray turned 180° on its own AGV keeps its link.
- A tray that references a nonexistent AGV is rejected instead of inserting an empty AGV.

`AgvExistenceChanged` gets the same treatment:

- Adding an AGV under a tray that another AGV already carries is rejected.
- Removing an AGV whose tray does not exist is rejected instead of inserting an empty tray.

`GarageSafetyChecker` handles the manual tray moves that the state now accepts:

- A tray set onto a lifted AGV facing the reciprocal heading is now linked, and the checker accepts it: the AGV is matched on the node and `IsAngleOrReciprocal`, as in the state handlers. Previously the exact-pose check failed and dispatch stopped.
- The handler no longer returns as soon as it finds an AGV at the tray's start pose. It restores that AGV's bare body (at its own pose and lift state), then places the tray at its new pose, on its carrier or as a free tray. This fixes two cases:
  - A tray turned 180° on its own AGV kept no footprint. On main the state rejected this move, so the checker never saw it.
  - A tray moved off an AGV with the same heading was never placed at its new pose. This was already wrong on main.
- The start-pose AGV lookup also accepts the reciprocal heading, so a tray moved off a reciprocal carrier no longer leaves the AGV with the tray's footprint.

The tray and AGV removal state-match checks are split per field. Each error reports the value in the event and the value in the state; only the first mismatch is reported.

### Scope

- Limited to `discrete_garage_state.cpp`, `garage_safety_checker.cpp` and their tests; GarageTracker and the scheduler are not modified.
- The checker now restores the body of any AGV on the tray's start node that is aligned with the tray, whether or not it carries the tray. For a lowered AGV under a free tray this re-applies the same body, but it can now fail and stop dispatch on a manual move that used to pass; such a failure means the checker's occupancy was already inconsistent.
- Newly rejected: adding an AGV under a tray another AGV carries. Changed successful results: the three `TrayPoseSetManually` link cases above. The scheduler never emits `TrayPoseSetManually`.
- When an AGV move fails both the shared-node check and the carried-tray lookup, the shared-node error is now the one reported.

# Why

`ApplyEvent` guarantees that a rejected event leaves the state unchanged, and GarageTracker relies on that: it publishes only the events that apply. Two of these cases are reachable from GarageTracker today:

- Removing a tray that carries a payload through the remove-tray service is rejected and publishes nothing, but the tracker's state kept an AGV without its tray while the tray still referenced the AGV, so the state diverged from what was published.
- A rejected AGV move from an AGV report left the carried tray at the destination. On the next report the tray's heading was compared against the AGV's previous heading, which could set an aligned tray to reciprocal.

The manual tray move left inconsistent links on success: a tray kept referencing an AGV that no longer carried it, and a tray set reciprocal onto a lifted AGV stayed unlinked, so the AGV's next move left it behind.

# Testing

- [x] New tests verify the error and that the full state is unchanged: `RemoveTrayWithPayloadFromLiftedAgvLeavesStateUnchanged` (the GarageTracker case), `RemoveTrayWithMismatchedEventLeavesStateUnchanged`, `MoveAgvWithTrayOntoOccupiedNodeLeavesStateUnchanged`, `RaiseAgvUnderNonParallelSecondTrayLeavesStateUnchanged`, `AddAgvUnderTrayCarriedByAnotherAgvLeavesStateUnchanged`, `RemoveAgvWithMismatchedEventNamesTheFieldAndLeavesStateUnchanged`; `ManuallyMoveTrayToAnotherAgvAndFailIfDestinationHasTray` now does the same
- [x] `ManuallyMoveTrayOffAgvToEmptyNodeUnlinksIt`, `ManuallyMoveTrayReciprocalOntoLiftedAgvLinksIt`, `ManuallyTurnTrayOnItsOwnAgvKeepsLink`
- [x] `GarageSafetyChecker` tests, each confirmed to fail on the previous checker: `ManuallyMoveTrayOntoAndOffReciprocalLiftedAgv`, `ManuallyTurnPayloadTrayOnItsAgvKeepsItsFootprint` (both directions; checks that the payload's footprint still blocks a neighbouring tray), `ManuallyMoveTrayOffSameHeadingAgvPlacesIt`
- [x] `prek` and `clang-tidy` pass
- [x] common_ros (233), central (222), scheduler (147) and scheduler_advanced_tests (6) pass with `SCHEDULER_CHECK_RECORDINGS=1`; recordings unchanged
- [ ] CI passes

Refs: SW2-1211
