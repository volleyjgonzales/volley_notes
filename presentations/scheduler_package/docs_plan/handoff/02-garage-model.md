# Stage 2 hand-off: 02 Garage model

Checked against `main` at `0c91dfda0` (export in the session scratchpad), plus `git -C ~/volley log
a468657f..origin/main -- src/common_ros src/interfaces src/vrc` and the VRC commits in `planner` and `central`.
`npm run verify -- garage-model`: no problems.

## Summary of changes

Words (tags and comments stripped): **10,106 before, about 9,800 after** (target 8k; about 22% over, mostly
tables: the DGS event table, the VRC stage table and the Layout / GarageGraph call tables are reference a
reader looks things up in; cut further in stage 4 if wanted).

- New scope box and intro; "Checked against `0c91dfda0`".
- Structure: 1 The physical garage (Pecos facts, words for places, asset types, value notation) · 2 Coordinate
  frames and the heading (one account) · 3 The four classes · 4 From the layout to the graph (one account) ·
  5 `DiscreteGarageState` (L2) · 6 VRCs end to end · 7 What to remember · 8 Where the tests are.
- **Merged the duplicates.** Frames: the old Background account (`bg-geometric-versus-logical-position`, heading
  row and Figure 78) and the old Layout account (`ly-agv-coordinate-system` and its h3s) are now one section 2;
  `bg-geometric-versus-logical-position` moved into it. Layout-to-graph: the old `PoseGraph` neighbour rules and
  `GarageGraph` edge-typing bullets in section 3 now point to section 4 (`ly-vertices-and-edges`), which is the
  single account; section 3 keeps storage and lookups only.
- **Boost walk-through** (7-row template table, "why the vertex is not a GaragePoseMsg", five consequences,
  edge-property styles, the bundled-style rewrite, Figure 81) cut to one paragraph under the kept id
  `bg-reading-the-boost-adjacency-list-type`, with a link to the Boost 1.84 `adjacency_list` page.
- File-frame evidence table moved into a deep dive (`gm-deep-dive-frame-evidence`).
- `bg-when-getvertexfrompose-returns-nothing`: trimmed; file:line cites removed.
- **`DiscreteGarageState` brought to L2**: what it holds (member table), how events apply (check then mutate,
  `stdx::Result`, per-event-family table of checks and effects, what is not checked), `Set` (order, partial state
  on failure, `ValidateBaseState`), who holds a copy (scheduler and central).
- **"VRC support across the pipeline" replaced by "VRCs end to end"** (same id `ly-vrc-support-status`, because
  nine `class="ref"` links in tabs 01, 04, 05, 06, 10, 11 point at it): floors/gates/ride, one row per stage
  (garage model, task planning, motion planning, action graph, dispatch, safety checker) linking to `#doc-*`,
  known gaps, tests. Figure 112 dropped.
- Added "What to remember" and "Where the tests are".
- `docs.ts`: summary now mentions VRCs. `glossary.yaml`: new term "VRC ride" → `gm-vrc-floors-gates-and-the-ride`.

## Facts corrected

| Old claim | Code on `main` | Where |
|---|---|---|
| `event->ApplyTo` returns `BoolStringPair` | `[[nodiscard]] stdx::Result ApplyTo(DiscreteGarageState&)` | `planner_core/schedule_events.hpp` (PR #1056) |
| "Not quite atomic": `OnEvent(AgvPoseChangedMsg)` moves the tray before its last check | `OnEvent` removed (PR #1056); every handler checks before its first write (PR #1079, `fd0996f25`) | `discrete_garage_state.cpp` |
| `PoseGraph` has `overlapping_sized_poses_` | Removed with `polygon_utils` (PR #1078, `e78266f01`) | `pose_graph.hpp`; Figure 75 fixed |
| `GetOutEdges` returns an iterator pair | `std::ranges::subrange`; `GetSource` / `GetTarget` added (PR #1071, `74fb63ef8`) | `garage_graph.hpp`; Figures 75, 76 text fixed |
| `BuildStaticObstacleFilter`, `GraphFilterProperties`, `ctx->keep_out_filter_by_footprint` | `BuildTraversabilityMask(id, state, table, ignored)`, `TraversabilityMask`, `ctx->keep_out_masks` / `BuildKeepOutMasks` / `FindKeepOutMask` | `motion_planner/traversability_mask.hpp`, `plan_context.hpp`; Figure 52 fixed |
| Footprint evidence in `polygon_utils.cpp` (`CalcOverlappingSizedPoses`, `CreateRectangularPolygon`, Boost-rotates-clockwise comment) | File deleted; the rotation sign is now stated from `ComparableGeometry::Rotate` (`rotate_transformer`) and `BayOdpEntity::PolyAtPose` vs `CollisionEntity::PolyAtPose` | `collision_geometry.hpp/.cpp`; Figure 115 fixed |
| `ScheduleEventDag::Vertex` | `EventDag::Vertex` | `planner_core/event_dag.hpp` |
| Bay order on Pecos `[21, 7]` (implicit) | Bay 7 has `prioritization_value: 1`: `[7, 21]` | `5675_pecos_combined.yaml` |
| P17 "can only leave through P15 or P20" | Neighbours are P15, P20 and charger C16 | Pecos YAML |
| Task planning: "Bays use system_floors[0] as the retrieve floor" | Only the bay transition to ready-to-retrieve names `GetFirstSystemFloor` | `job_expansion.cpp` |
| Motion planning: `PlanEventSequential(VrcTransition)` written but never called; ride time leaves out door times | `EventTrajectoryPlanner` returns "VRC transitions are not supported"; ride time includes gate close + open (`VrcDoorsDuration`, PR #1080, `4105044ab`) | `event_trajectory_planner.cpp`, `safe_interval_path_planning.cpp`, `static_path_planning.cpp` |
| Action graph: per-VRC chaining skips an edge that would close a cycle | Fails the plan with "Cannot order VRC … access"; accesses ordered in motion order (PR #1095, `6c1d363f0`) | `action_graph.cpp` |
| Dispatch converts a VRC command for a BLift into `MOVE_LIFT_TO_FLOOR` | Nothing sends it; the bay state machine rejects it | `bay/src/bay_state_machine.cpp` on `origin/main` |
| VRC safety: only the BLift-bay-idle rule | Plus `IsVrcAccessSafe` (idle at the floor, gate open), stale-report stop, start only with idle VRCs, every VRC state change tracked, future state carries AGVs/trays with the carriage (PR #1094) | `garage_safety_checker.cpp`, `central/dispatch.cpp`, `execution_garage_state.cpp` |
| "Unknown floor id yields z = 0 silently" (graph) | `AddEdge` throws for a VRC endpoint with no floor z (`GetFloorZForFloorId` still returns 0, used for action durations; not mentioned in the tab) | `garage_graph.cpp`, `layout.cpp` |
| Constructor cited as `scheduler.cpp:86`, `tray_assignment.cpp:487`, etc. | File:line cites removed | — |
| `GarageEntityId` letters | `'s'` system kept: set in `ros_utils.cpp` (the `.msg` comment lists only a, b, t, v) | `ros_utils.cpp` |

## Not verified

- Boost.Geometry's `rotate_transformer` turning clockwise for positive angles: from Boost's convention (the
  `polygon_utils.cpp` comment that stated it is gone). The rotation-sign issue remains "read from the code, not
  observed".
- The body-frame B axis definition (team convention; no file defines it), and `kAgvLength` / `kAgvWidth` values
  (`common/constants.hpp` not exported).
- "Dispatch stops" on a stale VRC report: read from `dispatch.cpp` (the flag joins the stop condition); not run.
- That the vrc node's parameter names match the scheduler's `vrc.*` ones at deploy time (launcher not checked).

## Removed or replaced ids

- `bg-fig-81_boost_pose_graph` (figure removed with the Boost walk-through; no links to it).
- `ly-fig-112_vrc_support_status` (stale figure removed; no links to it).
- `ly-vrc-support-status` kept on the new "VRCs end to end" section. Other tabs' sentences around those refs may
  still describe the old "support status" matrix (e.g. "VRC support is a skeleton"); owners please re-read them.
- No other id removed. New ids: `gm-deep-dive-frame-evidence`, `gm-what-the-state-holds`,
  `gm-how-events-change-the-state`, `gm-loading-a-state`, `gm-who-holds-a-copy`, `gm-vrc-floors-gates-and-the-ride`,
  `gm-vrc-stage-by-stage`, `gm-vrc-gaps`, `gm-what-to-remember`, `gm-where-the-tests-are`.

## Requests for other tabs

- **11 Refactor / 12 Theory** link to `bg-reading-the-boost-adjacency-list-type` for the template walk-through;
  it is now one paragraph plus a Boost link. The "bundled-property rewrite" proposal (formerly here, pointing to
  `nm-garagegraph`) is no longer in this tab; 11 may keep it in its naming table.
- **03 Layout file**: the slot-name rename idea (`ly-improvements-in-the-format`) is no longer linked from here.
  VRC layout validation details (stops must be Lift/BLift, empty `nodes`, `GetFloorZForFloorId` returning 0 for an
  unknown floor) belong in 03's issues list if still true.
- **07 Action graph**: glossary term "VRC ride" lists `InsertVrcActionsIntoDag` as a code spelling; retarget that
  spelling to your section if you add one. The trailing-ride drop in `CollectAndCollapseTrajectoryMotions` (no
  flush after the loop) is listed in this tab's gaps; 07 may want the detail.
- **08 Dispatch**: this tab summarises VRC tracking, stale reports and gate safety in one table row; the detail
  (`IsVrcGarageInfoStale`, `ActOnStarting`, `send_ready_agv_adaptor.cpp`, `ExecutionGarageState` carrying the
  carriage) is yours.
- **04 Plan call**: events now say "check, then mutate" at the `DiscreteGarageState` level here; 04 covers
  `ApplyTo` and the event DAG and can link to `gm-how-events-change-the-state`.

## Figures

- Changed and rebuilt (dark + light): **52** (`fig_concepts.py`: "Who uses it" now `BuildTraversabilityMask`,
  `BuildKeepOutMasks`, `ctx->keep_out_masks`, `FindKeepOutMask`), **75** (`fig_garagemodel.py`: removed
  `overlapping_sized_poses_` and `GetOverlappingSizedPoses`, added `GetSource/GetTarget`, `GetOutEdges` returns a
  subrange, `SizedPoseMsg` box relabelled), **76** (same module: "subrange" instead of "iterator pair"), **115**
  (`fig_frames.py`: all `polygon_utils` references removed; rotation-sign panel cites `ComparableGeometry::Rotate`).
- No longer used by any tab: **81** `81_boost_pose_graph` (correct, just unused) and **112**
  `112_vrc_support_status` (stale: Chugg, SIPP, ContinuousState). Registry entries left in place; stage 3 may
  delete them from `registry.py` / `fig_vrc.py`.
- Not changed, checked: 15, 16, 51, 77, 78, 79, 80, 148 (15's "sandbox_eng" label refers to the YAML comment
  sections, still present).
- No new VRC figure; a sequence figure of one ride (plan → action graph commands → dispatch gate check) would
  help section 6 if someone has time.

## Site requests

None.
