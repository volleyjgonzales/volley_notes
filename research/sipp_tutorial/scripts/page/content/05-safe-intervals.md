## Safe intervals

The space-time diagram at the end of [Planning with time as a dimension](#planning-with-time-as-a-dimension) has
one node for every cell and every timestep. Read one column of it from the bottom up. The free nodes are not
scattered: they come in a few long blocks, and a block ends only where an obstacle comes through. Cell 4 of the
corridor is free at every timestep except 10, 16 and 17, so its free nodes form three blocks, and the last one never
ends. This section gives those blocks a name, shows how to compute them from what the planner is told about the
obstacles, and shows why a configuration has only a few of them.

### Collision intervals and safe intervals

The definitions are the paper's (Phillips and Likhachev 2011, Section III), with time counted in timesteps.

A **collision interval** of a configuration $v$ is a stretch of consecutive timesteps in which an obstacle is at $v$
at every step, with a free step right before it and right after it.

A **safe interval** of $v$ is a stretch of consecutive timesteps $I = [a, b]$ in which no obstacle is at $v$, and
which **cannot be made longer at either end**. At $a - 1$ an obstacle is at $v$, unless $a$ is the first timestep the
planner looks at. At $b + 1$ an obstacle is at $v$, unless no obstacle ever comes back, and then $b = \infty$.

The second half of that definition is what makes the safe intervals of a configuration well defined. Without it,
$[0, 4]$ and $[5, 9]$ would be two "safe intervals" of cell 4, although nothing separates them. With it there is
exactly one way to cut the free time of $v$ into safe intervals: take every free stretch whole. Two safe intervals of
the same configuration are then always separated by a collision interval. [The SIPP state](#the-sipp-state) depends
on that.

The **timeline** of $v$ is the list of all its intervals in time order (the paper's Fig. 2 and Fig. 3). Safe and
collision intervals alternate in it. Two safe intervals cannot be neighbours, because together they would form one
longer free stretch, and neither of them could then be a safe interval. Two collision intervals cannot be neighbours
for the same reason. The notation splits the timeline into its two halves: $\mathcal{S}(v)$ is the list of safe
intervals, $\mathcal{C}(v)$ the list of collision intervals, and $m(v)$ counts the safe ones.

For cell 4 of the corridor, the walker is there at timestep 10 and the crosser at 4 holds it during $[16, 17]$:

```math
\mathcal{C}(4) = ([10, 10],\ [16, 17]), \qquad \mathcal{S}(4) = ([0, 9],\ [11, 15],\ [18, \infty)), \qquad m(4) = 3
```

Because the two kinds alternate, there is exactly one collision interval between two consecutive safe intervals. A
configuration with $m(v)$ safe intervals therefore has at least $m(v) - 1$ collision intervals, which turned around
says how many safe intervals the obstacles can make:

```math
\boxed{m(v) \le \lvert \mathcal{C}(v) \rvert + 1}
```

The bound is reached when the timeline starts and ends with a safe interval, as for cell 4. A configuration that no
obstacle ever passes has no collision interval and exactly one safe interval: all of time, $[t_0, \infty)$. In the
corridor these are cells 0 to 3 and cell 9.

<!-- widget: timeline -->

Try these in @fig:timeline@, with cell 4 picked:

- Put your crosser at cell 4 during $[13, 14]$. The interval $[11, 15]$ splits into $[11, 12]$ and $[15, 15]$, and
  $m(4)$ goes from 3 to 4.
- Move the crosser at 4 so that it arrives at 11. Its two steps $[11, 12]$ touch the walker's step 10, and the two
  collision intervals merge into one, $[10, 12]$. The safe interval between them is gone: $m(4)$ drops to 2.
- Move the walker earlier and later. The first safe interval of cell 4 shrinks and grows with it; the number of
  intervals does not change until the walker meets the crosser.

### How the timelines are built

The planner does not observe the obstacles; it is given a prediction. In the paper, another system tracks each
obstacle and hands the planner its radius and its trajectory: a list of points in time order, each with a
configuration, a time and a measure of how uncertain it is. In the notation, $p_k(t)$ is where obstacle $k$ is
predicted to be at time $t$.

The timelines are built from those points (the paper's Section III.A, "Graph Construction"):

1. Start every configuration with one safe interval, $[t_0, \infty)$.
2. Walk along each obstacle's trajectory, point by point.
3. At each point, mark every configuration close enough to collide as being in collision at that point's time. Close
   enough means within the sum of the obstacle's radius and the robot's radius of the point; the paper adds that the
   radius can be inflated for the point's uncertainty.
4. Each mark takes one timestep out of a safe interval. That splits the interval in two, shortens it at one end, or
   removes it when it was a single step. Marks at consecutive timesteps of one configuration end up in one collision
   interval.

The paper builds the timelines when the planner starts, but only for the configurations the search actually examines,
so that memory does not grow with the size of the whole configuration space (its footnote 1). In its experiments,
computing the safe intervals for 200 obstacles took 0.4 s on average, and less than 0.01 s with the few people
tracked on the PR2 robot (Section V).

The figures of this page use the simplest case of step 3. The robot and every obstacle fill exactly one cell, so a
point marks only its own cell. `engine.timeline()` collects, for one configuration, each stretch of time an obstacle
spends there, joins the stretches that overlap or touch into collision intervals, and returns the gaps between them as
the safe intervals.

Most configurations of a large map are never passed by any obstacle, so for most of them $m(v) = 1$. Where obstacles
do pass, $m(v)$ is one more than the number of separate collision intervals at most, however long the planning
horizon is. How small that keeps the search is the subject of
[How much smaller the search is](#how-much-smaller-the-search-is).

### Time as a real number

Timesteps make every bound a whole number. A robot that moves continuously does not. Yakovlev and Andreychuk (2021,
Fig. 1) give the example to keep in mind: the robot and an obstacle are discs of radius 0.4 on a grid, and the
obstacle moves one cell per time unit and passes through a cell called I2. The centre of I2 is blocked from
$t = 0.2$ to $t = 1.8$, not for whole time units, because the two discs overlap only while their centres are closer
than the sum of the radii. So I2 has two safe intervals, $[0, 0.2]$ and $[1.8, \infty)$, and two search states. (The
numbers fit an obstacle whose centre is on the cell's centre at $t = 1$: the centres are closer than $0.8$ exactly
while $\lvert t - 1 \rvert < 0.8$. That reading of the example is ours.)

With real time, the ends of an interval need a convention, because a safe interval and the collision interval after it
now meet at a single moment. At $t = 0.2$ in the example the two discs touch without overlapping. Whether that moment
is safe decides whether a robot may arrive exactly then. Three conventions appear in the sources this page uses:

- **The paper counts timesteps and includes both ends**: a safe interval $[a, b]$ is the steps $a, a + 1, \dots, b$,
  and the steps $a - 1$ and $b + 1$ are in collision. The question does not come up, because a safe interval and a
  collision interval never share a step.
- **Thomas et al. (2026) write a safe interval in real time as open on the right**, $[a, b)$: it contains $a$ and
  every moment up to $b$, but not $b$ itself.
- **Our code treats two intervals that touch as not overlapping**: one that ends at the moment another begins does not
  conflict with it. [SIPP in our code](#sipp-in-our-code) has the details and the lines.

Whichever convention a planner picks, its collision check has to pick the same one. If the safe intervals say an
arrival at the shared moment is allowed and the check of the move says it collides, or the other way round, the search
either rejects plans that are safe or accepts ones that are not.

**The figures of this page use the paper's convention.** Time is in whole timesteps, an interval $[a, b]$ includes both
of its end steps, and the space-time diagram draws timestep $t$ as the band from $t - 0.5$ to $t + 0.5$, so a safe
interval and the collision interval after it are drawn edge to edge without sharing a step.

<div class="takeaway">

A safe interval is a longest stretch of time in which a configuration is free. The timeline of a configuration
alternates between safe and collision intervals, so it has at most one more safe interval than collision intervals,
however far ahead the planner looks.

</div>

<details class="check"><summary>The crosser at 4 arrives at 11 instead of 16 and still stays two steps. What are $\mathcal{S}(4)$ and $m(4)$?</summary>

It holds cell 4 during $[11, 12]$. That touches the walker's step 10, so the collision intervals join into
$[10, 12]$, and $\mathcal{S}(4) = ([0, 9],\ [13, \infty))$ with $m(4) = 2$. Moving one obstacle later made a safe
interval disappear. You can check it in @fig:timeline@.

</details>

<details class="check"><summary>A configuration has three collision intervals. How many safe intervals can it have?</summary>

Two, three or four. Between two collision intervals there is always exactly one safe interval, which gives two. One
more comes before the first collision interval if the configuration is free at the start, and one more after the last
if the last obstacle leaves again. If an obstacle is there at the start and another one stays forever at the end, the
count is two.

</details>

<details class="check"><summary>Why does the definition of a safe interval insist that it cannot be made longer?</summary>

Without it, one free stretch could be cut into several pieces, and the pieces would be different safe intervals with
nothing between them. A robot could then pass from one to the next by waiting, and the count $m(v)$ would mean
nothing. With it, the safe intervals of a configuration are unique and two of them are always separated by a time in
which the robot cannot be there.

</details>
