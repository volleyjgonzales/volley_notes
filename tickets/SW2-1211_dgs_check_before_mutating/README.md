# SW2-1211 — Check before mutating in DiscreteGarageState's event handlers

Status (2026-11-17): Phase 1 (read-only audit + proposal) done, waiting for Jon's go-ahead. Nothing changed in the repo.
Audited at `origin/main` = `c034ab8cf`.

The contract (`discrete_garage_state.hpp:55`): "State will not be mutated if the event cannot be applied".

## Commands behind the claims

```bash
git show origin/main:src/common_ros/src/discrete_garage_state.cpp | sed -n 850,1486p   # every handler
git show origin/main:src/central/src/garage_tracker.cpp | sed -n 188,270p              # AgvReportCallback
git show origin/main:src/central/src/garage_tracker.cpp | sed -n 835,858p              # RemoveTraySrvCallback
git show origin/main:src/central/include/central/garage_tracker.hpp | sed -n 117,155p  # ApplyAndPublishEvent(OrFault)
git grep -n "ApplyTo(" origin/main -- 'src/planner/*' ':!*/test/*'                     # planner callers
git grep -n "TrayPoseSetManually" origin/main -- 'src/planner/*'                       # (none: planner never emits it)
```

## Handler audit (`src/common_ros/src/discrete_garage_state.cpp` on main)

| Handler | Mutation before a check that can still fail | Later failing check | Reachable? |
|---|---|---|---|
| FaultStateChanged (850) | none | — | — |
| AgvExistenceChanged add (859) | none: `tray.agv_id` (885) and the AGV insert (888) come after the last check | — | — |
| AgvExistenceChanged remove (899) | none: erase (914) after match check; `erase != 1` cannot fail after `HasAgv` | — | — |
| AgvDisablednessChanged (926) | none | — | — |
| **AgvLiftChanged raise (950)** | `tray.agv_id`, `agv.tray_id` (958-959) for a matching tray, then the loop continues | "not parallel" (953) for a *later* tray on the same node | Only if two trays share the AGV's node; nothing in DGS forbids it (TrayExistence add and TrayPoseSetManually don't check node occupancy), but it is an invalid garage. |
| AgvLiftChanged lower (963) | none | — | — |
| **AgvPoseChanged (979)** | carried tray's `pose.node_id`/`pose.heading` (1003-1007) | "Two AGVs never share a node" (1011-1020) | Yes. GarageTracker `AgvReportCallback` (`garage_tracker.cpp:~228`) applies it with `ApplyAndPublishEventOrFault`; an AGV reporting a node another AGV holds faults the garage but leaves the tray moved with no event published. Worse on the next report: `is_reciprocal_to_agv` (1002) compares the already-moved tray heading with the old AGV heading, so a heading change flips an aligned tray to reciprocal (or back). Motion planner `chugg_common.cpp:331/407/501/528` ignores `ApplyTo` failures and keeps using the state. |
| AgvStateChanged (1028) | none | — | — |
| Bay* / Vecs* / Vrc* (1046-1249) | none | — | — |
| TrayExistenceChanged add (1252) | none: `agv.tray_id` (1280) after all AGV checks | — | — |
| **TrayExistenceChanged remove (1292)** | `agv.tray_id = 0` (1307) | payload check (1311), state-match check (1315) | Yes (the ticket): `RemoveTraySrvCallback` builds the event from the tray, so state-match passes, but a tray with a payload fails 1311 after 1307. Also scheduler `TrayMove::ApplyTo` (`schedule_events.cpp:163`) removes payload first, so it cannot hit it. |
| TrayDisablednessChanged (1332) | none | — | — |
| TrayPoseSetManually (1346) | none (the destination check returns before 1372; `break` after the first matching AGV) | — | — but see the stale-link bug below |
| PayloadExistenceChanged (1389) | none: `tray.payload_id` cleared (1463) then erase, which cannot fail after `HasPayload` | — | — |
| NodeDisablednessChanged (1473) | none | — | — |

### TrayPoseSetManually stale link (not a check-order bug)
Moving a tray off AGV A to a pose with no lifted AGV (same heading) clears `A.tray_id` (1380) but leaves
`tray.agv_id = A`. The tray then names an AGV that does not carry it. Reachable from GarageTracker's
`SetTrayPoseSrvCallback` and `CorrectVrcTrayPoses` (that one only moves trays with `agv_id == 0`, so not it).
The planner never emits this event.

Related, not proposed here (candidates for their own ticket):
- A lifted AGV at the destination node with the reciprocal heading is not linked (1365 compares heading exactly).
- Turning a tray 180° on its own lifted AGV fails with "already has tray" (its own).
- `AgvExistenceChanged` remove and `TrayPoseSetManually` use `operator[]` on `trays_`/`agvs_` (919, 1380), which would insert a default entry if the link pointed at a missing entity.
- `TrayExistenceChanged` remove error text says `a{}` with the event's AGV id for a tray mismatch (1317).

## Proposal

Fix style: reorder only. No copy-and-swap, no new locals beyond one id.

1. **TrayExistenceChanged remove**: keep the AGV lookup/check where it is, move `agv.tray_id = 0` after the
   state-match check (just before `trays_.erase`). Success result identical.
2. **AgvPoseChanged**: move the "Two AGVs never share a node" loop above the carried-tray update. Success result identical.
3. **AgvLiftChanged raise**: two passes over `trays_`: first check every tray on the AGV's node is parallel, then link.
   Keeps today's success result exactly (including the degenerate two-tray case), just with no failure after a write.
4. **TrayPoseSetManually** (optional, separate commit): set `tray.agv_id = 0` when the tray leaves its AGV and
   no lifted AGV receives it. This changes a successful result, but only the buggy case; planner never emits the
   event, so recordings cannot move. Alternative: own ticket.

Hash: `tray.agv_id` and `agv.tray_id` are hashed (`Hash()`), so fix 4 changes the hash of that buggy case only.

Risk for recordings: only through the motion-planner loops that ignore failures (above). A recorded schedule
whose events fail there would see different states after fixes 2/3. Guarded by `SCHEDULER_CHECK_RECORDINGS=1`.

## Tests (all in `src/common_ros/test/discrete_garage_state_tests.cpp`, no CMake change)

Each failing case snapshots `state.GetDiscreteGarageStateMessage()` before and `EXPECT_EQ`s it after.
- `RemoveTrayWithPayloadFromLiftedAgvLeavesStateUnchanged` (ticket regression): lifted AGV carrying a tray with a
  payload; removal event built like the tracker (`Reverse(GetAddEvent(tray))`); error mentions the payload; state
  unchanged, AGV still carries the tray.
- `RemoveTrayWithMismatchedEventLeavesStateUnchanged`: tray on lifted AGV, removal event with the wrong heading.
- `MoveAgvWithTrayOntoOccupiedNodeLeavesStateUnchanged`: carrying AGV moves onto another AGV's node.
- `RaiseAgvUnderNonParallelSecondTrayLeavesStateUnchanged`: two trays on the AGV's node, the higher id not parallel.
- (fix 4) `ManuallyMoveTrayOffAgvToEmptyNodeUnlinksIt`: tray and AGV both unlinked afterwards.

## Decisions
- 2026-11-17 Jon: "Yes, all four fixes" (TrayPoseSetManually fixed here, own commit). Branch `jmg/SW2-1211/check-before-mutating`
  from `origin/main` `c034ab8cf` (switched from a clean `jmg/SW2-1274/keep-manual-move-heading`).

## Phase 2 log
- Implemented as proposed; work left unstaged. Intended commit split:
  1. fixes 1-3 + the four `...LeavesStateUnchanged` tests;
  2. fix 4 + `ManuallyMoveTrayOffAgvToEmptyNodeUnlinksIt`.
- TrayPoseSetManually now finds the receiving AGV id in the check loop, then writes (old AGV unlinked, new AGV linked, `tray.agv_id = next_agv_id`).
- Tray removal uses `.at()` for the const lookups so no `operator[]` insert is possible.
- Build: `volley-in-container build common_ros central scheduler` → OK, 0 compiler warnings.
- Tests: `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test common_ros central scheduler scheduler_advanced_tests` → OK:
  common_ros 238 / central 222 / scheduler 147 / scheduler_advanced_tests 6, 0 failures; all five new tests `[ OK ]`.
  The env var is forwarded by `volley-in-container` (`-e`) and read by `scheduler/test/.../recording.hpp`, so recordings matched.
- Not done: tidy (runs on committed changes only; possible nit: unused `tray_id` binding in the first AgvLiftChanged loop).
  Not run: the regression test against the old code (by reading, it fails there: old code cleared `agv.tray_id` before the payload check).
- Jon: "one commit" → committed `5c5bb0314` in the container (hooks + commitlint passed), not pushed. `volley-in-container tidy` → OK, 0 findings (the unused binding was not flagged).

## Parent-session review of 5c5bb0314 (2026-11-17) and quality ideas
Review: correct, no blocker. Findings: (3) `if(trays_.erase(..) != 1) return ...` in tray removal now follows a write;
it can't fail after HasTray → plain `trays_.erase(...)`. (4) add a "rejected, state unchanged" test for TrayPoseSetManually's
destination-already-has-tray check (existing `ManuallyMoveTrayOnAgvToAnotherAgv` already asserts both link sides).
Error-precedence change in AgvPoseChanged (shared-node now wins over tray-not-found): mention in PR text.
Ideas: A dangling-link check + `.at()` in TrayPoseSetManually; B two wrong values in error texts (tray removal prints
`a{}`/agv_id for a tray; TrayPoseSetManually prints the *current* pose as the destination — verified on main 1368-1369);
C test helper `ExpectRejectedWithoutChange`; D more rejected-event tests (optional); E find-once lookups → follow-up after
SW2-1213 ("Name the failed action in DiscreteGarageState's event failure messages", To Do); F reciprocal/180° → own ticket.
My recommendation to Jon: 3, 4, A, B, C now; D optional; E/F not in this PR.
- Jon: "3, 4, A, B, C". Done, unstaged on top of 5c5bb0314:
  3 plain `trays_.erase`; A dangling-link error + `.at()` writes in TrayPoseSetManually (no test: a dangling link can't
  be built through the public API); B `t{}`/tray_id in the removal mismatch text, next pose in the "would be placed on" text;
  C `ExpectRejectedWithoutChange` helper (anonymous namespace in the test file), used by the four new tests;
  4 `ManuallyMoveTrayToAnotherAgvAndFailIfDestinationHasTray` now uses the helper and checks the text names `501@0`.
  No test asserted the old texts (`git grep "removal event did not match\|Failed to erase tray\|would be placed on" -- src`).
  Build OK, 0 warnings. Tests with SCHEDULER_CHECK_RECORDINGS=1: common_ros 238 / central 222 / scheduler 147 /
  scheduler_advanced_tests 6, 0 failures; all six touched tests `[ OK ]`. Jon: "Yes, fold in" → amended to `779c52129` (message mentions the dangling-link and error-text fixes; hooks +
  commitlint passed). `volley-in-container tidy` → 0 findings. Not pushed, no PR. Before a PR: rerun
  `gh pr diff <n> --name-only` for #1078 and #1060; PR text should note the AgvPoseChanged error-precedence change and
  out-of-scope items (E → after SW2-1213, F → own ticket).
- Jon: dense conditions → named `is_` booleans. Lift raise: `continue` for trays off the AGV's node, then
  `const bool is_tray_parallel_to_agv` (keeps IsAngleOrReciprocal off other trays); TrayPoseSetManually:
  `const bool is_tray_carrier_missing`. Build OK 0 warnings, common_ros 238 tests 0 failures.
  Jon: "Yes, fold in" → amended to `b54bf11f7` (hooks + commitlint passed), tidy 0 findings.
- Jon: "Push and draft PR" → overlap recheck: #1078 only common_ros CMakeLists/package.xml, #1060 only
  central/conversion/discrete_garage_state*; no overlap, merge-tree clean on c034ab8cf. Pushed
  `origin/jmg/SW2-1211/check-before-mutating`. PR text drafted in `PR.md` (next to this file).
- Jon: PR text → professional tone, # What / ### Scope / # Why / # Testing (no template file exists; that's his
  recent PRs' layout), What trimmed, out-of-scope bullet removed.
- Jon: "open the pr in draft mode, no reviewers" → https://github.com/VolleyAutomation/volley/pull/1079 (draft,
  0 reviewers, head b54bf11f7). At open: 0 CI checks reported yet; mergeStateStatus BEHIND main, mergeable.
- 2026-11-17 18:35 (reflog): branch rebased onto main 63a162f1b (#1078 merged) and pushed as `1b77e9ee6`, not by this
  session; `git range-diff` shows it identical to b54bf11f7. common_ros test count is now 226 (#1078 removed tests).
- 2026-11-18 Jon: decompose the tray-removal mismatch check. Four `is_<field>_mismatched` booleans used by the `if`
  and the message; message pieces lost their double spaces. Unstaged; common_ros build 0 warnings, 226 tests 0 failures,
  all SW2-1211 tests OK. Review requested from the parent session (options: helper, values in message, same in
  AGV/VRC/payload removal).
- Parent review: diff correct; proposes one early return per field (pose, agv_id, disabled) with event-vs-state values
  in each message (covers option b), at the cost of reporting only the first mismatch. No to helper (a); (c) left to
  SW2-1213 (note this handler's form there). If Jon wants all mismatches in one message, current diff is the right form.
  Jon: "One check per field" → three early returns (pose via `ConstructGaragePose` + `!=`, AGV id, disabled), each
  printing the event's value then the tray's. Equivalent to the old condition (GaragePose has only node_id + heading;
  ConstructGaragePose doesn't wrap). common_ros build 0 warnings, 226 tests 0 failures.
  Jon: "Fold in and push" → amended to `f4a8d7085` (body notes first-mismatch reporting; hooks + commitlint passed),
  force-pushed with lease over 1b77e9ee6; tidy 0 findings.   Jon: "Update description" → PR #1079 body (and PR.md) now describes the per-field tray-removal checks and the
  destination pose in TrayPoseSetManually's error. `gh pr edit` fails on the Projects (classic) GraphQL deprecation;
  used `gh api -X PATCH repos/VolleyAutomation/volley/pulls/1079 -F body=@<file>` instead, verified by reading it back.

## Reviews on #1079 (checked 2026-11-18, all threads via GraphQL `reviewThreads`, no time filter)
- PR is ready (not draft), head f4a8d7085. CI: 41 pass, 2 skipped, 0 failing. Review decision: REVIEW_REQUIRED.
- Greptile: 5/5, "No actionable issues found".
- volleyjlessner (COMMENTED, 1 unresolved thread, discrete_garage_state.cpp:1376): TrayPoseSetManually links a lifted
  AGV only on an exact heading match, while AgvLiftChanged (955) and both existence adds (881, 1279) accept
  `IsAngleOrReciprocal`; a tray set reciprocal onto a lifted AGV ends unlinked and the AGV's next move leaves it behind.
  Suggests node + IsAngleOrReciprocal with a reciprocal test, or a follow-up ticket. Verified: claim is correct
  (AgvPoseChanged only moves a tray if `agv.tray_id != 0`).
- Interaction: with reciprocal matching, turning a tray 180° on its own lifted AGV would match that AGV and hit
  "already has tray t<same>". Today that turn leaves the tray unlinked (no match → unlinked by fix 4). Fixing both:
  match node + IsAngleOrReciprocal and accept `agv.tray_id == event.tray_id`. Planner never emits this event →
  recordings unaffected. Changes the successful result of these two manual cases only (this is item F from Phase 1).
- My recommendation: fix here (this PR now owns the link/unlink logic), with tests for reciprocal placement and the
  180° turn on its own AGV. Reply drafted for Jon below; not posted.

- Jon: "Fix it here" → TrayPoseSetManually matches an AGV on node + `IsAngleOrReciprocal(agv.heading, heading_next)`
  (`is_agv_under_next_pose`) and only rejects a lifted AGV carrying *another* tray (`is_agv_carrying_another_tray`).
  Tests `ManuallyMoveTrayReciprocalOntoLiftedAgvLinksIt` (also moves the AGV and checks the tray follows at 180) and
  `ManuallyTurnTrayOnItsOwnAgvKeepsLink`. Unstaged on f4a8d7085; build 0 warnings; SCHEDULER_CHECK_RECORDINGS=1 tests: common_ros 228 / central 222 /
  scheduler 147 / scheduler_advanced_tests 6, 0 failures; both new tests OK. Jon asked what `is_agv_under_next_pose`
  means; suggested renaming to `is_agv_aligned_at_tray_destination`.
  Jon: "is_agv_aligned_at_tray_destination, then fold" → renamed, common_ros 228/0, amended to `88c1bc0c1` (message adds
  the reciprocal link and turn-on-own-AGV), hooks + commitlint passed, tidy 0 findings. Not pushed yet (remote f4a8d7085).
  PR body doesn't mention the reciprocal linking yet. #1079 APPROVED + CI green on f4a8d7085 at this point.
- Jon: nearby tech debt before pushing? Asked the parent session to rank: (1) operator[] at AgvExistence remove 919;
  (2) AgvExistence add doesn't reject a tray already carried by another AGV; (3) TrayPoseSetManually onto a lifted
  perpendicular AGV leaves it unlinked silently; (4) AgvLiftChanged raise with two trays on a node; (5) double lookups
  (after SW2-1213).
- Parent ranking: take (1) — `HasTray` check before `agvs_.erase`, `.at()` write, plain `agvs_.erase` (can't fail after
  HasAgv); a dangling link today inserts a phantom tray. Take (2) — reject AGV add onto a tray with `agv_id != 0`;
  `IsAngleOrReciprocal(GaragePose, GaragePose)` already checks the node (verified, pose_utils.hpp:28-30). One test each;
  PR text must say (2) is a newly rejected event. Follow-up ticket for (3), (4) and its (6): AGV add doesn't check the
  node is free of another AGV — "DiscreteGarageState: enforce node occupancy and carrier invariants on add and
  manual-set events"; (3) is the operator's correction tool, so rejecting needs Jon/Jon L's decision. Leave (5); (7) AGV
  removal's dense six-ternary message → add a line to SW2-1213. Then rerun 4 packages + recordings + tidy, update PR
  text, draft the follow-up ticket in the notes (don't create it).
- Jon: "add 1, 2, and AGV removal's error message refactor". Done, unstaged on 88c1bc0c1:
  AGV add rejects a tray another AGV carries ("a{} has t{} but a{} already carries it");
  AGV removal: five per-field checks (state, pose via ConstructGaragePose, lift, tray, disabled), then
  `is_carried_tray_missing` check, plain `agvs_.erase`, `trays_.at(...)` write.
  Tests: `AddAgvUnderTrayCarriedByAnotherAgvLeavesStateUnchanged`,
  `RemoveAgvWithMismatchedEventNamesTheFieldAndLeavesStateUnchanged`. No test for the dangling AGV→tray link: not
  constructible through the public API (Set zeroes AGV tray ids; every handler keeps both sides in sync).
  Build 0 warnings. SCHEDULER_CHECK_RECORDINGS=1 tests: common_ros 230 / central 222 / scheduler 147 /
  scheduler_advanced_tests 6, 0 failures; both new tests OK.
  Jon: "Fold in, force-push, update the PR text" (no re-review request) → amended to `507d152c4` (hooks + commitlint
  passed), tidy 0 findings, force-pushed with lease over f4a8d7085, PR body (and PR.md) rewritten for the reciprocal
  linking, the AGV add rejection, the AGV removal checks and the new tests; verified by reading it back.
  Follow-up ticket + SW2-1213 line drafted in `followup_ticket.md` (not created).

Reply, revised with Jon word by word; Jon: "ok, post" → posted 2026-11-18 as a reply on the review thread
(comment 4617533238, https://github.com/VolleyAutomation/volley/pull/1079#discussion_r4617533238). Thread not resolved.

Slack draft to Jon L (not sent):
> Hi Jon, [PR#1079: [SW2-1211] Check before mutating in DiscreteGarageState's event handlers](https://github.com/VolleyAutomation/volley/pull/1079)
> is ready for another look. I addressed your reciprocal-linking comment and added two small AGV link checks; details
> are on the thread.
> Thanks for catching this. Fixed: the destination AGV is now matched on the node and `IsAngleOrReciprocal`, consistent
> with the other handlers. The match also accepts the AGV that already carries the tray, so rotating a tray 180° on its
> own AGV keeps the link rather than failing with "already has tray". This is covered by
> `ManuallyMoveTrayReciprocalOntoLiftedAgvLinksIt`, which also moves the AGV and verifies that the tray moves with it,
> and by `ManuallyTurnTrayOnItsOwnAgvKeepsLink`.
>
> In addition, the AGV add and removal handlers now enforce the same link consistency: adding an AGV under a tray
> carried by another AGV is rejected, and removing an AGV whose tray does not exist no longer inserts an empty tray.

## 2026-11-18 PR check (head 9bcf7f662)

- Head 9bcf7f662 (17:21Z) is a rebase of 507d152c4 onto main 38dfe352a; DGS source and tests are byte-identical.
- volleyjlessner: no new comments since our reply (thread 4617074056, now outdated, unresolved). His earlier review is DISMISSED; decision REVIEW_REQUIRED.
- Greptile P1 (comment 4618128211, garage_safety_checker.cpp path via discrete_garage_state.cpp:1402), confirmed valid:
  - `ExecutionState::UpdateInternal` applies TrayPoseSetManually to exec_state_latest_ (execution_state.cpp:1196-1210), then calls `safety_checker_->OnEvent` (:1216); failure sets `diverged_` (:482).
  - `GarageSafetyChecker::OnEvent(TrayPoseSetManuallyMsg)` (garage_safety_checker.cpp:352-412): if `tray.agv_id != 0` it requires `end_pose == agv.pose` exactly (:399-401).
  - Uncarried tray moved onto a reciprocal lifted AGV: before this PR it stayed unlinked and took the tray branch (passed); now it is linked and fails the exact-pose check -> divergence.
  - Turning a tray 180 on its own AGV is unaffected: the start-pose AGV lookup (:370-375) matches and returns early.
  - Moving a tray off its AGV improves: the stale link used to fail the same check; now it is unlinked.
  - Fix proposal: compare with `IsAngleOrReciprocal(GaragePoseMsg, GaragePoseMsg)` at :399 (and consider the start-pose AGV lookup at :371), plus a GarageSafetyChecker test for the reciprocal placement. Not implemented; ~/volley is in use by another session.

## 2026-11-18 Greptile P1 fix (uncommitted, on 9bcf7f662)

- garage_safety_checker.cpp:400: `end_pose != agv.pose` -> `!IsAngleOrReciprocal(end_pose, agv.pose)`; message "end_pose is not aligned with agv.pose"; includes pose_utils.hpp.
- New test GarageSafetyChecker.ManuallyMoveTrayOntoAndOffReciprocalLiftedAgv: failed before the fix ("end_pose != agv.pose"), passes after.
- common_ros 231, central 222 pass with SCHEDULER_CHECK_RECORDINGS=1.
- Left alone (pre-existing, follow-up candidate): the start-pose AGV lookup (:371) is exact, and when it matches the handler returns early without placing the tray at its new pose.
- Review requested from the parent session; diff in side-session-notes/SW2-1211_safety_checker_fix.diff.

### Parent review applied (2026-11-18)

- Parent found a second regression: a tray turned 180 on its own AGV (newly accepted by DGS) hit the start-pose early return, which restored the bare AGV body and never placed the tray's footprint.
- Change: the start-pose block no longer returns. It always clears the TrayId occupant, then for the AGV at the start node with an aligned or reciprocal heading, restores its bare body at its own pose (lift from state) and continues to the end-pose logic. Error text: "t{} set to {} is not aligned with a{} at {}".
- Side effect (fixes pre-existing bugs): a tray moved off a same-heading AGV is now placed at its new pose; a tray moved off a reciprocal carrier no longer leaves the AGV with the tray's footprint.
- Found on the way: graph poses use -90, not 270. `ApplyIfSafeOrSelf` at an off-graph pose such as 7@270 silently skips the occupant and returns success. My first test used 270 and passed vacuously; it now uses -90.
- Tests (all three fail on the original checker and pass with the fix): ManuallyMoveTrayOntoAndOffReciprocalLiftedAgv, ManuallyTurnPayloadTrayOnItsAgvKeepsItsFootprint (both directions; the probe is a free tray at 9@90, which overlaps a 5.3x2.1 payload at 4@90 but not a bare AGV), ManuallyMoveTrayOffSameHeadingAgvPlacesIt.
- common_ros 233, central 222 pass with recordings.
- Follow-up candidates: ApplyIfSafeOrSelf ignores the GetBlockers/AddOccupant errors for off-graph poses; the start lookup matches any AGV at the node (lifted or not).
- Jon: "Fold in, force-push, update the PR text" → amended to `b81018834` (hooks + commitlint passed; body adds the
  GarageSafetyChecker paragraph), tidy 0 findings, force-pushed over 9bcf7f662 with lease, PR body updated from PR.md
  (verified; only a trailing newline differs). Not done: reply on Greptile thread 4618128211, re-request volleyjlessner.
- Greptile reply drafted (not posted): scratchpad reply_greptile.md, for thread 4618128211.
- Greptile reply posted (Jon: "ok, post").
