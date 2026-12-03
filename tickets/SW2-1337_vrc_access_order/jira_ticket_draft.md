# SW2-1337: VRC action ordering can stall a two-AGV retrieval (created 2026-11-20; the live Jira ticket is the source of truth)

Created in Jira as SW2-1337 on 2026-11-20 (Bug, High, no parent, Time of Occurrence 2026-11-20 10:34 PST). Branch
`jmg/SW2-1337/vrc-access-order` (19e2ca093) is pushed; no PR yet. PR text: `pr_body_sw2_1337.md`.

**Type:** Bug. **Label:** `Scheduler_and_Dispatcher`. **Priority:** High (a required CI system test fails,
reproduced across several PRs). **Assignee:** Jon M Gonzales. **Parent:** none.
**Relates to:** SW2-1219 (#1080), SW2-1252 (#1085), SW2-1284 (#1084), SW2-1283 (#1089): the PRs it failed on.

## Summary

VRC action ordering can stall a two-AGV retrieval

## Description

### Problem

In `system_single_triple_pick_retrieve` (layout 550_w21st, two AGVs) the retrieve sometimes never completes.
The dispatcher logs "VRC r1 accepted goal to floor 1" twice in a row, the second while the carriage is already
there; that action never completes, both AGVs wait for orders, and the test times out after about 184 s. No
planning failure is logged.

Cause, in `InsertVrcActionsIntoDag` (`scheduler/src/action_graph.cpp`), which adds the VRC commands to a
plan's action graph:

- It walks the actions in a topological order that interleaves AGV routes that do not depend on each other,
  and tracks the carriage's floor along that walk, so the floor it assumes can differ from where the carriage
  will be when the action runs.
- When it assumes the carriage is already at the requested floor, the access gets no dependency on the
  previous access on that VRC.

The logs establish the same-floor stall. The missing dependency could also let the carriage move away while
an AGV is still using it; that has not been observed.

### Evidence

`system-tests / Triple pick retrieve tests` failed with this stall on:

- #1080, three heads: 8436c5ea5 (run 44348481446), 03d419888 (run 44378805522), 4af41f533 (run 44390708280).
- #1085 at 62d225481: three attempts of run 44786137810.
- #1084 at 9074c255f: run 44790526150.
- #1089 at 458ac4d5c: run 44787514797. This PR changes only central_api, so the failure does not need a
  planner change.

Comparison: the same job passed on main 932080264 (run 44784610250). The test's second variant
(`scenario:=single_triple_pick_monoagv_retrieve.yaml`, one AGV) passes in the failing runs.

### Fix

- Walk the actions in planned motion order: among actions whose dependencies are satisfied, choose the
  earliest planned motion.
- Order every VRC access after the previous one on that VRC, also when the carriage is already at the
  requested floor.
- An access that cannot be ordered without a cycle fails the plan ("Cannot order VRC ... access") instead of
  being left unordered.

### Definition of Done

- `VrcInsertionCycle.ParallelRoutesUseCarriageInMotionOrder` (new, `scheduler_advanced_tests`): two rides on
  different floors with no collision dependency between them get VRC commands in motion order, and the second
  approach waits for the first AGV's exit. It fails without the fix.
- Replay the captured failing plan request twice with the CI collision table
  (`550_w21st_collision_table_23e5ffa1a6f7ca0e5aff60a72b7a3bc9.json`): identical action graphs, VRC accesses
  ordered, and no move to the floor the carriage is already on.
- Both triple pick system tests complete the retrieve:
  `launch_test src/system_tests/tests/system_single_triple_pick_retrieve.py` and the same with
  `scenario:=single_triple_pick_monoagv_retrieve.yaml`.
- Scheduler tests pass with recorded scenarios unchanged:
  `SCHEDULER_CHECK_RECORDINGS=1 poe test-pkg scheduler` and `poe test-pkg scheduler_advanced_tests`.
- Build with 0 warnings; clang-tidy on the changed lines finds nothing.

## Status on 2026-11-20 (not part of the ticket text)

Done locally on 19e2ca093: build 0 warnings; scheduler 148 tests and scheduler_advanced_tests 7 tests pass
with the recordings check; clang-tidy 0 findings; both triple pick system tests pass once each with the CI
collision table, VRC commands 1 2 1 2 1 2 1 3 1 0 2 and 1 2 1 2 1 2 1 3 1 0. The captured-request replay was
run by Codex on its version of the patch, not rerun on the commit. Not done: push, PR.

Checked on 2026-11-20 with `gh api .../actions/jobs/<id>`: each job above is "Triple pick retrieve tests" with
the stated result and commit. The log content ("same stall") was read only for run 44786137810; the others
are Codex's reading.

## Amend on 2026-11-20 (not part of the ticket text)

Jon approved a naming pass; the commit was amended to 6c1d363f0 and force pushed to PR #1095 (was 19e2ca093).
`GetActionsInMotionOrder` is now `GetTopologicalOrderingByMotionStart` and returns `stdx::Expected` (the cycle
error is raised inside it); locals follow `EventDag::GetTopologicalOrdering` (`ready_vertices`,
`unvisited_parent_count`, `ordering`); `first_access_action`, `last_action`; the `ActionDag` alias is gone; the
test's Scheduler is named `scheduler`. No behaviour change. On 6c1d363f0: build 0 warnings, scheduler 148 and
scheduler_advanced_tests 7 tests pass with `SCHEDULER_CHECK_RECORDINGS=1`, clang-tidy 0 findings. The system
tests and the captured-request replay were not rerun on 6c1d363f0.

## Greptile thread on PR #1095, 2026-11-20 (not part of the ticket text)

Greptile (discussion_r4647321989): the new test does not cover an access when the carriage is already at the
required floor. Tried on 6c1d363f0: a second case with AGV 1 on 7, 8, 14, 13 and AGV 2 on 15, 14, 24, 23 (drives
on at floor 2, where the first ride ended), asserting AGV 2's drive-on has AGV 1's exit as a parent. It passes
with the fix and ALSO with the same-floor dependency removed (condition narrowed to approach moves and rides),
because the occupancy ordering in BuildActionDagFromMotions already orders two moves through node 14. On
550_w21st each floor has one VRC node, so a same-floor access always shares that node with the previous one.
The test was not added; the tree was restored. Reply to the thread is drafted for Jon, not posted.
