### Limits and many robots

These appear in [Where the assumptions matter](#where-the-assumptions-matter) and
[From one robot to many](#from-one-robot-to-many-prioritized-planning).

| Symbol | Type | Meaning | In the paper |
|---|---|---|---|
| $\alpha$ | number | Cost of one timestep of waiting, when a move of duration $d$ costs $d$. SIPP has $\alpha = 1$ | |
| $t_{first}(s)$ | time | In SIPP-IP, the earliest time at which the robot can be in state $s$; it is $g(s)$ there | $t_l$, the lower end of a node's interval (Ali and Yakovlev) |
| $t_{last}(s)$ | time | In SIPP-IP, the latest time at which the robot can be in state $s$ | $t_u$, the upper end of a node's interval (Ali and Yakovlev) |
| $n_{robots}$ | count | Number of robots planned together | |
