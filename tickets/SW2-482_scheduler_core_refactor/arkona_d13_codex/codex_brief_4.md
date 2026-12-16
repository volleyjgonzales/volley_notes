# Round 4: prototype 2 verified, one regression and some large plan changes to explain

Verified on my build (your uncommitted patch, unchanged): plans 40 and 145 plan (103 and 130 commands), 226
still fails, scheduler tests pass, one recorded scenario changes (QueuedRetrievesWithAgvUnderEmptyTrayInBay,
167 -> 156 moves).

I then replayed every request that had SUCCEEDED in the two failing sims (dumped under
`/home/jon-gonzales/volley/artifacts/sw2_arkona_test/d13_replay/all_drain10/` and `all_fill05/`, files
`plan_NNNN_request.yaml` / `_response.yaml`; results in `proto2_all_drain10.txt`, `proto2_all_fill05.txt`,
node logs in `proto2_all_drain10/`, `proto2_all_fill05/`, replayed outputs `plan_NNNN_replayed.yaml` there).
Drain uses the ratio-1.0 params (`artifacts/sw2_1284/scheduler_params_main.yaml`), fill the ratio-0.5 ones
(`scheduler_params_main_r05.yaml`).

- Drain: 226 requests, 205 identical, 21 different, ONE NEW FAILURE: plan 135, recorded 145 commands, now
  "Safe interval path planning failed from 230@90 to goal collision id 3, target 226@90 (Discovered:
  13565312, Expanded: 5000000, Lowered cost: 28, ...)" for `AGV_MOVE a2 230@90 -> 226@90`.
- Fill: 241 requests, 224 identical, 17 different, no new failure, but large command-count changes:
  plan 95 201 -> 36, 106 222 -> 39, 144 144 -> 33, 216 317 -> 199, and 80 32 -> 94, 58 22 -> 45.

## Task
1. Explain plan 135's new failure (which dependency your change dropped or which route it now takes) and fix
   it without losing 40 and 145. If the fix is to keep a dependency your change removed, say which rule
   decides.
2. For the large fill changes, determine whether a job is no longer planned (compare `scheduled_jobs` and
   their notes between `_response.yaml` and `_replayed.yaml`), or the plan is genuinely shorter/longer, and
   why. Shorter with all jobs planned is fine; a job silently deferred or a much longer plan is not.
3. Re-run the whole drain and fill sets yourself after the change and report: identical / different / failed
   counts, every request whose command count changes by more than 20%, and whether all jobs are planned.
4. Same constraints as before: smallest correct change, house style, uncommitted edits in this worktree only,
   builds only in your scratch area in the container, nothing in `/home/jon-gonzales/volley` modified.

Report under 450 words.
