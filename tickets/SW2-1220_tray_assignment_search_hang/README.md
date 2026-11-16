# Scheduler hang: blocking-tray resolution cycles (ticket number not assigned; placeholder SW2-1220 / SW2-1220)

Found 2026-11-12/13 during the local nightly-style runs for PR #1061 (SW2-1215) and PR #1065 (SW2-1199).
Session notes with the run tables: `../SW2-1215_e82nd_drain_hang/README.md`.

## Status (2026-11-13)
- Not a Jira ticket yet. Draft: `ticket.md`. Nothing posted anywhere, nothing committed, nothing pushed.
- Local branch `jmg/SW2-1220/bound-blocking-tray-search` (from main `c555fb28`), all changes uncommitted:
  - `src/planner/scheduler/src/tray_assignment.cpp`: `GetTrayArrangement` + `seen_arrangements` in
    `Scheduler::ResolveBlockingTrays` (stop when a tray arrangement repeats).
  - `src/planner/scheduler/test/src/jobs/retrieve_job_tests.cpp`: `RetrieveJob.ReturnsWhenBlockingTraysCycle`.
  - New: `test/scenarios/initial_states/175_e82nd/five_retrieved_empty_t8_in_bay.yaml`,
    `test/scenarios/plan/retrieve_job/ReturnsWhenBlockingTraysCycle.yaml` (no `output:` yet: recording the reference
    output needs Jon's approval, `volley-in-container record-reference scheduler retrieve_job_tests
    RetrieveJob.ReturnsWhenBlockingTraysCycle`).
  - Copies: `out/prototype_fix.patch` (tracked files only), `scenarios/` (the two YAML files).
- To do with Jon: ticket number, rename folder and branch, record the reference output, clang-tidy after a commit,
  decide whether to fail the cycle (prototype) or resolve it, PR.

## Evidence
1. System run, #1061 + #1065: 175 E 82nd drain times out; after 5 retrievals the scheduler never answers
   (container `/tmp/nightly_local/pass2/175-e82nd/1_system_drain_garage/launch.log`). Reproduced
   (`/tmp/nightly_local/dbg/`). Stack of the spinning thread: `out/pass2_e82_drain_hang_backtrace.txt`
   (`Plan` -> `AssignTrays` -> `ResolveBlockingTrays` -> `FindBlockingTrayResolution` -> `ResolveBlockingTrays` ->
   `SingleSourceSearch`).
2. State at the hang, from `../SW2-1215_e82nd_drain_hang/scripts/replay_poses.py` on that log:
   `scenarios/five_retrieved_empty_t8_in_bay.yaml`.
3. Replay as a scenario test on main `c555fb28` alone (neither PR): spins past 60 s. So the defect is on main.
4. Temporary trace in the `while(!dest)` loop, main, 8 s (`out/unit_trace_main_8s.txt`): root t8 (nested call,
   2 immobile trays), blocker t10 moved `2@180` <-> `3@180`, 40,752 iterations, `required_moves` growing.
   A true infinite loop, not a wide search.
5. With the prototype on main: the test returns in 0.25 s, three jobs STATE_ERROR "Failed to find open space for
   blocking tray t11"; log "Blocking trays of t8 cycle: moving t10 to 3@180 repeats an earlier arrangement" (and
   2@180, and once for root t11). Scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`: 211 existing tests pass, only
   the new test fails (no recording).
6. System run, #1061 + #1065 + prototype (uncommitted overlay on the temp branch, full build): 175 E 82nd drain OK
   288 s, 8 retrievals, 0 "Max requeue", cycle detected 3 times (container `/tmp/nightly_local/fixall/`).
7. Per-site picture on 175 E 82nd: main and #1065 alone stall after 2 retrievals (SW2-1215); #1061 alone passes
   (282 s); #1061 + #1065 hangs; #1061 + #1065 + prototype passes (288 s).

## Design notes
- Why a repeated arrangement is a sound stop: the loop's inputs are `working_state` and a constant request; the only
  thing each iteration changes is tray poses (planned `TrayMove`s with tray id and destination). Same arrangement,
  same next move.
- Cost: one `std::vector` of (tray, node, heading) per iteration, kept in a `std::set`; iterations are few in
  normal plans.
- Alternatives not taken: a fixed iteration cap (arbitrary number, would still burn time); forbidding a blocking
  tray from returning to a node it left (may resolve the case instead of failing it; bigger behaviour change, to
  discuss).

## Pass 4: #1061 + #1065 + prototype, all seven groups (2026-11-13)

14 of 14 pass. Logs in the container: `/tmp/nightly_local/pass4/`.

| Site | Fill s | Drain s | Notes |
|---|---|---|---|
| 175 E 82nd | 330 | 291 | cycle check fired 3 times; 8 of 8 retrieved |
| Pecos showcase | 448 | 368 | same-node 0 |
| Pecos eng | 107 | 62 | |
| Pecos QA | 174 | 106 | |
| Pecos combined | 250 | 206 | |
| 38 Gramercy | 321 | 160 | "Cannot find path" fill 4, drain 28 (same as pass 2) |
| 550 W 21st | 728 | 360 | |

The cycle check fired in no other test. Times match passes 1 to 3 within a few seconds.

After pass 4 the #1061 and #1065 overlays were removed. `jmg/SW2-1220/bound-blocking-tray-search` now holds only the
prototype and its test, uncommitted, rebuilt. Scheduler suite with `SCHEDULER_CHECK_RECORDINGS=1`: 211 existing tests
pass; `RetrieveJob.ReturnsWhenBlockingTraysCycle` fails only for "No recorded output" (recording waits for approval).

## Reference output recorded (2026-11-13, approved by Jon)

`RetrieveJob.ReturnsWhenBlockingTraysCycle` now has its `output:` block: `success: true`, three RETRIEVE jobs in
`STATE_ERROR`, note "Failed to find open space for blocking tray t11". Scheduler suite with
`SCHEDULER_CHECK_RECORDINGS=1`: 212 tests, 0 failures. Still uncommitted; tidy not run. `scenarios/` here holds the
recorded copy.

## Committed (2026-11-13, approved by Jon)

`524b1fe3 fix(scheduler): stop the blocking-tray search when tray arrangements repeat` on local branch
`jmg/SW2-1220/bound-blocking-tray-search` (parent `c555fb28`). Four files. Hooks and commitlint passed; clang-tidy on
the commit: 0 findings. Not pushed. `out/prototype_fix.patch` is now this commit as a format-patch.

Open: ticket number (rename this folder and the branch), push and PR by Jon, merge order with #1061 and #1065.

## Tuple replaced by a struct (2026-11-13, Jon's review; uncommitted on top of `524b1fe3`)

Jon: no `std::tuple` in the solution; use a struct with designated initializers. `TrayArrangement` is now
`std::vector<TrayPlacement>`, `TrayPlacement {tray_id, node_id, heading}` with a defaulted `operator<=>`, filled with
`{.tray_id = ..., .node_id = ..., .heading = ...}`. Scheduler builds with 0 warnings; 212 tests, 0 failures with
`SCHEDULER_CHECK_RECORDINGS=1`. Amended with approval: the commit is now `ea1c8c6a` (replaces `524b1fe3`); hooks passed, clang-tidy 0 findings; `out/prototype_fix.patch` refreshed. Not pushed. Not rerun in system tests
(behaviour unchanged: same key fields, same ordering).

Ticket draft: issue links to SW2-1215, SW2-1199 (and SW2-905, to confirm) added, plus ticket links in the body.

## Ticket created, branch renamed (2026-11-13, on Jon's instruction)

- Jira: SW2-1220 created (Bug, High, parent SW2-1067, label Scheduler_and_Dispatcher, assignee Jon, Time of
  Occurrence 2026-11-12 21:35 PST, approximate). Links read back: Relates SW2-1215, Relates SW2-1199. SW2-905 not linked.
- Branch renamed to `jmg/SW2-1220/bound-blocking-tray-search` (commit `ea1c8c6a`); this folder renamed.
- `git push` is denied to Claude by the permission settings, so the branch is not pushed and the draft PR is not
  created. `pr_body.md` is the PR body ready for `gh pr create --draft --body-file`.

## PR opened (2026-11-13)

Jon pushed the branch; draft PR #1066 created: https://github.com/VolleyAutomation/volley/pull/1066 (`ea1c8c6a`,
base `main`). Body = `pr_body.md`; "CI passes" unticked until CI finishes.

## PR descriptions updated with merge order (2026-11-13, approved by Jon)

#1061 and #1065 bodies now carry a "Merge order" section (1. #1066, 2. #1061, 3. #1065; "PR#1066 goes first: without
it, the 175 E 82nd drain hangs once the other two are both merged.") and Testing lines for the three-PR run. #1065's
two open boxes were replaced by ticked, reworded lines (Showcase on this commit; all seven groups with #1061 + #1066).
All boxes on #1061 and #1065 are ticked. #1066: only "CI passes" is open, CI still running; Auto-fix is on for #1066
(no comments or replies to be posted by Claude).

## Open for review (2026-11-13)

- #1066, #1061, #1065 taken out of draft on Jon's instruction. Reviewers requested on all three: volleydambrosio (Dan),
  volleypvancamp (Paula), volleyjlessner (Jon L). `gh pr edit --add-reviewer` fails on this repo (Projects classic);
  use `gh api repos/VolleyAutomation/volley/pulls/<n>/requested_reviewers -X POST -f 'reviewers[]=<login>'`.
- #1066 CI green after rerunning one cancelled runner job (infra flake); "CI passes" ticked. All boxes on all three
  PRs are ticked. Greptile: no actionable issues. Slack review request: Jon pastes `slack_review_request.md` himself.

## Review comment from Paula on #1066 (2026-11-13) — not replied to; Jon replies

Paula (volleypvancamp): the change makes sense; wants Jon L and Dan to look too. Observation: the scheduler unit-test
job is slow (>6 min) against 2-3 min for the other matrix groups; asks for a ticket to split or speed up the
scheduler tests. No code change requested.

Facts: #1066 CI run 43436049446: scheduler job 378 s; next slowest common_ros 221 s, central 198 s; the rest
155-196 s. This PR's new test takes 0.22 s. No ticket created (needs Jon's go-ahead).

Follow-up: Paula's point is already investigated in `investigations/scheduler_ci_test_time/README.md` (2026-11-11):
step up on 2026-10-29 with #1007 (SW2-1126); ~94% of the time is loading the 294 MB `275_sunrise_b` collision table
~15 times per run; slow runners multiply it by ~1.75. No Jira ticket or ticket draft for it was found (notes repo,
that session's transcript, Jira search). Reply and ticket text redrafted from that write-up; nothing posted/created.
SW2-1222 created for the scheduler test time (see `investigations/scheduler_ci_test_time/ticket.md`). Reply to Paula
still to be posted by Jon.

## Review comment from Dan on #1066 (2026-11-13), tray_assignment.cpp:680 — not replied to; Jon replies

Dan (volleydambrosio): `resolution_opt` is dereferenced several times after the `has_value` check; asks for
`auto& resolution = resolution_opt.value();` after the check and `resolution.` in place of `resolution_opt->` below.
Four of the affected lines predate this PR; one (the cycle LOG_ERROR) is new.

Prepared, NOT applied: `out/dan_named_reference.patch` (against `ea1c8c6a`, made from `git show` of the PR branch).
Not built or tested: the workspace checkout was on `jmg/SW2-1171/motion-failure-reasons` when the comment arrived, so
it was left alone. To do once the checkout is on the SW2-1220 branch: apply, build, scheduler tests with
`SCHEDULER_CHECK_RECORDINGS=1`, tidy after commit (needs Jon's approval), Jon pushes.
Update: Jon had the checkout switched to `jmg/SW2-1220/bound-blocking-tray-search`; Dan's patch applied (uncommitted
on `ea1c8c6a`), full `poe build` OK (warning count not captured: only the tail of the output was logged), scheduler 212 tests, 0 failures with
`SCHEDULER_CHECK_RECORDINGS=1`. Waiting for commit approval; then tidy, Jon pushes and posts the reply.
Amended with Jon's approval: commit is now `a36420c3` (replaces `ea1c8c6a`, which is what origin still has). Hooks
passed, clang-tidy 0 findings. Needs Jon's force-push, then his reply to Dan on the thread.
Jon force-pushed `a36420c3`. Replies posted by Claude on Jon's explicit "ok, post" (2026-11-13), text as in
`pr_1066_replies.md`: to Dan on his thread (discussion_r4565905208), to Paula as a PR comment
(issuecomment-6858815244). Dan's thread not resolved (left to Dan/Jon).

## Comment removal requested by Jon (2026-11-13) — prepared, not applied

Jon: remove "// The search depends only on where the trays stand, so a repeated arrangement would repeat forever."
(reads as context bleed). `out/remove_comment.patch` (against `a36420c3`) deletes that one line. Not applied: the
checkout moved to the SW2-1215 branch for the #1061 test. Apply, amend with approval, tidy, Jon force-pushes.
Update: checkout back on the SW2-1220 branch; comment removal applied (uncommitted on `a36420c3`), full build OK,
scheduler 212 tests, 0 failures with recordings. Waiting for approval to amend.
Amended with Jon's approval: commit is now `52e62e4c` (comment removed; replaces `a36420c3`, which origin still has). Hooks passed; tidy result above in session. Needs Jon's force-push.
#1066 CI on 52e62e4c: build/workspace runner cancelled after a successful colcon build ("The operation was canceled" at sccache statistics), so tests were skipped and coverage/report failed for lack of data. Infra flake; failed jobs rerun 2026-11-13.
#1066 CI on 52e62e4c, second flake: scheduler unit-test job cancelled at 'Upload collision table cache' (runner lost); failed job rerun again 2026-11-13.
