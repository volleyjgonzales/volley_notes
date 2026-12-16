**Plan 135 is fixed.** Prototype 2 dropped the dependency from `a5` moving tray 315 out of node 227 to `a2` starting its `230@90 → 226@90` pickup. The short route used 227 and cost 85.5 s. With the initial trays in place, the alternate route cost 158.3 s. Without the wait, SIPP exhausted its five-million-expansion budget.

The patch keeps the existing acyclic tray-move waits when the route through the initial tray layout is unavailable or costs more than **1.5×** the unmasked route. Plans 40 and 145 have equally fast routes under their standing trays, so they still plan in **103 and 130 commands** with the supplied params. Plan 135 matches its recording at **145 commands**. Fill 226 still fails. [agv_assignment.cpp](/tmp/claude-1000/-home-jon-gonzales-volley/08e6f031-0105-481e-907f-77c5b893ba7f/scratchpad/wt_lift_chain/src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp:391)

**Full replays with the supplied params**

| Set | Identical | Different | Failed |
|---|---:|---:|---|
| Drain, 226 requests | 208 | 18 | 0 |
| Fill, 241 requests | 224 | 17 | 2 existing, included in identical |

Every job that planned in the recordings still planned. Fill 169 and 170 already contained explicit job errors, which replayed with the same notes.

Every command-count change over 20% had all jobs planned:

- **Drain:** 182 (47 → 57).
- **Fill:** 17 (51 → 40), 58 (22 → 45), 68 (29 → 22), 80 (32 → 94), 95 (201 → 36), 106 (222 → 39), 144 (144 → 33), 216 (317 → 199).

**Why the plans changed:** The supplied replay params use **0.6 m/s** unloaded strafe speed. The simulator used **0.4 m/s**. The changed costs selected different tray moves. Rebalancing did more work in 58 and 80 and less in 17, 68, 95, 106, and 144. Insert clearing accounted for the reduction in 216. All eight kept the same scheduled job IDs, executing states, and empty notes. Changing only the speed to 0.4 m/s made **all 226 drain and 241 fill requests match their recordings**, with zero command-count changes. At that speed, 40 and 145 still plan in 103 and 132 commands.

All **332 scheduler tests passed**. The recording check reproduced prototype 2’s eight mismatches, including `QueuedRetrievesWithAgvUnderEmptyTrayInBay` at 167 → 156. The patch is uncommitted in this worktree. Builds and replays stayed in container scratch.