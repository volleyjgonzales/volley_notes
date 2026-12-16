## Where the assumptions matter

[Why it is correct](#why-it-is-correct) proved that SIPP returns the quickest collision-free plan, and said where
each assumption enters the proofs. The proofs used five things:

- **The cost of a path is its duration.** $c(s, s')$ is the wait plus the move, so $g$ and $t$ grow together.
- **The robot can wait at any configuration**, for as long as it likes.
- **The robot stops and starts instantly.** A move from $v$ takes $d(v, u)$ however the robot came to $v$.
- **The heuristic is consistent**: $h(v) \le d(v, u) + h(u)$ for every motion, and $h$ is not inflated.
- **The obstacles' trajectories are known.** The planner is given $p_k(t)$ for every obstacle and trusts it.

This section takes them away one at a time. For each it shows a failure the reader can reproduce, and the known
remedy where there is one. Every failure below happens in the code the figures run (`engine-10-kino.js`,
`engine-10-cost.js`, `engine-10-weighted.js`), and `scripts/test_10_limits.mjs` asserts it, together with a
brute-force search that confirms the plan the method misses does exist.

### No instant stop

Theorem 1 says that an earlier arrival in a safe interval has every successor a later one has. Its proof turns the
earlier arrival into the later one: the robot waits until the later time and then does the same thing. That step
needs two things. The robot must be able to wait where it is, and the move it makes after the wait must be the same
move it would have made had it arrived later.

A robot with inertia has neither. Its speed is part of its configuration: a configuration is a cell and a speed,
written (cell, speed). It can wait only at rest, and from a configuration with speed it must move on at once. The reach
window of [Expansion: wait and move](#expansion-wait-and-move) then has a different upper end:

```math
t_{hi} = \begin{cases} b + d(v, u) & \text{if } v \text{ is at rest: the robot can leave at any time up to } b \\ t(s) + d(v, u) & \text{if } v \text{ has speed: it leaves at } t(s) \text{ or never} \end{cases}
```

Ali and Yakovlev (2023, Statement 1 and Fig. 2) show that SIPP is then incomplete: it can report no plan although one
exists. Their example is a row of four cells, A to D. A configuration has speed 0 or 1. The robot accelerates from
rest over one cell in 2 timesteps, cruises one cell at speed 1 in 1, decelerates over one cell to rest in 2, and waits
1 timestep at a time, at rest only. It starts at A at rest at $t = 0$ and must stop at D. A is free during $[0, 5]$,
C becomes free at 5, B and D are always free. @fig:inertia@ is that example; its world and motions are built from
the text of the paper, not copied from its drawing.

- SIPP expands ((A, 0), $[0, 5]$) at $t = 0$. The only motion is to accelerate, and wait and move gives
  ((B, 1), $[0, \infty)$) its earliest time, $t' = 2$.
- It expands ((B, 1)) at $t = 2$. Cruising reaches C at 3 and decelerating reaches C at 4. C is busy until 5, and at
  speed 1 the robot cannot wait at B for it: the reach window is the one time $t(s) + d(v, u)$. No successor.
- $\mathrm{OPEN}$ is empty. SIPP reports no plan.

A plan exists: wait at A until 2, accelerate to B (4), cruise to C (5), decelerate to D (7). It needs the later
arrival at B, which SIPP dropped when it kept the earliest. The arrival at B at 4 has a successor the arrival at 2
has not, and Theorem 1 is false here.

The repair keeps every time the robot can be in a state instead of the earliest one. In SIPP-IP (Ali and Yakovlev,
2023) a state holds an interval of arrival times $[t_{first}(s), t_{last}(s)]$ inside one safe interval. A motion of
duration $d(v, u)$ projects it to the arrival times $[t_{first}(s) + d(v, u), t_{last}(s) + d(v, u)]$, cut to each safe
interval of $u$ and to the arrivals whose move is collision-free. At a configuration at rest, $t_{last}$ is stretched to
the end of the safe interval, because the robot can stand there. The search orders states by
$g(s) = t_{first}(s)$. On the example: $[0, 5]$ at (A, 0), then $[2, 7]$ at (B, 1), $[5, 8]$ at (C, 1), and
(D, 0) from 7 on. The paper proves SIPP-IP complete and optimal (their Theorems 1 and 2). Our small implementation
in `engine-10-kino.js` keeps more than one such state for a configuration and safe interval when neither interval
holds the other; on 400 random rows in the test it finds the same arrival time as a brute-force search over
(configuration, timestep) every time, and classic SIPP finds no plan in 84 of them where one exists.

<!-- widget: inertia -->

Our AGVs accelerate and decelerate too, so this is the assumption to check first when reading our planner.
[SIPP in our code](#sipp-in-our-code) says how it treats acceleration (in "Acceleration: runs and the entry speed")
and whether a state there can be one that cannot wait.

### A cost other than time

Theorem 2 needs $g$ and $t$ to move together: the state with the smallest $g$ is the one the robot reaches earliest,
so keeping one arrival per state, the cheapest, is the same as keeping the earliest. When a wait costs $\alpha$ per
timestep with $\alpha \ne 1$, or every step pays a penalty, the cost of a wait-and-move is

```math
c(s, s') = \alpha \, w + d(v, u)
```

and the cheapest arrival at a state can be a later one. The paper's Fig. 4 keeps the arrival with the smaller $g$
(lines 9 to 13). Two things can go wrong. If waiting is cheaper than moving ($\alpha < 1$), a cheap, late arrival
replaces an earlier one, and the successors that only the earlier one has are lost: a plan can be missed. If waiting
is dearer ($\alpha > 1$) or steps are penalised, an early, dear arrival can win over a later, cheaper one: the plan is
found but is not the cheapest.

The smallest example we found of the first case has six configurations, S, Q, R, X, Y and G, and $\alpha = 1/2$.
It is ours, not from a paper; `worlds-10-limits.js` builds it.

| Motion | S to Q | Q to X | S to R | R to X | X to Y | Y to G |
|---|---|---|---|---|---|---|
| $d(v, u)$ | 1 | 1 | 2 | 3 | 1 | 1 |

Q is occupied during $[0, 4]$, and an obstacle comes to Y at $t = 7$ and stays, so Y is free during $[0, 6]$. Two
arrivals reach the one state of X, whose safe interval is $[0, \infty)$:

| Way to X | Arrives at | $g$ |
|---|---|---|
| S, R, X, no wait | 5 | $2 + 3 = 5$ |
| wait at S until 4, then Q, X | 6 | $\tfrac{1}{2} \cdot 4 + 1 + 1 = 4$ |

The second is cheaper and is kept. From X at 6 the robot reaches Y at 7, after Y has closed, so X has no successor
and the search ends with no plan. The plan exists and needs the first arrival: X at 5, Y at 6, G at 7, cost 7. With
$\alpha = 1$ SIPP finds it.

The fix is to keep more than one arrival per state: every arrival $(t_1, g_1)$ that no other arrival $(t_2, g_2)$ at
the same state beats, where

```math
t_2 \le t_1 \quad \text{and} \quad g_2 + \alpha \, (t_1 - t_2) \le g_1
```

means the robot can arrive at $t_2$, wait until $t_1$ and be there no dearer. This is our own construction, not a
method from the sources; `engine-10-cost.js` implements it and the test checks it against a brute-force search over
(configuration, timestep) on random worlds for $\alpha = 0$ and $\alpha = 1/2$. For $\alpha > 1$ it does not end: a
robot that paces back and forth spends time more cheaply than one that waits, so ever later arrivals stay unbeaten,
and a bound on time is needed. The price in every case is more states than one per safe interval.

Our planner's cost is not pure time. [SIPP in our code](#sipp-in-our-code) gives its cost (in "A cost that is not
time") and what that does to the guarantees.

### An inflated heuristic

Weighted A* orders $\mathrm{OPEN}$ by $f(s) = g(s) + \varepsilon h(s)$ with $\varepsilon > 1$. It expands fewer
states, and for A* on a static graph it returns a path that costs at most $\varepsilon$ times the best. The paper
names this as future work and warns that SIPP with inflated heuristics becomes incomplete (Phillips and Likhachev,
Section VI). Yakovlev, Andreychuk and Stern (2020) show why: with $\varepsilon > 1$ a state can be expanded before
the search has found its earliest arrival. Its successors are then generated from a time that is too late, and by
Theorem 1 that set can be smaller. Without expanding states again, weighted SIPP keeps neither the bound nor the
guarantee to find a plan.

@fig:weighted@ is their example (Fig. 1 of that paper), rebuilt from the numbers in its text; we did not see their
drawing, so the graph is ours and holds only the vertices the text names. B is free until an obstacle comes there at
10, so its last free timestep is 9. With $\varepsilon = 2$:

- From S, E gets $f = 4 + 2 \cdot 7 = 18$ and D gets $f = 3 + 2 \cdot 8 = 19$. E goes first.
- E gives C the arrival 8, $f = 8 + 2 \cdot 5 = 18$, still ahead of D. C is expanded at 8. Leaving at once, the robot
  reaches B at 11, after B has closed. C has no successor towards the goal.
- D is expanded and reaches C at 6, early enough for B. C is already expanded, and the arrival is thrown away.
  $\mathrm{OPEN}$ runs empty: no plan, although S, D, C, B, G arrives at 13.

Two remedies are described in that paper. **Re-expansion** (their WSIPPr) puts a state back into $\mathrm{OPEN}$
when it is reached with a smaller $g$ after its expansion: C is expanded again at 6 and the plan is found.
**Duplicate states** (their WSIPPd, which they attribute to earlier work) keep two copies of every state: an optimal
one ordered by $\varepsilon (g + h)$, which only optimal copies generate, and a suboptimal one ordered by
$g + \varepsilon h$. The optimal copies are expanded in the order plain SIPP would use, so each gets its earliest
time. With $\varepsilon = 1.1$ our run reproduces the expansion counts and $f$ values their text gives: 9 expansions
for WSIPPd and 6 for WSIPPr. The paper also discusses focal search as a third option.

An inconsistent heuristic does the same thing without any $\varepsilon$: a state can leave $\mathrm{OPEN}$ before
its earliest arrival is known, and a search that never reopens a state loses what that arrival would have reached.
[SIPP in our code](#sipp-in-our-code) discusses the heuristic of our planner in "The heuristic and the goal test".

<!-- widget: weighted -->

### Wrong predictions

The plan is collision-free against $p_k(t)$, the trajectories the planner was given, and against nothing else. A
person who stops, turns or speeds up is not in the timelines. The paper's answer is speed: robots must plan quickly
because an obstacle's trajectory is often not what was predicted and a new plan is then needed (Phillips and
Likhachev, Section I). On the PR2 its trajectories came from tracking people with a lidar and extrapolating each at
constant velocity for the next 20 seconds (Section V). Its other remedy is in the timelines themselves: the collision
radius of a trajectory point can be inflated by the uncertainty of the prediction (Section III), which trades free
time for a margin. Planning again when the predictions change keeps no guarantee across plans; each plan is optimal
only for the predictions it was given.

### A goal that does not stay safe

Reaching $v_{goal}$ is not enough if something passes through it later. The robot stays where it arrives, so the
plan must arrive in a safe interval of $v_{goal}$ that never ends; [The search](#the-search) explains why `engine.js`
asks for $b = \infty$ in its goal test and shows a run where the paper's test would stop too early. An obstacle that
stops for good, such as a parked robot, does the opposite to the cell it stops on: that cell's last safe interval
ends, so the cell has no interval that never ends and cannot be a goal, and any route through it closes at that time.
Both cases matter most with many robots, which is the next section.

### The assumptions side by side

| Assumption | What fails without it | Known remedy | Source |
|---|---|---|---|
| Cost is time | The cheapest arrival at a state is not the earliest; one arrival per state loses plans ($\alpha < 1$) or the cheapest plan ($\alpha > 1$, step penalties) | Keep every arrival no other one beats in both time and cost | This page; tested, not from a paper |
| The robot can wait anywhere, and stops and starts instantly | Waiting at a configuration with speed is impossible, the earliest arrival no longer has the most successors, and SIPP is incomplete | SIPP-IP: a state keeps an interval of arrival times and projects it through each motion | Ali and Yakovlev 2023, Statement 1, Theorems 1 and 2 |
| The heuristic is consistent and not inflated | A state is expanded before its earliest time; weighted SIPP can lose the plan and the bound | Re-expansion (WSIPPr), duplicate states (WSIPPd), focal search | Yakovlev, Andreychuk and Stern 2020; Phillips and Likhachev 2011, Sections III and VI |
| The trajectories are known | The plan is safe only against the predictions | Plan again when they change; inflate the collision radius by the uncertainty | Phillips and Likhachev 2011, Sections I and III |
| The goal stays safe | The robot is hit after it arrives | Accept the goal only in a safe interval that never ends | `engine.js`; [The search](#the-search) |

<div class="takeaway">

SIPP's guarantees rest on one fact: arriving earlier never hurts, because the robot can wait and the cost is the
time. Take away waiting, instant stops or cost as time, and a state needs more than its earliest arrival; take away
the consistent heuristic, and a state can be expanded before it has its earliest arrival.

</div>

<details class="check"><summary>In @fig:inertia@ with C free from 5, would classic SIPP find the plan if the robot could also wait at speed 1?</summary>

Yes. Expanding (B, 1) at 2, the reach window would run to the end of B's safe interval, so cruising could arrive at
C at 5 after a wait of 2 at B. The plan would differ from the one that exists here (it waits at B, not at A) but
arrives at 7 too. The failure needs both: an inertia that makes a later arrival different from an earlier one, and
no waiting to turn the one into the other.

</details>

<details class="check"><summary>In the example of a cost other than time, what happens with $\alpha = 2$?</summary>

Waiting at S until 4 then costs $2 \cdot 4 + 2 = 10$, more than the 5 of the way through R, so the arrival at 5 is
both the earliest and the cheapest at X. One arrival per state is enough in this world and the plan through R is
found. The second failure, a dear early arrival that hides a cheaper late one, needs a world where the later
arrival leads somewhere the earlier one also leads, but more cheaply.

</details>

<details class="check"><summary>In @fig:weighted@, why does $\varepsilon = 1.5$ find the plan without re-expansion, when $\varepsilon = 2$ does not?</summary>

With $\varepsilon = 1.5$, C reached through E has $f = 8 + 1.5 \cdot 5 = 15.5$, behind D at $3 + 1.5 \cdot 8 = 15$.
D is expanded first and improves C to 6 before C is expanded, so C is expanded at its earliest time. The weight
decides whether the late arrival at C overtakes D in $\mathrm{OPEN}$; whenever it can, the plan can be lost.

</details>
