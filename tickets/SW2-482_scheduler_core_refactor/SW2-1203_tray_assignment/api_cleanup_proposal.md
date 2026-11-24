# SW2-1203 API cleanup proposal (2026-11-24, PR #1099 at `30abf03ae`)

From Jon's review (optional naming, the charger callback's shape, single input / single output) and Codex review
3. Behaviour-neutral: recordings must stay identical. Not started.

## Naming reference: agvhito

- `Expected` locals end in `_or` (`state_or` 38 times, `message_or`, `layout_or`, ...): same as the scheduler rule.
- Optional **fields and members** have plain names that say what they hold (`order_complete_stamp_`,
  `active_motion_`, `last_completed`, `common_floor`); no `_opt`. Optional locals are named the same way. The
  scheduler's `x_opt` rule (Jon, 2026-11-13) is for locals; struct fields follow agvhito.
- A callable alias is named for its role, `<Role>Callback` (`NodeAccuracyCallback`); related inputs travel in a
  dedicated struct with a `///` line per field (`OrderAssembler::Config`).

So `source_pose_if_applied` should not become `source_pose_opt`; better, it leaves the module (item 1).

## Proposed changes

1. **Replay state out of `PlannedTrayMove`.** The module's move is `{tray_id, destination, occupied_poses}`, a
   move to apply; `occupied_poses` documented as the poses later moves are ordered after (empty for moves found
   by recursion). The main loop's advance, already applied, travels in a scheduler-local wrapper in
   `tray_assignment.cpp`: `struct ChainMove { PlannedTrayMove move; std::optional<GaragePose> applied_from; }`,
   which `EmitMoveChain` takes.
2. **A successful plan has a destination.** One plan type, `TrayParkingPlan { GaragePose destination;
   std::vector<PlannedTrayMove> tray_moves; std::vector<PlannedAgvMove> agv_moves; }`, in a new
   `parking_plan.hpp` with `PlannedTrayMove`, `PlannedAgvMove` and the request.
   - `ResolveBlockingTrays` → `FindTrayParkingPlan(services, state, const ParkingRequest&)` returning
     `std::optional<TrayParkingPlan>` (`agv_moves` empty). `ResolveRequest` → `ParkingRequest`.
   - `ResolveByEvictingAgvs` → `FindParkingPlanByEvictingAgvs(...)` returning `stdx::Expected<TrayParkingPlan>`.
   - `ChooseParkingSpot` → `ChooseTrayParkingPlan(...)` returning `stdx::Expected<TrayParkingPlan>`, moved out
     of `root_path` next to the other parking functions (`blocking_trays.cpp`).
   - `TrayDestinationPlan` and `AgvEvictionPlan` go.
3. **Charger callback with one named input.**
   ```cpp
   struct ChargerQuery {
     /// The state after the relocations tried so far, so chargers they took are not offered again.
     const DiscreteGarageState& trial_state;
     const interfaces::msg::DiscreteAgvState& agv;
     const std::unordered_set<uint32_t>& excluded_charger_node_ids;
     // copy and move assignment deleted, like tray_path_search::Inputs
   };
   /// Free chargers for the query's AGV, nearest by travel time first.
   using FindChargersCallback = std::function<std::vector<interfaces::msg::GaragePose>(const ChargerQuery&)>;
   ```
4. **Layout terms for the heading helpers.** `IsParkingWithoutBayOrCharger(services, state, node)` →
   `IsParkingNode(const Layout&, node_id)`: bays and VECS are their own node types, and no layout in site_config
   has a bay or VECS record on a parking node (checked); nothing validates that for a garage state, so the
   state check only mattered for a malformed state. `WithParkingHeading` → `ResolveTrayParkingPose(services,
   dest, tray_heading, payload_opt)` with the rule written out: on a parking node, the loaded tray's retrieval
   heading when the node has one, else the empty tray's own heading when equivalent; elsewhere `dest`.
5. **Missing tray as an error** (Codex P2): `FindRootTrayPath` returns `"t{} is not in the garage state"`
   instead of throwing `bad_optional_access`. On main this was also a throw.
6. **Sweep fix at the scheduler boundary** (Codex P3): a stage test through `AssignTrays` that fails with the
   pose-only rescan needs a first blocker round that leaves the sweep blocked; try on
   `xl_car_at_w2048_midsize_car_at_w2055` plus a blocker, drop it if no such state exists on a real layout (the
   module test already fails with the pose-only scan).

## History

Recommended: new commits on top of the seven, one per item (1, 2+3, 4, 5, 6), each behaviour-neutral with the
recording check, so the API change can be reviewed on its own. Folding into the seven commits is possible
but the type changes run through commits 3 to 7.

## Implemented at the tip (2026-11-24, working tree on `30abf03ae`, not built; Jon chose to fold into the seven)

- Deviations from the proposal: the plan types stay in `blocking_trays.hpp` (no `parking_plan.hpp`), and
  `ChooseTrayParkingPlan` lives in `agv_eviction.{hpp,cpp}`: next to `FindTrayParkingPlan` it would make the two
  headers include each other. `IsWaypoint` → `IsWaypointNode(const Layout&, id)` with `IsParkingNode`.
  `ApplyTrayMove(state, const PlannedTrayMove&)` takes the move (single input). `ToChainMoves` converts a plan's
  moves for `EmitMoveChain`.
- Unchanged on purpose: the failure texts "Unable to ResolveBlockingTrays to a VECS location" and
  "ResolveBlockingTrays was supposed to find a VECS node here..." in job expansion (behaviour-neutral PR; they
  may surface in plan responses).
- Item 6 (stage-level sweep test) not done: needs a state where a first blocker round leaves the sweep blocked;
  the module test already fails with the pose-only scan.
- Next: Jon reviews the tip diff; build and test; then replay the seven commits with the cleanup folded in.
- Done 2026-11-24: folded into the seven and replayed on main `b19de26a6` with #1084 ported; tip `92de6b818`
  (see SW2-482_notes Status).
