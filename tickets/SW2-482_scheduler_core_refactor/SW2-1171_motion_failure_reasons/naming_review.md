# Naming review: the motion-planning call stack

Walked 2026-11-11 from `Scheduler::PlanMotions` down, on the branch at `1b1e19ec` plus Codex's uncommitted edits.
The test for each name: does a first-time reader know what it is, what concept it holds, or what the operation
does, without opening its definition? Proposals are candidates for discussion, not decisions. Confidence: **high**
= the current name misleads or says nothing; **medium** = a clearer name exists; **low** = taste.

Every SIPP and safe-interval name is used only inside `motion_planner` (rg over `src/`), so renaming them does not
reach the scheduler. `ContinuousState`, `Trajectory`, `Motion` and `GraphFilterProperties` do reach the scheduler.

## The call stack

```
Scheduler::PlanMotions(ctx)
  EventTrajectoryPlanner(graph, collision_table, event_dag, initial_trajectories, edge_durations, heuristics, cost_model)
  .Plan(audit)
    SolveInitialization()            -> planning_start_, constraints_, dynamic_entities_
      GetMovableAgvs / GetEarliestAgvStart / GetTraysMovingAfter / GetBaysChangingAfter
      BuildStaticObstacleFilters()   -> map<CollisionEntityId_t, GraphFilterProperties>
    MakeRootNode()                   -> Node { planned_trajectories, agv_planners: map<int, SippAgv> }
      SippAgv::AddEventGoal()        -> SippGoal
    PlanEvents(node)
      PlanEvent(node, event_id, <event>, working_state)
        PlanAgvSegment()
          SetEventSafeIntervals()    -> SippAgv::AddDeconflictConstraints -> SafeIntervalTable::AddConstraint
          SippAgv::PlanEvents()      -> SippEnvironment(SippGoal, SafeIntervalTable) -> A* over SippState
                                     -> SearchSolution -> SolutionToTrajectory -> Trajectory of Motion
        DeconflictAgvs()
    ContinuousState::CheckCollisions / AppendToInitialState()
```

## Names

### The SIPP layer (highest value: these are the names a newcomer cannot decode)

| Current | What it is | Candidates | Confidence |
|---|---|---|---|
| `SippAgv` (`sipp_agv.hpp`) | Plans one AGV's trajectory through its ordered goals, against a table of when each place is free | `AgvTrajectoryPlanner` (pairs with `EventTrajectoryPlanner`) | high |
| `SippAgv::PlanEvents` | Plans the AGV's motion for the given event ids from a start state and time | `PlanSegment`, `PlanEventGoals` | medium |
| `SippAgv::AddDeconflictConstraints` | Marks the places this motion occupies as not free for the motion's interval | `ReserveForMotion`, `BlockMotion` | medium |
| `SippAgv::AddLocationConstraint` | Same, for one place | `BlockLocation` | medium |
| `SippAgv::sit_` | The free-time table | `free_windows_` (or whatever the table becomes) | high |
| `SippAgv::all_goals_`, `all_events_`, `all_collision_ids_` | The AGV's goals in order, its events by id, its footprints | `goals_`, `events_by_id_`, `footprints_` | medium |
| `SippEnvironment` (`safe_interval_path_planning.hpp`) | The A* search space: neighbours, heuristic and goal test over (place, free window) states | `SafeIntervalSearchSpace`, `AgvSearchSpace` | high |
| `SearchEnvironment` (`path_search.hpp`) | The generic A* interface `SippEnvironment` implements | `SearchSpace` | low |
| `SippState` | A search state: the edge just taken (source, target), the free window it arrived in, goal progress | `SearchState`, `TimedStep` | high |
| `SippGoal` | One goal: a place to reach (or a wait), the footprint to use, an optional fixed time window ("landmark") | `AgvGoal`, `Waypoint` | high |
| `SippGoal::landmark_interval` | A window the goal must be met in | `required_window` | medium |
| `safe_interval_path_planning.{hpp,cpp}` | Holds the search space, state and goal | `safe_interval_search.{hpp,cpp}` | medium |
| `SafeIntervalTable` | For each (footprint, vertex or edge), the time windows in which it is free | keep (it is the literature's term) or `FreeTimeTable` | low |
| `SafeIntervalTable::AddConstraint` | Removes a busy interval from the free windows | `Reserve`, `MarkBusy` | medium |
| `SafeIntervalTable::IsIntervalConstrained` | Is this interval not inside a single free window | `IsFreeThroughout` (inverted) | medium |
| `Interval`, `IntervalSet` | A time window; a set of them | `TimeWindow`, `TimeWindows` | low |

"SIPP" (Safe Interval Path Planning) is the published algorithm the search implements. A name like
`SafeIntervalSearchSpace` keeps that pointer for readers who know it; `Sipp*` keeps it only for readers who
already know the acronym. A one-line header comment can cite the paper either way.

### The event trajectory planner

| Current | What it is | Candidates | Confidence |
|---|---|---|---|
| `Node` | No longer a search node: the planning state carried through the events (planned trajectories, AGV planners) | `PlanState`, `PlanningState` | high |
| `MakeRootNode` | Builds that state: AGV planners, their goals, the initial reservations | `MakeInitialPlanState` | high (follows `Node`) |
| `SolveInitialization` | Finds the planning start, the entities that move, and the static obstacle filters | `PrepareStaticScene`, `Initialize` | medium |
| `constraints_` / `GraphConstraints` | Per-footprint static obstacle filters | `static_obstacle_filters_` / `StaticObstacleFilters` | high |
| `dynamic_entities_` | Entities that get new motions in this plan | `moving_entities_` | medium |
| `SetEventSafeIntervals` | Reserves where every other entity rests, for one event's search; returns the old table | `ReserveRestingEntities` | high |
| `PlanEvents(node)` | Plans every event in topological order | fine; or `PlanAllEvents` | low |
| `working_state` | The discrete state just before this event | `state_before_event` | medium |
| `heuristics` / `HeuristicMap` | All-pairs shortest durations, the A* lower bound | `shortest_durations` / `ShortestDurations` | medium |
| `edge_costs_` vs `edge_durations` | The same map under two names | `edge_durations` everywhere | high |
| Magic action ids `99999`, `999999` | "no event" for synthetic resting motions | a named constant (`kNoEvent`) | high |

### Shared types (these reach the scheduler; more churn)

| Current | What it is | Candidates | Confidence |
|---|---|---|---|
| `ContinuousState` | Every entity's timed trajectory, plus the discrete start state | keep (pairs with `DiscreteGarageState`), or `GarageTrajectories` | low |
| `Motion::action_id` | The event DAG vertex the motion serves | `event_id` | high |
| `Motion::delta` | The discrete state change the motion applies, if any | `state_change` | medium |
| `GraphFilterProperties` | Which vertices and edges a footprint may use | `TraversabilityMask`, `GraphMask` | medium |
| `CollisionEntityId_t` / `collision_id` | A footprint class (BAY_ODP, TRAY_LEGS, TRAY, AGV, PAYLOAD+n) | `Footprint` | medium; spans common_ros, out of this ticket |

## Dead code found on the walk

- `SippAgv::AddLandmarkGoal`, `GetInitialTime`, `GetInitialPose`: no callers.
- `SippAgv::AddAvoidConstraint`, `SippAgv::PlanTrajectory`: called only from `sipp_agv_tests.cpp` (CBS-era).
- `SafeIntervalTableString`: no callers.

## Open questions

1. Is the rename in this PR (more commits after the CHUGG rename) or a follow-up ticket? The ticket's clean-up
   names only the CHUGG layer.
2. Keep the SIPP pointer in names (`SafeInterval...`) or move to plain words (`FreeTime...`)?
3. `ContinuousState`, `Motion` fields and `GraphFilterProperties` reach the scheduler: in or out?
