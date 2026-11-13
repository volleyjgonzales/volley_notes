# New Jira ticket (draft for review)

- **Project / type:** SW2 / Bug
- **Parent:** SW2-1067 ([NRI] Scheduler/Dispatcher Improvements), the same parent as SW2-1199
- **Links:** relates to SW2-1199; is caused by SW2-905; relates to SW2-1207
- **Priority:** High (it blocks the release)
- **Assignee:** Jon Gonzales (to confirm)
- **Attachments:** `figures/01_drain_states.png`, `figures/02_stall_state.png`, `figures/03_plan_divergence.png`
  (add them in the Jira web page; acli can't upload attachments)

## Summary

175 E 82nd drain hangs on "Failed to find open space for t11" since SW2-905 (#1036)

## Description

**Issue**

Since #1036 (SW2-905) merged on Nov 10, the nightly 175 E 82nd drain scenario hangs and the job hits its 20-minute
step timeout (nightly run 42973875084, Nov 11). It passed every night before, and it reproduces locally on every run;
the drain scenario uses a fixed seed.

The drain retrieves t9 first, then t11. After t11's payload is delivered, its empty tray is left in the bay with
nowhere to go. Every later retrieve has to move that tray out of the bay before it can bring its own payload in, so
each one fails with `Failed to find open space for t11`. The drain only issues retrieves, so the garage never changes
and the failure repeats: the six queued retrieves each use up their 10 requeues within about a second and are
dropped, and the test waits until the timeout. An insert would not be blocked, because it loads the payload onto the
empty tray already in the bay (`ExpandReadyForInsertJob`).

`01_drain_states.png` shows the layout, the start, the stall, and where a passing run ends.

**Cause**

In short: the garage is nearly full, so retrieving a car means moving other trays out of the way, and the scheduler
chooses where each of those trays ends up. #1036 changed how it chooses. For the drain's second retrieve (t11), the
new choices deliver the car but close the only route back to the one free stall. The empty tray is then stuck in the
bay, and every later retrieve needs that bay.

What changed: #1036 (commit `429ec661`, "keep tray destinations clear of parked AGVs, moving the AGV when it must")
was written for inserts blocked by an AGV parked on a charger, but its rules apply to every plan. A tray is no longer
given a destination where an AGV is parked, AGV moves made earlier in the plan are taken into account while trays are
assigned, and a tray that would be left on a lane waypoint first tries to have an AGV moved so it can use a stall.
With these rules the scheduler builds a different plan for t11 (`03_plan_divergence.png`). Which of the three rules
makes the difference has not been isolated.

Before and after: the difference appears in the drain's second planning request (retrieve t9, then retrieve t11),
0.25 s into the run. On `1c5b0473`, before #1036, the plan for t11 fails the pre-motion sanity check for an
unrelated reason (`Cannot find path from 1@180 to 6@90`), so the dispatcher retrieves t6 next and t11 comes out 6th,
once the garage has room. Since #1036, the plan for t11 passes that check. It takes t11 out of E11 through P8, then
puts t8 back on P8 while it returns t6, stashed on W2, to a stall.

That leaves t11 with no way back (`02_stall_state.png`). E11 is the only free storage node, and the only open route
to it passes P8. t8's XL payload (5.79 m) doesn't fit E11 (LARGE, 5.64 m), and every other XL stall is full, so the
only free nodes that take it are W2, W3 and W5, all on t11's route.

#1036 exposed the problem but did not create it. Two older gaps in the scheduler let a retrieve box in its own tray:
- `Scheduler::ExpandRetrieveJob` (`job_expansion.cpp`) plans the retrieved tray into the bay, but nothing checks
  that the tray can leave the bay once its payload is out. That is left to the next job, which starts by reparking
  the tray in the bay.
- `Scheduler::ResolveBlockingTrays` (`tray_assignment.cpp`) gives up when the destination it found (E11) has blocking
  trays that can't move. The waypoint-stash fallback (Tier 2 in `FindDestinationForRootTray`) only runs when no
  destination is found at all, so the free W2, W3 and W5 are never tried for t11 itself.

`1c5b0473` only avoided the dead end because its plan for t11 was rejected for an unrelated reason. Any garage where a
retrieve plan boxes in its own tray would hit it on either build.

**Reproduction**

- In the devcontainer, from the workspace root, with the nightly's command
  (`.github/workflows/.call-site-scenario-tests.yml`):
  ```
  git switch --detach 58e9aa5a
  rm -rf build/scenario build/launcher && poe build
  source install/setup.bash
  timeout 600 launch_test src/system_tests/tests/system_drain_garage.py \
    layout:=175_e82nd n_agvs:=2 real_time_factor:=10 > /tmp/e82_drain.log 2>&1
  grep -c "max requeue retries" /tmp/e82_drain.log
  ```
  6 dropped retrieves means it failed; 0 and an `OK` test result means it passed (about 5 minutes).
- The `rm -rf` is needed after switching between commits from before and after the Nov 9 scenario and params
  renames, or `poe build` fails with `can't copy ... doesn't exist`.

**Evidence**

| Run | Commit | Result | Retrieve order | Dropped |
|---|---|---|---|---|
| Nightly Nov 9 | `2252c8a9` | pass, 11 min | t9 t6 t4 t8 t12 t11 t10 t13 | 0 |
| Nightly Nov 10 | `1c5b0473` | pass, 11 min | same | 0 |
| Local | `1c5b0473` | pass, 299 s | same | 0 |
| Local | `58e9aa5a` (#1036 alone on `1c5b0473`) | hang | t9, t11 (55 s), stuck | 6 |
| Nightly Nov 11 | `649f95cf` | timeout, 21 min | t9, t11 (56 s), stuck | 6 |
| Local | `649f95cf` | hang | t9, t11 (56 s), stuck | 6 |

Six other merges landed between `1c5b0473` and `649f95cf`; `58e9aa5a` rules them out. The nightly runs and the local
runs make the same plans, move for move.

The plan for t11 on #1036 (planning request 1, job 1), from the scheduler's `Planning N::` and trajectory log lines:

| # | Tray move | Path |
|---|---|---|
| 1 | empty t9 B1 → P6 | B1 W3 W2 W5 P6 |
| 2 | t6 P8 → W5 | P8 W5 |
| 3 | t11 E11 → P8 | E11 P8 |
| 4 | t6 W5 → W2 | W5 W2 |
| 5 | t11 P8 → W5 | P8 W5 |
| 6 | t8 P9 → P8 | P9 P8 |
| 7 | t9 P6 → P9 | P6 P9 |
| 8 | t4 P4 → P6 | P4 P6 |
| 9 | t6 W2 → P4 | W2 W3 P4 |
| 10 | t11 W5 → B1 | W5 W2 W3 B1 |

Move 1 is the one `1c5b0473` rejects. That move isn't the problem itself: at 20.6 s `1c5b0473` rejects t11's plan
again with the same message, then accepts the same move inside t6's plan. The rest of its t11 plan isn't logged.

Logs: nightly job logs via `gh api repos/VolleyAutomation/volley/actions/jobs/<job>/logs` (Nov 11 82nd job
130368380339, Nov 10 82nd job of run 42769824788). The retrieve orders, the stall state and the plan table above
come from those logs and the local runs' logs, with the scripts in the volley_notes ticket folder
(`replay_poses.py`, `extract_plans.py`).

**Fix**

Branch `jmg/SW2-1215/retrieve-tray-putaway-check`, not pushed yet.

`Scheduler::CheckRetrievedTraysCanLeaveBays` runs in `Scheduler::Plan` after AGV assignment. For each retrieve whose
tray ends the plan in a bay, it takes the plan's end state (payload already removed), returns the bay to retrieve as
the next retrieve would, and runs the same destination search as the next plan's repark (`ResolveBlockingTrays`). If
the search finds no destination, the whole plan fails with `No repark destination found for retrieved t<N> from
b<M>`, and the dispatcher plans other retrieves first. Panels 3 and 4 of `03_plan_divergence.png` are the two end
states the check tells apart.

Committed actions reserve resources only for a while, so a failed search is repeated on the garage state before those
actions, with nothing reserved. The plan is rejected only if both searches fail.

Differences from the original proposal:
- The check runs after AGV assignment, not at the end of `AssignTrays`, so the end state has the AGVs' final poses.
- The failure is not marked retryable. It fails every job in the plan, like the other stage failures.

On the drain, the check rejects the first request that holds t9 and t11 together (0.46 s). The dispatcher then
retrieves t9 alone, then t6, then t4, and the drain finishes: test OK, 282 s.

**Known limits**

- A rejected retrieve is replanned the same way each time. If it is the only pending retrieve, it uses its 10
  requeues in about half a second and is dropped. Before the fix that car would have been delivered and later
  retrieves blocked. Spacing out requeues (SW2-1199, SW2-1210) would not help here, since the garage state does not
  change.
- The second search uses the state before the committed actions, not after. A committed move into the last free
  stall can make the check pass when it should not.
- On sites with several bays, a tray stuck in one bay rejects the plan although other bays still work. Two trays
  ending in two bays are checked independently and can both count the same free stall.

**Follow-up (not in this change)**

In `ResolveBlockingTrays`, when no blocking tray of the found destination can move, retry the root tray's search with
waypoint stashes allowed. At the stall this would put t11 on a free waypoint and clear the bay, which removes the
first limit above. It changes behaviour more widely, because a stash in the lane can block other moves, so it needs
its own scenario tests.

**Tests**

- `RetrieveJob.RejectsRetrieveThatStrandsItsTray`: from the drain's start state, retrieving t9 then t11 is rejected
  with the message above.
- `RetrieveJob.PlansRetrieveWhoseTrayCanLeave`: from the same state, retrieving t9 then t6 plans.
- Scheduler tests: 209 pass, also with `SCHEDULER_CHECK_RECORDINGS=1`.
- Run them in the devcontainer with `build/scheduler/retrieve_job_tests --gtest_filter='RetrieveJob.*Retrieve*'`.
- Still open: a test that plans an accepted retrieve and then a real next retrieve, the check's cost on the Pecos
  all layout, and the other sites' fill and drain scenarios.
