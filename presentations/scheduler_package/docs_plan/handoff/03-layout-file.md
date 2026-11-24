# Stage 2 hand-off: 03 Layout file

Checked against `main` at `0c91dfda0` (export in the session scratchpad), plus `git -C ~/volley show origin/main:` for
`src/common_py/common_py/layout.py` and `src/common_py/test/test_load_all_layout_yamls.py` (not in the export).
`npm run verify -- layout-file`: no problems in this tab.

## Summary of changes

- Words: 5,092 before, 5,575 after (comments and tags excluded). Rewritten from the code, not edited.
- Now a reference tab: one table per block (top level, nodes, edges, parking windows, floors, VRCs) with key, type
  (read as → stored as), required/default, meaning, read by, parser check. Short per-key notes (h3) only where a cell is
  not enough (ids, node types, headings, rotation, inbound heading, size limit, bay keys, edge geometry).
- Added: "Layouts on main" (table of the files in `site_config/layouts/` and who uses them, floor specs),
  "Edge speed is not a layout key" (restricted edges come from node type via `IsRestrictedNode`), the Python loader and
  its differences, the validation table extended (Python load test catches some faults), "Where the tests are".
- Cut: the concept prose on poses, slots and frames (now tab 02; linked with `#doc-garage-model`), the VRC ride figure
  and narrative, the long inbound-heading story (one table), the proposals table (now a four-item list).
- Issues re-checked: kept the phantom edge, the empty-VRC underflow and the index-vs-id edge message (sharpened: the
  Python loader writes ids into the same message); the charger heading and name-based items are one line each, fixed
  in PR #1018. New issues: two `GarageGraph` helpers build unwrapped inbound poses (test-only callers); `GetEdge`'s
  cross-floor check runs only in the tape layout; `GetFloorZForFloorId` returns 0.0 for an unknown floor and feeds
  `ComputeVrcFloorTransitSeconds`.

## Facts corrected

| Old claim | Code on `main` | Where |
|---|---|---|
| Pecos bay order `[21, 7]`, B7 tried first for a retrieve and sets the heading cache | bay 7 has `prioritization_value: 1` (`6246531ca`): order `[7, 21]`, B21 tried first, B21 sets the cache | `layout.cpp`, `scheduler.cpp`, Pecos YAML |
| `BuildStaticObstacleFilter` refuses a graph and table whose md5s differ | no md5 check in the motion planner; md5 is the cache key and goes into VersionInfo, compared by central `ConsistencyMonitor` | `collision_geometry.cpp`, `consistency_monitor.cpp` |
| Buffer used by `CalcOverlappingSizedPoses`, which nothing reads | that code was deleted (`e78266f01`); only vis calls `GetBufferedResourceWindow` | `vis/src/...`, `pose_graph.cpp` |
| `insert_floor` never read | not read by scheduler or central; read by launcher `bay_nodes.py` (Python loader) and bay sim | `launcher`, `sim/src/bay_sim.cpp` |
| `root_node` read only by `GetRootNodeForVrcNode`, which nothing calls | still no caller of that function, but `GarageTracker::CorrectVrcTrayPoses` reads `root_node_id` | `central/src/garage_tracker.cpp` |
| `GetGarageLayout` server and clients outside the sources | vis `LayoutVisualizer` reads it and indexes nodes by edge index (consistent) | `vis` |
| Tray window size not in the snapshots, drawn nominal | `kTrayLength` 4.2672, `kTrayWidth` 2.1336, `kTrayHeight` 0.5017 m; `kBayHeight` 3 m | `common/constants.hpp` |
| Cross-floor edge between non-lift nodes throws at start-up | `GetEdge` throws, but only the tape layout (and two uncalled helpers) call it; the planners accept it | `layout.cpp`, `tape_layout.cpp` |
| Parser validation is the only layout check | Python loader raises on unknown edge ends, duplicate ids, unknown sizes, bad nesting; `test_load_all_layout_yamls.py` runs it on every file | `common_py/layout.py` |
| Scheduler reads `layout` via `node->Param` in `SchedulerComponent` | `rclcppx::DeclareRequiredParameter` in `SchedulerRos::LoadParameters` | `scheduler_ros.cpp` |
| Static filters / SIPP `GetTraversableEdges` / open-space search read window sizes | `BuildTraversabilityMask`, `SafeIntervalEnvironment::IsTraversable`, `tray_path_search` (`HasHeadroomForPayload`) | motion_planner |
| `SignedAngleDist` sign inferred | `atan2(sin(b - a), cos(b - a))` | `common/math_utils.hpp` |
| Pecos file 352 lines | 353 | Pecos YAML |

## Not verified

- "A list key that is absent is read as an empty list" (`parking_windows`, `nodes`, `edges`): from yaml-cpp's behaviour
  for iterating a missing key on a non-const node; not run.
- The message of a yaml-cpp exception for a missing required scalar (says it names neither key nor node).
- Python loader `headings` "wrapped, order kept" is from reading `wrap_deg(h)`; `wrap_deg`'s range not checked.
- The "Used by" column of the layouts table comes from `git grep -w <name>` on `origin/main` outside the layouts folder.
- No statement was observed in a run.

## Removed or replaced ids

No heading ids removed. Figure ids removed from this tab (no other file referenced them):
`ly-fig-107_node_to_poses`, `ly-fig-108_inbound_heading`, `ly-fig-114_vrc_ride`.
New ids: `ly-layouts-on-main`, `ly-edge-geometry`, `ly-edge-speed`, `ly-python-loader-differences`,
`ly-unwrapped-inbound-poses`, `ly-where-the-tests-are`.

## Requests for other tabs

- **02 Garage model:** this tab links to the tab only (`#doc-garage-model`) for frames, poses, slots and VRCs end to end.
  Figures 107 (node to poses) and 114 (VRC ride) are no longer used here; 107 could serve tab 02's pose section if
  wanted. 114 (`fig_vrc.py`) still names Chugg/SIPP/ContinuousState and describes VRC support as of `a468657f`; if tab 02
  adopts it, it needs the rename and a check against PR #1080's VRC gate times.
- **06 Motion planning:** the restricted-edge rule is summarised here (`#ly-edge-speed`); tab 06 owns the parameter
  table. Consider linking `#ly-node-types` for which node types are restricted.
- **05 Task planning:** bay order on Pecos is `[7, 21]` (B7 preferred insert-ready, B21 first for a retrieve). Link
  `#ly-bay-only-fields` for the tie rule.
- **10 Simulation:** the old link to `#ly-the-file-at-a-glance` still resolves (heading now "Top-level keys");
  `#ly-layouts-on-main` lists the layouts on `main`.

## Figures

- Changed and rebuilt (dark and light): 105 (reader cards renamed to current symbols, `[7, 21]`, central and vis cards,
  removed md5 check and sized-pose overlaps, sources footnote), 106 (YAML panel line numbers shifted by one from line
  79 on, with an assert on two anchor lines; bay-order and buffer captions), 109 (real tray size, buffer lane now ends in
  vis, readers renamed, `kBayHeight` 3 m), 110 and 111 (line-number citations removed from titles and footnotes;
  `SignedAngleDist` no longer "inferred"). `DOC` in both modules now `03-layout-file.html`.
- Not used by this tab any more and left as they are: 107, 108 (`fig_layout.py`), 114 (`fig_vrc.py`). 108 is stale:
  it says bay order `[21, 7]`, labels bay 7 as `bay_prioritization_.back()`, and its YAML highlight lines (81-83,
  118-120, 147-149) are off by one since line 79 was added. Fix or delete in stage 3.
- `build.py` also rewrote the shared light-theme map and CSS (`lightmode.write_map_and_css`), as it does for any build.
- Not looked at in a browser; `build.py` reported no text overlaps after one fix in 109.

## Site requests

None.
