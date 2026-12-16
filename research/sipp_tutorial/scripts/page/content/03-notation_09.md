### Proofs

These appear in [Why it is correct](#why-it-is-correct) and [How much smaller the search is](#how-much-smaller-the-search-is).

| Symbol | Type | Meaning | In the paper |
|---|---|---|---|
| $t_{early}$, $t_{late}$ | time | Two times inside one safe interval of a state, $t_{early} \le t_{late}$, compared in Theorem 1 | $t_0$, $t_1$ in Theorem 1 |
| $A(s, t)$ | set of states | The successors that expanding $s$ from time $t$ generates: what `getSuccessors` returns when $t(s) = t$ | $A_0$, $A_1$ in Theorem 1 |
| $\tau$ | time | A departure time: the robot waits at $v$ until $\tau$, then starts the motion to $u$ and arrives at $\tau + d(v, u)$ | |
| $t^*(s)$ | time | The earliest time at which any collision-free path from $v_{start}$ can be in state $s$, waits included. What the search should store in $t(s)$ | |
| $\pi$ | timed path | A collision-free path, used in the proofs as the one to compare the search with | |
| $t_\pi(s)$ | time | The time at which path $\pi$ enters state $s$ | |
| $n_{pass}$ | count | The largest number of times obstacles pass through one configuration. A pass is one stretch of time one obstacle spends there; an obstacle that comes back passes again | $n$ in Theorem 3 |
