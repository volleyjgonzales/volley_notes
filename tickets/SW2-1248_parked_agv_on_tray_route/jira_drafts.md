# Jira drafts, field occurrence of SW2-1248 on 2026-11-19 (DRAFTS, nothing created or posted; this file is the source text)

Source: Brandon Peterson's DM on 2026-11-19 10:52 MST ("fail to plan with the AGV on the charger", timestamp
`1795110597.9639`, "the third instance of it at least"). Logs from `central-comb` (`swarmctl logs -s app-comb`), image
`volley:central-26.46`, layout `5675_pecos_combined`. Excerpt: `central_log_excerpt.txt` in this folder.

Two comments, no new ticket (decided with Jon 2026-11-19):
- **A.** A comment on [SW2-1248](https://volleyautomation.atlassian.net/browse/SW2-1248) ("Tray move fails planning
  when another AGV is parked on its route", To Do, Medium, unassigned, Jon Lessner's, created 2026-11-16). Today's
  planning failure is that bug.
- **B.** A comment on [SW2-1273](https://volleyautomation.atlassian.net/browse/SW2-1273) ("Dispatch drops a rebalance
  that fails to plan; ...", To Do, Medium, Jon's own, parent SW2-1082), widening it to INSERT jobs: dispatch dropped
  the failed insert, so the car stayed in the bay. First drafted as a new ticket; folded into SW2-1273 because it is
  the same branch of `dispatch.cpp`.

## What was checked, and how
- The error and the timeline: read from the log (excerpt file).
- Validation ignores only the moving AGV: `git show 26.46:src/planner/scheduler/src/validation.cpp` lines 87-100.
  Same on `origin/main` `5511e291b` (`BuildTraversabilityMask(..., {.trays = ignore_trays, .agvs = {move.agv_id}})`).
- Tray assignment ignores every AGV: `tray_assignment.cpp:608-613` on 26.46.
- An AGV on charger node 10 blocks node 9 and all eight edges into and out of it, for every tray and payload footprint:
  read from the site's collision table (`/root/.cache/volley/5675_pecos_combined_collision_table_f1db1651...json` in
  the central container). Nodes 9 and 10 are 0.61 m apart in the layout.
- Path replay (breadth-first search over the collision table's graph, outside the scheduler): with a17 on node 10
  there is no path 7@90 -> 6@-90; with a17 removed the path is 7 -> 31 -> 8 (rotate) -> 9 -> 11 -> 6. With a17 on
  node 10, parking nodes 15, 17, 20 and 24 are still reachable from bay 7.
  - Limits of the replay: tray positions (t4 on 5, t8 on 2, t1 on 23, t5 on 19) are taken from each tray's last move
    in the log, not from a state query, and the log names only these five trays. Parked trays were modelled with the
    empty-tray footprint.
- a17 was idle and assignable: it had just finished a tray move, and the insert was not retained "waiting for an AGV to
  finish charging", which is what dispatch does when an AGV is unassignable (dispatch.cpp:726-744 on 26.46).
- Not checked: the two earlier instances Brandon mentions. This container's log (up 19 h) holds only this one.

---

# A. Comment on SW2-1248

Seen on site today (2026-11-19 10:49:57 MST, Pecos, `central-comb`, 26.46, layout `5675_pecos_combined`), with an
**idle** AGV. This confirms the idle case the description leaves open. Brandon Peterson reports it as the third
instance out there.

What happened:
- 10:46:10 a16 brings empty tray t2 to bay 7.
- 10:48:13 a17, done with its job, is planned to charger node 10 (`AGV_MOVE a17 23@90 -> 10@90`); it arrives 10:49:15.
  It is idle and assignable, not in very-low-battery charging.
- 10:49:49 the insert is confirmed at b7. Tray assignment picks node 6 for t2.
- 10:49:56 to 10:49:58 all three plan attempts fail, and the job is dropped:
  `Failed to plan INSERT job: [b7, payload 9DC7DD62-...]: Pre-motion planning sanity check failed: Invalid destination
  for Task ID: 0 TRAY_MOVE Tray ID: 2 Dest: 6@-90 Agv ID: 16 .: Cannot find path from 7@90 to 6@-90 | Job was not
  retained.`

Why: node 6 has three ways in. Trays are parked on 5 and on 2, and the third way, 8 -> 9 -> 11 -> 6, passes node 9,
which a17 on charger node 10 overlaps (0.61 m apart; the collision table blocks node 9 and all its edges for an AGV on
10). Tray assignment ignores every AGV, validation ignores only the moving one, as described above.

Two points for the open question (obstacle or eviction):
- With a17 treated as an obstacle in the search, this insert still had destinations: parking nodes 15, 17, 20 and 24
  were reachable from bay 7 (replayed outside the scheduler on the site's collision table, tray positions taken from
  the log). So the obstacle option alone would have planned this one.
- On this layout charger 10 overlaps waypoint 9, which joins 5, 8 and 11. An AGV parked there cuts nodes 5, 6 and 11
  off from the bay side unless trays on 2 or 5 are moved. Idle AGVs are parked there routinely (seven planned moves to
  node 10 between 09:41 and 10:48 today), so this will recur.

Why the eviction of PR #1036 (SW2-905) did not help: it moves a parked AGV off a stall the tray needs, never out of
a route. a17 overlapped waypoint 9, not the destination (node 6), so `ResolveByEvictingAgvs` had nothing to do. a17
was not on the unassignable (very-low-battery) list of PR #1031 either: a failed insert is requeued when that list is
not empty, and this one was dropped. Both PRs are in 26.46. PR #1031's known limitations describe this case for
charger 10 on the eng layout and say combined is not affected because chargers 14 and 16 sit next to stalls. The
combined layout also has charger 10 (0.61 m from waypoint 9), and today's failure was on combined.

Not a regression, from reading the code at older tags (no older release was run): validation has ignored only the
moving AGV since the Scheduler V2 merge (`537ba1abe`, 2024-09-03; same call in 26.20.1 and 26.44.1), dispatch has sent
idle AGVs to chargers since 2021, and charger 10 has been 0.61 m from waypoint 9 in the combined layout since at least
June 2026 (`63b1552b0`).

Impact differs from the sim repro: the failed job was an INSERT, not a rebalance. The car was already in the bay with
the insert confirmed, the job was dropped, and nothing re-planned (see the comment on SW2-1273).

Suggest raising the priority from Medium (to confirm). Log excerpt available.

---

# B. Comment on SW2-1273

Proposal: widen this ticket to INSERT jobs. The same branch drops a failed insert, and it happened on site today.

Seen 2026-11-19 10:49:57 MST (Pecos, `central-comb`, 26.46, `5675_pecos_combined`). The insert at b7 failed to plan
because of SW2-1248 (an idle AGV parked on charger node 10, on the tray's route):
`Failed to plan INSERT job: [b7, payload 9DC7DD62-...]: Pre-motion planning sanity check failed: ... Cannot find path
from 7@90 to 6@-90 | Job was not retained.`
The patron had confirmed the insert and the bay was waiting ("Vehicle ready for dispatcher to insert!"). The three
attempts in 2 s are dispatch's simpler-request strategies, not requeues. The log shows no further planning in the next
8 minutes (end of the log pulled). The car stayed in bay 7, with only a warning in the log.

Cause, in the job-error branch this ticket already changes: a failed INSERT is requeued only when an AGV is
unassignable (very low battery, charging), `job->GetType() == TYPE_INSERT && !unassignable_agvs.empty()`
(`src/central/src/dispatch.cpp:726-727` on 26.46; the comment reads "Inserts only while a charging AGV may be in the
way"). Today no AGV was unassignable, so the insert was completed in error.

Proposed addition to the fix:
- Requeue a failed INSERT under `kMaxRequeueRetries`, as for retrieves and (this ticket) rebalances.
- When the retries run out, make it visible to the attendant: the same open question as for the rebalance.

To discuss: the insert rule is deliberate (the code comment above), so there may be a reason not to requeue inserts in
general.

Added tests:
- Dispatch unit test: an INSERT whose plan fails with no unassignable AGV is requeued, and errors out after
  `kMaxRequeueRetries`.
- Existing behaviour kept: with every enabled AGV unassignable, the insert is retained "waiting for an AGV to finish
  charging" and does not count against the limit.

Note: a requeue alone would not have planned today's insert while the AGV stayed on the charger. SW2-1248 is the fix
for that plan. This addition is about not leaving a car in the bay silently when any insert fails to plan.

## If the wider scope is accepted (not drafted)
- SW2-1273's summary names only the rebalance; it would need "rebalance or insert".
- Its Issue paragraph says "Only retrieves, and inserts while an AGV is charging, are requeued", which already states
  the insert rule; the Proposed fix, Scope and Tests sections need the insert added.
- Link SW2-1273 "relates to" SW2-1248.
- How the attendant recovers the car today after such a drop is not known; ask Brandon.
