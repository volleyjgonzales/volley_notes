## Planning with time as a dimension

The textbook fix for moving obstacles is to make time part of the state. The planner then searches a larger graph,
the **space-time graph**, with the same A* as before. This section builds that graph, says when a move in it is
allowed, and counts what it costs. The cost is the reason SIPP exists.

### The space-time graph

Time runs on the planning clock of [Notation and variables](#notation-and-variables): $t = t_0, t_0 + 1, \dots$, one
tick per timestep $\Delta t$. A state of the space-time graph is a pair $(v, t)$: the robot is at configuration $v$ at
timestep $t$. From $(v, t)$ the robot has two kinds of successor:

- **Wait**: stay at $v$ for one timestep, reaching $(v, t + 1)$. Waiting is a motion like any other, with a cost of
  one timestep.
- **Move**: take a motion $(v, u)$, reaching $(u, t + d(v, u))$.

The cost of each is the time it takes, so every path from $(v_{start}, t_0)$ to $(v, t)$ costs exactly $t - t_0$. The
search adds nothing that a static planner lacks: the wait is one more motion, and time is one more coordinate.

The search has to stop somewhere in time. The **horizon** $T$ is the number of timesteps a plan may span: no state
later than $t_0 + T$ exists. The paper's own experiments compare SIPP with this kind of planner, Silver's HCA*, run on
(x, y, heading, time) (Section V-B).

### When a move is allowed

A state $(v, t)$ exists only where $v$ is free at $t$. A move from $(v, t)$ to $(u, t')$, with $t' = t + d(v, u)$,
needs two checks.

- **Vertex conflict.** The target must be free on arrival: no obstacle $k$ has $p_k(t') = u$. The start of the move
  was checked when the robot arrived at $(v, t)$.
- **Swap.** The robot and an obstacle must not exchange places along the same motion. For a motion of one timestep,
  the move is rejected when some obstacle $k$ goes the other way at the same time:

```math
p_k(t) = u \quad \text{and} \quad p_k(t') = v
```

The swap check is needed because the two ends can both be free while the robot and the obstacle meet in the middle.
At $t$ the obstacle is at $u$ and the robot at $v$; at $t'$ they have exchanged places. Neither end shows a
collision, yet halfway through the move the two bodies pass through each other. A real collision check looks at the
whole motion, not only at its end points; in the paper the check interpolates between the two states, and that is
how the successor $S_{C2}$ of its Fig. 7 is rejected (Section III-A). The figures' code, `checkMove` in `engine.js`,
checks a motion that lasts several timesteps for a swap in each of them.

Waiting for several timesteps is a chain of one-step waits, each of which must land on a free timestep.

### Searching it with A*

A* runs on the space-time graph unchanged. The heuristic of the figures, the shortest time to the goal with the
obstacles ignored, stays consistent with the wait added: a wait costs one timestep and leaves $h$ where it was. One
thing is simpler than on a static graph: since every path to $(v, t)$ costs $t - t_0$, a state's $g$ is known the
moment it is reached and is never improved.

The goal needs one decision. Reaching $v_{goal}$ is not enough if an obstacle comes through it later, because the robot
stays there. In the figures a state at $v_{goal}$ counts as the goal only if no obstacle ever comes to $v_{goal}$ after
it. [Where the assumptions matter](#where-the-assumptions-matter) comes back to this choice.

@fig:space-time@ shows the graph and the search on the corridor, the example the rest of the page uses. It is drawn
as a **space-time diagram**, and every later figure uses the same picture, so it is worth reading it slowly:

- **A column is a place.** Each column is one cell of the corridor, 0 at the left where the robot starts, 9 at the
  right where the goal is.
- **Up is later.** Each row is one timestep; the time axis is on the left.
- **A coloured block is an obstacle being there.** A block in column 4 from row 16 to row 17 means obstacle 3 is in
  cell 4 during those timesteps. A green block is time when the cell is free.
- **A vertical step is a wait.** The robot stays in its column while time goes up.
- **A slanted step is a move.** The robot changes column; one column per timestep for a move of one cell. The
  walker's moves are drawn the same way, as a grey slanted line, which is why it appears as a diagonal staircase of
  blocks from cell 8 down to cell 4.

<!-- widget: space-time -->

Under the step controls the figure writes out the two lists of the search as they are after the step shown.
$\mathrm{OPEN}$ is in the order in which A* takes states from it: smallest $f$ first, and among equal $f$ the state
with the smaller $h$, then the one that entered the list earlier. Its first row is the state the next step expands.
$\mathrm{CLOSED}$ has the latest expansion first, so each step moves one row from the top of $\mathrm{OPEN}$ to the top
of $\mathrm{CLOSED}$ and adds the new successors to $\mathrm{OPEN}$ at the places their $f$ gives them. Pointing at a
row rings its state in the diagram.

Stepping through the search shows A* run straight up the corridor until the walker is in the way, and then fill
the lower left of the diagram. The robot can stand in cells 0 to
3 at every timestep, and each of those states, "cell 0 at $t = 3$", "cell 0 at $t = 4$", is a separate state that
might be the right moment to set off, so the search expands many of them. The plan it returns arrives at $t = 20$. It
walks up to cell 6 and then backs away to cell 3 in front of the walker; other plans that wait instead arrive at the
same time, and A* returns whichever it completes first. Ticking the box draws the plan of a search
that checks only the two ends of each move: it walks into the walker and swaps places with it, and arrives in half
the time. That plan is not safe, which is what the swap check is for.

### Correct, complete, and expensive

The space-time graph contains every plan that runs on the clock and ends by $t_0 + T$, and the two checks make every
path in it collision-free. A* with a consistent heuristic on a finite graph finds a cheapest path when one exists and
reports failure when none does. So planning with time is **correct and complete for the chosen timestep and
horizon**: a plan that would need to move between two ticks, or to arrive after $t_0 + T$, is not in the graph and
cannot be found.

The price is the size of the graph. With $\lvert V \rvert$ configurations and $T$ timesteps there are

```math
\boxed{N_{time} = \lvert V \rvert \cdot T}
```

states. Every factor hurts on a real robot. The paper's experiments use a 500 by 500 grid with 16 headings and a
timestep of 0.1 s (Section V-B). Its optimal plans took 12.7 s on average, so $T$ had to be at least 127, and
$N_{time}$ is in the hundreds of millions. In the paper's indoor runs, HCA* on that space expanded about 2.4 million states on average and finished
only 56% of the problems within 5 minutes (Table I).

The horizon $T$ must also be guessed before the search starts. In @fig:space-time@, set $T$ to 19: the goal can only
be reached at $t = 20$, so there is no plan, and A* learns this only after expanding every state it can reach, 111 of
them, more than the 72 it needs to find the plan at $T = 20$. Set $T$ larger and $N_{time}$ grows with it. On this
corridor the heuristic keeps the search away from the late states, so the expansions stay at 72; a search that fails,
or a worse heuristic, pays for every extra timestep.

<div class="takeaway">

**Planning with time is exact but large: one state per configuration and timestep.** Most of those states say "the
same place, a moment later".

</div>

Look again at the free states in @fig:space-time@. Column by column they form a few long unbroken runs: cells 0 to 3
and cell 9 have one run from the bottom to the horizon, and cell 4 has three, cut by the walker and by crosser 3.
Within one run, the states differ only by when the robot is there, and the robot can get from any of them to any
later one by waiting. A single state per run would carry the same information, if it remembered the earliest time
the robot can be in it. Those runs are the subject of [Safe intervals](#safe-intervals).

<details class="check"><summary>A* on a static graph often finds a cheaper path to a state it has already reached. Why does that never happen in the space-time graph?</summary>

Every motion in the space-time graph costs the time it takes, and the time is part of the state. Every path from
$(v_{start}, t_0)$ to $(v, t)$ therefore costs $t - t_0$, whichever way it goes, so the first path found to a state is
already as cheap as any other.

</details>

<details class="check"><summary>The robot is at $v$ and an obstacle at $u$ at time $t$. In the next timestep the robot moves to $u$ and the obstacle moves on to a third cell $w$. Is this a collision on the clock?</summary>

No. At $t + 1$ the robot is at $u$ and the obstacle at $w$, so there is no vertex conflict, and the obstacle did not
go from $u$ to $v$, so there is no swap. On the clock the robot follows one step behind the obstacle. Whether that is
safe for real bodies depends on their sizes and on the timestep, which is why the paper builds its timelines with the
sum of the two radii ([Safe intervals](#safe-intervals)).

</details>

<details class="check"><summary>In @fig:space-time@, at $T = 19$ the search expands 111 states and finds nothing; at $T = 20$ it expands 72 and finds the plan. Why does the smaller graph cost more?</summary>

A* stops as soon as it expands a goal state. At $T = 20$ that happens once the states with $f$ up to 20 are done. At
$T = 19$ no goal state exists, so nothing stops the search until $\mathrm{OPEN}$ is empty: it expands every state
reachable before the horizon, including all the ones whose $f$ is too large to matter at $T = 20$.

</details>

<details class="check"><summary>A grid of 100 by 100 cells, planned for 60 seconds at a timestep of 0.1 s. How many states does the space-time graph have, and how many if the timestep is halved?</summary>

$\lvert V \rvert = 10^4$ and $T = 600$, so $N_{time} = 6 \cdot 10^6$. Halving the timestep doubles $T$ and the count,
to $1.2 \cdot 10^7$, although the world and the plan are the same.

</details>
