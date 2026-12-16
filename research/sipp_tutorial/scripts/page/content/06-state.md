## The SIPP state

[Safe intervals](#safe-intervals) cut the time of every configuration into a few safe intervals. The idea of SIPP is
to make each of them one search state, in place of the many (configuration, timestep) nodes it covers.

### A state is a configuration and a safe interval

A SIPP **state** is a pair

```math
s = (v, I)
```

of a configuration $v$ and one of its safe intervals $I \in \mathcal{S}(v)$. Cell 4 of the corridor has three safe
intervals, so it gives three states. Cell 2, which no obstacle passes, gives one.

| State | Configuration $v$ | Safe interval $I$ | What the state says | Space-time nodes it replaces |
|---|---|---|---|---|
| $(4, I_0)$ | cell 4 | $I_0 = [0, 9]$ | The robot is at cell 4 at some time from 0 to 9 | $(4, 0)$ to $(4, 9)$: ten nodes |
| $(4, I_1)$ | cell 4 | $I_1 = [11, 15]$ | The robot is at cell 4 at some time from 11 to 15 | $(4, 11)$ to $(4, 15)$: five nodes |
| $(4, I_2)$ | cell 4 | $I_2 = [18, \infty)$ | The robot is at cell 4 at some time from 18 on | $(4, 18)$ and every later one |
| $(2, I_0)$ | cell 2 | $I_0 = [0, \infty)$ | The robot is at cell 2 at any time | Every node of cell 2 |

The gaps between the three intervals of cell 4, $[10, 10]$ and $[16, 17]$, are its collision intervals: the walker is
there at 10 and a crosser from 16 to 17. No state covers them, because the robot may not be at cell 4 then.

**The configuration in a state is the robot's own.** A state is a statement about the robot being planned: $(4, I_1)$
says "the robot is at cell 4 at some time in $[11, 15]$". It is a situation the search may put the robot in. It does
not say that the robot is there now, and most states are never part of the plan.

**The safe intervals do not depend on the robot.** $\mathcal{S}(4)$ is a property of cell 4 and of the obstacles. It
is computed from the trajectories $p_k(t)$ before the search starts, and it is the same whether or not the robot ever
goes to cell 4. "Safe" means "free of the obstacles". The robot being planned is not one of the obstacles, so its own
presence never makes a configuration unsafe: the robot is safe at $v$ exactly when it is there inside a safe interval
of $v$.

A robot does make a configuration unsafe for the other robots. That is how several robots are planned: when one
robot's plan is finished, the times it spends at each configuration become collision intervals for the robots planned
after it. [From one robot to many](#from-one-robot-to-many-prioritized-planning) builds on this.

The state also carries a time, $t(s)$: the earliest time found so far at which the robot can be at $v$ during $I$. The
paper is precise about the difference (Section I). The configuration and the safe interval are the **independent
variables**: they identify the state. The time is a **dependent variable**: it is stored with the state but is not
part of what the state is. Two arrivals at cell 4, one at $t = 5$ and one at $t = 7$, are two different nodes of the
space-time graph, and A* with a time dimension keeps and expands both. In SIPP both arrivals are the same state,
$(4, I_0)$, with one stored time. When the search finds a second way into a state, it compares the two arrival times:

- if the new arrival is earlier, it replaces $t(s)$ and $g(s)$, and the state goes back into $\mathrm{OPEN}$ with its
  smaller $f$ (the paper's Fig. 4, lines 9 to 13);
- if it is not earlier, it is dropped.

Since the cost in SIPP is time, $g$ and $t$ always move together:

```math
g(s) = t(s) - t_0
```

so "a cheaper path to $s$" and "an earlier arrival in $s$" are the same event.

### Why one state can stand for the whole interval

Keeping only the earliest arrival throws information away. A robot that is at cell 4 at $t = 7$ is in a different
situation from one that is there at $t = 5$, so it is fair to ask what the later one could do that the earlier one
cannot. The answer is nothing. The earlier robot can wait at cell 4 from 5 to 7, because every timestep of
$I_0 = [0, 9]$ is free, and it is then exactly where the later robot is. Whatever the later robot does next, the
earlier one can do too, after the wait. Arriving earlier in a safe interval never takes a possibility away.

That is the whole reason one state per safe interval is enough. It rests on two facts: the robot can wait (an
assumption of the paper), and waiting anywhere inside a safe interval is safe (true by the definition of a safe
interval). [Why it is correct](#why-it-is-correct) turns the argument into Theorem 1 and proves it step by step, and
[Where the assumptions matter](#where-the-assumptions-matter) shows what happens to a robot that cannot wait or stop
at will.

The argument runs in one direction only. An earlier robot can turn itself into a later one by waiting. A later robot
cannot turn itself into an earlier one. So the earliest arrival is the one to keep.

### Two intervals of one configuration are never joined

$(4, I_0)$ and $(4, I_1)$ belong to the same cell, but they are different states and the search graph has no edge
between them. Going from one to the other in place would mean staying in cell 4 from 9 to 11, through the collision
interval $[10, 10]$ in which the walker is there. That is a collision, not a wait. The paper makes the same point about
its Fig. 7: the second state of the robot's own configuration is not drawn, because a robot cannot get there without
waiting through the collision interval in between.

The robot can still be in cell 4 during $I_0$ and again during $I_1$. It has to leave and come back, which in the
search is a move to another state and a move back, each checked like any other move. The optimal plan of the corridor
does something close to this: it waits in cell 3 while the walker passes and enters cell 4 only during $I_1$.

### The space-time graph folded

@fig:collapse@ shows the corridor's space-time diagram with both kinds of node. Folding replaces every block of free
nodes in a column by one node: all the nodes of a safe interval become the single state that stands for it.

<!-- widget: collapse -->

The two counts behave very differently. The space-time graph has a node for every configuration and every timestep up
to the horizon $T$, so its size grows with $T$. SIPP has a node for every safe interval:

```math
\boxed{N_{sipp} = \sum_{v \in V} m(v) \qquad \text{against} \qquad N_{time} = \lvert V \rvert \, T}
```

$N_{sipp}$ does not contain $T$ at all. In the corridor $\lvert V \rvert = 10$ and the cells have 1, 1, 1, 1, 3, 2,
2, 3, 2 and 1 safe intervals, so $N_{sipp} = 17$ for every horizon, while $N_{time} = 300$ at $T = 30$ and $2000$ at
$T = 200$. The last safe interval of each cell runs to infinity, so a plan that waits a long time costs SIPP no extra
states at all.

The folded graph has one thing the space-time graph does not: its edges are not fixed. Whether the robot can get from
$(4, I_0)$ to $(5, I_0) = (5, [0, 8])$ depends on when it is in cell 4. From $t = 4$ it can; from $t = 8$ it arrives at
9 and is too late. That is why the state stores $t(s)$, and why an expansion has to look at the time of the state it
expands. [Expansion: wait and move](#expansion-wait-and-move) shows how.

<div class="takeaway">

A SIPP state is $(v, I)$: a configuration and one of its safe intervals. Its time $t(s)$ is stored in it, as the
earliest arrival found so far, and is not part of what identifies it. One state can stand for a whole safe interval
because a robot that arrives early can always wait to be where a later one would be.

</div>

<details class="check"><summary>The search first reaches $(4, I_0)$ at $t = 7$. Later, before expanding it, it finds a path that reaches cell 4 at $t = 5$. What does SIPP do, and what would A* with a time dimension do?</summary>

SIPP sees the same state, $(4, I_0)$, with a smaller $g$. It sets $t(s) = 5$ and $g(s) = 5 - t_0$, and puts the state
back into $\mathrm{OPEN}$ with its smaller $f$. The arrival at 7 is forgotten. A* with a time dimension sees two
different nodes, (4, 5) and (4, 7), and keeps both.

</details>

<details class="check"><summary>Why is there no edge from $(4, I_0)$ to $(4, I_1)$, although both are cell 4?</summary>

Going from one to the other without leaving cell 4 means being in cell 4 at $t = 10$, when the walker is there. The
two intervals are separated by a collision interval, and a safe interval is by definition as long as it can be, so
there is no free way across.

</details>

<details class="check"><summary>In the corridor, the horizon goes from $T = 30$ to $T = 60$. What happens to $N_{time}$ and to $N_{sipp}$?</summary>

$N_{time} = \lvert V \rvert T$ doubles, from 300 to 600. $N_{sipp}$ stays 17: no obstacle passes after $t = 17$, so no
timeline changes, and the last safe interval of every cell already runs to infinity.

</details>
