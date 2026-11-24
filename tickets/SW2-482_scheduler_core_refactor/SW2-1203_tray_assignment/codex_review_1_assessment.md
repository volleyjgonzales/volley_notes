# Codex review 1 of SW2-1203: assessment (2026-11-23)

Codex reviewed `3c89b4d04` .. `9d587397f` (pushed). It reran every commit with `SCHEDULER_CHECK_RECORDINGS=1`:
all green, no recording deltas. Jon's rule for this round: fix real bugs in this PR when the fix is small
and touches the recordings little or not at all.

## Verdicts

| # | Codex says | Verdict | Action |
|---|---|---|---|
| 1 | Blocker rescan checks poses, the search checks swept edges | **Real, inherited.** `tray_path_search` queries each traversed edge (`Query(…, tray.pose, garage_edge)`); `TraysBlockingPath` (the old rescan) and the advance check queried poses only, so a tray in a rotation's sweep is missed | **Fix here** (working tree): edge plus pose per step; the span starts where the tray stands. Recordings decide whether it stays small |
| 2 | Cheaper route keeps the old route's blocker set | **Real, inherited, outside this package.** `OpenSet::LowerCost` updates cost, not the queued state; `SearchState` compares by vertex. A generic fix (update the node's state) would also change SIPP, whose `State` leaves `entry_speed_` out of `==` for the same reason: motion planning, many recordings | **Defer:** own ticket in motion_planner (both users) |
| 3 | Blank-tray request at a pose where an empty tray already stands fails "moving in-place" | Plausible, inherited; job expansion is not known to create such a request | Defer: own ticket with a stage-level reproduction |
| 4 | Destination-less root move and recursive blocker moves register no occupancy | Real, known: SW2-484's second planned fix | Defer to SW2-484 (planned) |
| 5 | Root path mask uses the generic TRAY id for loaded trays | Real, inherited; **#1084 (SW2-1284) changes that exact line** to the root tray's footprint | Comes with #1084 on rebase |
| 6 | Allocation timing changes edge insertion order | Known (Q8); recordings unchanged; SW2-484's first planned fix | Defer to SW2-484 (planned) |
| 7 | Trial-move log text changed | Intentional, already in the PR text | Keep; PR text says so |
| 8 | Parking heading changes a pose after its reachability was checked | Plausible, inherited (`WithParkingHeading` after the search and the eviction check) | Defer: ticket |
| 9 | Stash flag and heading tiers not propagated to blockers / recursion | Real as described; whether blockers may stash when the root may not is a policy question (SW2-905 designed the flag for the root only) | Defer: ticket, needs a decision |
| 10 | Greedy searches cannot backtrack | Design; true | Defer (SW2-484 / SW2-487 solver work) |
| 11 | Blocker scans recompute footprints; `Query` copies sets | Perf; the `Query` copy goes with #1098 (flat table) | Defer |
| 12 | Trial-move contract, `source_pose_if_applied`, commit 6's option booleans | Design; Jon's call | Ask |
| 13 | `GarageServices` wider than most helpers need | Design; Jon chose the bundle | Ask (default: keep) |
| 14 | Test fixture passes a temporary logger to `CollisionTable`, which stores a reference | **Real (test only)**; harmless today because the table logs only during construction; #1098 removes the member | **Fix here** (working tree): `Garage` owns its logger |
| 15 | Some tests miss the decision they name | Partly fair | New swept-edge test with this fix; more in SW2-484 |
| 16 | Exported static archives, header alias/include, includes | Alias and include in `scheduler.hpp` are unneeded: **fix here**; `<compare>` stale and `<iterator>`/`<optional>` missing in `tray_assignment.cpp`: **fix here**; private targets: SW2-1204 | Partly fixed |
| 17 | Rename `ResolveBlockingTrays` → `PlanTrayRepark`, `ChooseParkingSpot` → `PlanParkingWithEvictions`, `illegal_poses` → `reserved_poses` | Naming; Jon's call | Ask |

## Working tree (not built, awaiting review)

- `root_path.{hpp,cpp}`: `TraysBlockingPath` checks, for each step after the first, the step's pose and
  the edge swept from the step before (`GetEdgeFromVertices` + `GetPosesFromEdge`). The rescan passes
  the path from where the root tray stands; the advance check passes the current step and the next
  (`std::span(root_tray_it, 2)`). The current pose is no longer checked: a tray colliding with the root
  tray's own pose cannot exist in a valid state.
- `tray_root_path_tests`: `BlockersIncludeSweptEdges` finds an out-edge of P2117 whose sweep hits a tray
  its end pose does not, and expects `TraysBlockingPath` to report it (asserts such an edge exists).
- `garage.hpp`: the helper owns `logger_`, declared before the collision table.
- `scheduler.hpp`: no module include, no alias; `job_expansion.cpp` and `tray_assignment.cpp` declare
  the alias. `tray_assignment.cpp`: `<compare>` out, `<iterator>` and `<optional>` in.

Proposed history: the swept-edge fix as a new commit 7, `fix(scheduler): count trays in the root
tray's swept edges when rescanning its path` (with its recording diff reviewed if any); the logger and
header/include clean-ups as fixups into commits 1, 3 and 6.

## Done (2026-11-23, on Jon's word)

- Finding 1: committed as commit 7 `7ef2599b1` `fix(scheduler): count trays in the root tray's swept edges
  when rescanning its path`. Checked the whole graph: on 275_sunrise_b (1024 edges) and
  5675_pecos_combined (164 edges) no edge sweep is blocked by a tray that leaves both its poses free, so
  the bug cannot show on these layouts (Codex reproduced it on a scratch layout) and the recordings are
  unchanged. The planned swept-edge witness test found no witness and was replaced by
  `RescanFindsSearchBlockers` (the rescan finds every blocker the search reported).
- Finding 14 folded into commit 1; finding 16 (header alias/include, `tray_assignment.cpp` includes)
  folded into commit 6.
- New shas: `d4c12e079`, `ac1724bef`, `1595da532`, `91e1fa53f`, `fcb4cb1c0`, `245dc8666`, `7ef2599b1`.
  Tip tree identical to the tested tree; commits 1 and 6 built alone with their module tests; tidy 0;
  scheduler 184 tests plain and with the recording check, advanced 7, planner_core 24. Jon force-pushed;
  origin matches `7ef2599b1`. Backup branch `jmg/SW2-1203/backup-3230f8780` deleted on his word.
