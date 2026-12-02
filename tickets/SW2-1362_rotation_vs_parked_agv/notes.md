# SW2-1362: AGV rotating at a node collides with an AGV parked at the next node

Ticket: https://volleyautomation.atlassian.net/browse/SW2-1362 (Bug, To Do, parent SW2-1067). Related: SW2-1348
(FindCollisions ignores initial motions), SW2-1208 (batch wrapper hangs after the sim exits).

Figures: `figures/01_broadway_layout.png` (both parking floors) and `figures/02_rotation_into_parked_agv.png`
(the collision, floor 0 zoom), from `python3 tickets/SW2-1362_rotation_vs_parked_agv/scripts/build_figure.py` (run from the
volley_notes root; reads `360_w_broadway.yaml` at `main` from ~/volley).

## 360 W Broadway layout (main)
- Small site: 46 nodes, 57 edges, 3 floors (z 0, 3.66, 7.32 m), footprint about 31 x 12 m.
- Floor 0: 9 stalls (5 XL in one column at x 21.5, 4 LARGE), 8 waypoints, 2 chargers, lift L116.
- Floor 1: 15 stalls (10 XL in two columns at x 21.5 and 27.6, 5 LARGE), 7 waypoints, 2 chargers, lift L221.
- Floor 2: only BL300, the VRC root node. VRC 1 = L116 / L221 / BL300 at (7.2, 1.9).
- Every node has heading 90. Rotation only at W107 (floor 0) and W211 (floor 1), the main aisle's x = 15 column.
  Both have a single heading axis, so both get the two parallel 180° rotation edges.

## What happened (from the ticket)
- 360 W Broadway v2, sim-in-cloud job `fa1fd742`, `sim-sha-5573002`, RTF 10, 24 trays / 4 AGVs random drain.
- a1 parks at W109 (15.04, 6.28) under t103, heading -90. W107 (15.04, 3.99) is 2.29 m away and allows rotation.
- A replan gives a4 the rotation `(107@-90, 107@90)` with a1 at `109@-90` during `[01:38:08, inf)` in the input.
- The sim reports `a1 collided with a4` 0.47 s after a4 starts turning.

## Geometry
- AGV 4.000 x 1.867 m; rotation circle r = 2.207 m (`PolyAtEdge`). a1's near side is 1.35 m from W107: 0.86 m of overlap.
- Halfway through the turn a4 lies along y and reaches y 5.99, 0.65 m into a1.

## Root cause (checked in code on main, 2026-11-30)
1. `GetAllowedHeadings` (`src/common_ros/src/pose_utils.cpp:106`) gives W107 only {-90, 90} (one heading plus its reciprocal).
2. `PoseGraph` (`src/common_ros/src/pose_graph.cpp:141-163`) sets both `ROT_RIGHT` and `ROT_LEFT` of 107@-90 to 107@90 (180° either way).
3. `GarageGraph` adds one edge per neighbour (`garage_graph.cpp:38`, `boost::add_edge` at `:305`). Two parallel edges
   107@-90 -> 107@90 (`vecS` out-edges allow them).
4. `AgvPlanner::AvoidMotionIn` (`src/planner/motion_planner/src/safe_interval_agv_planner.cpp:124-166`) blocks table edges
   through `GetEdgeFromPoses` -> `boost::edge(src, dst)` (`garage_graph.cpp:124`), which returns one of the two.
5. `SafeIntervalTable` keys by `(collision id, GarageGraph::Edge)`. The hash uses source/target, but equality is Boost's
   `edge_desc_impl::operator==`, which compares property pointers (`/usr/include/boost/graph/detail/edge.hpp:56-60` in the
   container). The twin edge has no entry, and `FindSafeInterval` returns `AllTime()` (`safe_interval_table.hpp:40-42`).
6. The search (`safe_interval_path_planning.cpp:151-211`) walks every out-edge, so it takes the unblocked twin.
7. `FindCollisions(planned_trajectories_, ...)` (`event_trajectory_planner.cpp:553`) never sees initial motions (SW2-1348).

Not yet checked: that the chosen edge was the twin (count `out_edges(107@-90)` to 107@90 in a test: expect 2), and
whether other single-axis rotation nodes in other layouts behave the same (any `rotation_allowed` node with one heading).

## Fix directions
- Add only one rotation edge when ROT_RIGHT and ROT_LEFT point to the same pose (180° turn), or
- block every parallel edge in `BlockLocation`, or key `SafeIntervalTable` edges by (source, target) / edge index.
- Separately: run the final collision check against the initial timeline too (SW2-1348).
