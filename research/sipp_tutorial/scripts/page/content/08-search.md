## The search

SIPP is A* over the states $(v, I)$, with the expansion of the previous section in place of the usual list of
neighbours. The paper's Fig. 4 is the loop; the paper says it runs as usual except for two things: how it gets
the successors of a state, and how it updates the time stored in a state (Phillips and Likhachev, Section III.A).
This section goes through the loop, then runs it by hand on the corridor and step by step on a larger grid.

### The loop

The paper's Fig. 4, in the notation of this page and with the paper's line numbers:

```text
 1  g(s_start) = 0;  OPEN = ∅
 2  insert s_start into OPEN with f(s_start) = h(s_start)
 3  while s_goal has not been expanded:
 4    remove the state s with the smallest f from OPEN
 5    successors = getSuccessors(s)
 6    for each s′ in successors:
 7      if s′ was never reached before:
 8        f(s′) = g(s′) = ∞
 9      if g(s′) > g(s) + c(s, s′):
10        g(s′) = g(s) + c(s, s′)
11        t(s′) = t′                  (updateTime)
12        f(s′) = g(s′) + h(s′)
13        insert s′ into OPEN with f(s′)
```

- **Lines 1 and 2** put the start state into $\mathrm{OPEN}$ with $g = 0$.
- **Lines 3 and 4** take the state with the smallest $f(s) = g(s) + h(s)$. The paper does not say how ties are
  broken; `engine.js` takes the smaller $h$ first (the state closer to the goal), then the state inserted first, so
  that every run is the same.
- **Line 5** is the expansion, run at the time $t(s)$ stored in the state.
- **Lines 6 to 13** are A*'s update. A successor that offers a smaller $g$ than the one it has gets the new $g$,
  a new $f$, and goes back into $\mathrm{OPEN}$.

The one addition is line 11, which the paper calls `updateTime`. When $g(s')$ is lowered, the stored time $t(s')$ is
lowered with it. The two always move together, because the cost is time. With $g(s) = t(s) - t_0$ and
$c(s, s') = t' - t(s)$ from the boxed equation of the previous section,

```math
\boxed{g(s) + c(s, s') = \bigl(t(s) - t_0\bigr) + \bigl(t' - t(s)\bigr) = t' - t_0}
```

So a smaller $g$ is exactly an earlier arrival $t'$, and $g(s') = t(s') - t_0$ stays true for every state. When a
state is expanded its $g$ is the smallest possible, as in any A* with a consistent heuristic, so its $t(s)$ is the
earliest time the robot can be in that safe interval. That is what the expansion needs (Theorem 1, in
[Why it is correct](#why-it-is-correct)).

The paper's figure has no $\mathrm{CLOSED}$ list. `engine.js` keeps one and does not reopen an expanded state: with a
consistent heuristic a cheaper way to an expanded state cannot turn up, so this changes nothing.

### The start state

The search starts in $s_{start} = (v_{start}, I)$, where $I$ is the safe interval of $v_{start}$ that contains $t_0$,
with $t(s_{start}) = t_0$ and $g(s_{start}) = 0$. If $t_0$ falls in a collision interval of $v_{start}$, the robot is
already in collision when planning starts; there is no start state and no plan (`engine.sipp` returns that reason).

### The heuristic

$h(s)$ depends only on the configuration of the state: it is the shortest duration from $v$ to $v_{goal}$ on the
graph $G$, with the walls in place and the moving obstacles ignored. `engine.heuristic` computes it once for every
configuration by a backward search from the goal along the motions (Dijkstra's algorithm with the durations as edge
lengths). The paper's experiments use the same kind of heuristic: a two-dimensional search from the goal to every
$(x, y)$ cell, which takes the walls into account (Section V.A).

It is consistent, as the paper requires (Section III; without it, the paper says, the method loses completeness).
It never overestimates, because the obstacles can only add waits, never shorten a path. And it obeys the triangle
inequality along every SIPP action: $h(v) \le d(v, u) + h(u)$ because $h$ is a shortest distance, and the action
costs $c(s, s') = w + d(v, u) \ge d(v, u)$, so $h(s) \le c(s, s') + h(s')$.

### The goal test

The paper stops when a state of the goal configuration is expanded (Fig. 4, line 3; Theorem 2). `engine.js` asks for
one thing more: the state must be in a safe interval of $v_{goal}$ that never ends, $b = \infty$. The robot stays at
the goal after it arrives, and a plan that arrives in a safe interval that ends has it hit there later.

This matters most when robots are planned one after another
([From one robot to many](#from-one-robot-to-many-prioritized-planning)): the moving obstacles of each robot are the
plans of the robots before it, and one of them may well pass through this robot's goal after it has arrived. The grid
run below shows the difference: the paper's test would stop at its expansion 15, at the goal cell during $[1, 13]$ with
$t(s) = 13$, although obstacle 1 comes back to that cell at 14. With the test of `engine.js` the search goes on and
arrives at 15, in the goal's last safe interval $[15, \infty)$.

### The corridor by hand

The corridor of [Planning with time as a dimension](#planning-with-time-as-a-dimension) takes 13 expansions. Every
number below can be checked on its space-time diagram. The heuristic is the distance to cell 9, $h = 9 - v$, every
motion takes 1, and $g = t(s)$ because $t_0 = 0$.

| # | State expanded | $t(s)$ | $h$ | $f$ | What the expansion gives |
|---|---|---|---|---|---|
| 1 | $(0, [0, \infty))$ | 0 | 9 | 9 | $(1, [0, \infty))$ at $t' = 1$ |
| 2 | $(1, [0, \infty))$ | 1 | 8 | 9 | $(2, [0, \infty))$ at 2; cell 0 is already expanded |
| 3 | $(2, [0, \infty))$ | 2 | 7 | 9 | $(3, [0, \infty))$ at 3 |
| 4 | $(3, [0, \infty))$ | 3 | 6 | 9 | Window $[4, \infty)$ meets all three intervals of cell 4: $(4, [0, 9])$ at 4; $(4, [11, 15])$ at 11, wait 7, $f = 11 + 5 = 16$; $(4, [18, \infty))$ at 18, wait 14, $f = 18 + 5 = 23$ |
| 5 | $(4, [0, 9])$ | 4 | 5 | 9 | Window $[5, 10]$: $(5, [0, 8])$ at 5; $(5, [10, \infty))$ rejected, swap with the walker |
| 6 | $(5, [0, 8])$ | 5 | 4 | 9 | Window $[6, 9]$: $(6, [0, 7])$ at 6; $(6, [9, \infty))$ rejected, swap (leave at 8, the walker comes from 6); cell 4's later intervals start after $t_{hi} = 9$ |
| 7 | $(6, [0, 7])$ | 6 | 3 | 9 | Window $[7, 8]$: $(7, [0, 6])$ ends before 7; $(7, [8, 13])$ rejected, swap; $(7, [18, \infty))$ and $(5, [10, \infty))$ start after 8. No new state |
| 8 | $(4, [11, 15])$ | 11 | 5 | 16 | Window $[12, 16]$: $(5, [10, \infty))$ at $\max(12, 10) = 12$ |
| 9 | $(5, [10, \infty))$ | 12 | 4 | 16 | Window $[13, \infty)$: $(6, [9, \infty))$ at 13; $(4, [18, \infty))$ at 18 is not better than its $g = 18$ |
| 10 | $(6, [9, \infty))$ | 13 | 3 | 16 | Window $[14, \infty)$: $(7, [8, 13])$ ends before 14; $(7, [18, \infty))$ at 18, wait 4, $f = 18 + 2 = 20$ |
| 11 | $(7, [18, \infty))$ | 18 | 2 | 20 | $(8, [7, \infty))$ at 19 |
| 12 | $(8, [7, \infty))$ | 19 | 1 | 20 | $(9, [0, \infty))$ at 20 |
| 13 | $(9, [0, \infty))$ | 20 | 0 | 20 | The goal, in an interval that never ends: stop |

Expansions 5 to 7 follow the walker's approach until every way forward is blocked, and $f$ jumps from 9 to 16: the
smallest $f$ left in $\mathrm{OPEN}$ is the state that waited at cell 3. $(4, [18, \infty))$ with $f = 23$ is still in
$\mathrm{OPEN}$ when the search stops. A* with a time dimension expands 72 states on the same corridor with a horizon
of $T = 30$ (`engine.astarTime`).

### Reading the plan back

Each state keeps the state it was reached from, its parent, and the motion between them. Following the parents back
from the goal gives the chain of states of the plan. For the corridor it is

```text
(0, [0, ∞)) t=0 → (1, [0, ∞)) t=1 → (2, [0, ∞)) t=2 → (3, [0, ∞)) t=3 → (4, [11, 15]) t=11 → (5, [10, ∞)) t=12
  → (6, [9, ∞)) t=13 → (7, [18, ∞)) t=18 → (8, [7, ∞)) t=19 → (9, [0, ∞)) t=20
```

Each link is one wait and move. Between a parent $p$ and its child $s$, reached over a motion of duration $d(v, u)$,
the robot waits at the parent's configuration for $w = t(s) - d(v, u) - t(p)$ and then moves. The stored times are
all that is needed, and they are final: every state of the chain was expanded, so its time was the earliest when its
child was generated. Two links of the corridor's chain wait:

- from $(3, [0, \infty))$ at 3 to $(4, [11, 15])$ at 11: $w = 11 - 1 - 3 = 7$, so the robot waits at cell 3 from 3 to 10;
- from $(6, [9, \infty))$ at 13 to $(7, [18, \infty))$ at 18: $w = 18 - 1 - 13 = 4$, so it waits at cell 6 from 13 to 17.

The other links have $w = 0$. The plan arrives at $t = 20$, and its cost is the sum of the actions:
$1 + 1 + 1 + 8 + 1 + 1 + 5 + 1 + 1 = 20$.

### A full run

<!-- widget: sipp-search -->

@fig:sipp-search@ replays the run of `engine.sipp` on the grid world: 8 by 6 cells, the robot from a4 to h5, two
obstacles. The space-time diagram beside the grid shows the cells of the current step, so the interval of each state
can be seen. Things to look for:

- **Expansion 1**: the start a4 reaches b4 only in its second safe interval $[2, \infty)$ (obstacle 2 is at b4 at
  $t = 1$), with a wait of 1. That is the plan's first action.
- **Expansions 2 to 4** follow the bottom row to the right until obstacle 1 comes toward the robot along it. Each of
  the cells b5 to g5 has three safe intervals.
- **Expansions 20, 23 and 26** lower the $g$ of a state already in $\mathrm{OPEN}$, so its time is lowered too (line
  11). At expansion 23, for example, h4 was first reached from h5 at $t = 14$ and is now reached from h3 at 12.
- **Expansion 15** is the goal cell h5 during $[1, 13]$; the search does not stop there (see the goal test above).
- **The last step** is $(h5, [15, \infty))$ at 15. The plan waits one timestep at a4, moves right, and later waits at
  h4 from 12 to 14 while obstacle 1 passes h5 on its way back.

Switch the figure to A* with a time dimension to see the same world searched over the states $(v, t)$ with a horizon
of $T = 30$. It expands 70 states where SIPP expands 29, and reaches the same arrival time, 15. The counts in the
corners of the grid show where the difference comes from: A* expands a4 seven times, once for each timestep it
considers waiting there, while SIPP never expands a cell more often than it has safe intervals.
[How much smaller the search is](#how-much-smaller-the-search-is) measures this.

<div class="takeaway">

SIPP is A* over the states $(v, I)$ with the cost equal to time. Each state carries the earliest time found so far,
lowered together with $g$; the search stops at a goal state the robot can stay in, and the plan's waits are read back
from the stored times.

</div>

<details class="check"><summary>At expansion 9 of the corridor, $(4, [18, \infty))$ is offered again at $t' = 18$. Why is it not updated, and what would have changed if it had been offered at 17?</summary>

It already has $g = 18$, from expansion 4, and the new offer is $12 + 6 = 18$, not smaller (line 9). An offer at 17
is impossible here, because the interval begins at 18 and $t' \ge a'$. In general a smaller offer would lower both
$g$ and $t(s)$ and put the state back into $\mathrm{OPEN}$ with the new $f$.

</details>

<details class="check"><summary>Why does `engine.js` stop at $(9, [0, \infty))$ in the corridor but not at $(h5, [1, 13])$ in the grid, although both are states of the goal configuration?</summary>

The corridor's goal cell is never visited by an obstacle, so its only interval never ends and the robot can stay.
The grid's goal cell h5 is visited again at 14, so an arrival in $[1, 13]$ would be followed by a collision; the
search goes on until it reaches the interval $[15, \infty)$. The paper's test would have stopped at the first.

</details>

<details class="check"><summary>The plan read back from the chain of states says "wait at cell 3 from 3 to 10". Where does the 10 come from, given that no state was ever entered at $t = 10$?</summary>

From the child's stored time and the motion: the child $(4, [11, 15])$ was entered at 11 over a motion of duration
1, so the robot left cell 3 at $11 - 1 = 10$. The wait fills the time from the parent's stored time, 3, to that
departure.

</details>
