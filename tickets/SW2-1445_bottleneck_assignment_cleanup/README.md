# SW2-1445: bottleneck assignment of AGVs to tray moves

PR: https://github.com/VolleyAutomation/volley/pull/1145 (`jmg/SW2-1445/task-planner-cleanup`, `d09de45a0`). The code is
`src/planner/scheduler/src/task_planning/agv_assignment/bottleneck_assignment.cpp` and its header. The caller is
`MatchReadyTrayMoves` in `matching.cpp` in the same folder.

The scheduler has free AGVs and ready tray moves. A tray move carries one tray to a destination and needs exactly one
AGV. Each candidate (AGV, tray move) pair has a cost: the time in seconds for the AGV to reach the tray.
`SolveBottleneckAssignment` assigns the pairs so that the largest cost among them, the bottleneck, is as low as
possible. The figures use one example: AGVs 5, 7, 9, tray moves 0, 1, 2, and these costs in seconds:

|       | move 0 | move 1 | move 2 |
|-------|--------|--------|--------|
| AGV 5 | 10     | 30     | 25     |
| AGV 7 | 12     | 40     | 35     |
| AGV 9 | 28     | 20     | 45     |

## 1. Example scene

![The example as a scene](figures/01_scene.png)

Three free AGVs, three ready tray moves, and the cost of each candidate pair.

## 2. Cost table and the bottleneck objective

![Cost table, nearest-first assignment and bottleneck assignment](figures/02_cost_matrix.png)

A nearest-first assignment takes the lowest-cost pair three times. It assigns move 0 to AGV 5 and leaves move 2 to
AGV 7, so its largest cost is 35 s. The bottleneck assignment assigns move 2 to AGV 5 and move 0 to AGV 7. Its largest
cost is 25 s, the lowest possible for this table.

## 3. Binary search for the lowest feasible cost limit

![Sorted costs, the three tested cost limits and the allowed pairs at each](figures/03_cost_limit_search.png)

A pair is allowed when its cost is at or below the cost limit. A matching is a set of pairs in which no AGV and no tray
move appears twice, and it is complete when every tray move has an AGV. A cost limit is feasible when a complete
matching exists among the allowed pairs. The figure shows the cost limits from low to high: 20 s is infeasible (AGVs 5
and 7 each have one allowed pair, both with move 0), 25 s and 28 s are feasible. Raising the cost limit only adds
allowed pairs, so the solver runs a binary search over the sorted costs. It tests 28 s, then 20 s, then 25 s, and
returns the matching found at 25 s.

## 4. Maximum matching at one cost limit

![Greedy first pass, augmenting path and re-pairing](figures/04_matching_search.png)

Each feasibility test finds a matching with as many pairs as possible. The greedy first pass can leave an AGV
unmatched. The search then finds an augmenting path: a path from an unmatched AGV, through allowed pairs outside the
matching and matched pairs in turn, to an unmatched tray move. Re-pairing along the path matches one more AGV. The
greedy first pass iterates an unordered map, so the figure shows one possible order.

## 5. Unequal numbers of AGVs and tray moves

![More AGVs than tray moves, more tray moves than AGVs, an AGV without a cost](figures/05_uneven_sides.png)

With more AGVs than tray moves, every tray move is matched and an unmatched AGV maps to `nullopt`. With more tray moves
than AGVs, every AGV that has a cost is matched. An AGV without a cost for any tray move does not appear in the result.

## Before the solver runs

`MatchReadyTrayMoves` first assigns a tray move to an AGV that already stands on the node of its tray
(`MatchAgvsOnTrayNodes`). Only the remaining AGVs and tray moves go to `SolveBottleneckAssignment`.

## Regenerating the figures

Run from the `volley_notes` root with the system `python3`. The scripts need `fontTools`, and `google-chrome` for the
PNGs, like the other ticket figures:

```sh
python3 tickets/SW2-1445_bottleneck_assignment_cleanup/scripts/build_scene_figure.py
python3 tickets/SW2-1445_bottleneck_assignment_cleanup/scripts/build_algorithm_figures.py
```

Each script writes `.svg` and `.png` into `figures/` and exits non-zero if two labels overlap.
`build_algorithm_figures.py` also recomputes every number in figures 02 to 05 with a Python copy of the C++ and stops
if a figure and the algorithm disagree.

## Reference

R. Burkard, M. Dell'Amico, S. Martello, "Assignment Problems", SIAM, 2009, Algorithm 3.1 (p. 38).
https://doi.org/10.1137/1.9780898717754

Longer background on the same algorithm: `research/bottleneck_assignment.md`.
