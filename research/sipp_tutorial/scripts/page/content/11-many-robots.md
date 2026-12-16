## From one robot to many: prioritized planning

SIPP plans one robot among moving obstacles whose trajectories are known. A robot whose plan is fixed is such an
obstacle: its trajectory is its plan, and after its last step it stays at its goal. That gives the simplest way to
plan $n_{robots}$ robots. **Prioritized planning** puts the robots in an order, plans the first one alone, adds its
plan to the obstacles, plans the second among them, adds that plan, and so on to the last.

### What it buys and what it costs

Each search is a single-robot SIPP search, with the guarantees of [Why it is correct](#why-it-is-correct) for that
robot: given the plans before it, its plan is the quickest. The work is $n_{robots}$ searches of the size SIPP
already has, instead of one search over the positions of all robots at once, whose number of states grows with the
product of the robots' state counts.

The price is paid by the group:

- **The result depends on the order.** A robot planned early takes the direct route; the robots after it go around
  it or wait.
- **A robot can be left without a plan although a plan for all of them exists.** The robots before it do not know it
  exists. They do not wait for it, do not step aside, and may stop for good on the only way it has.
- **Nothing is optimal for the group.** Each robot is quickest given the ones before it; the sum of the arrival times
  can be far from the best sum, and which order is best is not known before the orders are tried.
- **A planned robot stays at its goal.** This is why the goal test of [The search](#the-search) asks for a safe
  interval of $v_{goal}$ that never ends: a robot that arrives in a safe interval that ends would be hit there later
  by a robot planned before it, which passes through its goal afterwards.

### Three robots in a corridor

@fig:prioritized@ has a corridor of seven cells, a1 to g1, with two bays above it, c0 and e0. Robot 1 goes from a1 to
f1, robot 3 from g1 to b1, towards it, and robot 2 from d1 into the bay c0, where it stays. Alone, robot 1 and robot 3
arrive at 5 and robot 2 at 2. Robot 1 and robot 3 cannot pass each other in the corridor; one of them has to step
into a bay while the other goes by.

- **Orders 1, 2, 3 and 1, 3, 2 and 2, 1, 3: the arrival times add up to 15.** Robot 1 is planned before robot 3 and
  drives straight through. Robot 3, planned after it, steps into the bay e0 at 3, waits there until robot 1 has passed,
  and arrives at b1 at 8.
- **Order 3, 1, 2: the sum is 24.** Robot 3 drives straight and stops at b1 at 5. Robot 1 must get past b1 before
  then, so it hurries to c1 and hides in the bay c0 while robot 3 goes by, arriving at 8. Robot 2, planned last, finds
  its bay c0 in use during $[3, 4]$ and both robots in the corridor around it; it escapes into e0, waits there until 7 and
  reaches c0 at 11.
- **Orders 2, 3, 1 and 3, 2, 1: robot 1 has no plan.** Robot 2 is in c0 for good from 2, and robot 3 drives
  straight and stops at b1 at 5. Robot 1 starts at a1, whose only neighbour is b1, so it must get past robot 3 before
  5, and the only bay it can reach in time is c0, which robot 2 holds. SIPP's $\mathrm{OPEN}$ runs empty; A* with a
  time dimension, run in the test on the same world, finds nothing either.

A plan for all three exists, the one of the order 1, 2, 3. Prioritized planning finds it or not depending on the
order, and when it fails, it fails late: the robots before the one that fails have their plans, and nothing tells
them to change. The test `scripts/test_11_prioritized.mjs` asserts every number above and checks that the plans of
each successful order avoid each other.

<!-- widget: prioritized -->

### Code to read and run

The repository `atb033/multi_agent_path_planning` has a small Python example of this scheme: its `multi_sipp.py`
plans the agents in the order of the input file and adds each finished plan to the dynamic obstacles of the agents
after it. Its SIPP is a teaching sketch rather than the paper's method: $g$ counts steps rather than time, the open
list is a plain list taken from the front, $g$ and the parent are stored per cell rather than per (cell, safe
interval), and a move is not checked for a swap. Read it for the prioritized loop, not as a reference for SIPP.

Our planner is of this kind: one SIPP-like search per AGV, each among the motions of the entities planned before it.
[SIPP in our code](#sipp-in-our-code) has the details, in "Many AGVs: prioritized planning", including the order it
plans in.

<div class="takeaway">

A planned robot is a moving obstacle that never leaves its goal. Planning robots one at a time keeps every search a
single-robot SIPP search, and gives up the group: the result depends on the order, and a robot can be left without a
plan that exists.

</div>

<details class="check"><summary>In the order 3, 1, 2, robot 2 is the one that loses most. Why does it not fail, as robot 1 does in the order 3, 2, 1?</summary>

Robot 2 starts at d1, next to the bay e0 as well as to c1. When it is planned last, robot 1 is in c0 during $[3, 4]$
and robot 3 passes d1 at 3, so it leaves d1 at once for e1 and e0, waits there until both have gone by, and then has
a free corridor to c0. Robot 1 in the order 3, 2, 1 has one neighbour, b1, and one reachable bay, which is already
taken.

</details>

<details class="check"><summary>Robot 2 alone needs 2 timesteps, and in the orders where it goes first or second it arrives at 2. Why does going first not hurt robot 1 in the order 2, 1, 3?</summary>

Robot 2's plan leaves d1 at 0, is at c1 at 1 and in c0 from 2 on. Robot 1 reaches c1 at 2 and d1 at 3, so their paths
share no cell at the same time. Robot 2 in c0 matters only to a robot that needs that bay, which robot 1 does only
when robot 3 is planned before it.

</details>

<details class="check"><summary>Why does the goal test of a later robot need a safe interval that never ends, when no robot ever comes back to a cell?</summary>

Robots planned earlier can pass through a cell after a later robot has stopped there: in the order 3, 1, 2, robot 1
hides in c0 during $[3, 4]$, so c0 has the safe intervals $[0, 2]$ and $[5, \infty)$ for robot 2. A test that took
any safe interval of the goal could put robot 2 in c0 at 2, where robot 1 would hit it at 3. Only the interval that
never ends lets the robot stay.

</details>
