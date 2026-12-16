## Why it is correct

SIPP keeps one state per safe interval and one time per state. Two things have to be shown for that to be safe. First,
dropping every arrival into a state except the earliest loses nothing (Theorem 1). Second, the time the search has
stored when it expands a state is the earliest possible one, so the plan it returns is the fastest (Theorem 2). Both
together give completeness: if a plan exists, SIPP finds one. The paper sketches the three arguments in Section III.B;
this section writes them out in full, in the notation of this page, and names the step where each assumption is used.

### The assumptions

The paper states four (Section III). They are the whole list; nothing else is assumed below.

- **Cost is time.** $c(s, s')$ is the time it takes to go from $s$ to $s'$, wait included, so the search looks for
  the plan that arrives earliest.
- **The robot can wait.** It can stay in place at any configuration for as long as it likes. (The paper's
  counterexample is a motorcycle.)
- **The robot stops and starts instantly.** Acceleration and deceleration are negligible. A move from $v$ to $u$ takes
  $d(v, u)$ and occupies the same places at the same relative times however the robot came to $v$ and however long it
  waited there.
- **The heuristic is consistent.** $h$ never overestimates and obeys the triangle inequality: for every motion,
  $h(v) \le d(v, u) + h(u)$. The paper notes that without this SIPP loses completeness.

The model of this page adds one convention, from `engine.js`: a plan has to end in a safe interval of $v_{goal}$ that
never ends, so that the robot can stay there. That interval gives exactly one goal state.

### What an expansion produces

The proofs need a precise description of `getSuccessors` (the paper's Fig. 5, explained in
[Expansion: wait and move](#expansion-wait-and-move)). Take a state $s = (v, I)$ with $I = [a, b]$, expanded from
time $t$ with $a \le t \le b$. For a motion from $v$ to $u$, call a departure time $\tau$ **usable from $t$** when

1. $t \le \tau \le b$: the robot waits at $v$ from $t$ to $\tau$, and every timestep of that wait lies in $I$, so the
   wait is collision-free; and
2. the move that leaves $v$ at $\tau$ and arrives at $u$ at $\tau + d(v, u)$ is collision-free, ends included.

The expansion generates the state $(u, J)$ exactly when some usable departure arrives inside $J$, and gives it as its
time the earliest such arrival:

```math
A(s, t) = \{\, (u, J) : J \in \mathcal{S}(u),\ \text{some } \tau \text{ usable from } t \text{ has } \tau + d(v, u) \in J \,\}
```

```math
t' = \min \{\, \tau + d(v, u) : \tau \text{ usable from } t,\ \tau + d(v, u) \in J \,\}
```

That is what Fig. 5 computes. Its window, from $t_{lo} = t + d(v, u)$ to $t_{hi} = b + d(v, u)$, is the set of arrival
times of the departures $t \le \tau \le b$ (lines 6 to 10). Line 11 takes the earliest arrival in $J$ whose move has no
collision, and the engine finds it by trying the arrivals in the window one after the other.

### Theorem 1: the earliest arrival gives the most successors

**Theorem 1** (the paper's Theorem 1). Let $s = (v, I)$ and let $t_{early} \le t_{late}$ be two times in $I$. Then
every successor generated from $t_{late}$ is also generated from $t_{early}$, and from $t_{early}$ it gets an arrival
time that is no later:

```math
\boxed{A(s, t_{late}) \subseteq A(s, t_{early})}
```

**Proof.** Take any successor $s' = (u, J)$ in $A(s, t_{late})$.

1. By the definition of $A(s, t_{late})$ there is a departure $\tau$ usable from $t_{late}$ whose arrival
   $\tau + d(v, u)$ lies in $J$. So $t_{late} \le \tau \le b$, and the move leaving at $\tau$ is collision-free.
2. Since $t_{early} \le t_{late} \le \tau$, the same $\tau$ satisfies $t_{early} \le \tau \le b$.
3. A robot that entered $s$ at $t_{early}$ can wait at $v$ until $\tau$. The wait covers the timesteps from
   $t_{early}$ to $\tau$; all of them lie inside $I$, and no obstacle is at $v$ during a safe interval. This step uses
   **the robot can wait**.
4. Leaving at $\tau$, it makes the same move as the robot that entered at $t_{late}$: same start $v$, same departure
   $\tau$, same end $u$, same duration $d(v, u)$. Whether a move collides depends only on those four, because the
   robot starts from rest no matter how long it waited. So this move is collision-free too. This step uses **the robot
   stops and starts instantly**.
5. Steps 2 to 4 say that $\tau$ is usable from $t_{early}$, and its arrival is in $J$. So $s' \in A(s, t_{early})$.
6. The arrival time $t'$ that $s'$ gets is the smallest arrival over the usable departures that land in $J$. Every
   departure usable from $t_{late}$ is usable from $t_{early}$, so from $t_{early}$ the minimum is taken over a set
   that is at least as large, and it can only be smaller or equal. $\square$

In the corridor, take $s = (4, [0, 9])$. From $t_{early} = 4$ the robot reaches $(3, [0, \infty))$ and
$(5, [0, 8])$, both at $t' = 5$. From $t_{late} = 8$ it reaches only $(3, [0, \infty))$, at $t' = 9$: the earliest
arrival at cell 5 is now 9, after $(5, [0, 8])$ has ended. The third candidate, $(5, [10, \infty))$, fails from both
times, because its only possible arrival meets the walker in a swap. @fig:dominance@ lets you choose the state and the
two times; @fig:successors@ shows how one expansion is computed.

<!-- widget: dominance -->

The theorem is the paper's Fig. 8: the set of successors from the earlier time contains the set from the later time.
It is the precise form of the intuition in [The SIPP state](#the-sipp-state): a robot that arrives early can wait to
become a robot that arrives late, and not the other way round. Of all the arrivals into a state, the search only needs
the earliest. The next theorem shows that it has the earliest one when it needs it.

### Theorem 2: every state is expanded at its earliest time

Write $t^*(s)$ for the earliest time at which any collision-free path that starts at $v_{start}$ at $t_0$ can be in
state $s$. Such a path may wait wherever waiting is safe. $t^*(s)$ is what A* with a time dimension would find for
the earliest node of the safe interval.

**Theorem 2** (the paper's Theorem 2, in the form the proof needs). Whenever SIPP expands a state $s$, its stored time
is the earliest possible:

```math
t(s) = t^*(s) \quad \text{when } s \text{ is expanded}
```

In particular, when SIPP expands the goal state, $t(s)$ is the earliest time at which the robot can reach $v_{goal}$
and stay there, and the plan read back from the states arrives then: it is time-optimal.

The paper's argument is short. With a consistent heuristic, A* expands every state with its smallest $g$. The cost is
time, so $g(s) = t(s) - t_0$, and the smallest $g$ is the earliest time. Lines 10 and 11 of Fig. 4 change $g$ and $t$
together. So the time stored when a state is expanded is the earliest arrival in its safe interval. Theorem 1 then
says that this is the arrival that generates every successor the state could have, each as early as it could be, so
nothing was lost by keeping one state per interval.

The first link needs care. The textbook A* result is about a graph whose edges are fixed in advance. Here the edges of
a state depend on the time it is expanded from, as the corridor shows: $(4, [0, 9])$ has an edge to $(5, [0, 8])$ from
$t = 4$ but not from $t = 8$. So the proof below goes through Theorem 1 at the point where the textbook proof uses a
fixed edge.

**Proof.** The proof shows that no state is expanded late.

1. **The stored time is never too early.** $t(s)$ is always the arrival time of a real path: the one read back
   through the parents, whose waits lie inside safe intervals and whose moves passed the collision check. So
   $t(s) \ge t^*(s)$ at all times, and the only way the theorem can fail is $t(s) > t^*(s)$ at an expansion. Call such
   an expansion **late**.
2. **Pick the first late expansion.** Suppose some expansion is late, and let $s$ be the first state in the order of
   expansion that is expanded late. Let $\pi$ be a collision-free path that is in $s$ at $t^*(s)$. List the states
   $\pi$ passes through, in order: $s_0 = s_{start}, s_1, \dots, s_K = s$, where a stretch of $\pi$ that stays in one
   state, waits included, counts once. Write $t_\pi(s_i)$ for the time $\pi$ enters $s_i$, so
   $t_\pi(s_K) = t^*(s)$. In the corridor, if $s$ were $(5, [10, \infty))$, $\pi$ could be the optimal plan, which
   passes $(0, I_0), (1, I_0), (2, I_0), (3, I_0), (4, I_1)$ and then enters $s$ at 12.
3. **Time plus heuristic does not decrease along $\pi$.** The heuristic depends only on the configuration, so
   $h(s_i) = h(v_i)$. In each step from $s_i$ to $s_{i+1}$, $\pi$ waits at $v_i$ and then moves, so the step takes
   at least the duration of the move, and by **the heuristic is consistent** that is at least the drop in $h$:

   ```math
   t_\pi(s_{i+1}) - t_\pi(s_i) \;\ge\; d(v_i, v_{i+1}) \;\ge\; h(s_i) - h(s_{i+1})
   ```

   Moved around, this says $t_\pi(s_i) + h(s_i) \le t_\pi(s_{i+1}) + h(s_{i+1})$. Chaining the steps from $s_i$ up to
   $s_K = s$ gives, for every $i$:

   ```math
   t_\pi(s_i) - t_0 + h(s_i) \;\le\; t^*(s) - t_0 + h(s)
   ```

4. **Find the first state of $\pi$ the search has not handled.** Consider the moment the search takes $s$ out of
   $\mathrm{OPEN}$. Call $s_i$ **handled** if it was expanded before that moment with a time $t(s_i) \le t_\pi(s_i)$.
   $s_0$ is handled: it is expanded first, at $t_0 = t_\pi(s_0)$. $s_K = s$ is not, because it is expanded only now and
   late. Let $s_i$ be the first state on $\pi$ that is not handled; then $1 \le i \le K$ and $s_{i-1}$ is handled.
5. **The handled predecessor offered $s_i$ a good time.** $s_{i-1}$ was expanded from $t(s_{i-1}) \le t_\pi(s_{i-1})$.
   The path $\pi$ enters $s_{i-1}$ at $t_\pi(s_{i-1})$, waits at $v_{i-1}$ until some $\tau$ inside the same safe
   interval, and leaves on a collision-free move that arrives in $s_i$ at $t_\pi(s_i) = \tau + d(v_{i-1}, v_i)$. So
   $s_i \in A(s_{i-1}, t_\pi(s_{i-1}))$. By Theorem 1 with $t_{early} = t(s_{i-1})$ and $t_{late} = t_\pi(s_{i-1})$,
   the expansion of $s_{i-1}$ generated $s_i$ with an arrival time no later than $t_\pi(s_i)$.
6. **The search kept that time.** Lines 9 to 13 of Fig. 4 keep the smaller of the stored and the offered $g$. Because
   **cost is time**, $g = t - t_0$, so they keep the earlier time too. From then on $t(s_i) \le t_\pi(s_i)$, unless
   $s_i$ had already been expanded.
7. **$s_i$ had not been expanded.** If it had been expanded before $s$, that expansion was not late, because $s$ is the
   first late one. It would then have been at $t^*(s_i) \le t_\pi(s_i)$, and $s_i$ would be handled. It is not, so
   $s_i$ is still in $\mathrm{OPEN}$ with $t(s_i) \le t_\pi(s_i)$.
8. **Either way, a contradiction.** If $s_i = s$, then $t(s) \le t_\pi(s) = t^*(s)$, and the expansion of $s$ is not
   late. If $s_i \ne s$, then by steps 3 and 7 and because $s$ is late,

   ```math
   f(s_i) = t(s_i) - t_0 + h(s_i) \le t^*(s) - t_0 + h(s) < t(s) - t_0 + h(s) = f(s)
   ```

   so $s_i$ has a smaller $f$ than $s$, and line 4 of Fig. 4 would have taken $s_i$ out of $\mathrm{OPEN}$ before $s$.

Both cases contradict the choice of $s$, so no expansion is late. $\square$

For the goal: any plan that ends at $v_{goal}$ and stays there ends in the goal's last safe interval, the one that
never ends, so it is in the goal state. When SIPP expands that state, Theorem 2 says $t(s)$ is the earliest time any
such plan can be there. The plan is collision-free by step 1.

### Where each assumption enters

| Assumption | Where the proofs use it | What fails without it |
|---|---|---|
| Cost is time | Theorem 2, steps 6 and 8: $g$ and $t$ move together, so the smallest $f$ in $\mathrm{OPEN}$ belongs to an early arrival | The cheapest arrival in a state is not the earliest one, and keeping the cheapest can drop the successors that only the earliest has (Theorem 1 is about time, not cost) |
| The robot can wait | Theorem 1, step 3; Theorem 2, step 5 through Theorem 1 | An earlier arrival cannot turn into a later one, and two arrivals in one state can have successor sets neither of which contains the other |
| The robot stops and starts instantly | Theorem 1, step 4 | A robot that arrives moving cannot leave at every $\tau$, so the move from $\tau$ depends on the past and one state per interval is not enough |
| The heuristic is consistent | Theorem 2, steps 3 and 8 | A state can be taken out of $\mathrm{OPEN}$ before it has its earliest time and is never expanded again; by Theorem 1 its late expansion may miss successors |

[Where the assumptions matter](#where-the-assumptions-matter) takes the assumptions away one at a time and shows a
concrete failure for each.

### Completeness

**Completeness.** If some collision-free plan reaches $v_{goal}$ and stays there, SIPP finds a plan.

**Proof.**

1. **The search ends.** There are $N_{sipp}$ states, a finite number. A state that is expanded goes to
   $\mathrm{CLOSED}$ and is never expanded again. So after at most $N_{sipp}$ expansions the search either expands the
   goal state or runs out of $\mathrm{OPEN}$.
2. **It does not run out.** Let $\pi$ be the plan that exists, with its states $s_0 = s_{start}, \dots, s_K$ listed as
   in the proof of Theorem 2; it ends in the goal state $s_K$. Suppose the search ends with $\mathrm{OPEN}$ empty and
   the goal state never expanded. Call $s_i$ handled if it was expanded with $t(s_i) \le t_\pi(s_i)$. $s_0$ is
   handled and $s_K$ is not, so there is a first state $s_i$ on $\pi$ that is not handled, and $s_{i-1}$ is handled.
   Steps 5 and 6 of that proof show that $s_i$ was put into $\mathrm{OPEN}$ with $t(s_i) \le t_\pi(s_i)$. If it had been
   expanded at any time, Theorem 2 says it would have been at $t^*(s_i) \le t_\pi(s_i)$, and it would be handled. So
   it was never expanded and is still in $\mathrm{OPEN}$, which contradicts $\mathrm{OPEN}$ being empty. The search
   therefore ends by expanding the goal state. $\square$

The paper says the same in one line: Theorem 1 gives completeness, because a state expanded at its earliest time
generates everything a search with one node per timestep would have generated from that interval. The longer version
shows that Theorem 2 is needed too. If a state could be expanded late and never again, which an inconsistent heuristic
allows, Theorem 1 works against the search.

<div class="takeaway">

**One state per safe interval loses nothing.** A robot that arrives early in a safe interval can wait and do whatever
a later one does, so the earliest arrival has the most successors (Theorem 1). A* with a consistent heuristic and time
as its cost expands every state at its earliest arrival (Theorem 2), so every state is expanded from the time that
gives it the most successors.

</div>

<details class="check"><summary>Expanding $(4, [0, 9])$ from $t = 8$ instead of $t = 4$ loses one successor. Which one, and which line of the paper's Fig. 5 rejects it?</summary>

$(5, [0, 8])$. From $t = 8$ the earliest arrival at cell 5 is $t_{lo} = 9$, after that interval has ended at 8, so the
window test of lines 9 and 10 skips it. From $t = 4$ the robot arrives at 5, well inside it.

</details>

<details class="check"><summary>Theorem 1 compares two times in the same safe interval. Why can it not compare $(4, [0, 9])$ at $t = 4$ with $(4, [11, 15])$ at $t = 11$?</summary>

A robot in cell 4 at $t = 4$ cannot wait until 11: the walker is in cell 4 at 10, so step 3 of the proof fails. The two
are different states, and their successor sets are not nested. From $(4, [11, 15])$ at 11 the robot reaches
$(5, [10, \infty))$ at 12, which $(4, [0, 9])$ cannot reach from any time, because the only arrival its window allows
is a swap with the walker.

</details>

<details class="check"><summary>The heuristic overestimates at one cell. Which step of the proof of Theorem 2 breaks?</summary>

Step 3, and with it step 8. The inequality $d(v_i, v_{i+1}) \ge h(v_i) - h(v_{i+1})$ can fail on the steps into or
out of that cell, so a state on $\pi$ can have a larger $f$ than $s$. The search may then take $s$ out of
$\mathrm{OPEN}$ with a late time and close it for good.

</details>

## How much smaller the search is

[The SIPP state](#the-sipp-state) showed that the number of SIPP states does not depend on the horizon. This section
bounds it, and then looks at what matters in practice: how many states each search expands.

### Theorem 3: a configuration has few safe intervals

**Theorem 3** (the paper's Theorem 3, where $n_{pass}$ is called $n$). If no configuration is passed by obstacles more than $n_{pass}$ times, then every
configuration has at most $n_{pass} + 1$ safe intervals.

A pass is one stretch of time that one obstacle spends at the configuration. An obstacle that comes back passes again,
and two obstacles count as two passes even when they are there at the same time.

**Proof.**

1. Each collision interval of $v$ is made of one or more passes: passes that overlap or follow each other without a
   free step form one collision interval. So $v$ has at most as many collision intervals as passes:
   $\lvert \mathcal{C}(v) \rvert \le n_{pass}$.
2. Safe and collision intervals alternate in the timeline, so ([Safe intervals](#safe-intervals))
   $m(v) \le \lvert \mathcal{C}(v) \rvert + 1$.
3. Together, $m(v) \le n_{pass} + 1$ for every configuration $v$. $\square$

Summed over all configurations, this bounds the size of the SIPP search space. The space-time graph has a state for
every configuration and timestep:

```math
\boxed{N_{sipp} = \sum_{v \in V} m(v) \le \lvert V \rvert \, (n_{pass} + 1), \qquad N_{time} = \lvert V \rvert \, T}
```

The bound has $n_{pass}$ where $N_{time}$ has $T$. The horizon has to cover the whole plan with its waits, so $T$ grows with
the length of the plan and with the time resolution. $n_{pass}$ grows only with how many times obstacles cross the busiest
configuration. And the bound is loose, because most configurations are passed by no obstacle and have $m(v) = 1$. In
the corridor, cells 4 and 7 are passed twice, so $n_{pass} = 2$ and the bound is $10 \cdot 3 = 30$; the real count is 17.

Fewer states does not by itself mean less work, because A* expands only some of its states. Both searches expand the
states on the way to the goal and those that look as good. The difference is in the waits. A* with a time dimension
spends one expansion on every timestep of a wait, and at each of them it also tries every move. SIPP spends one
expansion on the whole wait. In the corridor the plan waits 7 steps at cell 3 and 4 steps at cell 6; SIPP expands 13
states and A* with a time dimension 72. When the plan does not wait, the two expand about the same number. And when
there is no plan, A* with a time dimension expands every state it can reach before the horizon, while SIPP stops when
its $N_{sipp}$ states are used up. Each SIPP expansion does more work, though: it looks at every safe interval of every
neighbour and may try several arrival times.

<!-- widget: state-count -->

@fig:state-count@ runs both searches on random worlds. Things to try: set the obstacles to 0, and both searches expand
the same states, because nothing makes the plan wait; raise the horizon, and $N_{time}$ grows while nothing else
moves, as long as the plan fits within the horizon; look for a world where the plan waits, and the gap between the expansion counts opens.

### The paper's measurements

The paper compares SIPP with HCA*, which is A* with a time dimension, on 50 random indoor and 50 random outdoor maps
(Section V-B). The maps are 500 by 500 cells, the heading is discretized into 16 directions, the time resolution is
0.1 s, and each map has 200 moving obstacles. Each planner had 5 minutes per problem. The averages are over the runs
both planners finished: 28 indoor and 47 outdoor.

| Maps | Planner | Expansions (average) | Planning time (average) | Finished within 5 minutes |
|---|---|---|---|---|
| Indoor (Table I) | HCA* | 2,396,378.64 | 29.61 s | 56% |
| Indoor (Table I) | SIPP | 172,815.61 | 0.97 s | 100% |
| Outdoor (Table II) | HCA* | 2,497,147.15 | 47.04 s | 94% |
| Outdoor (Table II) | SIPP | 334,878.79 | 2.88 s | 100% |

On these problems SIPP expanded about 14 times fewer states indoors and about 7.5 times fewer outdoors, and planned
about 30 and 16 times faster. The paper's explanation matches the figure above: indoors the halls are narrow and the
robot often has to wait for an obstacle to clear a hall or a doorway, which costs HCA* many expansions and SIPP one.
Outdoors there is room to go around, and the optimal plan rarely waits.

These are the paper's numbers on its test set, not a law. What they do not show:

- **The hardest problems are left out.** The averages cover only the runs both planners finished, so the 22 indoor and
  3 outdoor problems on which HCA* ran out of time are not in them. The speed-up on those is unknown.
- **The spread is not reported.** The tables give averages only, with no spread and no per-problem results.
- **The gain depends on the setting.** With a finer time resolution, $N_{time}$ grows and $N_{sipp}$ does not, and with
  fewer waits the gap closes. The tables are one point in that space.
- **The predictions were exact.** The obstacles followed the trajectories the planner was given. What happens when they
  do not is a question of replanning, which the tables do not measure.

<details class="check"><summary>What is $n_{pass}$ for the corridor, and which cells reach the bound of Theorem 3?</summary>

Cells 4 and 7 are each passed twice: cell 4 by the walker and the crosser at 4, cell 7 by the walker and the crosser at
7. So $n_{pass} = 2$ and every cell has at most 3 safe intervals. Cells 4 and 7 have exactly 3, because their timelines start
and end safe.

</details>

<details class="check"><summary>The time resolution of the paper's experiments goes from 0.1 s to 0.05 s. What happens to $N_{time}$ and to $N_{sipp}$?</summary>

$N_{time}$ doubles: the same plan duration takes twice as many timesteps. $N_{sipp}$ stays about the same: the obstacles
pass the same configurations the same number of times, so the safe intervals keep their number and only their bounds
become finer.

</details>

<details class="check"><summary>In a world where the optimal plan never waits, which search expands fewer states?</summary>

Neither, by much. Without waits, the states A* with a time dimension expands are about one per step of the plan and its
alternatives, and so are SIPP's. The savings of SIPP come from waits, which cost A* with a time dimension one expansion
per timestep and SIPP one in all. In @fig:state-count@, a world with no obstacles shows equal counts.

</details>
