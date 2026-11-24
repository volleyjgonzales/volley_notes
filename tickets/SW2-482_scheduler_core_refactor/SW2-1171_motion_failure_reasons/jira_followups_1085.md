# Follow-up tickets for #1085 "Not in this PR" (drafted 2026-11-19)

Created 2026-11-19 with acli (Task, parent SW2-482, assignee Jon, label Scheduler_and_Dispatcher); links read back: 1322 Relates 1252/1323, 1323 Relates 1252/1322. #1085 "Not in this PR" now links SW2-1317, SW2-1322, SW2-1323.

Asked for by volleyjlessner on #1085. Checked Jira first:

| PR item | Ticket |
|---|---|
| Why the search stopped (goal, nothing left, expansion limit) | Exists: SW2-1317 "Motion planner: a failed route search does not say why it stopped" (To Do, Relates SW2-1252) |
| Tray path search: two states equal when their vertices are equal | Created: SW2-1322 (Draft A) |
| Replace a stored state when a cheaper route is found | Created: SW2-1323 (Draft B). SW2-1318 is a different problem (timed search) |

Same layout as SW2-1309 to SW2-1318. Links for both: Relates SW2-1252; A and B relate to each other.

---

## Draft A

Summary: Motion planner: the tray route search keeps only one route per position, so it can miss the cheapest route

**Issue**
When the scheduler moves a tray, the route search charges the travel time plus 30 seconds for each other tray in the way, counting each tray once per route. It keeps only one route to each position (`SearchState` in `tray_path_search.cpp` is compared by vertex only) and drops any later route to the same position. Because a tray already paid for costs nothing more further along, a route that is more expensive at some position can still be cheaper overall: it may already have paid for a tray that also blocks the rest of the way. The search can then return a route that is not the cheapest one, and the scheduler moves more trays than needed or picks a farther space. Not seen in a recorded scenario; found while reading the search for SW2-1252.

**Proposed fix**
Compare tray route states by position and by the set of trays already in the way. Keep a later state only when it is cheaper or has paid for trays the other has not. Bound the number of states per position if needed.

**Scope**
Motion planner (`src/planner/motion_planner/src/tray_path_search.cpp`): the search state and its comparison.

**Tests**
Unit test on a small hand-built layout where the cheaper route goes through a position first reached by a costlier route. Recorded scenarios unchanged or reviewed with `SCHEDULER_CHECK_RECORDINGS=1`.

---

## Draft B

Summary: Motion planner: when the route search finds a cheaper way to a position, the trays reported in the way can belong to the first, costlier way

**Issue**
The route search keeps the first state it records for each position. When it later finds a cheaper way to that position, it updates the cost and the previous position but keeps the first state (`OpenSet::LowerCost` and `insert_or_assign` in `best_first_search.hpp`). For the tray route search, that state holds the trays found in the way. The returned route then follows the cheaper way, while the trays listed along it can come from the costlier way. The scheduler uses that list to decide which trays to move first (`AssignTrays` and `ResolveBlockingTrays` in `tray_assignment.cpp`), so it can move a tray that is not in the way, or miss one that is. Not seen in a recorded scenario; found while reading the search for SW2-1252.

**Proposed fix**
When the search lowers the cost of a position, also replace the stored state with the state from the cheaper way, in both the open set and the record used to rebuild the route. For the other searches the stored state is the same either way, so their results do not change.

**Scope**
Motion planner (`src/planner/motion_planner/include/motion_planner/best_first_search.hpp`): `LowerCost` and the discovery record. Fix together with Draft A, since both touch how tray route states are compared and kept.

**Tests**
Unit test in `best_first_search_tests.cpp`: a state whose extra data differs between the first and the cheaper way; the returned path carries the cheaper way's data. Recorded scenarios unchanged or reviewed with `SCHEDULER_CHECK_RECORDINGS=1`.

---

# Follow-ups from volleyjabel's review of #1085 (2026-11-19)

Created 2026-11-19: Draft C = SW2-1332, Draft D = SW2-1333, Draft E = SW2-1334 (Task, parent SW2-482, Relates SW2-1252; SW2-1334 also Relates SW2-1322). No existing tickets or open PRs covered them.

## Draft C

Summary: Motion planner: the static route search recomputes every edge's duration and searches without a heuristic

**Issue**
`FindPosePath` (`static_path_planning.cpp`) works out each edge's duration from the cost model every time it looks at that edge, and explores without a heuristic. The scheduler calls it often: once per AGV when assigning AGVs to moves, and once per charger when choosing a charger. The planner already computes each edge's duration and the shortest duration between every pair of positions once per plan (`EdgeDurations`, `ShortestDurations`), so this work is repeated. Raised by volleyjabel on #1085; the same code is on main. Run time not measured.

**Proposed fix**
Pass the precomputed edge durations to `FindPosePath` and use the shortest durations as its heuristic. Measure the time spent in `FindPosePath` before and after on a large layout.

**Scope**
Motion planner (`src/planner/motion_planner/src/static_path_planning.cpp`) and its scheduler callers in `agv_assignment.cpp`.

**Tests**
The edge durations are the same values, so routes do not change from that part. The heuristic changes the order the search explores positions in, so where two routes cost the same a different one can be picked: check the recorded scenario outputs with `SCHEDULER_CHECK_RECORDINGS=1` and review any change in durations or routes.

## Draft D

Summary: Motion planner: the tray route search looks up every tray's collision id again for each edge it tries

**Issue**
`TrayPathEnvironment::GetNeighbors` (`tray_path_search.cpp`) loops over every tray in the garage for each edge it tries, and works out each tray's collision id inside that loop. The garage state does not change during a search, so the ids are the same every time. Raised by volleyjabel on #1085; the same code is on main.

**Proposed fix**
Build the list of other trays with their poses and collision ids once, when the search starts, and loop over that list.

**Scope**
Motion planner (`src/planner/motion_planner/src/tray_path_search.cpp`).

**Tests**
No change in results expected: existing tray path search tests pass and recorded scenario outputs are unchanged with `SCHEDULER_CHECK_RECORDINGS=1`.

## Draft E

Summary: Motion planner: the tray route search copies each step's set of blocking trays when it returns a path

**Issue**
`FindPathToGoal` (`tray_path_search.cpp`) turns the search result into the returned path by copying each step's vertex and set of blocking trays. The search result is not used afterwards, so the copies are not needed. Raised by volleyjabel on #1085.

**Proposed fix**
Move each step's set into the returned path instead of copying it. Keep the search state and the returned step as separate types, because the search state compares by position only (see SW2-1322).

**Scope**
Motion planner (`src/planner/motion_planner/src/tray_path_search.cpp`).

**Tests**
No change in results expected: existing tray path search tests pass and recorded scenario outputs are unchanged with `SCHEDULER_CHECK_RECORDINGS=1`.
