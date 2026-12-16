# PR #1153 review by two agents (Opus 5.5 and Fable 5.2), 2026-12-11

Tip reviewed: `e92497245` (`jmg/SW2-484/tray-assignment-returned-plan`, seven commits). Both agents got the same
brief, read-only, with no opinion from the session: (1) fresh C++ review, (2) what reviewers of Jon's recent PRs
would raise. Neither found a correctness bug. "Checked" = verified against the branch by the session afterwards.

Short paths: `ta.cpp` = `src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp`;
`plan_tests` = `test/src/task_planning/tray_assignment/tray_assignment_plan_tests.cpp`;
`helper` = `test/include/scheduler/test/task_planning/tray_assignment.hpp`.

## Should fix

| # | Finding | Found by | Checked |
|---|---|---|---|
| 1 | `plan_tests:288` `FailsToStoreWhenLastEventWasRemoved` removes the tray move's clone, which is an input event, so `ValidateAssignedPlan` fails in its first loop ("missing an input event"), same as the next test. The "missing an entity's last event" branch (`ta.cpp:384`) has no test. The test asserts no message. Fix: put a last event that is not in the DAG (or remove an event the stage added) and assert the message. | both | yes |
| 2 | `plan_tests:174` `DescribePlan` sorts the edges, so `RepeatsSamePlanForSameInput` cannot see the edge-order bug that commit 1 fixes. Commit 1 has no regression test; the one blocker in that test may also never give two prior occupants. Fix: compare unsorted edges, on a case with two prior occupants of one pose. | Opus (sort), Fable (no test) | sort: yes; two-occupant claim: not checked |
| 3 | Duplication with the AGV module: `CopyInputPlan` (`ta.cpp:57-80`), `AssignedPlan::ResolveEvent`, `AddChainedEvent` (`ta.cpp:82-91`, re-implements `PlanContext::AddChainedEvent`), the keep-out mask lookup (`ta.cpp:95-98`), and the test `TrayAssignmentRun` / `AssignTraysAndStore`. Fix: shared helpers, or name it as the follow-up (plan Q3 says SW2-1204). | both | not checked line by line |
| 4 | The two `StoreAssignedPlan` functions differ: tray validates every input event, null entries and eviction kind and replaces `last_event_by_entity`; AGV checks last events and rebinds. `first_event_by_tray` is the one returned map not validated. Fix: validate it; say in the PR why the two differ. | both | validate code: yes |
| 5 | Scope: the YAML re-record and the viewer fix are unrelated to tray assignment. Split out or explain. | both | n/a (Jon chose to include both) |
| 6 | Commit 4 (`7c097630d`) says "the file is unchanged" but also rewrites test helpers, edits the README and `reader.py`. The `Scheduler::AssignTrays` renames in `reader.py`/README belong in commit 2. Commit 3 adds a CMake test target that commit 4 removes. | both | not checked |
| 7 | `ta.cpp:289-295`: takes `const std::shared_ptr<ScheduleEvent>&` but mutates through an unchecked `dynamic_cast<TrayMove*>`; the `GetTrayId` check at `:293` is dead and its message ("no tray id or dest") is wrong. Fix: pass `TrayMove&`, delete the check. Pre-existing code. | both | not checked |
| 8 | PR body out of date: item 6 reads "Update testing folder", commit 7 is not listed, tested tip says `76dce45b6`. | both | yes (body was edited on GitHub after the session's last update) |

## Nits

- `helper:26-29` `TrayAssignmentRun::PlanEvent` is unused by tray tests (checked). `helper:105` uses `std::unordered_set` without the include (checked).
- `ta.cpp:327` local `plan` (a parking plan) beside `state.plan`: rename `parking_plan`.
- `ta.cpp:372` `ValidateAssignedPlan` takes `PlanContext` but reads only `event_dag`.
- `ta.cpp:402-516` `AssignTrays` is about 115 lines; the explicit-destination branch could be a helper.
- `ta.cpp:52-53, 272, 290` mix `std::shared_ptr<ScheduleEvent>` and `ScheduleEventSPtr`.
- Pre-existing: garbled log at `ta.cpp:179`; unused non-const `new_total_ordering_opt` and "!!!!" at `:509-511`.
- `helper:165-168` `ExpectValidAssignedPlan` accepts any `AgvMove` as an eviction; production requires an AGV pose move.
- `helper:147-153` second loop implied by the first plus acyclicity; `helper:66` `HasDependencyPath` via `WouldCreateCycle(to, from)` is obscure.
- `plan_tests:186-207` `ContextSnapshot`/`ExpectContextUnchanged` repeat the helper's four EXPECTs.
- Test names: `FillsBlankTrayWithEmptyTray` really tests "skips the nearest tray when loaded"; "FreeingMove" vs clearing/unblocking/blocker elsewhere; `MakeClearMove` returns a fixture; `StoreRebindsLastEventsToPlanEvents` (rebinding is in `CopyInputPlan`); mixed `FailsToStoreNull...` / `FailsToStoreWhen...`.
- `plan_tests:533` passes the raw `bay_transition`; use `plan.ResolveEvent(bay_transition)`.
- `plan_tests:262` exact-string assert on a message that exists twice (`ta.cpp:294, 451`); `plan_tests:385, 400` bare pose literals beside `MakeP2066Pose`.
- `scheduler.cpp:173` `tray_assignment_or` stays in scope moved-from (same as AGV).

## What past reviewers would raise

| Reviewer | Source | Theme | Where it applies here |
|---|---|---|---|
| volleyjlessner | #1108 | duplicated logic that can drift; one shared helper | finding 3 |
| volleyjlessner | #1143 | Store relies on the stage only adding vertices; comment or check | largely met by `ValidateAssignedPlan`; he would ask why AGV lacks it, and see finding 1 |
| volleyjlessner | #1084, #1079 | one-line comment for non-obvious rules; ticket for pre-existing bugs | why tray Store replaces `last_event_by_entity`; `ta.cpp:222-223` (`ROOT_PATH_CLEARING` under the generic TRAY id); the stale messages |
| volleyjabel | #1098 | unrelated changes out of large PRs | finding 5 |
| volleyjabel | #1085 | "is this used?"; redundant copies / performance | unused `PlanEvent`; cloning every `TrayMove`; DAG copy and validation per `Plan()` (timing row answers it) |
| volleypvancamp | #1098 | named constants, clear names | duplicated message string, pose literals, `plan` vs `parking_plan`, `ClearMove` |

Already satisfied: volleyjlessner's #1085 request for references in input structs.

## Verdicts

- Fable: ready for human review after a small cleanup; top three: fix the mis-targeted test; split the unrelated commits and update the body; share or justify the duplication.
- Opus: almost ready; top: scope and description; the two tests that miss their target; factor out or ticket the duplication.
- Not verified by either: that each commit builds alone; "same plans" (nothing was run).
