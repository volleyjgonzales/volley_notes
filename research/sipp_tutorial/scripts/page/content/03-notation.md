## Notation and variables

This section is a reference. Skim it now and come back when a symbol is unclear: every symbol in the text can be
hovered, and <kbd>g</kbd> opens the full list.

**Conventions:**

- Every quantity has a symbol. Numbers appear only in worked examples and in figures, never in a definition.
- Scalars are lowercase italic: $t$, $g$, $w$. A count is an italic letter too: $T$, $m(v)$.
- A configuration, a state and a motion are single italic letters: $v$, $s$, $e$. A prime marks "the next one": $s'$
  is a successor of $s$, and $t'$ is the arrival time given to it.
- Sets and lists are uppercase: $V$, $E$. The two lists of intervals that belong to a configuration are calligraphic:
  $\mathcal{S}(v)$ and $\mathcal{C}(v)$. The two sets the search keeps are upright: $\mathrm{OPEN}$ and
  $\mathrm{CLOSED}$.
- Subscripts that are words are written in italics, as in the Hito navigation page: $v_{start}$, $t_{lo}$. The
  subscripts $j$ and $k$ are counters: $j$ counts the safe intervals of one configuration from 0, and $k$ counts the
  obstacles from 1.
- Brackets mean an interval with both ends included: $[a, b]$ is every time $t$ with $a \le t \le b$. An interval
  that never ends is written $[a, \infty)$.
- A function of a state is written with the state as its argument: $g(s)$, $t(s)$. The same letter without an
  argument means the general quantity: $t$ is any time.

**Time is counted in timesteps until the text says otherwise.** The original paper plans on a clock that ticks:
$t = 0, 1, 2, \dots$, each tick $\Delta t$ apart. The robot and every obstacle are at one configuration at each tick,
and a move that leaves $v$ at time $t$ arrives at $u$ at time $t + d(v, u)$. All the figures use this clock, with
$d(v, u) = 1$ for every move unless a figure says otherwise. Time that is a real number comes in
[Safe intervals](#safe-intervals) and again in [SIPP in our code](#sipp-in-our-code), where durations are in
seconds.

**The interval counter starts at 0**, as in the paper and in the code: $I_0(v)$ is the first safe interval of $v$.

**The state is $(v, I)$, not $(v, t)$.** This is the one idea of the method, so the notation keeps the two apart:
$s = (v, I)$ names a state, and $t(s)$ is a number stored in it.

### Graph and motion

| Symbol | Type | Meaning | In the paper |
|---|---|---|---|
| $G$ | graph | What the robot can move on: $G = (V, E)$ | The grid, the lattice |
| $V$ | set | All configurations | Configurations |
| $E$ | set | All motions: the ordered pairs $(v, u)$ the robot can move between in one step | $M(s)$, the motions from a state |
| $v$, $u$ | configuration | A **configuration**: everything about the robot's state that is not time. In the figures, a grid cell. In a move, $v$ is where it starts and $u$ is where it ends | `cfg` |
| $e$ | motion | One motion, $e = (v, u)$ | `m` |
| $d(v, u)$ | duration | Time the motion from $v$ to $u$ takes | `m_time` |
| $v_{start}$ | configuration | Where the robot is when planning starts | |
| $v_{goal}$ | configuration | Where the robot must end up | |
| $t_0$ | time | Time at which the robot is at $v_{start}$ | |
| $\Delta t$ | duration | One timestep of the planning clock | Timestep |
| $T$ | count | Number of timesteps the plan is allowed to span: the horizon of the space-time graph | |

### Obstacles and intervals

| Symbol | Type | Meaning | In the paper |
|---|---|---|---|
| $n_{obs}$ | count | Number of moving obstacles | |
| $p_k(t)$ | configuration | Where obstacle $k$ is predicted to be at time $t$. The whole function is the obstacle's **trajectory**; the planner is given it and does not question it | Trajectory |
| $[a, b]$ | interval | Every time from $a$ to $b$, both included | $[a, b]$ |
| $a$ | time | Begin of an interval | `startTime(i)` |
| $b$ | time | End of an interval. $\infty$ if the interval never ends | `endTime(i)` |
| $I$ | interval | A **safe interval** of a configuration: a stretch of time in which nothing collides with the robot there, and which cannot be made longer at either end. $I_j(v) = [a_j, b_j]$ is the $j$-th one of $v$ | `i`, `interval(s)` |
| $\mathcal{S}(v)$ | list of intervals | The safe intervals of $v$, in time order | The safe part of the timeline |
| $\mathcal{C}(v)$ | list of intervals | The **collision intervals** of $v$: the stretches of time in which an obstacle is there. They fill the gaps between the safe intervals | The collision part of the timeline |
| $m(v)$ | count | Number of safe intervals of $v$ | |

### Search

| Symbol | Type | Meaning | In the paper |
|---|---|---|---|
| $s$, $s'$ | state | A search **state**: a configuration and one of its safe intervals, $s = (v, I)$. $s'$ is a successor of $s$ | `s`, `s'` |
| $s_{start}$ | state | The state the search starts from: $v_{start}$ with the safe interval that contains $t_0$ | $s_{start}$ |
| $t$, $t(s)$ | time | A time. $t(s)$ is the earliest time found so far at which the robot can be in state $s$. It is stored with the state and is not part of what identifies it | `time(s)` |
| $g(s)$ | cost | Cost of the best path found so far from $s_{start}$ to $s$. In SIPP the cost is time, so $g(s) = t(s) - t_0$ | $g(s)$ |
| $h(s)$ | cost | The **heuristic**: an estimate of the cost from $s$ to the goal that never overestimates and obeys the triangle inequality | $h(s)$ |
| $f(s)$ | cost | Priority of a state in the search: $f(s) = g(s) + h(s)$ | $f(s)$ |
| $c(s, s')$ | cost | Cost of going from $s$ to $s'$. In SIPP it is the time spent: the wait, then the move | $c(s, s')$ |
| $t_{lo}$ | time | Earliest arrival at $u$ from state $s$: leave at once, $t_{lo} = t(s) + d(v, u)$ | `start_t` |
| $t_{hi}$ | time | Latest arrival at $u$ from state $s$: leave at the last moment of $s$'s safe interval, $t_{hi} = b + d(v, u)$ | `end_t` |
| $t'$ | time | Arrival time given to a successor $s'$ | `t` |
| $w$ | duration | Time spent waiting at $v$ before a move | |
| $\mathrm{OPEN}$ | set of states | States that were reached but not expanded yet, ordered by $f$ | `OPEN` |
| $\mathrm{CLOSED}$ | set of states | States that were expanded | |
| $N_{time}$ | count | Number of states when time is a dimension: one per configuration and timestep | |
| $N_{sipp}$ | count | Number of SIPP states: one per configuration and safe interval | |
| $\varepsilon$ | number | Factor by which a weighted search inflates the heuristic, $\varepsilon \ge 1$ | $w$ in the papers on weighted SIPP |

### Our code

These appear only in [SIPP in our code](#sipp-in-our-code). Durations there are in seconds, not timesteps.

| Symbol | Type | Meaning | In the code |
|---|---|---|---|
| $\kappa$ | id | The **collision id**: which footprint the AGV plans with, the bare AGV or the AGV under a tray of a given size. The table keeps separate safe intervals for each: $\mathcal{S}_\kappa(v)$ and $\mathcal{S}_\kappa(e)$ | `CollisionEntityId_t collision_id` |
| $q$ | step | One step of a path, which is what the code calls a state: $q = (v, u, [t_b, t_e])$. A move if $v \ne u$, a wait if $v = u$ | `State` |
| $t_b$ | time | Time a step begins | `State::GetInterval().GetBegin()` |
| $t_e$ | time | Time a step ends | `State::GetInterval().GetEnd()` |
| $n_q$ | count | Number of steps on the path before $q$ | `predecessor_count_` |
| $c_{step}$ | duration | Penalty added to the cost of a step, once for each step before it | `kStepCost` |
| $d_{turn}$ | duration | Time to turn the wheels when the drive mode changes | `wheel_turn_duration_` |
| $d_{lift}$ | duration | Time a lift takes, which is the wait a lift goal asks for | `Goal::Wait` |
