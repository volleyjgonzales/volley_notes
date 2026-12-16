## SIPP in our code

Our motion planner plans each AGV's motions with a search that its own files call safe interval path planning. This
section opens that code and lays it beside the theory of the earlier sections. It keeps what the reader now knows
(the state $s = (v, I)$, wait and move with $t' = \max(t_{lo}, a')$, A* with time as the cost, Theorems 1 to 3, the
assumptions) and says, for each, what the code does instead and what that does to the guarantees.

**Scope of this reading.** The code was read on 2026-12-10 at commit `3c280a78d` of `~/volley` (branch
`jmg/SW2-1445/task-planner-cleanup`, committed on 2026-12-10). The files of `src/planner/motion_planner` are identical
to `main` at that commit (`git diff --stat main` lists nothing for that folder). Read in full: `interval.hpp`,
`interval.cpp`, `safe_interval_table.hpp`, `safe_interval_path_planning.hpp`, `safe_interval_path_planning.cpp`,
`safe_interval_agv_planner.hpp`, `safe_interval_agv_planner.cpp`, `best_first_search.hpp`, `planning_inputs.hpp`,
`trajectory.hpp` and the three test files named below. Read in part: `event_trajectory_planner.cpp` (where the
per-AGV planners are made, goals added, motions reserved and `PlanTrajectory` called), `static_path_planning.cpp:79-99`,
`trajectory.cpp:46-51`, `motion_cost_model.cpp:85-97` (in `cost_functions`) and `motion_planning.cpp:36-45` (in
`scheduler`). Not read: the run timing of `cost_functions` (`RunEdgeEndTimes`, most of `ContinuesRun`), the collision
table (`CollisionTable` in `common_ros`), the traversability masks. Nothing was built or run. Line numbers below are
at that commit. A claim about the code carries **[v]** when the cited lines say exactly that, and **[i]** when it is
a conclusion drawn from them.

The two figures of this section run a JavaScript model of the C++ (`scripts/page/engine-12-code.js`), written function
by function after the C++ and tested against cases of the C++ unit tests (`scripts/test_12_code.mjs`). They do not
run the C++.

### Where it lives

| File (under `src/planner/motion_planner/`) | What it holds |
|---|---|
| `include/motion_planner/interval.hpp`, `src/interval.cpp` | `Interval`: a begin and an end time; `SubtractInterval`, which cuts a blocked interval out of a sorted list |
| `include/motion_planner/safe_interval_table.hpp` | `SafeIntervalTable`: the safe intervals of every vertex and every edge, per collision id $\kappa$ |
| `include/motion_planner/safe_interval_path_planning.hpp` | `State` (a step $q$), `Goal` (arrive at a vertex, or wait for a lift), `FindSafeIntervalPath` |
| `src/safe_interval_path_planning.cpp` | `SafeIntervalEnvironment`: successors, cost, heuristic, goal test; `kStepCost` |
| `include/motion_planner/best_first_search.hpp` | `BestFirstSearch`: the A* loop, shared with the planner's other searches |
| `include/motion_planner/planning_inputs.hpp` | `PlanningInputs`: the motion graph, the collision table, the edge durations, the shortest durations |
| `include/motion_planner/safe_interval_agv_planner.hpp`, `src/safe_interval_agv_planner.cpp` | `AgvPlanner`: one per AGV; its table, its goals, `AvoidMotion`, `PlanTrajectory` |
| `src/event_trajectory_planner.cpp` | `EventTrajectoryPlanner`: plans the events one at a time and reserves each result for the other AGVs |
| `include/motion_planner/trajectory.hpp` | `Motion` and `Trajectory`: what a plan is turned into |

The call chain for one event, from the event planner down to the search and back:

1. `PlanEventTrajectories` builds an `EventTrajectoryPlanner`, whose `Plan()` makes one `AgvPlanner` per movable AGV,
   adds every event's goal to its AGV's planner, and reserves the motions still running at the start in every other
   AGV's table (`event_trajectory_planner.cpp:594-598`, `:914-918`) [v].
2. `PlanEvents` takes the events in one fixed order (`event_order_`) and plans each (`:677-689`) [v]. An AGV move or a
   tray move goes to `PlanAgvSegment`, which lists the other entities' planned motions and where they rest
   (`BuildEventReservations`) and calls `AgvPlanner::PlanTrajectory` (`:843-853`) [v].
3. `PlanTrajectory` copies the AGV's table, blocks the listed motions in the copy, and calls `FindSafeIntervalPath`
   (`safe_interval_agv_planner.cpp:41-48`) [v].
4. `FindSafeIntervalPath` runs `BestFirstSearch` from `State::Start` on a `SafeIntervalEnvironment`
   (`safe_interval_path_planning.cpp:349-361`) [v]. The environment's `GetNeighbors`, `GetHeuristic` and `IsGoal`
   are the search's successors, $h$ and goal test (`:118-149`) [v].
5. The path of states comes back up. `PathToTrajectory` drops the zero-length start state and turns each other state
   into a `Motion`: a traverse, a wait or a lift (`safe_interval_agv_planner.cpp:55-78`) [v].
6. `CommitAgvSegment` appends each motion to the AGV's planned trajectory and reserves it in every other AGV's table
   (`event_trajectory_planner.cpp:557-560`, `:562-580`, `:282-290`) [v]. At the end, `Plan()` checks every pair of
   planned trajectories for a collision with the collision table (`:616-620`) [v].

### The theory-to-code map

| Concept of the theory | In the code | Where | Same, or the difference |
|---|---|---|---|
| Configuration $v$ | A vertex of the motion graph, which stands for a pose (node and heading) | `safe_interval_path_planning.hpp:14`, `.cpp:225-226` | Same [v] |
| Motion $e = (v, u)$ and its duration $d(v, u)$ | An edge and `edge_durations_[edge]`, plus the VRC gate time on a VRC ride | `safe_interval_path_planning.cpp:188-191`, `static_path_planning.cpp:79-90` | Durations come from the cost model, timed for an AGV without a tray [v]; a move that continues a run is shorter (below) |
| Safe interval $I$ | An `Interval` in a sorted list; both ends belong to it | `safe_interval_table.hpp:23-24`, `:125-128` | Real time, with a stated convention for the ends [v] |
| Timeline $\mathcal{S}(v)$ | The list of one (collision id, vertex) | `safe_interval_table.hpp:20-33` | Only the safe part is kept; there is one list per $\kappa$, and edges have lists too [v] |
| The table of all timelines | `SafeIntervalTable`: one map for vertices, one for edges | `safe_interval_table.hpp:120-121` | A location nothing was ever blocked at has no entry and counts as safe for all time (`:40-42`, `:93-98`) [v] |
| State $s = (v, I)$ | `State`: source, target, the interval of the step, the number of steps before it, entry speed, wheel mode | `safe_interval_path_planning.hpp:16-58` | Different: a step $q = (v, u, [t_b, t_e])$, a move or a wait [v] |
| Stored time $t(s)$ | None apart from the state: the step's end $t_e$ is part of its identity | `safe_interval_path_planning.hpp:46-49` | Different [v] |
| Successors (wait and move, Fig. 5) | `GetNeighbors`: moves that start now; one wait per later safe interval of each out-edge; the wait of a lift | `safe_interval_path_planning.cpp:118-127`, `:213-345` | Different: waits aim at the edges' intervals [v] |
| Earliest arrival $t' = \max(t_{lo}, a')$ with the check of the move | `FindEarliestTraversal` | `safe_interval_path_planning.cpp:186-211` | The same idea, on the edge and its target vertex; the target is checked at the arrival only [v] |
| Cost $c(s, s')$ = time | Step time, plus the wheel turn, plus $c_{step}$ times the steps before; waits at half; a lift's wait free | `safe_interval_path_planning.cpp:276`, `:317`, `:344` | Different: not time [v] |
| Heuristic $h$ | `shortest_durations[target][goal]`, all-pairs shortest edge durations | `safe_interval_path_planning.cpp:129-132`, `static_path_planning.cpp:92-99` | Inadmissible under the run-aware cost, as the code's own comment says (`motion_planning.cpp:40-41`) [v] |
| Goal test | At the goal vertex and safe there from $t_e$ for ever; for a lift, a wait of exactly $d_{lift}$ | `safe_interval_path_planning.cpp:134-149` | As in this page's figures, where the goal counts only in a safe interval that never ends [v] |
| The search loop (Fig. 4) | `BestFirstSearch` | `best_first_search.hpp:133-186` | A*; closed states never reopened; ties to the larger $g$; at most `kMaxExpansions` expansions [v] |
| Obstacles' trajectories $p_k(t)$ | Other entities' `Motion`s, blocked through the collision table | `safe_interval_agv_planner.cpp:137-180` | Each motion blocks every pose and edge it collides with, for its whole interval [v] |
| Prioritized planning | Events planned one at a time in a fixed order; each result reserved for the others | `event_trajectory_planner.cpp:677-689`, `:557-560`, `:855-889` | Same idea, ordered by event, not by robot [v] |

### Real time and the ends of an interval

A time is a `std::chrono::system_clock` time point and a duration its difference (`interval.hpp:13-14`) [v]. The
smallest and largest time points stand for $-\infty$ and $\infty$: `Interval::From(t)` runs to the largest
(`interval.hpp:18`), a location never blocked is safe from the smallest to the largest (`safe_interval_table.hpp:123`),
and the length of an interval that reaches either one is the largest duration (`interval.hpp:22-26`) [v]. An interval
that ends before it begins throws (`interval.cpp:86-90`) [v].

The code fixes the convention that [Time as a real number](#time-as-a-real-number) asks for, in three places:

- `IsBefore` is `end_ <= other.begin_`, and two intervals overlap only if neither is before the other
  (`interval.hpp:29-30`). The class comment says it in words: "touching intervals do not overlap" (`interval.hpp:10`)
  [v].
- A safe interval contains both of its ends: `IsWithin` is `begin <= time && time <= end`, with the comment "Both ends
  of a safe interval count as inside it" (`safe_interval_table.hpp:125-128`) [v].
- Blocking $[a, b]$ in a safe interval that contains it leaves two safe intervals, one ending at $a$ and one beginning at
  $b$ (`interval.cpp:100-103`) [v].

So a safe interval keeps the moments where a block begins and ends: a block is open in effect, a safe interval closed
[i]. A move may end at the moment another entity's motion begins there, and begin at the moment one ends [i]. Two
blocks that touch, $[a, b]$ and $[b, c]$, leave no safe instant at $b$: the code keeps only the parts of an interval
that lie before the block's begin or after its end (`interval.cpp:97-108`) [v], and `scripts/test_12_code.mjs` checks
the same on the model [i]. The paper's convention (whole timesteps, both ends included) and this one agree whenever
every time is a whole step and every block covers whole steps; the corridor of the figures below is built that way.

What follows for the guarantees: the proofs of [Why it is correct](#why-it-is-correct) need the safe intervals and the
check of a move to use one convention. Here every check of the search goes through the same table and the same
`IsWithin` (`safe_interval_table.hpp:52-53`, `:80-81`) [v], so they agree [i]. One edge case does not:
`IsIntervalSafe` first rejects an interval that the last safe interval is "before" (`safe_interval_table.hpp:74-78`)
[v], so a zero-length interval at the very end of the last safe interval is not safe although `IsWithin` would count
its one moment as inside [i]. The C++ test `IsIntervalSafe` relies on the strict reading: an interval that begins
where the last safe interval ends is "constrained" (`safe_interval_table_tests.cpp:151-155`) [v].

### Safe intervals on edges, and one table per footprint

The table keeps a list of safe intervals per (collision id, vertex) and per (collision id, edge)
(`safe_interval_table.hpp:20`, `:101-121`) [v]. The collision id $\kappa$ is the footprint the AGV plans with: the
bare AGV, or the AGV under a tray of a given size; the goal of a search names one $\kappa$, and the search reads only
that $\kappa$'s lists (`safe_interval_path_planning.cpp:153`, `:295`) [v]. In the notation of this page, the code has
$\mathcal{S}_\kappa(v)$ for every vertex and $\mathcal{S}_\kappa(e)$ for every edge.

The lists are filled by `AgvPlanner::AvoidMotionIn` (`safe_interval_agv_planner.cpp:137-180`) [v]. For a motion of
another entity, it takes the place the motion occupies (its pose if it stays, its edge if it moves,
`trajectory.cpp:46-51`) [v], asks the collision table which poses and edges a footprint $\kappa$ would collide with
there, for every $\kappa$ this AGV uses, and blocks each of them for the motion's whole interval (`:162-179`) [v].
Three special cases are in that function: a tray in place counts only with its legs against a bare AGV, which can
drive under it (`:164-168`); a bay that is ready to retrieve and an EV charger take no space (`:139-142`); and a bay
on a bay VRC also blocks the VRC's floor-change edges and other stops, unless the motion is a rest in a state in
which the VRC may move (`:20-24`, `:147-160`) [v]. The collision
table itself was not read.

The paper builds one timeline per configuration from the obstacles' trajectory points and radii and checks the move
itself separately (its Fig. 5, line 11). Here a move is checked against the edge's own list and the arrival against
the target vertex's list, so the check of the move, the swap included, is part of the table [i]. Thomas et al. (2026)
also put safe intervals on actions as well as on states, and say that this departs from earlier SIPP work (digest of
their paper, not read in full here).

What follows for the guarantees: Theorem 1 and Theorem 2 are about the safe intervals of configurations; a table that
also holds edges changes the check, not the proofs, as long as the check of a move is exact [i]. Whether the
collision table is exact for our footprints was not checked here.

### The state is a step, and where the interval went

`State` holds a source vertex, a target vertex, an `Interval`, the number of steps before it, the speed the move
entered its run with, and the wheel mode (`safe_interval_path_planning.hpp:16-58`) [v]. The class comment: "One step
of a path: a move from `source` to `target`, which are equal when waiting" (`:16`) [v]. In this page's notation it is
a step $q = (v, u, [t_b, t_e])$, a move if $v \ne u$ and a wait if $v = u$. Its interval is the time the step takes,
not a safe interval [v]. The start is a zero-length wait at the start vertex at the start time (`:19-22`) [v].

Two states are the same state when source, target, interval, step count and wheel mode are equal; the entry speed is
left out (`:44-49`) [v]. The comment gives the reason for the step count: it is included "so the step cost can prefer
shorter paths" (`:44-45`) [v]. The hash leaves out the step count and the entry speed (`safe_interval_path_planning.cpp:29-39`)
[v], which affects speed only [i]. So the identity of a state contains its times. Two arrivals at one vertex at
different times are two states, and so are two arrivals at the same time after different numbers of steps [i].

From a state $q$ that ends at $t_e$ at vertex $u$, `GetNeighbors` produces (`safe_interval_path_planning.cpp:118-127`)
[v]:

- **A move along each out-edge that can start at $t_e$.** `GetTraversals` asks `FindEarliestTraversal` for each
  out-edge from $t_e$ on (`:151-164`) [v], and `AddTraversalNeighbors` keeps only the moves whose earliest start is
  $t_e$ itself (`:229-231`) [v].
- **One wait per later safe interval of each out-edge.** For each out-edge that has some traversal, and each of the
  edge's safe intervals that begins after $t_e$ and is longer than the move, a wait at $u$ from $t_e$ to the interval's
  beginning, if $u$ stays safe for the whole wait (`:297-321`) [v]. The comment: "One wait per later safe interval of
  each edge, rather than one per possible start time" (`:297`) [v].
- **No wait after a wait.** A state that is a wait of positive length gets no waits; the comment is "Waits are not
  chained: one wait already covers every traversal" (`:286-291`) [v]. The start state, a wait of zero length, may wait
  [v].
- **For a lift goal, the lift's wait** of $d_{lift}$ at the current vertex, if the vertex stays safe that long, and
  nothing else (`:121-126`, `:325-345`) [v].

So an AGV in the code's search leaves a vertex either at the moment it arrived there or at the beginning of a later
safe interval of the edge it leaves by, after one wait [i]. That is the textbook's wait and move, with the move's own
safe intervals in the place of the target's: the paper waits the least time needed to arrive as early as possible in
each safe interval of the target; the code waits the least time needed to start in each safe interval of the edge
[i]. The interval of the theory went into the table and into the times a wait may end at. No state stands for a safe
interval [i].

What plays the role of "one state per safe interval" is therefore not a state. It is the rule that a departure time
is either an arrival time or the beginning of an edge's safe interval [i]. At one vertex $u$ the search can generate
[i]:

- one state for every move into $u$ it generates: each differs by its times, its step count or its wheel mode, and
  none is merged with another;
- for each of these that is not a wait, at most one wait per later safe interval of each out-edge of $u$.

The number of states at $u$ is thus at most (the number of arrivals at $u$) times (one plus the number of later safe
intervals of the out-edges of $u$) [i]. The number of arrivals is not bounded by the safe intervals of $u$, as it is
in the theory. Each lap around a cycle of the graph arrives again later and with a larger step count, so on a graph
with cycles the set of states has no bound at all [i]. @fig:code-states@ shows it on the corridor: the textbook search
has one state at cell 3, $(3, [0, \infty))$; the model of the code's search makes 44 steps that end at cell 3 (37 when
its cost is time), and some of them differ only in their step count.

<!-- widget: code-states -->

**Whether it is still SIPP.** It keeps the two parts of SIPP that do the work in an expansion: precomputed safe intervals,
and wait and move to the earliest time in each later interval [i]. It drops the part that makes the search small: the
merging of every arrival in one safe interval into one state, which Theorem 1 justifies [i]. It is A* over steps whose
departure times are restricted by the safe intervals of the edges [i]. With time as the cost and a table in which an
edge carries the blocks of its target (as in the figure), the model returns the same arrival time as the textbook
search on the four worlds of this page and on 84 random worlds (`scripts/test_12_code.mjs`), while expanding more
states [i]. The C++ was not run.

What follows for the guarantees: Theorem 1 is not used, so its failure modes do not apply: no arrival is dropped
because a cheaper one reached the same interval first [i]. Theorem 3 does not bound the search; the measurements in
`tickets/search_bound/design.md` (2026-11-18, on `main` then) found searches for unreachable goals that discovered
about 12 million states before the expansion cap stopped them, and successful ones up to 10.8 million.

### How the earliest traversal is found

`FindEarliestTraversal(edge, kappa, earliest_start)` (`safe_interval_path_planning.cpp:186-211`) [v]:

1. The move takes the edge's duration, plus the VRC gate close and open time on a VRC ride (`:188-191`) [v].
2. It asks the edge's list for the first safe interval that holds the move from the candidate start, or begins later
   and is long enough (`FindSafeInterval`, `:195`; `safe_interval_table.hpp:35-61`) [v]. If there is none, the edge
   cannot be taken (`:196-198`) [v].
3. The start becomes the later of the candidate and that interval's beginning, and the arrival is start plus duration
   (`:199-200`) [v].
4. It asks the target vertex's list for the safe interval at or after the arrival, with a duration of zero
   (`:201-202`) [v]. If it holds the arrival, the move is $[\text{start}, \text{arrival}]$ (`:206-208`) [v].
   Otherwise the start moves so that the arrival falls at that interval's beginning, and the loop runs again (`:209`)
   [v].

<!-- widget: earliest-traversal -->

Against the paper's Fig. 5, line 11, "the earliest arrival time with no collisions": both look for the earliest
collision-free arrival, and both move the departure later until it is found [i]. The differences [i]:

- **The target is checked at one moment.** The target vertex must be safe at the arrival, not for any time after it
  (`:201-202`, duration zero) [v]. Staying is checked by the next step: a wait checks the vertex over its whole span
  (`:310-315`), the goal test checks it from $t_e$ for ever (`:147-148`), and a move that follows at once leaves at the
  arrival [v]. In the paper the arrival lands in a safe interval of the target and the state is that interval, so
  staying until the interval ends is safe by construction [i].
- **The move that is checked is not always the move that is planned.** The check uses
  $[\text{start}, \text{start} + d(v, u)]$. `AddTraversalNeighbors` then makes the step begin $d_{turn}$ later when the wheels turn, and gives it the
  run-aware duration of the next subsection (`:249-275`) [v]. With a wheel turn the planned move is
  later than the checked one, and in a run it is shorter [i]. The comment at `:273` says the run-aware interval is
  used "so the motion and its reservations do too" [v]. Nothing checks the vertex during the wheel turn [i]; the
  scheduler notes (`presentations/scheduler_package/site/src/content/06-motion-planning.html`, "Known gaps", SW2-1343)
  record the same.
- **The waits aim at the edge, not at the traversal this function finds.** The wait generator looks only at the
  edges' safe intervals (`:298-321`) [v]. When the target vertex is what delays the move, the earliest traversal
  starts after the beginning of the edge's interval; after the wait, `FindEarliestTraversal` again starts the move
  later than now, `AddTraversalNeighbors` drops it, and no second wait is allowed [i]. That wait is a dead end. The
  case "the target pushes the start later" of @fig:earliest-traversal@ shows it: from 2 s the edge can be crossed
  during $[11, 13]$, and neither of the two waits the code makes (to 5 s and to 10 s) leads to that move.
- The C++ test of a delayed goal blocks the goal vertex and the edge into it, with the comment "Need an edge constraint
  as well as a vertex constraint" (`safe_interval_path_planning_tests.cpp:151-156`) [v]. On the model, the same goal
  blocked at the vertex only is still reached, but by moving back and forth instead of waiting
  (`scripts/test_12_code.mjs`) [i].

What follows for the guarantees: the code's search finds every move the paper's wait and move would find only if every
block of a vertex also blocks the edges into it over the moves that would arrive during the block [i]. Whether the
collision table does this for every pair of footprints, and for the VRC stops that `AvoidMotionIn` blocks as vertices
(`safe_interval_agv_planner.cpp:155-157`) [v], is an open question below. The wait generator also counts an edge's
interval as too short when it is exactly as long as the move (`>=` at `:303-304`), while `FindSafeInterval` accepts it
(`>=` on the other side, `safe_interval_table.hpp:54-55`), and it leaves out the VRC gate time (`:299`, against
`:189-191`) [v]; so a few intervals the move fits are never waited for [i]. The scheduler notes list both under
SW2-1346.

### A cost that is not time

`AddTraversalNeighbors` gives a move the cost of its duration, plus the wheel turn, plus `kStepCost` times the
parent's step count (`safe_interval_path_planning.cpp:276`) [v]. A wait to an edge's interval costs half its length plus the same
step term (`:317`) [v]; the wait a lift goal asks for costs nothing (`:341-344`) [v]. `kStepCost` is 3 s, with the
comment "A penalty per step times the steps before it, so a slower path with fewer steps can win" (`:26-27`) [v]. The
step count of a new state is its parent's plus one, and the start's is zero (`:279`, `:319`,
`safe_interval_path_planning.hpp:21`) [v]. Each step begins when the one before it ends, or a wheel turn later
(`:274-275`, `:318`) [v]. Adding up the steps of a path to a step $q$ of an arrival goal [i]:

```math
\boxed{g(q) = \big(t_e(q) - t_0\big) - \tfrac{1}{2} \sum_{\text{waits before } q} w + c_{step}\,\frac{n_q\,(n_q - 1)}{2}}
```

The first term is the arrival time, wheel turns included. The second makes every second of waiting count half. The
third grows with the square of the number of steps. The corridor shows what that buys: the textbook plan arrives at
$t = 20$ with two waits and eleven steps and would cost $20 - 5.5 + 3 \cdot 55 = 179.5$; the code's search prefers one
long wait, ten steps and an arrival at $t = 23$, for $23 - 7 + 3 \cdot 45 = 151$ (@fig:code-states@, view "its own
cost"; asserted in `scripts/test_12_code.mjs`) [i].

[A cost other than time](#a-cost-other-than-time) shows what such a cost does to the theory: the cheapest arrival in
a state is not the earliest, so keeping one arrival per state loses plans when waiting is cheap ($\alpha < 1$) and
loses the cheapest plan when steps are penalised. Our code has both: in that section's terms its waits cost
$\alpha = 1/2$, and every step pays a penalty. In the code [i]:

- **Theorem 1** (the earliest arrival has the most successors) is a statement about time and still holds of time.
  The code does not rely on it, because it never merges two arrivals into one state. That is the remedy of "A cost
  other than time" taken to its end: not only the arrivals no other one beats are kept, but all of them. With the step count in the
  identity, merging would be wrong for this cost anyway: two arrivals at the same vertex and time with different step
  counts have different costs to go, since every later step pays $c_{step}$ once more for each step already taken.
- **Theorem 2** (A* expands each state at its earliest time, so the plan is time-optimal) does not apply: $g$ is not
  time. What A* gives with this cost is a cheapest path for $g$ among the paths the successor rules can build, and only
  if $h$ is consistent for $g$ and the cost of a state's future depends on nothing outside its identity. Neither holds
  in full: the heuristic need not be consistent (below), and the entry speed, which sets the cost of the next move in a
  run, is left out of the identity (`safe_interval_path_planning.hpp:44-45`) [v]. When a cheaper way to a state in
  $\mathrm{OPEN}$ is found, `LowerCost` changes its cost and predecessor but keeps the stored state, entry speed
  included (`best_first_search.hpp:93-98`, `:177-180`) [v].

From reading alone, no optimality can be claimed for the code's plans, neither in time nor in its own cost [i]. What
can be claimed: each step of a returned plan passed the table's checks as described in the previous subsection, and
the final check of `Plan()` looks for collisions between all planned trajectories (`event_trajectory_planner.cpp:616-620`)
[v]. How far the plans are from the quickest is a question for a measurement.

### Acceleration: runs and the entry speed

A move that continues the parent's run, same transition type and `cost::ContinuesRun` true
(`safe_interval_path_planning.cpp:241-247`) [v], is costed and timed by "the time the run grows by, from the parent's
entry speed" (`:248`): the end time of a run of the parent's edge and this edge, less the end time of a run of the
parent's edge alone, both from the parent's entry speed (`:251-262`) [v]. The new state's entry speed is the smallest
of the two edges' speed limits and the speed reached by accelerating over the parent's edge from the parent's entry
speed (`:264-271`) [v]. A move after a wait, or one that starts a new run,
takes the edge's full duration, which `ComputeEdgeDurations` computes from rest for one edge (`:249`;
`static_path_planning.cpp:79-90`) [v]. The C++ tests check that a run of three edges takes the run's time
(`MixedSpeedRunMatchesRunTiming`, `safe_interval_path_planning_tests.cpp:307-344`) and that a two-floor VRC ride takes
one ride's time (`:217-305`) [v].

Against [No instant stop](#no-instant-stop), where a robot with speed cannot wait and SIPP becomes incomplete [i]:

- Every step ends at the time an AGV that stops there would arrive, if `RunEdgeEndTimes` times a run as ending at
  rest at its last edge (its code was not read; the C++ test above compares the path's end with its last end time).
  So a wait may follow any move, and the code needs no state that says "arriving fast, cannot
  wait"; this is how it keeps waits legal with acceleration in the model.
- The price is in the times of a run's inner vertices. An AGV that drives through a vertex passes it before the time
  the step into it ends, so it is on the next edge while the plan still says it is on the previous one; the reservation
  of the next edge begins only at that end time. Whether the footprints of consecutive edges make this harmless was
  not checked.
- The search does not model the robot's speed in the state's identity, so two ways into one step that arrive at the
  same moment with different speeds are one state (previous subsection).

The paper assumes that inertia is negligible (Phillips and Likhachev, Section III, the assumptions); the code keeps
that assumption for feasibility (any step may be followed by a wait) and drops it for timing (runs) [i].

### The heuristic and the goal test

The heuristic is `shortest_durations_[state.GetTarget()][goal target]`, zero for a lift goal
(`safe_interval_path_planning.cpp:129-132`) [v]. The table is filled by Floyd-Warshall over `edge_durations`
(`static_path_planning.cpp:92-99`), each edge timed from rest for an AGV without a tray (`:79-90`) [v]. The
scheduler's comment where the table is built: the heuristic "is inadmissible under run-extension cost, so paths may be
suboptimal; accepted for search speed" (`scheduler/src/motion_planning.cpp:40-41`) [v]. `BestFirstSearch` itself
requires "admissible and consistent for the path to be the cheapest" (`best_first_search.hpp:37`) [v].

For the cost above, a move from rest costs at least its duration and $h$ falls by at most that duration, so those
steps are consistent [i]. A wait does not change the vertex, so $h$ does not change and the step is consistent [i]. A
move that continues a run costs less than its full duration, by what the run saves, and gains $c_{step}$ times the
step count; the step is consistent only where that saving is at most the step term and the wheel turn [i]. With
$c_{step} = 3$ s and at least one step before any run continuation, that holds whenever continuing a run saves at most
3 s on one edge; this was not measured [i]. [An inflated heuristic](#an-inflated-heuristic) is the theory of what an
inconsistent heuristic costs: a state leaves $\mathrm{OPEN}$ before its best arrival is known, and a search that never
reopens a state loses what that arrival would have reached.

The goal test of an arrival goal: the step's target is the goal vertex, and the goal vertex is safe from the step's
end for ever (`safe_interval_path_planning.cpp:141-148`), with the comment "The AGV must be able to stay, or it could
stop in the path of an earlier event" (`:146`) [v]. This is the rule this page's figures use (the goal counts only in
a safe interval that never ends), and the remedy of [A goal that does not stay safe](#a-goal-that-does-not-stay-safe) [i]. A lift goal is met by a wait of exactly the lift's duration
(`:136-140`) [v], and a lift goal's search makes no moves at all (`:121-126`) [v]: the lift happens where the AGV
stands.

### The search loop

`BestFirstSearch` is the paper's Fig. 4 with these choices [v]:

- The goal test is made when a state is taken from $\mathrm{OPEN}$, before it is expanded
  (`best_first_search.hpp:157-162`), as in Fig. 4, line 3.
- A state that was expanded is never reached again: a successor already closed is skipped
  (`best_first_search.hpp:167-171`). A cheaper way to a state still in $\mathrm{OPEN}$ lowers its cost
  (`:172-181`).
- Ties on $f$ go to the larger $g$ (`IsExpandedLater`, `:60-68`); further ties are left to the Fibonacci heap
  (`:101`).
- The loop stops after `kMaxExpansions` = 5,000,000 expansions (`:51`, `:155-156`) and then returns no path
  (`:184-185`). `FindSafeIntervalPath` logs the failure with the search statistics, the same message whether the goal
  is unreachable or the cap was hit (`safe_interval_path_planning.cpp:354-359`) [v].

What follows [i]: with a consistent heuristic, never reopening a closed state is safe (Theorem 2's argument). With the
heuristic above it can close a state before its cheapest path is found. And because the set of states has no bound
on a graph with cycles, a search for a goal that cannot be reached does not end with $\mathrm{OPEN}$ empty; it ends
at the cap. The paper's completeness argument (a finite set of states, each expanded at most once) does not carry
over.

### Many AGVs: prioritized planning

Each AGV has its own `AgvPlanner` with its own table (`event_trajectory_planner.cpp:624-632`;
`safe_interval_agv_planner.hpp:46-52`) [v]. `AddEventGoals` gives each AGV move or tray move a goal in its AGV's
planner before anything is reserved (`event_trajectory_planner.cpp:594-598`, `:634-665`) [v], so every collision id the
AGV will use is known when the first motion is blocked (`safe_interval_agv_planner.cpp:102`, `:120`, `:162`) [i]. The
events are then planned one at a time in `event_order_` (`event_trajectory_planner.cpp:677-689`) [v]. For one event:

- Motions planned so far are already in this AGV's table: `Commit` reserves every committed motion in every other AGV's
  table for the rest of the planning (`:557-560`, `:282-290`) [v].
- `BuildEventReservations` lists, for every other moving entity, its planned motions and a wait from the end of its last
  motion for ever, where it rests (`:855-889`) [v]. `PlanTrajectory` blocks these in a copy of the table, for this
  search only (`safe_interval_agv_planner.cpp:41-44`), with the comment "`also_avoid` is avoided for this trajectory
  only" (`safe_interval_agv_planner.hpp:25`) [v].
- The result is committed and reserved for the others (`event_trajectory_planner.cpp:724`, `:562-580`) [v].

This is the prioritized planning of [From one robot to many: prioritized
planning](#from-one-robot-to-many-prioritized-planning), with the event order as the priority order [i]. An entity
that is not yet planned to move is assumed to stay where it is for ever, which is how an earlier plan cannot run into
a later entity's parked position [i]. The guarantees are those of prioritized planning: each plan avoids the plans
before it, the order decides who waits, and a plan can fail because an earlier one took the only way through; the
planner does not revise an earlier event [i].

### Same, different, and what it costs or buys

| Part | Same as the paper | Different | What it costs or buys [i] |
|---|---|---|---|
| Time | Safe intervals computed ahead from the other entities' motions | Real time; safe intervals closed, blocks open in effect | Exact times; motions may meet end to start |
| Table | One timeline per location | Edges have timelines too; one table per footprint $\kappa$; filled through the collision table | The move's check is in the table; correctness rests on the collision table |
| State | | A step $q = (v, u, [t_b, t_e])$ with its step count; no merging per safe interval | No arrival is lost by merging; no bound on the number of states; an unreachable goal ends at the cap |
| Successors | Wait and move to the earliest time in each later interval | The intervals are the edge's; no wait after a wait; the target checked at arrival only | Few waits per state; a wait can be a dead end when the vertex alone delays the move |
| Cost | | Time, waits at half, plus $c_{step}$ per earlier step, plus wheel turns | Fewer steps and longer waits; plans are not time-optimal by design |
| Acceleration | | Runs timed from an entry speed; every step timed as ending at rest | Run timing matches the cost model; inner vertices of a run are reserved late |
| Heuristic | Shortest durations, obstacles ignored | Inadmissible under the run-aware cost (stated in the code) | Faster search, no optimality |
| Goal | | Safe for ever after arrival; lifts as waits | No plan ends where a motion already planned will pass later |
| Loop | A* with $\mathrm{OPEN}$ and closed states | Ties to larger $g$, no reopening, 5,000,000 expansions | Bounded work per search |
| Many robots | Prioritized planning | Ordered by event; rests for ever until planned to move | Simple and fast; incomplete, as prioritized planning is |

Open questions that only a test or a measurement can settle:

1. Does the collision table block every edge into a pose whenever it blocks the pose, for every pair of footprints?
   A unit test that reserves a `Motion::Wait` at a pose and reads the edges' intervals would show it. Where it does
   not (the VRC stops blocked as vertices are a candidate), the waits of the previous subsections can be dead ends.
2. How often does the heuristic break consistency on our layouts: for how many run continuations is the time saved
   larger than $c_{step}$ times the step count?
3. How far are the plans from the quickest, and from the cheapest under the code's own cost? A replay that plans each
   event also with $c_{step} = 0$ and waits at full cost would give the first.
4. Does the final collision check of `Plan()` ever reject a plan because of a wheel turn or a run's inner vertex? A
   count over the scheduler tests and replays would tell.
5. How many states per vertex and per safe interval do real searches make, and would merging states that share
   vertex, end time, wheel mode and step count change any plan?

<div class="takeaway">

**Our code keeps SIPP's expansion and drops its state.** It computes safe intervals ahead, for edges as well as
vertices, and from each step generates the moves that can start now and one wait to the beginning of each later safe
interval of an edge. But a state is a step with its own times and step count, not a configuration and a safe interval,
and the cost is not time. So the code needs no Theorem 1, and has none of Theorem 2's optimality or Theorem 3's bound
on the search.

</div>

<details class="check"><summary>An AGV reaches vertex 3 at $t = 4$ and again, after a detour, at $t = 6$, both in the safe interval $[0, 9]$ of vertex 3. How many states does the textbook keep for this, and how many does our code's search keep, and why?</summary>

The textbook keeps one state, $(3, [0, 9])$, with $t(s) = 4$: the later arrival has the same identity and a larger $g$,
so it does not update the state. Our code keeps two, because the step's times are part of its identity
(`safe_interval_path_planning.hpp:46-49`); they also differ in their step count. Each then gets its own waits.

</details>

<details class="check"><summary>In @fig:earliest-traversal@, case "the target pushes the start later", the robot is at $v$ at 2 s. Why does the wait to 10 s not lead to the crossing during $[11, 13]$?</summary>

After the wait, `FindEarliestTraversal` runs from 10 s: the edge is free from 10 s, but the arrival at 12 s falls in a
block of $u$, so the start moves to 11 s. `AddTraversalNeighbors` keeps only moves that start at the end of the step
being expanded (10 s), and a wait cannot be followed by another wait, so the move at 11 s is never generated.

</details>

<details class="check"><summary>With $c_{step} = 3$ s, a plan of 12 steps after the start pays how much step penalty, and why can it prefer a plan that arrives 3 s later with one step fewer?</summary>

$3 \cdot 12 \cdot 11 / 2 = 198$ s; with 11 steps it is $3 \cdot 11 \cdot 10 / 2 = 165$ s. Removing one step saves 33 s
of cost, far more than the 3 s of a later arrival, so the cheaper plan for $g$ is the later one.

</details>

<details class="check"><summary>The heuristic is computed from edge durations timed from rest. Why does that make it inconsistent with the code's cost only for some moves?</summary>

A move from rest costs at least its edge's duration, and $h$ can fall by at most that much over the move, so the step
is consistent. A move that continues a run costs only what the run grows by, which can be less than the edge's
duration from rest. If that saving is larger than the step term and the wheel turn added to the move, $h$ falls by more
than the move costs, which breaks consistency.

</details>
