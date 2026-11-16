
## Dan's review of #1065 (2026-11-13), handled in the SW2-1215 session — uncommitted on `9a174e04`

Four inline comments on agv_assignment.cpp: (1) line 61 use `volley::HashCombine`; (2) line 145 named booleans in
the lambda; (3) line 265 `.value()`; (4) line 155 dereference vs `.value()` convention.
Jon's decision on (4): no `*opt`; `->` only inside a short checking `if`; otherwise bind with `.value()`.

Applied (uncommitted): 2, 3, 4 (`tray_id_opt`, `tray_opt`, `tray` reference, `GetAgv(agv_id).value()`, three named
booleans, `root_event_by_agv_opt.value()`). Build 0 warnings; scheduler 212 tests, 0 failures with recordings.

NOT applied: (1). Switching the pair hash to `volley::HashCombine` changes the recorded plan of
`RetrieveJob.QueuedRetrievesWithAgvUnderEmptyTrayInBay` (line 16: job_id 1001 -> 1002; assertions still pass). So
the plan depends on the iteration order of `remaining_edge_costs` (unordered_map keyed by AGV and tray-move index),
i.e. on the hash function. Reverted to the boost version pending Jon's decision (re-record, or keep boost, which
also matches the existing pair hash 25 lines above).

Update (Jon's decision): (1) applied too. Pair hash now `volley::HashCombine(key.first, key.second.value)`,
`<common/utils.hpp>` included. `QueuedRetrievesWithAgvUnderEmptyTrayInBay.yaml` (added by this PR) re-recorded with
Jon's approval: same 179 action nodes, same per-AGV counts (a1 34, a2 74), same summed duration (1800.88 s); only
node order and `parents`/`node_indices` references differ. Build 0 warnings; scheduler 212 tests, 0 failures with
recordings; the scenario passes 3 of 3 repeat runs. All uncommitted on `9a174e04`. Reply drafts: `pr_1065_replies.md`.
Jon: booleans take an `is_` prefix. Renamed to `is_already_assigned`, `is_reachable`, `is_on_tray_node`; 0 warnings, 212 tests pass with recordings. Still uncommitted.
Amended with Jon's approval: #1065 commit is now `77b859ab` (replaces `9a174e04`, which origin still has). Hooks passed. Needs Jon's force-push; replies not posted.
Jon force-pushed 77b859ab; on his instruction Claude posted the four replies to Dan on #1065 (2026-11-13), text as in pr_1065_replies.md.

## #1065 moved onto main after #1066 and #1061 merged (2026-11-13, done in the SW2-1215 session)

Main is `b3211d73` (#1066 and #1061 merged). #1065 conflicted only in `retrieve_job_tests.cpp`. Same method as for
#1061 (the container refuses `git rebase`): `git switch -C <branch> origin/main`, `git checkout 77b859ab -- <5 files>`,
the test inserted before `Deterministic`, `volley-in-container git commit` with the identical message. New commit
`348130d4` (parent `b3211d73`); its diff to the old `77b859ab` is exactly what main gained (12 files). Full build OK;
scheduler 216 tests, 0 failures with `SCHEDULER_CHECK_RECORDINGS=1` (first run of all three fixes' scenarios and
recordings together on the final code); clang-tidy 0 findings. Needs Jon's force-push, CI, likely re-approval.
