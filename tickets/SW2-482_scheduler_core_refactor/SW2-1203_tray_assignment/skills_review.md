# SW2-1203 review through four skill packs (2026-11-24, PR #1099 at `d5cbb4eb7`)

Lenses: obra/superpowers (test-driven-development, writing-good-tests, code-reviewer), software-architecture
(sickn33), cpp-pro (Jeffallan), cpp-coding-standards (affaan-m, Core Guidelines). C++20 only. Findings settled
in codex reviews 1-2, the conventions audit or the API cleanup are not repeated.

**Revision 2 (same day):** Codex checked revision 1 against the source. Every claim was verified here:
`TrayMove::ApplyTo` moves a tray already standing on the destination to `0@0` (`schedule_events.cpp:166`);
`GetTray()` returns the optional by value (`discrete_garage_state.cpp:420`); `FindTrayParkingPlan` has four
`LOG_ERROR` sites, not three; `OrderAfterPriorOccupants` traces DAG edges through `services.logger`
(`tray_assignment.cpp:97`); the heading tests seed a retrieval heading, and no test sets
`is_retrieval_heading_enforced`. **Jon's decision: every item is done in this PR**, including the two that
`plan.md` section 4 gave to SW2-484 (the `Expected` return, the main-loop extraction). The PR's Scope and
"Text that changes" sections change with them.

## Tests

| # | Lens | Recommendation |
|---|---|---|
| 1 | TDD "name the break", mutation check | A test helper `CheckPlanExecutes(services, state, plan) -> stdx::Result` that replays the plan step by step: AGV evictions first, then for each tray move, before applying it, the destination vertex is free for the tray's footprint and a path exists (a mask that ignores only the moving tray); then the root tray reaches `plan.destination`. Checking before applying is required: `ApplyTo` would silently push a tray standing on the destination to `0@0`. Use it in `ResolvesBlockerChainRecursively` and the eviction tests, and add one test that swaps two dependent moves of a recursive plan and expects the helper to fail, so the helper is shown to catch the regression it exists for |
| 2 | Test mirrors source, DRY | Move `ParkingSpotEvictsParkedAgv` / `ParkingSpotStashesWithoutOrdering` (`tray_root_path_tests.cpp:195,206`) to `TrayAgvEviction`; that also leaves one copy of the Pecos fixture and of `FreeChargers` |
| 3 | Coverage claim | Add direct tests for `CollectTraysHeldInBays`, `CollectTraysHeldInBaysExcept`, `ListTraysHeldInBays` in `tray_masks_tests` (the held-bay behaviour and its text are covered indirectly today, e.g. `stages/tray_assignment_tests.cpp:103`). PR body: state the count as "N unit tests across six module binaries" (35 today) and drop "every public function" unless it becomes true |
| 4 | House rule (five words), DRY | Shorten `KeepsTrayInBayThatIsNotReadyToRetrieve`, `MovesTrayInBayReadyToRetrieve`, `MovesRootTrayOutOfBayThatIsNotReadyToRetrieve`; replace the `moves_tray_at_p2118` lambda with `MovesTray` |
| 5 | No change detectors, ES.45 | `FailsWithoutFreeCharger`: prefix or AGV-id match instead of the whole text; `15u` in `KeepsDestinationsOffParkedAgvs` → `kStallUnderAgv` (shared once item 2 merges the fixtures) |
| 14 | Drive production wiring | The real gap is parking-search enforcement: a loaded tray, a configured retrieval heading and `is_retrieval_heading_enforced = true` through `FindTrayParkingPlan` (rules in `tray_path_search.cpp:125`). Add that test. Separately, extract `StorePreferredPayloadHeadingsForRetrieval` into a free function both `Scheduler` and `test::Garage` call, so module tests see production headings; the explicit seeding in `tray_headings_tests.cpp:25` can stay for its pinned values |

## Module code

| # | Lens | Recommendation |
|---|---|---|
| 6 | DRY, consistency | `TrayCollisionId` (or `services.layout`) instead of `*(services.motion_graph.GetLayout())` at `blocking_trays.cpp:51,114,182`, `root_path.cpp:237`, `TraysBlockingPath`, `tray_assignment.cpp:411` |
| 7 | Con.4 (corrected) | `blocking_trays.cpp:112-113`: `const auto blocking_tray_state = ...GetTray(...).value();` **by value**: `GetTray` returns a temporary optional, so `const auto&` to its `.value()` would dangle. Same at `:180` (bind the optional, then `const auto&` to its value is fine) and `const` on `tray_assignment.cpp:294,342,376` |
| 8 | ES.48 | `CommitRootMove` receives the destination (or `const TrayMove&`) from the caller, which already holds `move`; drop `dynamic_cast<const TrayMove&>(*event)` at `tray_assignment.cpp:194` |
| 9 | House `*`/`->` rule | `*blockers_or` (`tray_assignment.cpp:92`), `tray_opt->` (`job_expansion.cpp:362`) |
| 10 | Early return, F.16 (corrected) | `FindTrayParkingPlan`: return when the target has no blockers, no `while(!dest)` / `continue`. `with_prior_dests`: one range `insert`. `ToChainMoves(std::vector<PlannedTrayMove> moves)` consuming only together with the caller moving in: `plan_or` and `plan` non-const, `ToChainMoves(std::move(plan.tray_moves))` (`tray_assignment.cpp:522`); a by-value parameter alone still copies. `masks.cpp:63`: `!contains` |
| 11 | DRY, kept explicit (revised) | One `SearchOpenSpace(inputs, tray_id, first_tier, std::optional<OpenSpaceOptions> second_tier)` in `blocking_trays.cpp`; each caller writes both tiers' options out in full, so the root/blocker difference stays visible at the call site until SW2-1354 decides the policy |
| 17 | Fix at the source (new, from Codex's finding) | `ApplyTrayMove` fails when another tray stands on the destination, instead of letting `ApplyTo` move it to `0@0`. Searches only pick free destinations, so this should never fire; the recording check confirms it is behaviour-neutral. Then item 1's per-move check and production's `AreTrayMovesReachable` cannot be fooled the same way |

## Errors, logging and the main loop (were SW2-484; now here)

| # | Lens | Recommendation |
|---|---|---|
| 12 | Domain vs infrastructure, E.1 (corrected scope) | `FindTrayParkingPlan` returns `stdx::Expected<TrayParkingPlan>`; its **four** `LOG_ERROR` sites become the error text (no error logs from trial searches the caller recovers from). Callers: `FindBlockingTrayResolution` (recursion), `PlanAgvEvictionsToChargers`, `FindParkingPlanByEvictingAgvs`, `ChooseTrayParkingPlan`, the main loop's `resolve_blocking_tray`, and two in `job_expansion.cpp` (the release check, the VECS search), whose texts can now carry the reason. A missing root tray becomes an error rather than `bad_optional_access` at `blocking_trays.cpp:182`, `agv_eviction.cpp:130,187`: unreachable from today's callers (both scheduler paths check the tray first), but caller-visible, so it goes in "Text that changes". `GarageServices` drops `logger`: `OrderAfterPriorOccupants` takes the scheduler's `logger_` for its DAG trace, and `ChooseTrayParkingPlan`'s "remains stashed" `LOG_INFO` takes an explicit `const rclcpp::Logger&` parameter (the alternative, returning the eviction failure for the scheduler to log, adds a field only a log reads) |
| 13 | Separation of concerns, F.3 | Extract the blocker-clearing loop (`tray_assignment.cpp:341-433`) into `root_path`: a function that works on a copy of the state and returns the rounds in order (each round: the optional one-step advance, the parking moves, the blocker's move with the root-path poses it claims). The scheduler then emits round by round with `EmitMoveChain`, applying every move itself, so `ChainMove::applied_from` and the source-pose special case can go. Removes `NOLINTNEXTLINE(google-readability-function-size)`. Own commit; the risk is DAG edge order, so the recording check is the gate, and it gets module tests for the advance and the fallback to parking on the root path |
| 15 | YAGNI | After 13, re-check `EmitOptions`: both booleans are always set together, so one enum naming the two chains (`kRootPathBlockers`, `kParkingPlan`) |
| 16 | Naming (reduced) | `using IsEvictionOrderableCallback = std::function<bool()>` next to `FindChargersCallback`; new error texts in one style (`t{}`, lower-case start). Dropped: node predicates in `headings.hpp` and `TrayCollisionId` in `masks.hpp` are where the PR body says they are |

## Suggested commit placement

Folded into the seven (fixup + autosquash) where the code was introduced: 2-11, 14, 16. New commits on top, each
behaviour-neutral with the recording check: 17 (`ApplyTrayMove` guard), 12 (`Expected` + logger out of
`GarageServices`), 13 (+15) (main-loop extraction). Then update the PR body (Scope, "Text that changes", test
count) and `plan.md` section 4.

## Strengths

Plain-data results; the static-library link line enforces the dependency direction; Rule of Five on `Scheduler`
and `Garage` (C.21), reference members only where assignment is deleted (C.12); the sweep fix's regression test
was shown to fail first; every plan-changing finding is a ticket.

## Not judged

Plan quality (follow-up tickets); performance (SW2-1356, Per.1). Source review only; nothing rebuilt or rerun.

## Implemented at the tip (2026-11-24, working tree on `d5cbb4eb7`, not built; awaiting Jon's review)

Coordinated with the SW2-1203 session (it stays out of the tree). Target: six commits, old 5 and 6 merged.

- `GarageServices` has no logger. `StoreRetrievalHeadings(graph, layout, cost_model) -> stdx::Result` in
  `headings` replaces `Scheduler::StorePreferredPayloadHeadingsForRetrieval`; `Scheduler` and `test::Garage` both
  call it, so module tests run with production retrieval headings.
- `FindTrayParkingPlan -> stdx::Expected`, no logging; missing tray is an error; `SearchOpenSpace` with both tiers
  written out by each caller; early return; `ApplyTrayMove` refuses a destination another tray stands on.
- `ChooseTrayParkingPlan(..., IsEvictionOrderableCallback, const rclcpp::Logger&)`: logs the plan failure reason
  (`LOG_ERROR`) and the stash `LOG_INFO`. Trial-search failures (eviction, job expansion checks, main-loop
  retries) are no longer logged.
- `PlanRootPathClearing(services, state, tray_id, RootTrayPath) -> Expected<RootPathClearing{rounds,
  advanced_steps}>` in `root_path` plans on a copy (advance applied before the retry, footprint for prior
  destinations read before the round's moves are applied). `AssignTrays` emits each round with `EmitMoveChain`
  (always applies; `ChainMove`, `ToChainMoves`, `applied_from` gone), `ChainKind::{ROOT_PATH_CLEARING,
  PARKING_PLAN}`; `RootOccupancy` carries the destination (no `dynamic_cast`); NOLINT on `AssignTrays` removed.
- Tests: 44 in six binaries (35 before). `plan_check.hpp` (`CheckTrayReaches`, `CheckPlanExecutes`), reversed
  chain fails the check, heading enforcement, missing tray, occupied destination, bay helpers, clearing frees the
  path and empty clearing; `ChooseTrayParkingPlan` tests moved to `TrayAgvEviction`; names shortened.
- Open: no test reaches the advance branch of `PlanRootPathClearing` (needs a state where a blocker has no room
  off the root path); module test expectations may shift with production headings; the occupied-destination
  guard and the round re-emission need the recording check.
- Comments trimmed on Jon's word (2026-11-24): no struct-field or restating docs; 12 why-lines and 3 TODO lines remain in the module and `tray_assignment.cpp`.
- Built and tested at the tip (2026-11-24): 0 warnings; module tests 46 in six binaries; scheduler 200 plain and with
  the recording check, no change under `test/scenarios/`; scheduler_advanced_tests 7 (needs its own rebuild after
  the `Scheduler` layout change, or it segfaults), planner_core 24. The advance branch and the root-path fallback
  are reached by `RetrieveJob.AdvancesRootTray` / `ParksBlockerOnCriticalPath` (recordings identical) and now by
  module tests `AdvancesWhenBlockerHasNoRoom` / `BlockerParksOnRootPath` on the same tiny_lot states. The
  enforcement test seeds a heading (275_sunrise_b gets no production retrieval headings). Next: replay into six
  commits, tidy on the tip, PR body.
- Replay in progress (2026-11-24, stopped at the usage limit). Final tree saved at scratchpad `W_final/` (tested tree
  `W_tested/` + `W_tested.patch`); per-commit trees `replay/T1..T6` built by `replay/build_trees.py` plus hand fixes
  (T3 plan_check without AGV moves, T3 header comment, T4 eviction without ChooseTrayParkingPlan parts and tests,
  T5 root_path and its tests without the sweep fix); `replay/step.sh <k>` syncs, formats, builds and tests.
  Local branch `jmg/SW2-1203/six-commits` at main `0c91dfda0`, nothing committed; working tree holds T1.
  `jmg/SW2-1203/tray-assignment-module` is untouched at `d5cbb4eb7`. T1 builds with 0 warnings; its scheduler test
  summary showed 11 failures, still to check (likely stale gtest XML from binaries T1 does not build yet).
  Next: check T1's failures, commit each tree with `volley-in-container git commit -C <old sha>` (C5 with a merged
  message for old 5+6), then tidy on the tip and the PR body.
- Replay done (2026-11-24): local branch `jmg/SW2-1203/six-commits`, `41120463e` .. `1ebf4e93f` on `0c91dfda0`, not
  pushed. Each commit built with 0 warnings; scheduler and scheduler_advanced_tests passed with the recording check on
  every commit (167, 172, 181, 186, 198, 200 tests; advanced 7), no recording change; planner_core 24; tidy 0 at the
  tip after a `std::ranges::move` fix in commit 5. Tip tree equals `W_final`. C3/C4 callers renamed `plan_opt` to
  `plan_or`. Stale gtest XML in build/scheduler/test_results inflates colcon's summary: clear it before a run.
  PR body draft updated in `pr_description.md`, not posted. `jmg/SW2-1203/tray-assignment-module` untouched at
  `d5cbb4eb7`.
- Pushed by Jon 2026-11-24: origin `jmg/SW2-1203/tray-assignment-module` at `1ebf4e93f`; PR body posted 2026-11-24 (REST PATCH; `gh pr edit` fails on the Projects classic API).
