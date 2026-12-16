## Expansion: wait and move

A* **expands** a state by listing its successors: the states one action away, each with the cost of that action.
This section gives the rule that lists the successors of a SIPP state. The paper writes it as the function
`getSuccessors` (Phillips and Likhachev, Fig. 5), and the figures of this page run the same rule as
`engine.getSuccessors` in `engine.js`. The rule is built in four steps: when the robot can leave, which safe
intervals of a neighbour it can reach, when it arrives in each, and whether the move on the way is free.

The running example is a state of the corridor: cell 4 during its first safe interval $I_0(4) = [0, 9]$, reached at
$t(s) = 4$ by walking from cell 0 without a stop. Every motion in the corridor takes $d(v, u) = 1$.

### When the robot can leave

The state is $s = (v, I)$ with $I = [a, b]$, and the robot is at $v$ at time $t(s)$, which lies in $I$. Every time
from $t(s)$ to $b$ is in the safe interval, so the robot can wait at $v$ until any of them without meeting an
obstacle. It cannot stay later than $b$: at $b + 1$ an obstacle is at $v$. If $b = \infty$ it never has to leave.

So the robot leaves $v$ at some time from $t(s)$ to $b$. A motion to the neighbour $u$ takes $d(v, u)$, so the arrival
at $u$ lies between two bounds: leave at once, or leave at the last safe moment.

```math
t_{lo} = t(s) + d(v, u), \qquad t_{hi} = b + d(v, u)
```

Every arrival time from $t_{lo}$ to $t_{hi}$ is possible: wait at $v$ for the difference, then move. This range
$[t_{lo}, t_{hi}]$ is the **reach window** of the move. It is the teal bar in the figures. If $b = \infty$, then
$t_{hi} = \infty$ too.

In the example, both neighbours of cell 4 are one timestep away: $t_{lo} = 4 + 1 = 5$ and $t_{hi} = 9 + 1 = 10$.

### Which safe intervals of the neighbour can be entered

SIPP makes one candidate per safe interval of the neighbour, not one per arrival time. A safe interval
$I' = [a', b']$ of $u$ can be entered only if it shares at least one time with the reach window: it must not begin
after the latest arrival, and it must not end before the earliest one.

```math
a' \le t_{hi} \quad \text{and} \quad b' \ge t_{lo}
```

The paper's lines 9 and 10 test the opposite and skip the interval: `startTime(i) > end_t or endTime(i) < start_t`.

In the example, cell 3 has one safe interval, $[0, \infty)$, and cell 5 has two, $[0, 8]$ and $[10, \infty)$ (the
walker is at cell 5 at $t = 9$). All three pass: $0 \le 10$ and $\infty \ge 5$ for cell 3; $0 \le 10$ and
$8 \ge 5$ for the first interval of cell 5; $10 \le 10$ and $\infty \ge 5$ for the second.

A state never has a successor in another safe interval of its own configuration. To get there the robot would have
to stay at $v$ through the collision interval between the two ([The SIPP state](#the-sipp-state) shows why).

### The earliest arrival and the cost of wait and move

Of all the arrival times the overlap allows, SIPP keeps only the earliest. The overlap begins at the later of $t_{lo}$
and $a'$, so the successor $s' = (u, I')$ gets the arrival time $t'$, and the robot first waits $w = t' - t_{lo}$ at
$v$. The paper calls the pair one **wait and move** action: wait the least time that lands the move inside $I'$,
then move. Its cost is the time it takes.

```math
\boxed{t' = \max(t_{lo}, a'), \qquad c(s, s') = w + d(v, u) = t' - t(s)}
```

The last form follows from $w = t' - t_{lo}$ and $t_{lo} = t(s) + d(v, u)$: the action fills exactly the time from
entering $s$ to entering $s'$. There is no separate wait action in SIPP; waiting is always the first half of a move.

A later arrival in $I'$ is never needed. The robot can arrive at $t'$ and then wait at $u$, which is safe until
$b'$. Arriving early therefore never loses anything, and [Why it is correct](#why-it-is-correct) turns this into
the paper's Theorem 1.

In the example:

| Candidate | Overlap | $t' = \max(t_{lo}, a')$ | $w = t' - t_{lo}$ | $c(s, s') = w + d(v, u)$ |
|---|---|---|---|---|
| $(3, [0, \infty))$ | $0 \le 10$, $\infty \ge 5$ | $\max(5, 0) = 5$ | $5 - 5 = 0$ | $0 + 1 = 1$ |
| $(5, [0, 8])$ | $0 \le 10$, $8 \ge 5$ | $\max(5, 0) = 5$ | $5 - 5 = 0$ | $0 + 1 = 1$ |
| $(5, [10, \infty))$ | $10 \le 10$, $\infty \ge 5$ | $\max(5, 10) = 10$ | $10 - 5 = 5$ | $5 + 1 = 6$ |

The third candidate would wait at cell 4 from 4 to 9 and then move: $c(s, s') = 10 - 4 = 6$. It does not survive
the next step.

### The move itself must be free

The overlap test makes both ends of the move safe: the robot leaves $v$ inside $I$ and arrives at $u$ inside $I'$.
It says nothing about the time in between. The robot and an obstacle can exchange places along the same motion,
each leaving the cell the other is entering. Neither end shows a collision, yet they pass through each other. On a
space-time diagram the robot's slanted line crosses the obstacle's slanted line. This is a **swap**.

So the paper's line 11 asks for the earliest arrival in the overlap "with no collisions", checked along the motion;
in the paper's example this check is what catches a swap. In `engine.js` the check is `checkMove`: no obstacle at
$v$ when the robot leaves, none at $u$ when it arrives, and none going from $u$ to $v$ during the move. If the earliest
arrival fails, the engine tries the next arrival times of the overlap in turn, up to the smaller of $t_{hi}$ and
$b'$. If every one fails, the interval gives no successor (lines 12 and 13).

In the example, the third candidate leaves cell 4 at 9 and arrives at cell 5 at 10. The walker is at cell 5 at 9 and
at cell 4 at 10: the two swap. Both ends are inside safe intervals, so only this check rejects it. Expanding
$(4, [0, 9])$ at $t(s) = 4$ gives two successors, $(3, [0, \infty))$ and $(5, [0, 8])$, both at $t' = 5$.

In the worlds of this page every motion takes one timestep, and then a rejected arrival is always the last one the
window allows. A swap that ends at $t'$ puts the obstacle at $v$ at $t'$, so the safe interval of $v$ ends at
$b = t' - 1$, and $t' = b + 1 = t_{hi}$. There is no later arrival to try.

<!-- widget: successors -->

@fig:successors@ shows the whole rule at once. Pick a state, move its time $t(s)$, and read in the table how each
candidate passes or fails each step. Moving $t(s)$ later shifts every reach window up by the same amount, and only
ever removes successors: in the corridor, $(4, [0, 9])$ at $t(s) = 8$ keeps only cell 3. @fig:dominance@, in
[Why it is correct](#why-it-is-correct), compares two arrival times side by side for the proof.

### The pseudo-code

The paper's Fig. 5, in the notation of this page and with the paper's line numbers:

```text
 1  getSuccessors(s):            s = (v, [a, b]), entered at t(s)
 2    successors = ∅
 3    for each motion e = (v, u):
 4      u = where e leads
 5      d = d(v, u)
 6      t_lo = t(s) + d             leave at once
 7      t_hi = b + d                leave at the last moment
 8      for each safe interval [a′, b′] of u:
 9        if a′ > t_hi or b′ < t_lo:
10          continue                out of reach
11        t′ = earliest arrival in [a′, b′] with no collision
12        if there is no such t′:
13          continue                every arrival collides
14        s′ = (u, [a′, b′]) with t(s′) = t′
15        insert s′ into successors
16    return successors
```

Line by line, with the steps above:

- **Lines 3 to 5** go over the motions $e = (v, u)$ the robot can take from $v$ (the paper's $M(s)$) and read the
  neighbour and the duration (the paper's `cfg` and `m_time`).
- **Lines 6 and 7** compute the reach window: $t_{lo}$ is the paper's `start_t`, $t_{hi}$ its `end_t`.
- **Lines 8 to 10** go over the safe intervals of $u$ and skip those that do not overlap the window.
- **Line 11** finds the earliest arrival that is free of collision: $t' = \max(t_{lo}, a')$ if that move is free, a
  later time of the overlap if not.
- **Lines 12 and 13** drop the interval when no arrival is free, as for the swap.
- **Lines 14 and 15** make the successor $s' = (u, I')$ and store $t'$ in it. The state is identified by $u$ and
  $I'$ only; $t'$ is carried along. The cost $c(s, s') = t' - t(s)$ is what the search adds to $g$
  ([The search](#the-search)).

`engine.getSuccessors` returns the rejected candidates as well, each with its reason, so that the figures can show
them; the search uses only the accepted ones.

### One expansion by hand: the paper's example

The paper's Fig. 6 and 7 expand one state on a grid. The robot is at B, between two walls, so it has two motions: up
to A and down to C, each of one timestep. Two obstacles move one cell per timestep. Obstacle 1 crosses C sideways
and is there at $t = 2$. Obstacle 2 moves up the column: it is at C at $t = 4$, at B at 5 and at A at 6. The
timelines that follow are

- A: $[0, 5]$ and $[7, \infty)$,
- B: $[0, 4]$ and $[6, \infty)$,
- C: $[0, 1]$, $[3, 3]$ and $[5, \infty)$.

The paper names a state by its configuration and the index of its interval: $S_{B0}$ is $(B, [0, 4])$. Expand
$S_{B0}$ at $t(s) = 0$. Both motions take 1, so the reach window is the same for A and C:
$t_{lo} = 0 + 1 = 1$ and $t_{hi} = 4 + 1 = 5$.

| Candidate | Overlap | $t'$ | Move | $w$ | $c(s, s')$ | Result |
|---|---|---|---|---|---|---|
| $S_{A0} = (A, [0, 5])$ | $0 \le 5$, $5 \ge 1$ | $\max(1, 0) = 1$ | free | 0 | 1 | successor |
| $S_{A1} = (A, [7, \infty))$ | $7 \le 5$ fails | | | | | out of reach |
| $S_{C0} = (C, [0, 1])$ | $0 \le 5$, $1 \ge 1$ | $\max(1, 0) = 1$ | free | 0 | 1 | successor |
| $S_{C1} = (C, [3, 3])$ | $3 \le 5$, $3 \ge 1$ | $\max(1, 3) = 3$ | free | $3 - 1 = 2$ | $2 + 1 = 3$ | successor |
| $S_{C2} = (C, [5, \infty))$ | $5 \le 5$, $\infty \ge 1$ | $\max(1, 5) = 5$ | swap | | | rejected |

- $S_{A1}$ begins at 7, but the robot can stay at B only until 4, so the latest arrival at A is 5. This is the
  paper's case for lines 9 and 10.
- $S_{C1}$ is the paper's example of a wait and move: wait 2 at B, move during the third timestep, arrive at 3,
  after obstacle 1 has left C and before obstacle 2 arrives. Its cost is 3.
- $S_{C2}$ would leave B at 4 and arrive at C at 5, while obstacle 2 goes from C at 4 to B at 5. Arrival 5 is also
  $t_{hi}$, so nothing later can be tried. The paper's collision check of lines 11 to 13 rejects it.

The successors are $S_{A0}$, $S_{C0}$ and $S_{C1}$, as in the paper. Choose "the paper's Fig. 6" in
@fig:successors@ to see this expansion drawn, then move $t(s)$ up: at $t(s) = 1$ the window becomes $[2, 5]$ and
$S_{C0}$, which ends at 1, drops out; at $t(s) = 3$ the window is $[4, 5]$ and $S_{C1}$ drops out too.

<div class="takeaway">

A state $(v, [a, b])$ entered at $t(s)$ can reach a neighbour $u$ at any time in $[t(s) + d(v, u),\ b + d(v, u)]$.
Each safe interval of $u$ that overlaps this window, and can be entered without a collision on the way, is one
successor, entered as early as possible: $t' = \max(t_{lo}, a')$, at cost $t' - t(s)$.

</div>

<details class="check"><summary>In the corridor, expand $(4, [0, 9])$ at $t(s) = 8$ instead of 4. Which successors remain, and what do they cost?</summary>

The window is $t_{lo} = 8 + 1 = 9$ to $t_{hi} = 9 + 1 = 10$. Cell 3, $[0, \infty)$: $t' = \max(9, 0) = 9$, cost
$9 - 8 = 1$. Cell 5, $[0, 8]$: it ends at 8, before $t_{lo} = 9$, so it is out of reach. Cell 5, $[10, \infty)$:
$t' = \max(9, 10) = 10$, but the move leaves cell 4 at 9 and swaps with the walker, as before. One successor
remains, where there were two at $t(s) = 4$.

</details>

<details class="check"><summary>Why does the successor get the earliest arrival in the overlap and not, say, the latest?</summary>

Any later arrival in $I'$ can be had by arriving at $t'$ and waiting at $u$, which is safe until $b'$. So a state
entered at $t'$ can do everything a state entered later can, and possibly more: its reach windows start earlier.
Keeping the earliest time loses no plan, and because the cost is time it is also the cheapest.

</details>

<details class="check"><summary>The overlap test uses $b$, the end of the state's own interval, to compute $t_{hi}$, but not $b'$. Where does $b'$ enter the rule?</summary>

In the test $b' \ge t_{lo}$: the interval must not end before the robot can get there. After that $b'$ plays no part
in choosing $t'$, because the earliest arrival is taken. It bounds the later arrivals the collision check may try,
which must stay inside $I'$.

</details>
