## A. Verdicts

1. **Change the result type.** Pins are fixed constraints for the residual solve, derived by the garage adapter after computing eligible edges. Keep the ready-move and AGV scan order, including first-unused eligible AGV on the tray node, and return ordered index entries so binding inserts pins first and accepted residual entries second. Both residual edge insertion and the final AGV map’s iteration can affect recorded plans through matching ties and pickup-DAG vertex order.

2. **Change the dispatch slightly.** Empty-tray selection fills the tray ID and destination heading, then continues through prescribed planning. Keep two plan types and build `ParkingHooks` in the parking caller beside the synchronous choose call, using the same sorted predecessor list for the read-only DAG/root cycle check and emission. The check controls fallback inside the chooser, while `MakeParkingRequest` only extracts the tray ID, unevictable AGVs, and heading flag.

3. **Agree.** Same-run makespan would help diagnose a concrete timing regression. The existing canonical plan replay already supplies the parity check for this stack, so park `PlanTrace`, the overload, makespan reporting, and report tests.

4. **Agree.** Write the refactors fresh from `73b3a73b8`. Both stages already share `ValidatePlanEvents`, their store contracts differ because AGV ordering can remove redundant edges, and eviction masks have distinct exclusion rules.

5. **Agree.** Keep parking and prescribed moves together in PR 4 because they establish both writer entry points in one pass. PR 2 adds rejection behavior for invalid store results, so describe PRs 3 and 4 as the behavior-preserving refactors.

6. **Agree, with narrower wording.** The AGV residual solver exactly minimizes the maximum estimated edge cost at the required cardinality, with the existing pins-only outcome on residual infeasibility. Tray decisions use garage-specific searches over the working snapshot, with DAG feasibility consulted for parking evictions.

## B. Converged design

`MovePtr` is `std::shared_ptr<TrayMove>` and `ReadyMoves` is `std::vector<MovePtr>`.

| Step | AGV round | Tray move |
|---|---|---|
| Extract | `MakeAgvRoundProblem(const AssignmentContext&, const AgvAssignmentState&, const ReadyMoves&) → Expected<AgvRoundProblem>` | `MakeParkingRequest(const Input&, const TrayAssignmentState&, const TrayMove&) → Expected<ParkingRequest>` for a blank destination |
| Decide | `SolveAgvRound(const AgvRoundProblem&) → Expected<AgvRoundMatching>` | `ChooseEmptyTray(const GarageServices&, const DiscreteGarageState&, const GaragePose&) → Expected<TrayChoice>` for a blank tray ID |
| Decide parking | | `ChooseTrayParkingPlan(const GarageServices&, const DiscreteGarageState&, const ParkingRequest&, const ParkingHooks&) → Expected<TrayParkingPlan>` |
| Decide prescribed | | `PlanPrescribedMove(const GarageServices&, const DiscreteGarageState&, uint16_t, const GaragePose&, const Logger&) → Expected<PrescribedMovePlan>` preserves clearing failure diagnostics |
| Bind or apply choice | `MatchReadyTrayMoves(const AssignmentContext&, const AgvAssignmentState&, const ReadyMoves&) → Expected<TrayMoveByAgv>` binds indices before the existing pickup ordering and emission calls | Apply `TrayChoice` with the existing setters, then plan the prescribed move |
| Emit | Keep `BuildAgvOrderDag` and `AssignMatchedTrayMoves` in `AssignReadyTrayMoves` | `TrayDagWriter::EmitParkingPlan(const MovePtr&, const TrayParkingPlan&, std::span<const ScheduleEventSPtr>) → Result` and `TrayDagWriter::EmitPrescribedMove(const MovePtr&, const PrescribedMovePlan&) → Result` |

`AgvRoundProblem` holds AGV IDs, move count, indexed costs, and pins in selection order. Build the residual edges in the existing move-then-AGV order. `AgvRoundMatching` carries ordered `(AGV ID, optional move index)` entries, preserving explicit unmatched entries and omitted AGVs.

`PrescribedMovePlan` owns the resolved destination, collision ID, path, and clearing rounds with the advanced-step count. Parking captures the source before emission. Prescribed emission reads it after the clearing rounds, which can advance the root tray.

## C. PRs and tests

1. **PR 1, stage API, in review.** Run existing stage and canonical plan recordings.
2. **PR 2, `73b3a73b8`, validated stores.** Run store rejection, matching validation, and canonical plan recordings.
3. **PR 3, AGV round problem.** Run AGV tests and canonical recordings. Table-test mixed pins, empty and infeasible residuals, unmatched versus omitted AGVs, and tied costs.
4. **PR 4, tray move decisions.** Run canonical recordings and tray tests covering empty selection, eviction and cycle fallback, and prescribed clearing with root advancement.

This was a read-only review. The proposed parity checks were unrun.

## D. Park or defer

Park both experiments, both selectors, and their ROS and launcher wiring. Defer new injection points, parameters, validator consolidation, and mask deduplication.