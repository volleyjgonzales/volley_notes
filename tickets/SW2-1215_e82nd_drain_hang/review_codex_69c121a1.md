# Codex review of 69c121a1 (branch jmg/SW2-1215/retrieve-tray-putaway-check), assessed 2026-11-11

## P2-1 committed reservations: valid
- `Plan()` builds `ctx.initial_state` with `ExcludeCommittedResources` (scheduler.cpp:31-52, :152). Committed
  AGVs are disabled, their command src/dst nodes are disabled, and their bays are disabled.
- `ComputeStateAfterPlannedEvents` starts from `ctx.initial_state` (job_expansion.cpp:30), so the probe searches
  against reservations that may clear before the next repark runs.
- Risk: a false rejection. The 10 requeues run about 0.05 s apart, so a reservation that lasts more than about
  0.5 s drops the retrieve (the same retry-spacing issue as SW2-1210 / SW2-1199).
- Fix idea: if the probe fails, run it again on the state without committed exclusions (only physical disables).
  Reject only when both runs fail. This costs extra only on failure. Rerun the E82nd drain, because t11 may
  only have been a dead end under reservations.

## P2-2 synthetic lift: valid
- The probe attaches the tray to the bay AGV (`AgvLiftChanged`), so `CollectIllegalPosesOfParkedAgvs` skips that
  AGV as the carrier (tray_assignment.cpp:73-77, :624).
- The real next plan runs `AssignTrays` before `AssignAgvs`. The tray is still lowered (`agv_id == 0`), so the bay
  AGV is an illegal pose there. `CollisionEntityIdFromTrayState` also differs between a lifted and a lowered tray.
- The probe is therefore more lenient than the real search, which risks a false acceptance (a recurrence of the stall).
- Fix: drop the synthetic lift and keep only the bay transition. Patch attempt 2 added the lift, but attempt 3
  (the bay state) was the real cause, so the lift is probably unnecessary. Verify with the drain.
- Making the real search treat the bay AGV as the carrier is a separate change.

## Agreed, no change needed
- `fail_all_jobs` is right; don't set `is_retryable`.
- Waypoint fallback: keep it as a separate change.

## To do
- Message: "No repark destination found for retrieved t{} from b{} (job {})".
- Tests:
  - E82nd 19 s state: t11 rejected, t6 planned.
  - Parity: accepted retrieve, then a real next retrieve.
  - Reservation case.
  - Multi-bay batch.
- Measure guard time on Pecos all.

## Applied 2026-11-12 (amended into 18e5fb64, not pushed)
- The synthetic lift is gone; the probe runs only the bay transition, as the real repark does.
- `CheckRetrievedTraysCanLeaveBays(ctx, unreserved_state)`: the call site passes `validated_state` (before
  `ExcludeCommittedResources`). The probe runs again on it only when the reserved run strands a tray, and rejects
  only if both runs strand one. If replay on the unreserved state fails, the probe rejects.
- Message: "No repark destination found for retrieved t{} from b{} (payload {})".
- Scheduler tests: 207/207 pass.
- E82nd drain rerun: OK (1 test, 288 s). The check rejected t11 from b1 twice, still stranded without the
  committed reservations, so it is a real dead end.
- clang-tidy on 18e5fb64: 0 findings. Commit hooks pass.
- Still to do: scenario tests, timing on Pecos all.

## Clean review 2026-11-12 (second session), on 18e5fb64
Findings:
- No tests in the commit.
- A rejected retrieve that is the only one pending is replanned identically and dropped after 10 requeues
  (dispatch.cpp `kMaxRequeueRetries`). The drain passes because other retrieves go first. Not fixed; decision open.
- The stall is a dead end for retrieves only: `ExpandReadyForInsertJob` reuses an empty tray already in the bay.
- `unreserved_state` is the garage before the committed actions run, not after: a committed move into the last
  free stall gives a false pass. Comments corrected; behaviour unchanged.
- Multi-bay sites: a tray stuck in one bay rejects the plan although other bays work; two trays in two bays are
  checked independently. Left for a redesign.

Unstaged work on the branch (not committed):
- `test/scenarios/initial_states/175_e82nd/full_garage_agvs_under_t11_and_t12.yaml`: the drain's start, from
  `install/scenario/share/scenario/scenarios/drain_175_e82nd.yaml` (bay 1 ready to retrieve, mass 1800, height 1.63).
- `RetrieveJob.RejectsRetrieveThatStrandsItsTray` (payloads 3 then 1) and
  `RetrieveJob.PlansRetrieveWhoseTrayCanLeave` (payloads 3 then 7), with scenario files under `plan/retrieve_job/`.
  The rejection reproduces from the drain's start, so no 19 s state was needed.
- Both tests' assertions hold; they fail only on "No recorded output". Recording needs
  `volley-in-container record-reference`, which needs Jon's approval.
- Header and inline comments on the second pass reworded.
- Still to do: record, rerun scheduler tests with SCHEDULER_CHECK_RECORDINGS=1, tidy, amend the commit message's
  sentence on committed actions, parity test (accepted retrieve then a real next retrieve), Pecos timing, and
  update the ticket text ("retryable", "end of AssignTrays", "every job fails").

## Recorded 2026-11-12 (Jon approved)
- `volley-in-container record-reference scheduler retrieve_job_tests` with a filter for the two new tests only;
  no other scenario file changed.
- `SCHEDULER_CHECK_RECORDINGS=1 volley-in-container test scheduler`: 209 tests, 0 failures.
- Still unstaged and uncommitted. Remaining: tidy after folding, commit message sentence, parity test, Pecos
  timing, ticket text, decision on the lone-retrieve drop.

## Amended 2026-11-12 (Jon approved): 229f98e0, was 18e5fb64, not pushed
- Folded in: the two scenario tests, the 175_e82nd initial state, the reworded second-pass comments.
- Commit message: the sentence on committed actions now says the plan fails only when the tray is also stranded
  on the state before those actions, and "every later job" became "every later retrieve".
- Commit hooks pass (clang-format, commitlint). clang-tidy on 229f98e0: 0 findings.
- Branch is 1 ahead of and 3 behind origin/main; not rebased.
- Remaining: parity test, Pecos timing, ticket text, decision on the lone-retrieve drop, drain rerun if wanted.

## Rebased 2026-11-12 onto origin/main 3faba8cb (#1031 merged): babaf9bc, was 229f98e0
- Clean rebase. Other local branches rebased in the same pass: SW2-1171 (three conflicts with #1031's
  unassignable-AGV change, resolved), SW2-1190 (`GetDest` -> `GetDestination`, folded into its commit, b4ef4701).
  `pr-1031` left alone (Jon Lessner's branch, now merged). Nothing pushed.

## Redesign of the check (unstaged on babaf9bc, for Jon's review)
- The lambda is gone. `CheckRetrievedTraysCanLeaveBays` is a two-iteration loop over the reserved and unreserved
  start states; `FindStrandedRetrievedTray(ctx, end_state)` does the per-retrieve search.
- Reuse: `ComputeStateAfterPlannedEvents` now takes a start state (the one-argument form delegates to it);
  `MakeTransitionToRetrieve` builds the to-retrieve transition and replaces the two copies in `ExpandRetrieveJob`
  and the AGV charge job.
- Behaviour: same rejections. A bay that cannot return to retrieve now counts as stranded with its own message
  instead of a separate error; a failed replay on the unreserved state reports the replay error.
- Scheduler tests with SCHEDULER_CHECK_RECORDINGS=1: 213 pass. Tidy and the drain not rerun.

## Amended 2026-11-12 (Jon approved): 6103972c, was babaf9bc, not pushed
- The redesign is folded in. Hooks pass; clang-tidy: 0 findings. Drain not rerun on it.
- Assessment given to Jon: fine as a short-term guard; the debt is that the probe predicts the next plan's repark
  and must be kept in step with it. Recommendation: once the waypoint-stash fallback lands and nightly is clean,
  demote the check to a warning, then delete it; it is a heuristic prediction, not an exact invariant.
- Push and draft PR requested 2026-11-12: both push commands were denied by the permission prompt, so nothing is
  pushed and no PR exists. PR text drafted in `pr_description.md`.
- Pushed by Jon 2026-11-12: origin branch at 6103972c, draft PR #1061
  (https://github.com/VolleyAutomation/volley/pull/1061), base main, one commit, body = `pr_description.md`.

## Amended 2026-11-12 (Jon approved): c04247aa, was 6103972c
- Removed the two doc comments above the new functions in scheduler.hpp and the ticket number in the test comment.
- Hooks pass; clang-tidy: 0 findings. Comment-only change, not rebuilt or retested.
- Not pushed: origin and PR #1061 are still at 6103972c; needs a force-push by Jon (pushes are denied to Claude).
