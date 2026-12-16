# Troubleshooting brief: three dropped jobs in the Arkona Court sims

You are a second investigator. Work read-only: do not edit, build, commit or run ROS. Verify claims against
the code and the logs yourself; say where you disagree. Report findings with file:line references.

## Where things are
- Code to read: this directory, a git worktree at branch `test/arkona-lift-chain` (12 commits on top of
  `main`; `git log main..HEAD` lists them, `git diff main...HEAD` shows them). `main` is also available via
  `git show main:<path>`.
- Scheduler: `src/planner/scheduler` (task planning under `src/task_planning/`, ordering in
  `agv_assignment/move_ordering.cpp`, `action_graph.cpp`, `validation.cpp`). Motion planner:
  `src/planner/motion_planner` (`event_trajectory_planner.cpp`, `safe_interval_agv_planner.cpp`,
  `safe_interval_path_planning.cpp`, `best_first_search.hpp`, `traversability_mask.cpp`).
- Evidence: `/home/jon-gonzales/volley/artifacts/sw2_arkona_test/d13_replay/`
  - `req_fill05/plan_0226_request.yaml`, `req_drain10/plan_0040_request.yaml`, `plan_0145_request.yaml`:
    the recorded plan requests (garage state + pending jobs) that fail. `*_response.yaml` next to them.
  - `scratch2_fill05/scheduler_node.log`, `scratch2_drain10/scheduler_node.log`: replays on the test branch
    with extra logging (`scratch_probe.patch` in the same folder is that logging). Lines of interest:
    "SCRATCH lift chain", "Planning event N", "Deconflict motion", "Safe interval path planning failed",
    "SCRATCH expanded ... | goal in-edges ... | statically reachable vertices ... goal route" (a `*` after a
    pose means the search never expanded it).
  - `main_fill05/`, `main_drain10/`: the same requests replayed on plain `main`.
  - `var/` + `var_fill/`, `var_drain/`: edited copies of the requests and their replays (F1: bay 1 set to
    READY_TO_RETRIEVE; D1: AGV 1 moved off node 126; D2/D4: bay 2 READY_TO_RETRIEVE; D3: AGV 5 moved off 327).
- Layout: `/home/jon-gonzales/volley/install/site_config/share/site_config/layouts/203_arkona_court.yaml`
  (two bay lifts: VRC 1 nodes 1,135,236,336,410,511 with bay 1 at node 1; VRC 2 nodes 2,136,237,337,411,512
  with bay 2 at node 2). Bay states: 2 READY_TO_RETRIEVE, 3 READY_TO_INSERT, 4 AWAITING_INSERT_JOB.

## What was observed
- Sims on the test branch: fill at ratio 0.5 dropped its last insert (plan 226); drain at ratio 1.0 dropped two
  retrieves (plans 40 and 145). Each time one bare AGV move fails with "No collision-free trajectory found":
  the search stops at kMaxExpansions = 5,000,000. Deterministic in replay.
  - 226: AGV 3, 2@90 -> 366@90. 40: AGV 5, 331@90 -> 125@90. 145: AGV 1, 401@90 -> 322@90.
- On plain `main`: 226 fails the same way; 40 and 145 fail earlier with
  "Failed to get the topological ordering while ordering AGV moves".
- The time-free reachability check in the scratch log says the goal is reachable in all three, by a 32 to 34
  hop route around a floor, and the search expanded only the first half of it.

## My current reading (treat as a hypothesis to test, not as fact)
The short route is closed for the whole plan (226: node 367 not reachable, perhaps because tray 314 is parked
on waypoint 366, and landing 336 is closed by the bay-lift rule from commit d43244271 while bay 1 is ready to
insert; 40: AGV 1 parked at 126 with no planned move yet; 145: AGV 5 parked at 327). The search then needs a
long detour and exhausts its budget because states are keyed by exact time and step count with no dominance.

## Questions
1. Is that reading right? In particular: what exactly makes 367 unreachable for AGV 3 in plan 226, and why
   does the search burn 5M expansions on a graph of 510 vertices when every obstacle is static (which
   successors multiply the states)?
2. Plan 226 fails on plain main. Which decisions upstream (tray assignment, AGV matching, costing, ordering)
   produce a bare trip whose short route is closed, and should any of them have rejected or re-costed it?
   Note AGV 3 stands under the very tray (223) that AGV 5 is sent to carry.
3. Plans 40 and 145: on the test branch, why is the failing trip searched while the parked AGV on its route
   still has no planned motion? Is there an ordering edge that should exist? On main, what cycle makes the
   topological ordering fail, and which of the 12 test-branch commits removes it?
4. What are the candidate fixes, smallest first, and which of the three requests would each one fix? Separate
   fixes in the search (dominance, budget, failure reporting) from fixes upstream (cost, matching, ordering).
5. Anything in the evidence that contradicts the above or that I should check next (name the exact check).

Answer in under 900 words, findings first, each with its evidence and your confidence.
