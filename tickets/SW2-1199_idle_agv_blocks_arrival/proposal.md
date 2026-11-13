# SW2-1199: solution proposal (draft, 2026-11-12)

https://volleyautomation.atlassian.net/browse/SW2-1199

Status: draft for Jon's review. Nothing built, nothing run locally; the cause below comes from the Nov 10 job log
and from reading the code on `main` (`3faba8cb`). The one step that is not confirmed is marked.

## Reproduction attempt (2026-11-12, evening): did not reproduce on the current code

- State rebuilt from the Nov 10 log at 06:55:18.7: payload 16, the last car, on t151 at node 151; a2 under empty
  t182 in bay 148 (READY_TO_INSERT); a1 under empty t161 at 130; a3 under empty t135 at 129; VRC 1 on floor 1,
  VRC 2 on floor 0; 24 other empty trays.
- New scenario `RetrieveJob.LastCarWithAgvUnderEmptyTrayInBay` on a new `5675_pecos_showcase` initial state, run
  on `6103972c` (`main` 3faba8cb plus the SW2-1215 check).
- Result: the retrieve **plans successfully**. a2 lifts t182 out of the bay, a3 and a1 move two blocking trays
  (t130, t199), then a2 brings t151 to 148. The test's own assertions pass; it only fails for the missing
  recording, which needs `volley-in-container record-reference` (approval).
- What this confirms: several tray moves are ready together in this plan, as the cause assumes.
- What it leaves open: why a1 was given t182 on Nov 10. The scheduler changed a lot between the Nov 10 commit
  `1c5b0473` and now (`git diff --stat 1c5b0473 HEAD -- src/planner/scheduler/src`: 540 insertions, 217 deletions),
  mainly #1036 (`429ec661`), which rewrote tray destinations around parked AGVs. Either #1036 already changed the
  outcome for this state, or the rebuilt state differs from the real one in something that matters.
- Next discriminating step: run the same scenario on `1c5b0473` (the scenario test support exists there). It
  needs that commit checked out and built, so it waits for a free checkout.
- Consequence: fix 1 below is not yet justified by a failing test on `main`. Do not start it before the
  `1c5b0473` run. Fix 2 and the follow-up ticket stand as written.
- Rerun on `main` alone (`4e985683`, branch `jmg/SW2-1199/idle-agv-under-tray`, local, not pushed): same result,
  the plan succeeds. So the SW2-1215 check is not what makes it pass; that check only rejects plans after AGV
  assignment and cannot turn a failing assignment into a working one.
- Rerun on the Nov 10 commit `1c5b0473` (detached, same three files): the plan **also succeeds**, in 61 of 61
  separate processes (one run plus a loop of 60, to rule out an outcome that depends on memory addresses). So
  #1036 is not what changed the outcome, and the rebuilt state is not enough to reproduce the failure.
- Conclusion: the real plan request differed from the rebuilt one in something the job log does not show. The
  cause in this document (matching gives t182 to a1) is therefore **unproven**, and fix 1 must not be started on
  it. Things the rebuilt request does not carry: the installation's scheduler parameters, the exact AGV and
  tray records the garage tracker sent (lift state, tray held, a2's lower command names node 190 while the
  tracker has it on 148), payload height and mass, and anything left in the base schedule.
- Ruled out: a2 held back for charging. 134, where a2 went afterwards, is an AGV charger, but `1c5b0473` has no
  unassignable-AGV handling and the log has no charge lines; all three AGVs were sent off after the drop.
- To get further, capture the real request: log or dump the `PlanRequest` when a retrieve hits "max requeue
  retries" (or add the three earlier "same node" failures at 06:50 and 06:52 as scenarios, since those name
  both AGVs and their moves), then replay that.

### Earlier failures of the same drain: these reproduce on `main` (2026-11-12, later)

The three earlier failures (06:50:21, 06:50:39, 06:52:05) each came right after bay 148 went back to
READY_TO_INSERT with an AGV still in it under the empty tray, with no active jobs, so the log gives the whole
request: the pending retrieves in order plus REBALANCE_GARAGE. Rebuilt as exploratory scenarios `Nov10A`, `Nov10B`,
`Nov10C` (and `Nov10D`: the final request, RETRIEVE of payload 16 plus REBALANCE_GARAGE), run on `main`
(`4e985683`), each 30 times in separate processes:

| Scenario | Request | Result on `main` |
|---|---|---|
| A (06:50:21) | 21 retrieves + rebalance | fails 30 of 30, with five different messages |
| B (06:50:39) | 20 retrieves + rebalance | fails 6 of 30, passes 24 |
| C (06:52:05) | 17 retrieves + rebalance | fails 30 of 30, same message each time |
| D (06:55:18) | 1 retrieve + rebalance | passes 30 of 30 |

- The failures are the Nov 10 class: "aN's destination pose 148 is on the same node as aM", an AGV sent to node
  148 to fetch the tray while another AGV stands on 148. A's most common variants name a3 and a2, as the Nov 10
  log does.
- **The same request gives different results from one process to the next.** A also fails 13 of 30 times with
  "Cannot find path from 130@90 to 148@90", which is the message of the real second attempt at 06:50:21.2. The
  AGV matching is keyed on event pointers in unordered maps, so its choice among equal matchings changes with
  memory layout. This is why the final request fails on one night in twelve and why D did not reproduce here.
- So the cause stands for the multi-job requests and is now reproduced on `main`: the tray in the bay is given to
  an AGV other than the one standing under it. For the final single-job request it remains the likely cause,
  not a reproduced one.
- Consequence for the proposal: fix 1 has failing tests to work against (C fails every time; A and B need a
  repeat loop). A second point for fix 1: make the choice deterministic, so the same request plans the same way.

### Prototype of fix 1 (2026-11-12, later still)

Prototype in `Scheduler::AssignAgvs` (`agv_assignment.cpp`, uncommitted, not clang-formatted): each round, an
available AGV that stands on a ready tray's node and has a cost for that move is given that move first; the
remaining AGVs and moves go through `BottleneckAssignment` as before. Same scenarios, 30 processes each:

| Scenario | Before | With the prototype |
|---|---|---|
| A | "same node" 17 of 30, "Cannot find path 130 -> 148" 13 of 30 | "same node" 0; "Cannot find path 130 -> 148" 30 of 30 |
| B | "same node" 6 of 30 | passes 30 of 30 |
| C | "same node" 30 of 30 | "same node" 0; "Cannot find path from 167@90 to 188@90" 30 of 30 |
| D, single retrieve | pass | pass |

- The "AGV sent to the node of another AGV" failure is gone in all 90 runs that could show it.
- A and C now reach a **second, separate failure**: "Pre-motion planning sanity check failed: Invalid destination
  for TRAY_MOVE ... Cannot find path". It was already there before the prototype (A, 13 of 30) and it is the
  message of the real retry at 06:50:21.2 on Nov 10. It is a tray-destination problem in large multi-job plans,
  not an AGV-assignment one; the dispatcher gets past it by retrying with fewer jobs. Not analysed; candidate for
  its own ticket.
- Scheduler suite with the prototype: 216 tests, the only failures are the five exploratory tests (A and C for
  the second failure, all five for their missing recordings). Recordings were not compared
  (`SCHEDULER_CHECK_RECORDINGS` off), so plans that changed without breaking an assertion would not show.
- Recording comparison (`SCHEDULER_CHECK_RECORDINGS=1` on every test binary in `build/scheduler`): one existing
  recording changes, `MoveJob.TwoTrayMovesWithAgvUnderOneTray` (tiny_lot: AGV 1 at W3, AGV 2 under tray 1 at P6,
  tray 2 at P9). Recorded plan: AGV 2 leaves tray 1 and drives to P9 for tray 2, then AGV 1 drives W3 -> P6 for
  tray 1, every step of AGV 1 waiting on AGV 2. With the prototype the first action belongs to tray 1's job, so
  AGV 2 lifts the tray it stands under. That is the intended change; the full new plan is not recorded yet
  (re-recording needs approval). All other recordings match. Five binaries in `build/scheduler`
  (`motion_planning_tests`, `scheduler_tests`, `scheduler_jobs_tests`, `scheduler_insert_orientation_tests`,
  `utils_tests`) printed no result and are not among the 19 the suite runs; not looked into.
- Not done: clang-format and tidy, re-recording, a unit test in `agv_assignment_tests.cpp`, proper names
  for the scenarios, the determinism point, any system test (Showcase fill and drain).
- Workspace: `agv_assignment.cpp` prototype, the test edit (`retrieve_job_tests.cpp`), the scenario file and the initial state are uncommitted in
  `~/volley` on `jmg/SW2-1199/idle-agv-under-tray`. The SW2-1215 branch is clean again. The scheduler build in
  the container is now `main`'s: rebuild after switching back before the SW2-1215 runs.

## Patch state (2026-11-12, end of day): read this first

Branch `jmg/SW2-1199/idle-agv-under-tray` from `main` (`4e985683`), nothing committed. The same change is saved as
`sw2-1199_agv_under_tray.patch` in this folder (five files).

**Code** (`agv_assignment.cpp` only, no header change, no new `Scheduler` member):
- `AssignAgvsOnTrayNodes` (file-local free function): an available AGV on a ready tray's node, with a cost for
  that move, gets that move.
- `MatchAgvsToTrayMoves` (file-local free function): the above, then `BottleneckAssignment` for the rest, keyed
  on the tray move's position (`TrayMoveIndex`) instead of its pointer, so the same request gives the same plan.
- `Scheduler::AssignAgvs` calls `MatchAgvsToTrayMoves` where it called `BottleneckAssignment`.

**Tests kept** (the `Nov10*` and single-retrieve exploration is removed from the repo; copies in `repro/scenarios/`):
- `RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay`: the 06:50:39 state, six retrieves plus rebalance, on
  the new initial state `5675_pecos_showcase/twenty_cars_agv_under_empty_tray_in_bay_ready_to_insert`. Without
  the fix it failed 7 of 12 runs; with it 0 of 20.
- `MoveJob.TwoTrayMovesWithAgvUnderOneTray` (existing): now asserts the AGV under tray 1 moves tray 1. The old
  recorded plan breaks that assertion, so this one is a deterministic regression test.

**Verified**: scheduler suite 212 tests, one failure (the new test has no recording). With recording comparison
on: that, plus the expected change in `TwoTrayMovesWithAgvUnderOneTray`; `RetrieveJob.Deterministic` passes 6 of 6
(it failed before the position keying). clang-format run on the three C++ files.

**Recorded (approved by Jon, 2026-11-12)**: the new scenario and `TwoTrayMovesWithAgvUnderOneTray`. Suite with
`SCHEDULER_CHECK_RECORDINGS=1`: 212 tests, 0 failures; the retrieve binary matches its recordings 5 runs of 5.
- `TwoTrayMovesWithAgvUnderOneTray` now: AGV 2 lifts tray 1 at P6 and takes it to P8; AGV 1 then drives W3 -> P6
  -> P9 and takes tray 2 to charger 11; AGV 2's lowering no longer waits for AGV 1.
- The new scenario: after the bay's transition to retrieve, AGV 1 lifts tray 130 in B148 and carries it out
  (148 -> 158 -> 163); all 7 jobs are executing. Its recording is 290 action nodes, 3487 lines, about six times
  the next largest retrieve recording. Cutting the request to two or three retrieves would shrink it, but
  without the fix those failed only 2 to 3 runs of 12, against 7 of 12 for six.
- The patch file in this folder is refreshed (six files).

**Comment posted on SW2-1199** 2026-11-12 from `comment_SW2-1199.md` (ADF sent: `out/comment_SW2-1199.adf.json`; read
back: `out/SW2-1199_comments_after.json`). The earlier comment is left as it was. Follow-up tickets in
`new_tickets.md` are not created.

**Draft PR #1065** (https://github.com/VolleyAutomation/volley/pull/1065), opened by Jon 2026-11-12 from `9a174e04`
with `pr_body.md` and the figure attached.

**Rebased 2026-11-12 onto `main` c555fb28: the commit is now `9a174e04`** (suite with recordings 212/0, tidy 0
findings on the new base). PR text: `pr_description.md`; Jira drafts: `comment_SW2-1199.md`, `new_tickets.md`.
Local branches SW2-1215 (`d6b1bbe1`), SW2-1190 (`d9d2c9c5`) and SW2-1171 (`45bad875`) were rebased too and now differ
from their remotes; `pr-1031` conflicted and was left as it was.

**Figure**: `figures/01_agv_under_tray.svg` and `.png`, drawn by `scripts/build_figure.py` (same SVG kit and
conventions as the SW2-1215 figures; reads the layout and the test's initial state from the volley repo; fails on
overlapping labels). The "without the fix" moves are from a run with `agv_assignment.cpp` reverted: a1 leaves the
bay for t150 and a2 is sent from the mezzanine for t130.

**Committed** as one commit, `2f4e5c2c` (before the rebase), on `jmg/SW2-1199/idle-agv-under-tray` (local, not pushed), approved by Jon;
it replaces `ea5cb987` and includes the CI-time trim below. `volley-in-container tidy`: 0 findings on it.

**CI time, and the trim made for it (folded into `2f4e5c2c`)**. Context:
`investigations/scheduler_ci_test_time/README.md` (PR `colcon test` step about 166 s on a fast runner, almost all
of it collision-table loads).
- The six-retrieve scenario of the first commit was expensive: its plan takes about 7 s here, and
  `RetrieveJob.Deterministic` plans every scenario in the folder twice more, so that test went from about 1 s
  (CI median 0.92 s) to 15 s. Total about 22 s on the dev machine, roughly 40 s on CI (CI loads tables about
  1.85x slower than this machine; that factor is an estimate), a quarter more on the PR step.
- Trimmed to three retrieves plus rebalance, with a direct assertion that the first AGV action in bay 148 is
  AGV 1's. Without the fix that test fails 16 of 16 runs (14 on the new assertion, 2 on "same node"), so it is
  now a deterministic regression test, which the six-retrieve version was not.
- Measured after the trim, dev machine, warm cache: the test 1.25 s; `RetrieveJob.Deterministic` 1.9 s. Added
  time about 2.7 s here, so roughly 5 s on a fast CI runner and 9 s on a slow one (about 3% of the PR step).
  Pushes to main run with the table cache off and build the Showcase table cold (31.5 MB; 275_sunrise_b is
  294 MB): about 3 s more here, roughly 6 s on CI.
- `MoveJob.TwoTrayMovesWithAgvUnderOneTray` adds nothing: same scenario, a few more assertions.
- Zero-cost option if 5 s is still too much: drop the Showcase scenario and keep only the `MoveJob` test, which
  covers the rule on `tiny_lot`. What is lost is the only scheduler test on the Showcase layout (three AGVs,
  two floors, a bay on a lift).
- Recording is now 179 action nodes, 2137 lines (was 290 and 3487). Suite with recording comparison: 212 tests,
  0 failures.

**Not done, needs Jon**: push and PR; clang-tidy is done (the team hook lints committed changes only, and
running `clang-tidy` by hand fails on the compiler flags); Showcase fill and drain system test; commit.

### Fit with SW2-1215 (PR #1061), from that session's answer

- Complementary, no conflict: the put-away check asks whether a destination exists for the retrieved tray; which
  AGV carries a move is decided separately, and that is what this patch changes. Tray destinations are fixed
  before `AssignAgvs` runs, so the patch cannot hide what the check tests. It does change where AGVs end up, which
  can flip a verdict either way in a tight garage.
- Its point to verify, checked: the pre-assignment only considers `available_agv_ids`, which excludes disabled and
  unassignable AGVs, and only an AGV that has a cost for the move. An AGV with a pending #1036 eviction can be
  pre-assigned a tray it stands under, but the matching could give it any move before, so that is not new
  exposure; the eviction takes its source pose from the working state when it is applied.
- Merge: no overlap in `agv_assignment.cpp`. Both branches add a test to `retrieve_job_tests.cpp` (simple
  conflict). SW2-1215's recorded `PlansRetrieveWhoseTrayCanLeave` may shift; re-check it after merging both.
- Retry spacing and relocating an idle AGV are neither planned nor ruled out there. Spacing does not help
  SW2-1215's lone-retrieve rejection, which repeats identically.
- Free functions: the SW2-1215 branch added two `Scheduler` members (`CheckRetrievedTraysCanLeaveBays`,
  `FindStrandedRetrievedTray`) that have not been reviewed against that preference. They are members because
  they call `ResolveBlockingTrays` and use `layout_`.

- Combined check by the SW2-1215 session (2026-11-12, trial only, reverted): `9a174e04` applied on top of the
  SW2-1215 branch, both test blocks kept, scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`: 214 tests, 0
  failures. Neither change shifts the other's recordings. `git merge-tree` shows the one expected conflict in
  `retrieve_job_tests.cpp`. Agreed order: whichever PR is approved first merges; the second rebases and keeps
  both test blocks. No system test has been run with both changes together.

### Tech debt and code quality

| Item | Assessment |
|---|---|
| New code | Two free functions and one small type in an anonymous namespace; inputs are passed in, nothing reads `Scheduler` state. About 100 added lines in one file. |
| `std::hash` specialisations | The patch adds two (for `TrayMoveIndex` and the pair key) next to the existing one. They are needed because `BottleneckAssignment` hard-codes `std::unordered_map` with the default hash. Legal, since the key holds a program-defined type, but it is boilerplate; a hasher template parameter on `BottleneckAssignment` would remove all three. |
| `BottleneckAssignment` (task_planner) | The underlying debt. It returns any matching under the threshold, not the cheapest; a comment admits a suspected bug in its search; it prints to `std::cout`; it has few unit tests. The patch works around it for one case. A cheapest-matching tie-break is the proper fix and would make the pre-assignment mostly redundant. |
| Behaviour change in failure handling | Before, a round with no complete matching failed the plan. Now, if at least one AGV was pre-assigned, the round goes on with those and the other moves wait for the next round. This is more lenient; it has no test of its own. |
| `OrderArrivalAfterPriorOccupant` | Its comment still promises that the caller picks another AGV or relocates the occupant. The patch covers the occupant standing under the tray; an idle AGV elsewhere on a needed node still fails the plan (follow-up 3). The comment should be corrected in the follow-up, not here. |
| `agv_assignment.cpp` overall | About 950 lines, almost all `Scheduler` members that mostly need only the working state and the motion graph. Converting them to free functions is a refactor for SW2-482, not for this patch. |
| Plan-level regression test | Probabilistic before the fix (fails about half the runs), deterministic after. Acceptable only because the `MoveJob` test covers the rule deterministically. |
| Second failure | "Pre-motion planning sanity check failed ... Cannot find path" in large requests (scenarios A and C in `repro/scenarios/`) is untouched and unanalysed. Needs its own ticket. Per the SW2-1215 session it is the same class as SW2-1215's history (`1c5b0473` rejected t11's plan with "Cannot find path from 1@180 to 6@90"): a tray destination chosen in `AssignTrays`, not an AGV-assignment problem. Its planned real fix there is a waypoint-stash fallback in `ResolveBlockingTrays`. |
| Unproven link to the nightly | The exact final request of Nov 10 (one retrieve) never reproduced. The patch is shown to fix the multi-job failures of the same drain. |

### Local nightly-style runs (2026-11-12 night, run by the SW2-1215 session)

The SW2-1215 session owns the checkout and container for these runs. Do not build, switch or edit in
`~/volley` until it says the checkout is free. Logs are in the container under `/tmp/nightly_local/`
(`pass1/175-e82nd/`, `pass1b/<group>/<idx>_system_<fill|drain>_garage/launch.log`, summary
`results.tsv`). Counts are `grep -c` on each `launch.log`.

- Pass 1, PR #1061 alone (`4ced1eb6`), all seven groups: 14 of 14 tests pass, 0 "Max requeue".
  Pecos Showcase without the SW2-1199 fix: fill 432 s, drain 394 s; "same node" 103 (all in the
  drain), idle excluding the fill-phase case 0, "Cannot find path" 0, "Max requeue" 0. This is the
  baseline for the fix: CI showed 118 (failing night) and 147 (passing night).
- "Cannot find path" in other groups in pass 1: E 82nd drain 8, Gramercy drain 22. Not SW2-1199.
- Pass 2 (#1061 + SW2-1199 commit as an uncommitted overlay): **175 E 82nd drain hangs** (timeout
  1200 s, reproduced twice). Fill OK 330 s. Not the SW2-1215 stall and not the SW2-1199 signature
  ("Max requeue" 0, "same node" 0, idle 0). About 107 s in, after the 5th retrieve, the scheduler never
  answers a plan request: one thread at 99.9 % CPU in `Plan -> AssignTrays ->
  ResolveBlockingTrays (647) -> FindBlockingTrayResolution -> ResolveBlockingTrays ->
  FindBlockingTrayResolution -> SingleSourceSearch -> CollisionTable::Query`. Last log lines:
  "Failed to find open space for any blocking trays of t4/t6", "tray 10 remains stashed on 3@180".
  Backtrace: `../SW2-1215_e82nd_drain_hang/out/pass2_e82_drain_hang_backtrace.txt`.
  - Neither PR touches `tray_assignment.cpp`. The fix changes AGV assignments (pre-assignment, and
    position-keyed tie-breaking), so the drain reaches different garage states than pass 1.
  - Read of the code (2026-11-12): `while(!dest)` in `ResolveBlockingTrays` has no iteration cap; the
    recursion is bounded only by `immobile_trays` growing, with no memoisation or expansion budget.
    The comment at the top of `retrieve_job_tests.cpp` already says a closed-down 275_sunrise_b
    "makes the planner cycle". Infinite loop versus exponential search: not yet known.
  - Open: whether main alone spins on the same plan request. Decisive check: replay that request as
    a scheduler scenario on main, #1061 alone and #1065 alone (needs the checkout).
  - The PR's "Together with #1061: scheduler 214 tests pass" line is true but must not be read as
    "the combination is fine on the sites".
- Pass 2, full table: 15 of 16 tests pass; only the E 82nd drain fails. Pecos Showcase with the fix:
  fill 447 s (overlapped with a side rerun, time may be inflated), drain x3 OK 349, 367, 368 s
  (pass 1: 394 s). "Same node" 103 -> 0 in the fill and in all three drains; idle 0, "Cannot find
  path" 0, "Max requeue" 0. Other groups pass with all SW2-1199 counts 0. Gramercy "Cannot find
  path" (recovers, tests pass): fill 4, drain 28 (pass 1: 0 and 22). Logs:
  `/tmp/nightly_local/pass2/<group>/<idx>_system_<kind>_garage[_r2|_r3]/launch.log`.
- Hang state as rebuilt by the SW2-1215 session: a1 on 1@0 under the empty t8 in B1 (bay state 3),
  a2 on 8@90 under the empty t4; empty t12 on 6, t9 on 9, t6 on 11; t10 on 10, t11 on 12, t13 on 13
  with payloads; P4 the only free storage node. Pending: three RETRIEVEs plus CLEAN_GARAGE and
  REBALANCE_GARAGE. Draft state file:
  `../SW2-XXXX_tray_assignment_search_hang/scenarios/five_retrieved_empty_t8_in_bay.yaml`. The
  SW2-1215 session will replay it on main, #1061 alone and #1065 alone.
- Pass 3 (branch `jmg/SW2-1199/idle-agv-under-tray` at `9a174e04` alone, clean tree, full build):
  Pecos Showcase fill OK 448 s; drain x3 OK 367, 368, 367 s; "same node", idle, "Cannot find path"
  and "Max requeue" all 0 in every run. Logs:
  `/tmp/nightly_local/pass3/<group>/<idx>_system_<kind>_garage[_r2|_r3]/launch.log`.
- Pass 3, 175 E 82nd drain with the fix alone (600 s limit): fails the SW2-1215 way, no spin. Two
  retrievals, then "Failed to find open space for t11" and 6 retrieves dropped with "Max requeue
  retries exceeded".
- E 82nd drain across builds: main and the fix alone stall after 2 retrievals; #1061 alone passes;
  both together reach 5 retrievals and then spin in `AssignTrays`.
- Showcase drain across builds: #1061 alone 394 s, "same node" 103; both 349/367/368 s, 0; fix
  alone 367/368/367 s, 0.
- Hang placed (2026-11-13, SW2-1215 session): a defect on main, caused by neither PR. The
  `while(!dest)` loop in `ResolveBlockingTrays` has no cycle detection; blocker t10 is moved between
  waypoints 2@180 and 3@180 forever (40,752 iterations in 8 s). Reproduces on main `c555fb28` alone
  in a scheduler scenario (three RETRIEVEs, five trays left, empty t8 in the bay). The SW2-1199 fix
  only makes the E 82nd drain reach that state when #1061 is also applied.
- Prototype (uncommitted, local branch `jmg/SW2-0000/bound-blocking-tray-search`, from main):
  remember tray arrangements seen in the loop, return when one repeats. Scenario returns in about
  0.25 s with the three jobs in STATE_ERROR. Notes, ticket draft and patch:
  `../SW2-XXXX_tray_assignment_search_hang/` (README.md, ticket.md, out/prototype_fix.patch).
- Pass 4, #1061 + SW2-1199 fix + prototype, all seven groups: 14 of 14 pass. Fill/drain s: E 82nd
  330/291, Showcase 448/368, Pecos eng 107/62, QA 174/106, combined 250/206, Gramercy 321/160,
  550 W 21st 728/360. Cycle check fired 3 times, all in the E 82nd drain. Showcase "same node" 0.
- Merge constraint: #1061 and #1065 together hang the E 82nd drain until the loop fix lands.
- The checkout still holds the uncommitted prototype on that temp branch: no switching or edits
  until Jon says so.
- PR #1065 Testing boxes: "Showcase fill and drain" is supported (one fill and three drains with
  the fix alone, the same with both). "Other sites" is supported only with #1061 also applied
  (pass 2), and E 82nd fails in every build except #1061 alone. Not ticked yet: waiting for Jon.

## Summary

- The scheduler gave the tray in bay 148 to an AGV that was elsewhere, while another AGV was parked under that
  tray with nothing to do. The plan is then infeasible, and it stays infeasible on every retry because the garage
  state does not change.
- The dispatcher spent all 10 requeues in 0.46 s and dropped the retrieve, so the drain never finished.
- Proposed: (1) a scheduler fix so the AGV already under a tray is the one that moves it, (2) a dispatcher change
  so requeues are spread over time, as a separate small PR, (3) a follow-up ticket for the general "idle AGV in
  the way" case, shared with SW2-1210.

## What happened on Nov 10 (job 129674806415)

| Time (06:55) | Event |
|---|---|
| 17.50 | a2 enters bay 148 carrying t182 (retrieve delivery) |
| 17.98 | a2 lowers t182 and goes idle, still in the bay under the tray |
| 18.71 | Bay 148 goes back to READY_TO_INSERT (car taken) |
| 18.73 | Dispatcher plans the next retrieve (payload 16) with REBALANCE_GARAGE: both fail |
| 18.87 to 19.34 | The retrieve alone fails 11 times: "a1 cannot arrive at node 148: a2 is idle there with no scheduled departure". Requeues 1/10 to 10/10, then dropped |
| 22.9 to 23.6 | a2 gets an AGV move 148 -> 134 and leaves the bay |

The message has no "tray-move destination" prefix, so it comes from `ScheduleAgvMoveToPickup`
(`agv_assignment.cpp:576`): a1 was assigned to **pick up** a tray on node 148. The only tray there is t182, the
empty tray the retrieve first has to clear out of the bay (`job_expansion.cpp:231-237`). a2 was under it.

## Cause

1. `AssignAgvs` matches AGVs to the tray moves that are ready, with `BottleneckAssignment`
   (`task_planner/assignment.hpp:385`). That minimises only the largest cost. Among matchings under that
   threshold it returns any one, not the cheapest. With two or more tray moves ready at once, "a1 fetches t182, a3
   fetches the other tray, a2 gets nothing" is as good to it as "a2 lifts t182 where it stands".
2. a2 then has no event in the plan. `OrderArrivalAfterPriorOccupant` (`agv_assignment.cpp:454`) sees a2 on node
   148 with nothing to wait for and fails the plan. Its comment says the caller should "pick another AGV or
   relocate the idle occupant"; no caller does either.
3. Nothing changes between retries, so the same matching and the same failure come back each time.

Not confirmed: that two or more tray moves were ready in that plan. The log does not print the matching. It fits
the code, and the same retrieve failed three times earlier that morning (06:50:21, 06:50:39, 06:52:05) in the
same shape: an AGV sent to node 148 for the tray while another AGV was on 148 ("a3's destination pose 148@-90 is
on the same node as a2"). Step 1 of the plan below settles it.

### Correction to the earlier notes and the SW2-1199 comment

The earlier finding "passing runs hit the same warning 18 to 40 times and recover" is only half right. In the
passing runs checked (Nov 9, 11, 12) every warning is a different variant: INSERT plus REBALANCE_GARAGE planned
together, "tray-move destination arrival infeasible ... node 148". Those recover within 0.1 s because the
dispatcher retries with a smaller request, and they never use the requeue counter. The retrieve variant that
failed the run appears in none of them, and once on Nov 10.

```
gh api repos/VolleyAutomation/volley/actions/jobs/131019598615/logs > nov12.log
grep 'scheduler.scheduler.*no scheduled departure' nov12.log | grep -c 'tray-move destination'   # 18 of 18
grep -c 'central.dispatcher.*no scheduled departure.*end of queue' nov12.log                     # 0
```

So spacing the retries is less certain to help than the notes say: nothing in the logs shows this variant ever
clearing by itself while the retrieve is still pending. a2 left about 4 s after the drop, on a separate AGV move.

## Proposal

### 1. Scheduler: the AGV under a tray moves that tray (the fix for this ticket)

In `Scheduler::AssignAgvs`, before the matching in each round: for every ready tray move whose tray has an
available AGV on its node, not carrying another tray and with a usable pickup heading, assign that AGV to that
move and take both out of the matching. The rest is matched as today.

- Where: `agv_assignment.cpp`, between `ComputeAgvAssignmentEdgeCosts` (line 155) and `BottleneckAssignment`
  (line 162). About 30 to 50 lines plus tests. The existing rule that an AGV inside a bay that is not
  READY_TO_RETRIEVE gets no cost (line 271) still applies to the pre-assigned AGV.
- Why this and not a smarter matching: any other AGV for that tray is infeasible while the first one sits there,
  so this removes choices that could never work. It costs no optimality.
- It also covers the three earlier "destination pose is on the same node" failures of the same job.
- Limit: it does not help when the idle AGV is on a node another AGV needs but is not under the tray being moved
  (the fill-phase variant, and SW2-1210). See 3.

Alternative considered: make `BottleneckAssignment` return the cheapest matching under the threshold. More
general, but it changes shared `task_planner` code for every caller and still does not guarantee the AGV under
the tray gets it. Not recommended for this ticket.

### 2. Dispatcher: spread the requeues over time (separate PR)

Today a requeued retrieve is re-planned at once, so `kMaxRequeueRetries = 10` (`dispatch.cpp:25`, used at
`dispatch.cpp:726-761`) lasts about half a second. Proposed: a requeued job is not offered to the planner again
until a short delay has passed (suggest 1 s, on the dispatcher's clock), so 10 requeues cover about 10 s.

- Worth doing regardless of this ticket: SW2-1215's check rejects more plans and uses the same budget.
- For SW2-1199 it is a mitigation with unproven effect (see the correction above). It should not be the only fix.
- Open question for the team: is 10 s the right order for a patron-facing retrieve, or should the limit become a
  time budget instead of a count?

### 3. Follow-up ticket: relocate an idle AGV that is in the way

When `OrderArrivalAfterPriorOccupant` finds an idle occupant, plan an AGV move for it (to a free node or a
charger) and order the arrival after that move, instead of failing. `PlanAgvEvictionsToChargers` from #1036
(`tray_assignment.cpp:721`) is the starting point, and `unevictable_agvs` already carries the AGVs that must not
be moved. This is the general fix for the fill-phase variant and the part SW2-1210 shares. It is a few days of
work and touches plan ordering, so it should not ride on this patch.

## Plan

1. Reproduce in a scheduler scenario test: Pecos Showcase state at 06:55:18.7 (a2 in bay 148 under empty t182,
   bay READY_TO_INSERT, a1 on 130, a3 on 129), retrieve of payload 16. Expect the Nov 10 message on `main`.
   There is no Showcase layout under `test/scenarios/initial_states/` yet (only `5675_pecos_combined`), so this
   needs a new initial state. `scripts/replay_poses.py` in the SW2-1215 folder can rebuild the state from the log.
   If the test does not reproduce, the cause above is wrong and fix 1 needs rethinking before any code.
2. Fix 1 on a new branch from `main` (not on the SW2-1215 branch), with the scenario test and a unit test in
   `agv_assignment_tests.cpp` (two ready tray moves, one AGV under one of the trays).
3. Run the Showcase fill and drain locally about 10 times with the fix and count "no scheduled departure" and
   "max requeue retries".
4. Fix 2 as its own PR with a dispatcher test in `dispatch_tests.cpp`.
5. Create the follow-up ticket for 3 and link it to SW2-1199 and SW2-1210.

## Evidence commands

```
gh api repos/VolleyAutomation/volley/actions/jobs/129674806415/logs > nov10.log
grep -n 'central.dispatcher.*no scheduled departure' nov10.log            # the 11 attempts, 06:55:18.87 to 19.34
grep -n 'garage_tracker.*AGV a2 pose changed' nov10.log | grep -n '148'   # a2 into the bay at 17.50, out at 23.58
grep -n '0018D7D0CB00.*Failed to apply' nov10.log                         # the three earlier failures of the job
```
