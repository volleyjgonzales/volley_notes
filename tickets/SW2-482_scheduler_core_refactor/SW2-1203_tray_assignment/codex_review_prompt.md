# Codex review prompt for SW2-1203 (2026-11-23)

Paste everything below the line into Codex, started at the root of a volley checkout.

---

You are reviewing a refactoring branch in the `VolleyAutomation/volley` repository: a ROS 2 / C++20
automated parking system. Review it as a fresh pair of eyes. Nothing in this branch is settled: you may
challenge any of it, including the folder layout, the library split, file and function names, type
names, interfaces, the order of the commits, the test strategy, and the algorithms themselves. Where you
think the direction is wrong, say so and propose the alternative. The history below explains why things
are the way they are; it is context, not a constraint.

## What to look at

- Branch `jmg/SW2-1203/tray-assignment-module` (on origin), base `main` at `e63b9195b`. Six commits:

  ```bash
  git fetch origin
  git log --oneline e63b9195b..origin/jmg/SW2-1203/tray-assignment-module
  git diff e63b9195b origin/jmg/SW2-1203/tray-assignment-module -- src/planner/scheduler
  ```

  Read each commit on its own too (`git show <sha>`): each is meant to build, pass and leave the
  recorded scenarios unchanged by itself.
- Package `src/planner/scheduler/`. The new code is under `include/scheduler/task_planning/tray_assignment/`,
  `src/task_planning/tray_assignment/`, `include/scheduler/garage_services.hpp` and
  `test/src/task_planning/tray_assignment/`. The code that still writes the event DAG is
  `src/tray_assignment.cpp` (`Scheduler::AssignTrays` and `AssignDestinationAndUnblockingMoves`).
- Look outside the diff where it helps: `src/planner/motion_planner` (`tray_path_search`, traversability
  masks), `src/planner/planner_core` (events, `EventDag`), `src/common_ros` (garage state, collision
  table, `GarageOccupancyChecker`), the rest of the scheduler (`job_expansion.cpp`, `agv_assignment.cpp`),
  and `src/planner/task_planner`, an existing package with a similar name.

To build and test, use the team devcontainer (`.devcontainer/`) and the package's poe tasks or colcon
inside it. The recorded-scenario comparison runs with `SCHEDULER_CHECK_RECORDINGS=1` set when running the
scheduler tests (see `src/planner/scheduler/test/scenarios/README.md`).

## Background (for rationale only)

- The scheduler plans in stages: job expansion builds an event DAG of tray moves, AGV moves and bay or
  charger transitions; tray assignment fills in blank trays and destinations and adds the moves that clear
  blocking trays (and, since SW2-905, moves parked AGVs to chargers); AGV assignment, motion planning and
  the action graph follow. The team groups these as task planning, motion planning and the action graph,
  which is why the new folder is `task_planning/tray_assignment/`.
- Epic SW2-482 refactors the scheduler in behaviour-neutral stages, each checked against recorded
  scenarios (characterisation tests of whole plans). Earlier stages renamed things, split `scheduler.cpp`
  into one file per pipeline stage, returned `stdx::Result` from event application, moved the node to
  rclcppx and cleaned up the motion planner.
- This ticket (SW2-1203) turns tray assignment's decisions into free functions over a read-only
  `GarageServices` bundle, returning plain data instead of events, with their own library and tests that
  link without the scheduler library. Its definition of done: recorded scenarios identical on every
  commit, a unit test for every public function, no behaviour change.
- Next tickets, which this branch is meant to prepare for (challenge whether it does):
  - SW2-484: put tray assignment behind an abstract solver (plain-data input: initial state plus ordered
    move requests and state changes; output: fills, new moves and ordering edges by id), with today's
    loop as the default solver, then fix two known quirks: edge order between events that share a pose
    depends on pointer hashes, and a move without a destination registers no occupancy.
  - SW2-1204: one library per planning stage, with an include-boundary check in CI.
  - SW2-1205: the same treatment for AGV assignment.
- Decisions taken along the way, all open to challenge: `GarageServices` holds const references with
  copy/move assignment deleted (an aggregate, like `tray_path_search::Inputs`), and `Scheduler` is made
  non-copyable and non-movable because the bundle refers to its members; the AGV-eviction search gets its
  charger list through a `std::function`, because finding chargers needs the plan context and AGV travel
  costs; `ResolveBlockingTrays` keeps returning an optional destination (no error reason) to stay
  behaviour-neutral; `utils.cpp` and `move_events.cpp` moved into a static `scheduler_utils` library so the
  module does not link the scheduler; trial moves inside the searches are applied through temporary
  events with job index 0, and their failure log text changed to name the tray or AGV instead.

## What I want from you

Be liberal. Cover at least:

1. **Correctness and behaviour neutrality.** Anything that could change a plan, an edge, the order of
   DAG writes, an error text a caller or test relies on, or a log that matters, compared with `main`.
   Pay attention to commit 3 (planned moves instead of events), commit 5 (`ChooseParkingSpot`, which now
   computes the parking heading before evicted AGVs are applied) and commit 6 (`EmitMoveChain` /
   `CommitRootMove`, which merge two copies of emission code behind options).
2. **Design.** Is this the right cut between "decisions" and "DAG writes"? Is `GarageServices` the right
   abstraction, or should the functions take narrower inputs? Are the module boundaries (`headings`,
   `masks`, `empty_tray`, `blocking_trays`, `agv_eviction`, `root_path`) sensible, or should they be cut
   differently? Does the structure make SW2-484's solver easier or harder? Is `task_planning/` the right
   place, and how should it relate to the existing `task_planner` package?
3. **Names.** Files, folders, functions, structs, fields, options, test names. Propose better ones.
4. **Algorithms.** The searches were moved without changes, but review them anyway: blocking-tray
   resolution and its recursion, the open-space tiers and the waypoint stash, the arrangement-cycle stop,
   the AGV eviction and its recursion over chargers, the root path and its blocker scans, the advance
   fallback. Point out bugs, dead branches, quadratic or worse costs, and simpler formulations.
5. **Tests.** Are the module tests meaningful, or do they mostly pin today's behaviour? What is missing?
   Are the chosen recorded states good? Is anything flaky or order-dependent?
6. **Build and C++.** CMake structure (static libraries, PIC, link lines, test targets), includes,
   const-correctness, lifetimes (references in `GarageServices`, the `std::function` capturing `this`
   and the plan context, spans into vectors), error handling (`stdx::Expected` vs `std::optional` vs
   logging), and anything clang-tidy would not catch.
7. **Anything else** you would do differently, including whether some of this should not be done at all.

## Output

- A short overall verdict (two or three sentences).
- Findings, most important first. For each: `file:line` (on the branch tip), what is wrong or could be
  better, why, and a concrete suggestion. Mark each as **bug**, **behaviour change**, **design**,
  **naming**, **test**, **style** or **question**, and say how confident you are.
- A separate section of larger alternatives (different structure or approach) with their trade-offs.
- Do not edit files or push anything; this is a read-only review.
