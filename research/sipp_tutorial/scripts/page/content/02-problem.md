## The problem: moving obstacles

A robot has to get from where it is to a goal, and other things are moving in the same space: people, other robots,
carts. Their movements are predicted. This section sets up the planning problem without the moving things, recalls
the search that solves it, and then shows what the moving things break.

### Path planning on a graph

The planner does not work on the continuous world but on a graph $G = (V, E)$. A **configuration** $v \in V$ is
everything about the robot that is not time: in the figures a grid cell, on a real robot a position and a heading. A
**motion** $e = (v, u) \in E$ takes the robot from $v$ to $u$ in a known time $d(v, u)$. A path is a chain of motions
from $v_{start}$ to $v_{goal}$, and its cost is the sum of the costs of its motions. In this page the cost of a motion
is the time it takes, so the cheapest path is the fastest one. The paper makes the same choice (Section III, first
assumption).

### A* in one page

A* finds a cheapest path without looking at the whole graph. Sections 07 to 09 lean on the exact facts below, so they
are stated in full. A* works on **states**. On a graph without moving obstacles a state is a configuration; later the
state will hold more.

- $g(s)$ is the cost of the best path from $s_{start}$ to $s$ found so far. It starts at 0 for $s_{start}$ and at
  $\infty$ for every other state.
- $h(s)$ is the **heuristic**: an estimate of the cost still to go from $s$ to the goal. The figures use the
  shortest time to the goal with the moving obstacles ignored.
- $f(s) = g(s) + h(s)$ is the estimated cost of the best path from the start to the goal that passes through $s$.
- $\mathrm{OPEN}$ holds the states that have been reached but not expanded, ordered by $f$.
- $\mathrm{CLOSED}$ holds the states that have been expanded.

The loop is short. Remove the state $s$ with the smallest $f$ from $\mathrm{OPEN}$ and put it in $\mathrm{CLOSED}$;
this is **expanding** $s$. If $s$ is at the goal, stop: following the parents back from $s$ gives the path. Otherwise
look at each **successor** $s'$, the state one motion away. If $g(s) + c(s, s')$ is smaller than $g(s')$, a better
path to $s'$ has been found: set $g(s')$ to that value, remember $s$ as the parent of $s'$, and put $s'$ into
$\mathrm{OPEN}$ with its new $f$. The paper's Fig. 4 is this loop; [The search](#the-search) goes through it line by
line.

A heuristic is **consistent** when it never drops by more than the cost of a motion, and is zero at the goal:

```math
h(s) \le c(s, s') + h(s') \quad \text{for every successor } s' \text{ of } s
```

A consistent heuristic never overestimates the cost to the goal, which follows by adding the inequality up along any
path to the goal. Consistency buys one more fact, and it is the one the rest of the page uses:

<div class="takeaway">

**With a consistent heuristic, the $g$ of a state is final when the state is expanded.** No path found later reaches
it more cheaply. So A* expands each state at most once, and the first time it expands a state at the goal, it has a
cheapest path to the goal.

</div>

The argument fits in a paragraph. Suppose the claim fails, and let $s$ be the first state expanded whose $g(s)$ is
larger than the cost of some path $P$ to it. Walk along $P$ from the start: the start was expanded, and $s$ was not
when the search chose it, so there is a first state $x$ on $P$ that was not yet expanded. Its predecessor on $P$ was
expanded earlier, with a $g$ that was final because $s$ is the first failure, so $x$ is in $\mathrm{OPEN}$ with
$g(x)$ at most the cost of $P$ up to $x$. Applying the consistency inequality motion by motion along the rest of $P$ gives $h(x) \le$
(cost of $P$ from $x$ to $s$) $+ h(s)$. Adding the two, $f(x)$ is at most the cost of $P$ plus $h(s)$, which is less
than $g(s) + h(s) = f(s)$. Then A* would have removed $x$ from $\mathrm{OPEN}$ before $s$, which contradicts the choice
of $s$.

### What a moving obstacle changes

Obstacle $k$ follows a predicted **trajectory** $p_k(t)$: the configuration it occupies at time $t$. With obstacles
that move, the question "is configuration $v$ free?" has no answer. Only "is $v$ free at time $t$?" has one: it is
when $p_k(t) \ne v$ for every obstacle $k$. A doorway can be free now, blocked in four seconds and free again in six.
A plan therefore has to say not only where the robot goes but when it is there, and the planner has to reason about
both.

### The shortcut: treat the obstacle as a wall

A planner for static graphs has no notion of time, so a common way to use one anyway is to turn each moving obstacle
into a static one: either the place where it is now, re-planning as it moves, or the cells its predicted trajectory
covers for the near future. The paper (Section I) cites this practice and names its two failures. When the robot
could have crossed the trajectory behind the obstacle, or waited for it to pass, the planner instead takes a longer
path around the whole trajectory. When the trajectory crosses a passage the robot must use, such as a doorway, the
planner finds no path at all. That is the paper's Fig. 1, and @fig:doorway@ computes it.

<!-- widget: doorway -->

With the trajectory as walls, every cell the obstacle ever visits is blocked, the doorway e2 among them, and the
right room cannot be reached. The walls are the same whenever the obstacle sets off: the planner has thrown away the
time at which each cell is occupied, which is exactly the information that would have let it through. Planned with
time, the robot walks toward the doorway, stops at c2 while the obstacle comes through and turns away, and then goes
on. Moving the obstacle's start shows the wait change with it: an earlier obstacle means a shorter wait, a later one
a longer wait, and a much later one no wait at all, because the robot is through the doorway first. For two settings
the best plan does not wait at all but takes a longer way round the obstacle.

So a planner that handles moving obstacles correctly has to put time into the state. The next section does that in
the most direct way, and pays for it.

<details class="check"><summary>A* with a consistent heuristic expands a state $s$ with $g(s) = 7$. Later in the same search, a path to $s$ of cost 6 turns up. What went wrong?</summary>

The situation cannot arise. With a consistent heuristic, the $g$ of a state is final
when it is expanded, so no path found later is cheaper than 7. If it happened, the heuristic was not consistent: some
motion from $s_1$ to $s_2$ had $h(s_1) > c(s_1, s_2) + h(s_2)$, and that motion is where the argument above breaks.

</details>

<details class="check"><summary>In @fig:doorway@, set the obstacle to be at g4 at time 5. Why does the planner with walls still find nothing, while the planner with time does not even wait?</summary>

The walls are built from the cells the obstacle visits, not from when it visits them, so shifting the obstacle in
time leaves the same walls and the doorway stays closed. With time, the robot is at the doorway e2 at $t = 4$ and the
obstacle reaches it only at $t = 9$, so they never meet there and the robot goes straight through.

</details>

<details class="check"><summary>Why is "re-plan with the obstacle where it is now" not a fix for the doorway?</summary>

At the moment of planning, the obstacle is somewhere else, so the doorway looks free and the plan goes through it.
Nothing in that plan accounts for the obstacle arriving at the doorway at the same time as the robot. Re-planning at
every step reacts only once the obstacle is in the way. The plan never contains a deliberate wait, because a planner
without time cannot express "wait here until the doorway is clear".

</details>
