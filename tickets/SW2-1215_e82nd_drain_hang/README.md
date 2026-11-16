# SW2-1215: 175 E 82nd drain hang (Nov 11 nightly)

https://volleyautomation.atlassian.net/browse/SW2-1215

| File | What |
|---|---|
| `ticket.md` | SW2-1215's description as drafted (the live one in Jira also has the three images inline) |
| `comment_SW2-1199.md` | Comment for SW2-1199 (Showcase nightly failure, method and findings) |
| `comment_SW2-1210.md` | Comment for SW2-1210 (how it relates to SW2-1199) |
| `figures/01_drain_states.svg`, `.png` | The layout with every node labelled, the start, the stall on `649f95cf`, and the end of a passing run on `1c5b0473` |
| `figures/02_stall_state.svg`, `.png` | The stall on `649f95cf`, annotated: free nodes, the blocked route, payload sizes |
| `figures/03_plan_divergence.svg`, `.png` | The shared state at 19 s, each build's next path, and where each plan ends |
| `scripts/build_figure.py` | Draws the figures to scale (trays, AGVs and stall windows from the volley repo, heading convention from plan_viewer) |
| `scripts/replay_poses.py` | Replays a garage_tracker pose log: retrieve order (`--events`) and the state at a marker line (`--stop`) |
| `scripts/extract_plans.py` | Lists the dispatcher's planning requests, their outcomes and the planned tray moves with paths (`--paths`) |
| `scripts/md_to_adf.py`, `scripts/adf_preview.py` | Convert a draft to Jira's ADF for acli, and preview it as HTML with its links listed |
| `out/` | The ADF files that were posted and what Jira stored, for comparison |

Rebuild all figures, SVG and PNG (the PNGs through headless Chrome at 1.5x, for Jira); it prints each file and
fails on overlapping labels:

```
python3 scripts/build_figure.py
```

## Status (2026-11-11)

- Reproduced locally: fails on `649f95cf`, passes on `1c5b0473`.
- `58e9aa5a` (#1036 alone on `1c5b0473`) fails the same way: #1036 is the cause.
- Posted 2026-11-11:
  - SW2-1215 created (Bug, High, parent SW2-1067, label Scheduler_and_Dispatcher); images added by Jon;
    Cause paragraph about #1036's scope updated afterwards.
  - Links: SW2-1215 is caused by SW2-905; relates to SW2-1199.
  - Comments on SW2-1199 (`comment_SW2-1199.md`) and SW2-1210 (`comment_SW2-1210.md`).
- Open: which of #1036's three tray-assignment changes makes t11's plan pass the pre-motion check.

## Status (2026-11-12)

- Fix on branch `jmg/SW2-1215/retrieve-tray-putaway-check` (`229f98e0`, not pushed); see `review_codex_69c121a1.md`.
- SW2-1215 description updated in Jira from `ticket.md`: Issue sentence ("every retrieve"), Cause rewritten for
  readers new to the scheduler, "Proposed fix" replaced by Fix / Known limits / Follow-up / Tests. The three images
  were kept. Before, posted and stored ADF: `out/SW2-1215_before_edit_2.json`, `out/SW2-1215_patched_2.adf.json`,
  `out/SW2-1215_after_edit_2.json`.
- Figure 02's caption now says "for every retrieve" (`scripts/build_figure.py`, figures rebuilt; only
  `02_stall_state` changed). Still to do: replace the image in the Jira web page with `figures/02_stall_state.png`.
- The earlier open question (which of #1036's three changes matters) is still open.
- Issue paragraph 2 reworded and posted (payload wording, insert exception last, no "has not been run" remark):
  `out/SW2-1215_before_edit_3.json`, `out/SW2-1215_patched_3.adf.json`, `out/SW2-1215_after_edit_3.json`.

## Deferred to tonight (2026-11-12, after work), on PR #1061 commit 6103972c

Agreed with Jon: run the nightly's other six site groups locally, one after another (est. 1.5 to 2 h), plus the
Pecos cost measurement. Commands are the nightly's (`.github/workflows/.call-site-scenario-tests.yml`), in the
devcontainer after `poe build` and `source install/setup.bash`, each as
`launch_test src/system_tests/tests/system_<fill|drain>_garage.py <args>`:

| Group | Args |
|---|---|
| Pecos eng | `layout:=5675_pecos_sandbox_eng n_agvs:=1 real_time_factor:=10` |
| Pecos QA | `layout:=5675_pecos_sandbox_qa n_agvs:=1 real_time_factor:=10` |
| Pecos combined | `layout:=5675_pecos_combined n_agvs:=2 real_time_factor:=10` |
| Pecos showcase | `layout:=5675_pecos_showcase n_agvs:=3 real_time_factor:=20` |
| 550 W 21st | `layout:=550_w21st n_agvs:=1 real_time_factor:=20` (check the workflow for its extra settings, lines 81-87) |
| 38 Gramercy | `layout:=38_gramercy n_agvs:=3 real_time_factor:=20` |

For each run record: test result, count of "max requeue retries", count of "No repark destination" (a rejection on
a site other than E 82nd would be the first sign of a false rejection). Showcase has a known unrelated flake
(SW2-1199: idle AGV left in bay 148).
- Pecos cost: needs a temporary timer around `CheckRetrievedTraysCanLeaveBays`; do not commit it.
- 175 E 82nd fill and drain on 6103972c: started in the afternoon; result to be added here.
- After these: tick the PR's Testing boxes, then the root-cause experiment (which of #1036's three rules).

## 175 E 82nd fill and drain, afternoon run 2026-11-12: INVALID (stale mixed build)
- Fill: OK. Drain: timed out at 900 s, 0 dropped retrieves, the check rejected the t9+t11 request once (2 job
  lines), then many "Failed to find open space for blocking tray t<N>" and "Pre-motion planning sanity check
  failed: Invalid destination" failures. Log in the container: `/tmp/e82_drain_6103972c.log`.
- Not a valid result: `volley-in-container build system_tests` builds only 14 packages (no sim, central or
  scheduler). The run used sim libraries built 2026-11-11 21:50 UTC (before #1031 changed the plan request
  message), a central library built 18:25 UTC on the SW2-1190 tree, and the scheduler from the PR commit.
  The dispatcher also logged "Consistency report inconsistent" at start.
- Lesson: before a system test, build every package (the nightly's `poe build`), not `--packages-up-to system_tests`.
- To redo: full build on the current branch tip, then fill and drain again. Not started: the checkout has
  uncommitted work that is not Claude's (retrieve_job_tests.cpp modified, new `initial_states/5675_pecos_showcase/`),
  and the branch was rebased onto main 4e985683 (tip 3bec8f8b) by someone else at 19:39 UTC.
- Jon 2026-11-12: wait for tonight. Tonight's order: confirm the checkout is free, full build of every package on
  the branch tip, 175 E 82nd fill and drain first, then the other six sites, then the Pecos cost measurement.

## 2026-11-12 afternoon: free functions, CI cost, compatibility with SW2-1199
- Checkout freed by Jon; switched to `jmg/SW2-1215/retrieve-tray-putaway-check` (local tip `d6b1bbe1`, rebased by
  someone else onto main `c555fb28`; origin still at `3bec8f8b`, so local and remote diverge until Jon force-pushes).
- Functional-style follow-up, NOT committed (waiting for Jon's approval), 3 files:
  - `CheckRetrievedTraysCanLeaveBays(const Scheduler&, const PlanContext&, const DiscreteGarageState&)` is now a
    free function, declared after the class in `scheduler.hpp`, defined in `job_expansion.cpp`.
  - `FindStrandedRetrievedTray` and the new `CheckRetrievedTraysCanLeaveBaysFrom(scheduler, ctx, start_state)` are
    file-local (anonymous namespace). They use only `Scheduler`'s public `ResolveBlockingTrays` and `GetLayout`.
  - The two-pass loop with a mutable `failure` string is gone: pass on the reserved state, else return the
    unreserved state's result. Same behaviour, except an (unreachable) apply failure on the reserved state now falls
    through to the unreserved pass instead of rejecting.
  - Scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`: 213 tests, 0 failures. Tidy not run yet (lints commits only).
- CI cost: the two new tests take 0.20 s + 0.025 s; suite about 102 s before and after. Temporary timer around the
  check over the whole suite (removed): 168 calls, 1.9 ms total, median 1 us, p95 24 us, max 0.43 ms. Not measured
  on Pecos in a system test. No new CI job or system test.
- Compatibility with SW2-1199 (`9a174e04`, branch `jmg/SW2-1199/idle-agv-under-tray`): one textual conflict,
  `retrieve_job_tests.cpp` (both add tests before `Deterministic`; keep both). Trial: its commit applied on this
  tree, suite with recordings checked: 214 tests, 0 failures. Trial reverted. Site tests not run together.
  Sent to the SW2-1199 session with three questions (its CI cost, other re-recordings, merge order); no answer yet.
- Still open: the full build + site fill/drain runs, root-cause experiment, PR Testing boxes.
- SW2-1199 session answered (PR #1065, commit `9a174e04`): adds about 2.7 s locally (est. 5 s on a PR runner; its
  CI factor is an estimate), no new job or system test; only existing recording changed is
  `plan/move_job/TwoTrayMovesWithAgvUnderOneTray.yaml`; merge order agreed: second to merge rebases and keeps both
  test blocks. It noted `RetrieveJob.Deterministic` plans every `plan/retrieve_job/` YAML twice, so my two scenarios
  cost roughly another 0.45 s there (2 x 0.23 s) on top of the 0.23 s reported.
- Jon approved ("Yes, amend"): free-function change amended, local tip `4ced1eb6` on main `c555fb28`; commit
  message unchanged (still accurate). clang-tidy: 0 findings. Not pushed: origin is at `3bec8f8b`, Jon force-pushes.
- PR #1061 head is `4ced1eb6` (Jon pushed). Drafting a "Scope" block above "Known limits"; not posted, waiting for Jon.
- SW2-1199 session on scope: #1065 changes AGV assignment only. Its body says a "tray-destination failure in very
  large requests" is tracked in SW2-1215, but SW2-1215 does not mention it yet ("Pre-motion planning sanity check
  failed: Invalid destination for TRAY_MOVE ... Cannot find path", 17 and 21 queued retrieves + REBALANCE_GARAGE,
  Nov 10 Showcase drain; scenarios in `tickets/SW2-1199_idle_agv_blocks_arrival/repro/scenarios/` Nov10A, Nov10C).
  Jon's call whether to add it to SW2-1215. No ticket for requeue spacing (Jon: hold off on new tickets); idle AGV
  in the way is closest to SW2-1210.
- Showcase wording: failed once (Nov 10) for a separate reason (SW2-1199); #1065 addresses it, not verified by a
  system run.
- Images: PR #1061 never had any. Jira still has the 3 media nodes and 3 attachments; render not checked (browser
  not signed in to Atlassian).
- Scope block posted to PR #1061 (read back; pr_description.md matches the live body).
- Jon: Scope replaces Known limits. Known limits removed from PR #1061 (read back); the limits remain in the Jira ticket and the review notes.
- Jon: removed from the PR Scope the combined-tests/conflict sentence and the '#1036 not isolated' bullet (read back).
- PR #1061: third Scope bullet removed and Why reworded (contained change; destination-selection work is the SW2-1215 follow-up); read back.

## Test plan for tonight (2026-11-12), proposed to Jon, not started
- PR #1061 CI on `4ced1eb6`: 40 checks pass, 2 skipped. Last nightly (Nov 12, main `31b0b28f`): 6 groups pass, only
  175 E 82nd fails. The nightly workflow uses image `volley:sim-latest` (main), so dispatching it on a branch does
  not test the branch: runs must be local.
- Pass 1: branch tip alone, full `poe build`, 7 groups as in `.call-site-scenario-tests.yml`, commands as in
  `.github/actions/system-tests-group`. Pass 2: same tree + SW2-1199 commit `9a174e04` as an uncommitted overlay.
  Then the Pecos combined cost measurement (temporary timer, reverted). Logs in the container: `/tmp/nightly_local/`.
- Failure rule: classify by log signature; SW2-1199 signature + passes in pass 2 = "needs #1065"; put-away rejection
  on another site followed by a hang or drops = #1061 regression; otherwise one rerun on main's build.
- Proposal sent to the SW2-1199 session with 4 questions; checkout currently on `jmg/SW2-1171` (another session).
- SW2-1199 session agreed to the two passes and asked for a pass 3: #1065 (`9a174e04`) alone, Showcase fill+drain
  only; if time allows, Showcase drain x3 in passes 2 and 3. It will not build or run tonight.
- Extra counts per Showcase run (launch_test log, ANSI codes present): "is on the same node as a" (mis-assignment,
  expected near 0 with #1065); `grep 'no scheduled departure' | grep -vc 'tray-move destination arrival infeasible'`
  (the SW2-1199 failure; lines with "tray-move destination arrival infeasible" are a pre-existing fill-phase case);
  "Pre-motion planning sanity check failed" with "Cannot find path"; "Max requeue retries exceeded".
  Main baselines (CI Showcase job): Nov 10 fail: same-node 118, idle 58 (32 fill-phase), Cannot find path 3, max
  requeue 1. Nov 12 pass: same-node 147, idle 18 (all fill-phase), 0, 0.
- Overlay revert must also delete the two new untracked files #1065 adds (`git apply -R` does this).

## Local site runs, evening 2026-11-12 (checkout freed by Jon)
- Full `poe build` on `4ced1eb6` (39 packages). Runner: container `/tmp/nightly_local/run_one.sh` (mirrors
  `.github/actions/system-tests-group`), results in `/tmp/nightly_local/results.tsv`, logs under
  `/tmp/nightly_local/<pass>/<group>/<idx>_system_<kind>_garage/launch.log`.
- Pass 1 (PR #1061 alone), 175 E 82nd: fill OK 331 s; drain OK 282 s (junit: 1 test, 0 failures each). Drain log:
  0 "Max requeue retries exceeded"; the check rejected the t9+t11 request once (2 "No repark destination" job
  lines); 8 "Pre-motion planning sanity check failed ... Cannot find path" lines and 102 "Failed to find open space"
  lines, all recovered by replanning (not yet compared with main's passing build).
- Pass 1 other six groups: running.
- E 82nd drain log noise vs main's last passing nightly (Nov 10, `1c5b0473`, CI job 129674806427, drain part of
  the log): main 300 s, "Failed to find open space" 190, sanity-check "Cannot find path" 26, "Failed to plan
  RETRIEVE job" 7, max requeue 0. Tonight on `4ced1eb6` (local): 282 s, 102, 8, 4, 0. The noise predates the PR.
  Caveat: CI vs local machine, and `1c5b0473` is before #1036.
- Pass 1 complete (PR #1061 alone, `4ced1eb6`, local): all 14 tests pass (junit 1 test, 0 failures each), 0 "Max
  requeue retries exceeded" everywhere, check rejections only on E 82nd (1 request).
  Times fill/drain (s): E 82nd 331/282, Pecos eng 107/62, QA 175/105, combined 280/206, Gramercy 302/158,
  Showcase 432/394, 550 W 21st 727/360.
  Log notes: Gramercy drain 22 sanity-check "Cannot find path" (main Nov 12 nightly: 12, 163 s); Showcase drain 103
  "is on the same node as a" (main baselines 118, 147), idle 0, nopath 0.
- PR #1061 Testing boxes updated from pass 1 (read back): E 82nd fill+drain on this commit, other six groups, CI
  passes (40 pass, 2 skipped) ticked; the Pecos cost box is still open. `pr_description.md` matches the live body.
- Pass 2 started: SW2-1199 `9a174e04` applied as an uncommitted overlay (both test blocks kept), full `poe build`,
  then 7 groups with the Showcase drain three times (`pass2`, tags `_r2`, `_r3`).

## Pass 2 finding: 175 E 82nd drain HANGS with both fixes (#1061 + #1065 overlay), 2026-11-13 ~04:45 UTC
- Pass 2 E 82nd: fill OK 330 s; drain FAILED, timeout at 1200 s (junit failure, "AssertionError: False is not true").
- Not the SW2-1215 stall: 0 dropped retrieves, the check rejected t9+t11 once as in pass 1. Five payloads were
  retrieved (t9, t6, t12, t4, t8; pass 1 order differs because AGV assignment differs). After the 5th, at ~107 s,
  the dispatcher sent a plan request (UponActiveJobsEmpty) and the scheduler never answered: last scheduler line
  "tray 10 remains stashed on 3@180: no eligible AGV found to relocate from destination 8@90", no
  PlanClientCallback afterwards, and sim-central had to be SIGKILLed at shutdown.
- Reproduced on a second run (domain 50, `/tmp/nightly_local/dbg/`): same point, one thread at 99.9 % CPU. Two gdb
  dumps 4 s apart (`out/pass2_e82_drain_hang_backtrace.txt`; full dumps in the container `/tmp/nightly_local/
  dbg_bt{1,2}.txt`): `Scheduler::Plan` (scheduler.cpp:194) -> `AssignTrays` (tray_assignment.cpp:285) ->
  `ResolveBlockingTrays` (:647) -> `FindBlockingTrayResolution` (:896, lambda :893) -> recursive
  `ResolveBlockingTrays` -> `SingleSourceSearch<BlockingTrayState, OpenSpaceSearchEnvironment>` ->
  `CollisionTable::Query`.
- So the scheduler spins in tray assignment's blocking-tray search. Neither PR's code is on the stack (not the
  put-away check, not agv_assignment.cpp); neither PR touches tray_assignment.cpp or the motion planner. It is main's
  code reached from a garage state that only the combined plans produce here. Not known: infinite loop or
  exponential search; whether main alone can reach it on another site.
- Consequence: with both PRs merged, the nightly E 82nd drain would time out again, for a different reason.
- Pass 2 continues with the other groups.
- SW2-1199 session on the hang (read-only code review, nothing run): never saw a spin in its Nov 10 sweeps.
  `ResolveBlockingTrays` (tray_assignment.cpp 616-679) has `while(!dest)` with no cap, and the recursion via
  `FindBlockingTrayResolution` (876-938) is bounded only by `immobile_trays` growing per level, with no memoisation:
  a cycle (especially with the tier-2 waypoint stash) or an exponential search are both possible. Hint already on
  main: retrieve_job_tests.cpp comment about 275_sunrise_b "makes the planner cycle".
  To tell loop from wide search: in gdb, print `required_moves.size()` in the outer `ResolveBlockingTrays` frame in
  two dumps. To place the bug: replay the hanging plan request as a scenario on main, #1061 alone, #1065 alone
  (its tooling: `tickets/SW2-1199_idle_agv_blocks_arrival/repro/state_to_yaml.py`). It offered to prepare the
  scenario files in the notes repo. Not started; Jon to decide.
- It also notes #1065 changes E 82nd AGV assignments from the first rounds, and that main breaks matching ties by
  pointer, so main's order can vary run to run (my two #1061-alone drains were both 282 s, though).
- Pass 2 complete (#1061 + #1065 overlay): 15 of 16 pass; only the E 82nd drain fails (the hang above).
  Times fill/drain (s): E 82nd 330/timeout, Showcase 447/349, 367, 368, Pecos eng 107/62, QA 175/105, combined
  274/215, Gramercy 321/166, 550 W 21st 726/(see results.tsv). Showcase "same node" 0 in all three drains (pass 1:
  103), idle 0, nopath 0, max requeue 0. Gramercy sanity "Cannot find path": fill 4, drain 28 (pass 1: 0 and 22;
  main Nov 12: drain 12).
- Overlay removed (tree clean), switched to `jmg/SW2-1199/idle-agv-under-tray` (`9a174e04`) for pass 3: full
  build, Showcase fill + drain x3, plus the E 82nd drain with #1065 alone (600 s limit) for the hang analysis.
- Hang state reconstructed with `scripts/replay_poses.py` from the pass 2 log: a1 on 1@0 under empty t8 (bay, state
  3), a2 on 8@90 under empty t4; t12 on 6, t9 on 9, t6 on 11 (all empty); t10 on 10 (payload 6), t11 on 12
  (payload 1), t13 on 13 (payload 8); P4 free. Drafted as
  `tickets/SW2-1220_tray_assignment_search_hang/scenarios/five_retrieved_empty_t8_in_bay.yaml`.
- Jon (before stepping away): after the passes, replay the hanging request as a scenario test, do the full
  analysis, prepare a ticket folder + markdown, a temp branch with a placeholder ticket number, and a prototype fix
  with tests. No commits, no Jira ticket, no posts without him.
- Pass 2 last test: 550 W 21st drain OK 357 s.
- Pass 3 complete (#1065 alone, `9a174e04`, clean tree, full build): Showcase fill OK 448 s; drains OK 367, 368,
  367 s; same-node 0, idle 0, nopath 0, max requeue 0 in all. Extra: 175 E 82nd drain with #1065 alone FAILED
  (600 s limit): the SW2-1215 stall (2 retrievals, "Failed to find open space for t11", 6 "Max requeue retries
  exceeded"), no spin. Summary: main and #1065 alone stall after 2 retrievals; #1061 alone passes; both together
  reach 5 retrievals and then spin in AssignTrays.
- Tables for passes 1-3 sent to the SW2-1199 session; it was told each time to keep off the repo.
- Running: cost measurement (temporary timer in scheduler.cpp on the PR branch, full build, Pecos combined fill +
  drain and Showcase drain under `/tmp/nightly_local/cost/`). The timer must be removed afterwards.
- Cost of the check (temporary timer, removed; tree clean again): Pecos combined fill 14 calls, <0.1 ms total;
  Pecos combined drain 2 calls, 0.2 ms total (max 178 us); Showcase drain 3 calls, 0.8 ms total (max 413 us).
  PR #1061's cost box ticked with these numbers (read back). All Testing boxes are now ticked.
  Side note: this Showcase drain on #1061 alone logged 28 "same node" lines (pass 1: 103), so that count varies
  between runs without #1065.
- Hang analysis done: defect is on main (infinite loop in `ResolveBlockingTrays`, t10 between W2 and W3). Prototype
  cycle check on local branch `jmg/SW2-1220/bound-blocking-tray-search`, uncommitted. With #1061 + #1065 + prototype
  the E 82nd drain passes (288 s). Details, evidence and ticket draft:
  `../SW2-1220_tray_assignment_search_hang/README.md` and `ticket.md`.
- Pass 4 done (2026-11-13): #1061 + #1065 + prototype, all seven groups, 14 of 14 pass; E 82nd drain 291 s, cycle check fired 3 times there and nowhere else. Table in `../SW2-1220_tray_assignment_search_hang/README.md`. Overlays removed afterwards.

## PR descriptions updated with merge order (2026-11-13, approved by Jon)

#1061 and #1065 bodies now carry a "Merge order" section (1. #1066, 2. #1061, 3. #1065; "PR#1066 goes first: without
it, the 175 E 82nd drain hangs once the other two are both merged.") and Testing lines for the three-PR run. #1065's
two open boxes were replaced by ticked, reworded lines (Showcase on this commit; all seven groups with #1061 + #1066).
All boxes on #1061 and #1065 are ticked. #1066: only "CI passes" is open, CI still running; Auto-fix is on for #1066
(no comments or replies to be posted by Claude).

## Reservation-fallback test (2026-11-13, after Greptile P2 on #1061) — uncommitted on `4ced1eb6`

Greptile: neither new scenario exercises the retry on `unreserved_state`. Jon: add the test.

- New `RetrieveJob.PlansRetrieveStrandedOnlyByAReservation` + `plan/retrieve_job/PlansRetrieveStrandedOnlyByAReservation.yaml`
  (recorded) + `initial_states/175_e82nd/car_stashed_on_w2_p4_free_e11_walled_in.yaml (renamed 2026-11-13 at Jon's request; uncommitted on 9b4e0a68)`.
- State: t9 (payload 3) on W2@180, a1 on W3, a2 under t12 on E12; t4 on P9, t6 P6, t8 P8, t10 E10, t12 E12, t13 P13.
  Free stalls: P4 and E11 (walled in by t8 and t12). Base schedule: a2 E12 -> P4, which disables nodes 12 and 4.
- Why this shape: a tray retrieved from a stall can always return to it, so the tray starts on a waypoint. With no
  free enabled stall the search falls back to a waypoint (first trial: dest 3@180, not stranded), so a second free
  but unreachable stall (E11) is needed for the reserved pass to fail.
- Verified with temporary debug output: reserved pass dest NONE (disabled 4, 12), unreserved pass dest 4@-90.
  With the fallback disabled the test fails ("No repark destination found for retrieved t9 from b1"); restored.
- Scheduler: 214 tests, 0 failures with `SCHEDULER_CHECK_RECORDINGS=1`; build 0 warnings. Not committed, no tidy.
Amended with Jon's approval: #1061 commit is now `5ba06f13` (replaces `4ced1eb6`, which origin still has); hooks
passed, clang-tidy 0 findings. Needs Jon's force-push. Open: commit message and PR body still say "two scenarios" /
213 tests (now three scenarios, 214 tests).

## Dan's review of #1061 (2026-11-13, four inline comments on job_expansion.cpp) — applied, uncommitted on `5ba06f13`

1. `FindStrandedRetrievedTray` (optional<string>) -> `CheckRetrievedTraysCanBeReparked` returning `stdx::Result`.
2. Missing payload -> `stdx::Unexpected` instead of skipping. 3. Missing tray -> `stdx::Unexpected`.
4. `payload_opt` / `tray_opt` / `bay_opt` with references bound by `.value()` (Dan's form).
A tray that does not end in a bay is still skipped. No new code comments (Jon's instruction). Full build OK,
scheduler 214 tests, 0 failures with `SCHEDULER_CHECK_RECORDINGS=1`. Waiting for Jon to review the diff; then
amend, tidy, force-push by Jon. Replies to Dan not posted.
Amended with Jon's approval: #1061 commit is now `9b4e0a68` with Dan's four changes (replaces `5ba06f13`, which origin still has). Hooks passed. Needs Jon's force-push; replies to Dan not posted.
Amended with Jon's approval: #1061 commit is now `2d9fcda3` (file rename folded in; replaces `9b4e0a68`; origin still has `5ba06f13`). Needs Jon's force-push.
Jon force-pushed 2d9fcda3. On his instruction (2026-11-13) Claude posted the four replies to Dan's threads on #1061 and updated the PR body (three scenarios, 214 tests). Greptile thread not replied to.
Greptile on #1061 (2026-11-13): second thread, "Reservations can hide stranded trays" (job_expansion.cpp:314): the
fallback uses the garage before committed actions, so a committed move into the last reachable stall is approved.
Known limit (see clean review 2026-11-12). On Jon's instruction Claude posted replies on both Greptile threads
(discussion_r4566719343, discussion_r4566719601) and added a comment on SW2-1215 describing the limit and a
possible fix (run the second check on the state after the in-progress actions).

## Three comments from Dan on #1061 that were missed (found 2026-11-13 when Jon asked)

Written 16:22-16:28 in a pending review, submitted 17:23; my time-filtered sweeps skipped them. Unanswered:
1. scheduler.hpp:361 (id 4565831098): "Nit: doxygen comment for the return?" on `CheckRetrievedTraysCanLeaveBays`.
2. job_expansion.cpp:41 (id 4565860863): assumes the `ComputeStateAfterPlannedEvents(ctx, state)` overload will be
   deprecated at some point. It was added by this PR for the check's second pass; 16 other callers use the one-arg form.
3. job_expansion.cpp:75 (id 4565898439): `GetBayRetrieveFloor(bay.id).value_or(0)` in `MakeTransitionToRetrieve`:
   should a missing floor be handled? The `value_or(0)` is on main at two call sites (lines 213 and 639); this PR
   only moved it into the helper.
No code changed for these yet; replies drafted in session, not posted. #1065 and #1066 have no unanswered threads.
Jon's decisions on the three missed comments: (1) add a doc comment; (2) reply only; (3) new Jira ticket + link in reply.
- (1) `///` doc comment added above `CheckRetrievedTraysCanLeaveBays` in scheduler.hpp (prose, header's existing
  style, no @return tags). 0 warnings, 214 tests pass with recordings. Uncommitted on `2d9fcda3`.
- (3) SW2-1233 "Handle a missing bay retrieve floor instead of defaulting to floor 0" created (Task, parent SW2-1067,
  relates SW2-1215). Covers job_expansion.cpp helper and dispatch.cpp:1318; asks first whether no-floors is valid.
- Replies drafted in `pr_1061_replies_round2.md`, not posted.
Amended with Jon's approval: #1061 commit is now `fa50e856` (doc comment added; replaces `2d9fcda3`, which origin still has). Needs Jon's force-push; three replies not posted.
Jon force-pushed fa50e856; on his instruction Claude posted the three round-2 replies to Dan on #1061 (2026-11-13).

## #1061 moved onto main after #1066 merged (2026-11-13)

#1066 merged (main `f6c92028`); #1061 then conflicted in `retrieve_job_tests.cpp` only. `volley-in-container` refuses
`git rebase` by design, so the same result was built with allowed commands: `git switch -C <branch> origin/main`,
`git checkout fa50e856 -- <8 files>`, the three tests inserted after `ReturnsWhenBlockingTraysCycle`, and a
`volley-in-container git commit` with the identical message. New commit `b183861b` (parent `f6c92028`); its diff to
the old `fa50e856` is exactly #1066's four files. Full build OK; scheduler 215 tests, 0 failures with recordings;
tidy result in session. Needs Jon's force-push. #1065 will need the same after #1061 merges.
#1061 merged 2026-11-13 (main `b3211d73`). #1065 redone on main as `348130d4`, see ../SW2-1199_idle_agv_blocks_arrival/README.md.

## Nightlies after the fixes merged (checked 2026-11-15)
- #1061 (SW2-1215), #1065 (SW2-1199) and #1066 (SW2-1220) merged on Nov 13. The Nov 14 and Nov 15 nightlies
  (96e125cb) pass all 7 fill and drain jobs.
- 175 E 82nd: 11 min, with the put-away check rejecting twice per run as expected. Showcase: 15–16 min, with 0
  "no scheduled departure" warnings (18–40 per run before) and no exhausted requeues.
- The Nov 13 run (c555fb28) predates the merges: 175 E 82nd failed (23 min).
