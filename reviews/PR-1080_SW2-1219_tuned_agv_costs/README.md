# Review: PR #1080 — [SW2-1219] Tuned agv costs

- PR: https://github.com/VolleyAutomation/volley/pull/1080 (`volleypvancamp`, `pvc/SW2-1219/tuned-agv-costs` → `main`)
- Reviewed head: `03d419888` (5 commits, 24 files, +663 / −159), base `38dfe352a` (main)
- Re-checked 2026-11-18 21:00 on new head `4af41f533` (force-push 20:15). `git range-diff` shows one change:
  `MotionCostParams::strafe.speed` default 0.6 → 0.4 (finding 6 resolved). Commit 2's body sits right after the
  header with no blank line, so `git log --oneline` shows only the header; harmless. No new threads or reviews.
  CI run 44390708280 fails the same two jobs (findings 1 and 2), with the same stall (3 of 3 runs).
- Jira SW2-1219 "Adjust cost model constants and handle restricted node speeds" (In Review). Replaces the closed #1069.
- Reviewed 2026-11-18, read-only (refs fetched as `refs/remotes/review/pr1080` and `review/pr1081`, deleted afterwards)

## Verdict

**Request changes, small ones.** The cost model itself is sound. The restricted-speed multiplier, the per-edge
run timing (`SegmentEndTimes`), the wheel-turn rule (only to or from LOCOMOTE) and the VRC gates now agree
across assignment, path search and the final trajectory. Three things stop it merging as is:
- CI is red: one unit test the PR should have updated, and the triple-pick system test. Triple pick is a
  pre-existing scheduler/VRC bug that the new timings trigger (finding 2). The draft asks the author to fix it
  in the PR or disable the test with a Jira ticket, so #1080 doesn't wait on another PR.
- The recorded scenarios were not re-recorded, although the PR changes every plan's timings.
- The planner's list of restricted node types leaves out `Lift`, which the AGV does slow down for.

## Findings (most important first)

### 1. Blocker: motion_planner unit test fails on the head, off by exactly the VRC gate time

`SafeIntervalPathPlanning.VrcMultiFloorRideUsesCoalescedCost`
(`src/planner/motion_planner/test/safe_interval_path_planning_tests.cpp:458`, asserts at 508 and 510) predates the
PR and still expects a bare carriage trapezoid (40.64 s). The last commit adds close + open gates to every
SIPP VRC ride, so the search now returns 46.64 s. The test-params defaults (`vrc_door_close = vrc_door_open = 3`)
account for the extra 6 s exactly. The new `VrcRidePaysGatesOnce` already checks the right total. Either update
the old test's expectation or delete it.

"Coalesced" here means run coalescing: a chain of edges driven without stopping (same direction, same
rotation sign, or one VRC carriage going one way) is timed as one motion with one acceleration and one
braking, not as one trapezoid per edge (`cost::CoalesceMotionRuns`, `cost_functions/src/motion_run.cpp`). It
still exists on main and on the stack (1171 shares the rule as `cost::ContinuesRun`, used by SIPP at 1171
`safe_interval_path_planning.cpp:242`). What 1252 deletes is `TimeAtDistance`, which sliced one run's
trapezoid into per-edge times. #1080 replaces that slicing with `RunEdgeEndTimes`. The test asserts a 2-floor
VRC ride costs one trapezoid over 10 m, not two over 5 m each; that part still holds, the gates are the only
difference.

```bash
gh run view 44378805522 --json jobs --jq '.jobs[]|select(.conclusion=="failure")|.name'
gh api repos/VolleyAutomation/volley/actions/jobs/135070430183/logs | grep -A4 'safe_interval_path_planning_tests.cpp:508'
```

### 2. Blocker: triple-pick system test fails on both #1080 runs, passes everywhere else

`system_single_triple_pick_retrieve` failed on `8436c5ea5` (run 44348481446) and `03d419888` (run 44378805522).
The same job passed on main and on the last 8 runs of other branches.

What happens (layout `550_w21st`, 2 AGVs, 1 VRC, retrieve of payload 4 with three trays blocking it). The plan
runs for about 40 s with alternating VRC moves (2, 1, 2, 1, 2, 1). Then the dispatcher sends the VRC a **second
move to floor 1 while it is already on floor 1**. The VRC manager logs `Already at floor '1', nothing to do`, so
no `VrcStateChanged` arrives to complete the action. The dispatcher waits on it, the AGVs sit idle ("Chillin'
while waiting for a pending order") and the test times out at 183 s. The same happens at the same point
(7th VRC goal) in both #1080 runs. On main the VRC goals always alternate floors and the log never shows
"Already at floor". The second launch (the test's teardown/retry) then logs
`Failed to assign AGVs: no AGV has a cost for any tray move`, which follows from the stuck state.

Evidence table (2026-11-18), from `gh run list --branch pvc/SW2-1219/tuned-agv-costs` and each job's log:

| Run | Head | Triple pick | Stall in log |
|---|---|---|---|
| 44390708280 | `4af41f533` (current) | failure, job 135113632672 | 7th goal to floor 1 twice, "Already at floor '1'" |
| 44378805522 | `03d419888` | failure, job 135070428229 | same |
| 44368417924 | `fd70178d6` | not run (build and prek failed) | none |
| 44348481446 | `8436c5ea5` | failure, job 134963790833 | same |
| 44357524657 | main `38dfe352a` | success, job 134994353383 | goals alternate, no "Already at floor" |

The branch name was used before by the closed #1069 (heads `f86cd7ce8`, `b0d108b74`, `1af8b1afe`, 2026-11-16), whose
triple-pick jobs passed; that was an earlier version of the change.

```bash
for r in $(gh run list --branch pvc/SW2-1219/tuned-agv-costs --limit 10 --json databaseId --jq '.[].databaseId'); do gh run view $r --json databaseId,headSha,conclusion,jobs --jq '"\(.databaseId) head=\(.headSha[:9]) triple=" + ([.jobs[]|select(.name|test("Triple pick"))|"\(.conclusion) job=\(.databaseId)"]|join(","))'; done
gh api repos/VolleyAutomation/volley/actions/jobs/135113632672/logs | grep -E 'accepted goal to floor|Already at floor|FAIL:'
```

#### Root cause (from the logs and the code, not reproduced locally)

Two pre-existing bugs, one in the scheduler and one in VRC execution. #1080's timings only trigger them; the
code involved is unchanged by the PR (`git diff origin/main review/pr1080 -- src/planner/scheduler/src/action_graph.cpp`
is the one-line `VrcDoorsDuration` rewrite, same value).

**(a) `InsertVrcActionsIntoDag` (`src/planner/scheduler/src/action_graph.cpp:74-185`) can emit a VRC command with
no ordering.** The function walks the action DAG in one topological order (`pre_vrc_order`, line 80) and simulates
the carriage floor along that walk (`vrc_simulated_floor`). For each AGV command that touches the VRC it creates an
approach move when the simulated floor is wrong (149-156) and a ride for a cross-floor move (158-176). It orders each
new VRC command after `last_vrc_action` (141-147), *unless that edge would close a cycle*:

```cpp
// Skip a cycle-closing edge: pre_vrc_order interleaves parallel branches, so this action can already
// be upstream of last_vrc_action, and the existing edges then imply the ordering.
if(last_vrc_action.contains(vrc.id) && !actions_dag.WouldCreateCycle(last_vrc_action.at(vrc.id), vrc_action)) {
  actions_dag.AddDependency(last_vrc_action.at(vrc.id), vrc_action);
}
```

A cycle means the new command is already *upstream* of `last_vrc_action`, so the existing edges make it run
**before** the last one. The floor simulation assumed **after**. From that point the simulated floors no longer
match execution. An approach move made this way has no parent at all (its only edge is approach → action, 152),
so the dispatcher can start it as soon as the plan starts. `last_vrc_action` is often the AGV command that leaves
the carriage (175), a child processed later in the walk. With two AGVs and cross-AGV edges, another AGV's command
can sit upstream of it, which is when the cycle case fires.

Evidence from run 44378805522. `GenerateNextActionGuid` hands out GUIDs in creation order, so the VRC command IDs
give the order the walk simulated:

| simulated (creation) order | 3D | 3E | 3F | 40 | 41 | 42 | 43 |
|---|---|---|---|---|---|---|---|
| requested floor | 1 | 2 | 1 | 2 | 1 (inferred) | 2 | 1 |

Executed order (`Completed leading VRC action ... node_index`): **42** (idx 0, the very first action of the plan,
carriage 0 → 2), 3D (1), 3E (7), 3F (22), 40 (27), 43 (29), then the stuck move to floor 1 (41: the only ID left,
and the alternation needs it to be floor 1). `42` ran first with nothing before it, which is the parentless-approach
case. `41` then ended up after `43`, both to floor 1. The other two runs show the same sequence of goals.

**(b) A move to the current floor never completes.** The VRC idle state treats it as "nothing to do" and returns
`Continue {}` without changing state (`src/vrc/src/sm/idle_state.cpp:71-74`). The dispatcher completes a VRC action
only when a matching `VrcStateChanged` arrives (`src/central/src/execution_state.cpp:1137-1165`). No state change
means the action stays leading forever, and every later action waits on it.

Fixes (scheduler side, Jon's area, not Paula's change):
- (a) Don't trust a skipped edge. Either simulate the floor in an order that matches execution (for example the
  planned start time of each AGV command, which the timeline already has), or fail the plan with a reason when
  `WouldCreateCycle` is true instead of emitting an unordered VRC command. A unit test: two AGVs both using the VRC
  with a cross-AGV dependency, asserting VRC commands form one chain and alternate floors.
- (b) Defence: the VRC manager should report completion for a move to the current floor, or execution should
  complete a VRC move whose `requested_floor` equals the reported floor.
- Question for the VRC owner: a parentless approach can start at plan start. Here the carriage was empty. Does the
  VRC itself refuse to move with an AGV on it or mid-boarding, or is the DAG ordering the only guard?

Not checked: the actual DAG of this plan (the scheduler doesn't log it). The cycle case is inferred from the
GUID order, not observed directly. Running the triple-pick scenario through the scheduler test harness and
printing the action DAG would confirm it.

```bash
# failing jobs of the PR head and the earlier PR run
gh run view 44378805522 --json jobs --jq '.jobs[]|select(.conclusion=="failure")|"\(.databaseId) \(.name)"'
gh run view 44348481446 --json jobs --jq '.jobs[]|select(.name|test("Triple pick"))|"\(.databaseId) \(.conclusion)"'
# the stall: a second goal to floor 1, then the VRC does nothing
gh api repos/VolleyAutomation/volley/actions/jobs/135070428229/logs | grep -E 'accepted goal to floor|Already at floor|FAIL:'
gh api repos/VolleyAutomation/volley/actions/jobs/134963790833/logs | grep -E 'accepted goal to floor|Already at floor|FAIL:'
# main (merge of #1076): goals alternate, no "Already at floor"
gh api repos/VolleyAutomation/volley/actions/jobs/134994353383/logs | grep -E 'accepted goal to floor|Already at floor'
# same test on other branches
for r in $(gh run list --limit 25 --json databaseId --jq '.[].databaseId'); do gh run view $r --json jobs,headBranch --jq '"\(.headBranch) " + ([.jobs[]|select(.name|test("Triple pick"))|.conclusion]|join(","))'; done
```

### 3. Blocker: recorded scenarios not re-recorded

No file under `src/planner/scheduler/test/scenarios/` changes. The scheduler's tests build their cost model from
`SchedulerParams {}`, so they get the `MotionCostParams` defaults, which now include
`restricted_speed_multiplier = 0.4`. The wheel-turn rule changes too, and the search state now carries the wheel
mode. Almost every recorded plan goes through a bay or a charger, so recorded `PlanResponse` timings should move.
CI doesn't set `SCHEDULER_CHECK_RECORDINGS` (`src/planner/scheduler/test/scenarios/README.md:179`), so nothing
fails, and main would be left with recordings that no longer match its planner. The README asks for a
re-record whenever a commit changes behaviour on purpose, and the diff is how reviewers see the effect (AGV
choice, routes, durations). Not verified by running; I didn't build.

```bash
git diff --stat origin/main...review/pr1080 -- src/planner/scheduler/test/scenarios     # empty
git grep -n 'SchedulerParams {}' review/pr1080 -- src/planner/scheduler/test/src | head -3
```

### 4. Medium: `Lift` nodes are missing from the planner's restricted list

`IsRestrictedVertex` (`src/planner/motion_planner/src/static_path_planning.cpp:10-18`) checks BAY, AGV_CHARGE and
BLIFT. The AGV's own rule, `IsRestrictedNode` (`src/agvhito/include/agvhito/layout_utils.hpp:12-23`), also includes
`TYPE_LIFT`, and `order.cpp:122` applies the multiplier on that basis. Lift nodes exist in `38_gramercy`, `550_w21st`,
`360_w_broadway`, `5675_pecos_all`, `5675_pecos_showcase` and `vrc_sandbox`. Edges at those nodes are driven at
0.4× and planned at full speed. The doc comments (`static_path_planning.hpp:14`, `motion_cost_model.hpp:49`) say
"lift", so this looks like an omission. One shared helper (common_ros or cost_functions) used by both agvhito and
the planner would keep the two lists in sync.

```bash
git show review/pr1080:src/agvhito/include/agvhito/layout_utils.hpp | sed -n 10,23p
git show review/pr1080:src/planner/motion_planner/src/static_path_planning.cpp | sed -n 10,18p
for f in $(git ls-tree -r --name-only review/pr1080 src/config/site_config/layouts); do n=$(git show "review/pr1080:$f" | grep -c 'type: Lift'); [ $n -gt 0 ] && echo "$n $f"; done
```

### 5. Question: the AGV's wheel mode at plan start differs between assignment and the planner

`ComputeTravelDuration` (`src/planner/scheduler/src/agv_assignment.cpp:740-749`) doesn't pass
`initial_wheel_mode`, so assignment always assumes LOCOMOTE and charges 1.75 s before a strafe-first path. The
event planner takes the mode from the AGV's last drive motion (`AgvWheelMode`, `event_trajectory_planner.cpp:147`).
For an AGV whose last move was a strafe, assignment charges a turn that the planner doesn't. It's small, but the
PR's goal is agreement between the two. Is the AGV's actual drive mode available in the garage state?

### 6. Question / nit: `MotionCostParams` strafe default still 0.6 — default fixed on `4af41f533`

The default is now 0.4. Still open: `agvctl.yaml` (below). Original note: `motion_cost_model.hpp:46` kept `strafe.speed = 0.6f` while `params.yaml:13` is now 0.4. The comment above the struct
says the defaults match `params.yaml`, and the scheduler tests use these defaults. (`agv_lift_down` 5.5 vs 6.0 and
`agv_wheel_turn` 1.5 vs 1.75 already differed on main.) Also, `src/agvhito_tools/config/agvctl.yaml:26` still says
`strafe.speed: 0.6`. Which file is the "agv config" the PR description refers to?

### 7. Question: search size with the wheel mode in the state

`SippState::operator==` and the hash now include `wheel_mode_` (`safe_interval_path_planning.hpp:53`, `:164`), so the
same (edge, interval) can be expanded once per drive mode. That's correct, because the mode changes the next edge's
cost. Was planning time on a big site (Pecos, Sunrise) compared before and after?

### 8. Nits

- `AddWaitForTraversalNeighbors` (`safe_interval_path_planning.cpp:532`) still uses `edge_durations_[edge]` without
  the gate time that `GetTraversableEdges` now adds, so for a VRC edge it can create a wait for an interval too
  short for the full ride. It's harmless (the traversal is re-checked) but inconsistent.
- `cost::MotionCostModel(motion_params_)` is built per edge in `GetTraversableEdges` and per neighbor in
  `AddTraversalNeighbors`. A member would do.
- PR description: the follow-up mentions `chugg_sequential.cpp`, now `event_trajectory_planner_sequential.cpp`
  after #1076.

## Checked and fine

- **Run timing** (`SegmentEndTimes`, `cost_functions.cpp:104-145`): forward/backward speed passes then a per-segment
  accelerate/cruise/brake profile; one segment from rest equals `Trapezoid`. Ported to Python and fuzzed 200k random
  runs (2-6 edges, mixed limits) the way SIPP charges them (first edge full trapezoid, then
  `with_edge[1] - without_edge[0]` with the carried entry speed). The smallest marginal was +0.05 s, never negative.
  The summed SIPP cost was never under the true run time; it is over in 13% of cases, which is the
  conservative error Greptile noted and the author deferred.
- **Heuristic**: edge durations and the all-pairs heuristic both use the restricted speed
  (`ComputeEdgeDurations`), and the extension costs now sit closer to the per-edge trapezoids, so the known
  inadmissibility (`scheduler.cpp:296`) shrinks rather than grows. Wheel turns and gates aren't in the heuristic,
  which keeps it lower than the true cost.
- **Wheel turns**: one rule, `MotionCostModel::RequiresWheelTurn` (to or from LOCOMOTE only), used by SIPP, by
  `ConvertPosePathToTrajectory` and by the sim. The mode carries through waits, lifts and VRC rides
  (`wheel_mode_` in `SippState`), which fixes main's gap of no turn after a wait. Both SIPP and assignment take the
  time from `agv.wheel_turn_time`.
- **VRC gates**: gate time is paid once per ride in SIPP (`VrcRidePaysGatesOnce`) and in
  `ConvertPosePathToTrajectory`. `ComputeVrcFloorTransitSeconds` (`action_graph.cpp:72`) is the same value as before,
  rewritten with `VrcDoorsDuration`.
- **Assignment**: `ComputeTravelDuration` returns `GetEnd() - start_time`, so a wheel turn before the first run counts.
  `ConvertPosePathToTrajectory` has no other non-test caller.
- **Restricted speed with load**: `min(loaded, unloaded × multiplier)`, matching agvhito `order.cpp:120-124`. VRC
  rides are not restricted.
- **Required parameters**: `agv.performance_limits.restricted_node_speed_multiplier` is declared required
  (`scheduler_ros.cpp:178`), added to `AllHaveValues` and to the test list (`scheduler_ros_tests.cpp`, 20 → 21).
  It already exists in `params.yaml:7` (agvhito reads it). No other list of these parameters exists in the repo
  (`git grep -n wheel_turn_time review/pr1080`).
- **Greptile's threads**: the VRC gate collision check is fixed (gates are now in `GetTraversableEdges`). The
  pairwise-window error is deferred as a follow-up, which is reasonable. Restricted rotation nodes are ruled
  out by layout convention, not enforced.
- **New tests** cover the multiplier, the wheel-turn pairs, per-edge run times, a mixed-speed run, a strafe start in
  SIPP and in `ConvertPosePathToTrajectory`, and VRC gates in both. There's no scheduler-level test of the
  travel-duration change, and no agvhito test of the zero-time STRAFE↔ROTATE change.

## CI

- Run 44390708280 on `4af41f533` (current head): fails `unit-tests / scheduler-motion-planner` (finding 1) and
  `system-tests / Triple pick retrieve tests` (finding 2, same stall). Everything else passes.
- Run 44378805522 on `03d419888`: same two failures.

## Existing threads (do not repeat)

- Greptile (3 threads, all resolved): VRC gate collision check (fixed), pairwise run window (deferred), restricted
  rotation nodes (layout convention).
- volleypvancamp on `params.yaml:13` (open, informational): 0.4 also drives the sim's strafe; 0.6 should come back with
  better firmware.
- No human reviews yet. Requested: volleyjgonzales, volleydambrosio, volleyjabel, volleyjlessner.

## Draft comments for Jon to post (for head `4af41f533`)

Post as one review, "Request changes" (the triple-pick test is hers to fix or disable with a ticket, so it no
longer waits on Jon). Line numbers are on `4af41f533`. Revised 2026-11-18 with the parent session's feedback: re-record command
corrected, point 1 shortened (detail in the inline), triple-pick explanation shortened (log detail kept in
finding 2 for the ticket), `agvctl.yaml` folded into the overall comment; point 2 asks her to fix or disable the test with a ticket; planning-time question dropped.

**Overall review:**

> Thanks, this is a really useful set of fixes. Restricted speeds, wheel turns and VRC gates now get the same
> treatment in assignment, the path search and the trajectory.
>
> A few comments:
> 1. `VrcMultiFloorRideUsesCoalescedCost` now includes the VRC gate times, so it fails by exactly 6 s (see
>    inline).
> 2. Triple pick fails on every CI run of this PR that reached the system tests (3 of 3), and passes on main. I don't think your change causes it: the new durations
>    expose an existing ordering problem in how the scheduler adds VRC commands (below). Could you either fix it
>    here, or disable the test for now and add a Jira ticket to address it? Happy to help either way.
> 3. The scheduler scenarios need re-recording (`RECORD_REFERENCE_OUTPUT=1` on the test binaries, then
>    `SCHEDULER_CHECK_RECORDINGS=1 poe test-pkg scheduler` to confirm; see
>    `src/planner/scheduler/test/scenarios/README.md`). This PR changes plan durations, so the updated recordings
>    belong in this PR. CI doesn't compare them, so without them main's recordings no longer match its planner.
> 4. VRC stop nodes (`TYPE_LIFT`) are missing from the restricted list (inline).
> 5. question: `src/agvhito_tools/config/agvctl.yaml` still has strafe at 0.6. Is that the AGV config the
>    description refers to, or a separate one?
>
> On triple pick: after the AGV moves are planned, the scheduler adds the VRC commands and keeps track of which
> floor the VRC will be on. Each new VRC command is meant to wait for the previous one, but in some plans that
> dependency can't be added and is skipped (`action_graph.cpp:139-147`), so a command can run earlier than
> planned. In this test the VRC ends up being sent to the floor it is already on, which never completes, so the
> AGVs wait until the test times out. The same code is on main; the new durations change the plan's order enough
> to reach this case.

**`src/planner/motion_planner/test/safe_interval_path_planning_tests.cpp:508`:**

> This test asserts that a two-floor VRC transition costs only the VRC's travel time between floors. The cost
> now also includes closing the VRC gate before the move and opening it on arrival (`vrc_door_close` +
> `vrc_door_open`, 3 s each in the test parameters), so the result is 6 s higher. `VrcRidePaysGatesOnce` covers
> the new behaviour, so this one could add `VrcDoorsDuration()` to its expected value or be removed.

**`src/planner/motion_planner/src/static_path_planning.cpp:17`:**

> agvhito's `IsRestrictedNode` (`agvhito/layout_utils.hpp`) also treats `TYPE_LIFT` nodes as restricted. These
> are the VRC stops, the node on each floor where the AGV drives onto the VRC (for example nodes 1, 8, 14, 24 and
> 34 on 550 W 21st), and the doc comment on this function lists them too. Without them, driving onto or off the
> VRC is planned at full speed but driven at 0.4×: on 550 W 21st, an unloaded locomote move between waypoint 7
> and VRC stop 8 (6.6 m) is about 11.6 s planned and 18.4 s driven. Could both sides share one helper so the lists can't drift?

**`src/planner/motion_planner/include/motion_planner/event_trajectory_planner.hpp:183`:**

> `AgvWheelMode` only reads `node`, so it can take `const Node&`.

**`src/planner/motion_planner/src/static_path_planning.cpp:33`:**

> nit: I'd avoid `*opt`, and keep `->` for inside a short `if` that checks the optional.
> Here and at `:15` (`node_opt->type`), `:38` (`transition_opt->length`, `*edge_opt`), and
> `safe_interval_path_planning.cpp:447` (`*parent_edge_opt`, `parent_transition->length`), `.value()` after the
> check reads the same and throws if the check ever moves.

**`src/planner/motion_planner/src/safe_interval_path_planning.cpp:468`:**

> nit: this comment and the one at `:247` describe what the other function does, so they go stale when either side
> changes. I'd drop this one and keep a single short line at `:247`.

**`src/planner/motion_planner/src/safe_interval_path_planning.cpp:396`:**

> nit: I'd prefer an `is_` prefix for new booleans, so they read as a statement. Most of this PR
> already does that (`is_restricted_edge`, `is_agv_loaded`, `is_vrc_ride`). A few new ones don't:
> - `needs_wheel_turn` here → `is_wheel_turn_needed`
> - `turns_wheels` (`src/agvhito/src/sim/order_parsing_utils.cpp:248`) → `is_wheel_turn_needed`
> - `restricted` (`static_path_planning.cpp:60` and `:103`, `tray_path_search.cpp:39`) → `is_restricted_edge`
> - `MotionCostModel::RequiresWheelTurn` (`motion_cost_model.hpp:94`) → `IsWheelTurnRequired`

**`src/planner/cost_functions/src/motion_cost_model.cpp`, `RequiresWheelTurn`:**

> 👍 Good to have one rule for this, shared by the search, the trajectory and the sim.

Not included (Jon's choice): asking for the run-extension cost and the VRC ride time to become shared functions
in `cost_functions` (the `RunExtension` suggestion was removed 2026-11-18), and a line on merge order (#1083
is independent; SW2-1252 and SW2-1171 will be rebased on #1080). Dropped earlier: the strafe-default comment
(fixed on `4af41f533`).

---


## Posted

2026-11-18 22:22 UTC: posted at Jon's request as review 5966142036 (CHANGES_REQUESTED) on head `4af41f533`:
https://github.com/VolleyAutomation/volley/pull/1080#pullrequestreview-5966142036. Body = the overall comment above;
7 inline comments as drafted. The test comment is anchored at `safe_interval_path_planning_tests.cpp:510` (the
test's second failing assert) instead of `:508`, because `:508` is outside the PR's diff.
Dismissed by Jon's request the same evening (message "Meant as comments, not a block"): it was posted as
Request changes by default, Jon wanted comments only. The 7 inline comments and the body stay on the PR.

## Impact on Jon's refactor (SW2-1251 → SW2-1252 → SW2-1171)

Commands: `git merge-tree --write-tree --name-only review/pr1080 <branch>`, then the conflicted tree's files;
per-commit overlap via `git diff --name-status <c>^ <c>` against the PR's file list.

### SW2-1251 `jmg/SW2-1251/traversability-mask-builder` (draft #1083, 3 commits)

**Merges clean with #1080** (`git merge-tree` reports no conflict). Shared files (`event_trajectory_planner*.cpp`,
`safe_interval_agv_planner.cpp`, `agv_assignment.cpp`) are touched in different places, and there is no semantic
overlap: masks versus costs.

### SW2-1252 `jmg/SW2-1252/best-first-search` (1 commit `aabb2428f`)

Textual conflicts, 8 files, 15 hunks:

| File | Hunks | Difficulty |
|---|---|---|
| `cost_functions.hpp`, `cost_functions.cpp` | 1 + 1 | Easy. 1252 deletes `TimeAtDistance`; #1080 adds `SpeedLimitedSegment`/`SegmentEndTimes` next to it. Take both: delete one, keep the other. |
| `motion_cost_model.hpp` | 1 | Easy. Comment removed in 1252; #1080 adds the `is_restricted_edge` parameter. Keep #1080's signature. |
| `safe_interval_agv_planner.hpp` | 1 | Easy. `using TransitionType` versus the removed `SippSolution` alias. |
| `tray_path_search.cpp` | 2 | Medium. 1252 rewrote the blocking-tray search into `FindPath`; the cost line now sits at `tray_path_search.cpp:64` (`inputs_->cost_model->Duration(transition.value())`) and needs #1080's `IsRestrictedEdge` flag. |
| `static_path_planning.hpp` / `.cpp` | 2 + 6 | **Hard (both rewrote).** 1252 replaces `ConvertPosePathToTrajectory` with `ComputePathDuration` and `GarageGraphPath` with a new search; #1080 rewrites `ConvertPosePathToTrajectory` and adds `IsRestrictedVertex/Edge`, `MakeRunEdge`, and the restricted flag in `ComputeEdgeDurations` and the pose-path search. |
| `agv_assignment.cpp` | 1 | Medium. 1252 returns `ComputePathDuration(...)`; #1080's `GetEnd() - start_time` goes away with the trajectory. |

Semantic conflicts (no conflict markers, but behaviour is lost if you take your side):
- **`ComputePathDuration`** (1252 `static_path_planning.cpp:94-101`) sums `cost_model.Duration(run)`, one trapezoid
  per run. To keep #1080's assignment costs it must time each run with `RunEdgeEndTimes` over `MakeRunEdge`s, add
  `WheelTurnDuration` between runs (starting from an initial mode), and add `VrcDoorsDuration` per VRC run. That is
  #1080's `ConvertPosePathToTrajectory` loop without the motions, so it suits your function well.
- `ComputeEdgeDurations` and the pose-path search neighbour cost in 1252 need the restricted flag (two lines, at
  1252 `static_path_planning.cpp:38` and `:60`).
- #1080 removes `MotionCostModel::Duration(const MotionRun&, CostVector&, ...)`. Check that nothing in 1252 still
  calls it (1252 calls only the plain overload, as far as the grep shows).
- `safe_interval_path_planning.cpp` auto-merges with 1252 (1252 changes only the `OnExpansion` → `IsGoal` hook), so
  #1080's SIPP changes carry over as they are at this step.

### SW2-1171 `jmg/SW2-1171/motion-failure-reasons` (3 commits on top of 1252)

`git merge-tree` against the tip: content conflicts in 11 files plus modify/delete on
`event_trajectory_planner_sequential.cpp` (deleted in 1171, edited in #1080). The SIPP and event planner were
rebuilt, so **every #1080 hunk in `safe_interval_path_planning.{hpp,cpp}`, `safe_interval_agv_planner.*` and
`event_trajectory_planner*` has to be re-implemented, not resolved**:

1. **Search state** (1171 `State` in `safe_interval_path_planning`): add `wheel_mode` (in equality and
   `StateHash`) and `entry_speed` (not in equality), carried through waits and VRC rides as #1080 does.
2. **Wheel-turn rule**: 1171's `is_drive_mode_change = IsDrive(parent_type) && IsDrive(t) && parent_type != t`
   (1171 `safe_interval_path_planning.cpp:231`) is main's old rule, keyed on the parent's *edge* type. #1080 replaces it
   with `RequiresWheelTurn(parent.GetWheelMode(), t)`: no turn STRAFE↔ROTATE, and a turn after a wait or lift
   when the mode differs. Keeping 1171's version would silently undo half of #1080.
3. **Run-extension cost**: 1171's `CruiseDuration` (`length / cruise_speed`, 1171 `:27-30`, using the new free
   `cost::VelocityLimitsFor(params, type, loaded)` from `cccf1d5e9`) is main's old cost. #1080 replaces it with the
   pairwise `RunEdgeEndTimes` window and restricted limits. The free `VelocityLimitsFor` needs #1080's
   `is_restricted_edge` parameter; `cccf1d5e9` and #1080 both rewrite the body of `VelocityLimitsFor` (conflict in
   `motion_cost_model.cpp`). Your `cost::ContinuesRun` stays the run check, and #1080 doesn't change that rule.
4. **VRC gate time in the safe-interval check**: #1080 adds it in `GetTraversableEdges`. In 1171 that is
   `FindEarliestTraversal` (`:189-210`), which uses `(*edge_durations_)[edge]` only. Note that 1171 makes a VRC
   transition event fail the plan, but SIPP may still route an AGV over VRC edges.
5. **Initial wheel mode**: #1080's `AgvWheelMode` and the `init_wheel_mode` argument of `PlanEvents` (both in the
   deleted sequential file's callers) must move into `PlanEventTrajectories` / your `AgvPlanner`.
6. **Audit**: 1171's `CommitAgvSegment` (`event_trajectory_planner.cpp:467-484`) labels any gap before a motion as a
   wheel turn. That stays true after #1080 because gate time is inside the VRC motion, not a gap.

Pre-existing in both (not for #1080): the wheel-turn shift moves the motion `wheel_turn` later than the window
`GetTraversableEdges` / `FindEarliestTraversal` checked, so the last `wheel_turn` seconds of the edge and the
arrival are never checked against the safe-interval table (main and #1080 `shifted_interval`, 1171 `:247-248`).
#1080 makes turns after waits possible, so it happens more often. Worth a ticket once the stack lands.

### Recordings

Neither #1080 nor the stack touches `test/scenarios/`. The stack's parity claim ("every recorded plan is
identical" with `SCHEDULER_CHECK_RECORDINGS=1`, `SW2-1171_motion_failure_reasons/pr_descriptions_stacked.md:43,156,218`)
holds against main's current recordings.
- **If #1080 re-records before merging (asked above):** rebase the stack and re-run the parity check against the new
  recordings. Any difference after porting the six items above means the port is wrong, so the recordings
  double as the test of the port. Nothing to re-record on your side.
- **If #1080 merges without re-recording:** main's recordings are stale. Re-record on main first (or ask Paula for a
  follow-up), in a commit of its own, before the stack's parity check means anything.
- The PR texts for 1252 and 1171 say "no behaviour change" and "recorded plans identical". Both stay true only
  relative to the post-#1080 main.

### Recommended order

1. **SW2-1251 (#1083)**: independent of #1080; merge whenever it's reviewed.
2. **#1080**, after CI is green, the `Lift` fix, and the scenarios re-recorded in the PR.
3. **SW2-1252**, then **SW2-1171**, rebased on it, with the ports above.

Why #1080 before the rest of the stack: it is a behaviour change that is nearly ready and fixes a visible product
gap (retrieve arrival estimates). 1252 and 1171 are no-behaviour-change refactors (+1840/−2701 and +2642/−4817)
that aren't opened yet. Porting six well-defined rules into code you wrote is cheaper and safer than asking for
#1080 to be redone inside a SIPP and event planner rewrite that nobody else has read yet, and the parity check then
verifies your port. The cost to you: one hard file in 1252 (`static_path_planning.cpp` → `ComputePathDuration`)
and the SIPP/event-planner items 1-5 in 1171.

### What to ask for in #1080 now (makes the rebase cheap)

- Re-record the scheduler scenarios as part of the PR (also a blocker for #1080 itself).
- Keep each rule in `cost_functions` as a pure function that takes params, not inside SIPP. That includes
  restricted-node classification (a shared `IsRestrictedNode`-style helper, which also fixes `Lift`), the
  pairwise extension cost, and VRC ride time with gates. Then 1171's SIPP and 1252's `ComputePathDuration` call
  the same function. For example, `ExtensionDuration(params, type, prev_edge, curr_edge, entry_speed) -> {cost, exit_speed}`
  in place of the inline block in `AddTraversalNeighbors`.
- Optionally, a `VelocityLimitsFor` free function with the restricted flag, matching `cccf1d5e9`. Only if she's
  touching it anyway; otherwise it's your conflict to take.

---

## PR #1081 ([SW2-1098] flattened bay states) — scheduler overlap only

Head `e9893f40c`, 47 files. `BayReport.msg` renumbers states. `READY_TO_RETRIEVE = 2` and `READY_TO_INSERT = 3`
keep their numbers. `VEHICLE_INSERTED = 9` becomes `AWAITING_INSERT_JOB = 4`. `PROCESSING_INSERT/RETRIEVE` are
replaced by 5 + 5 new states.

| Place | Change | Mechanical? |
|---|---|---|
| `job_expansion.cpp:226, 457, 787, 923` | `STATE_VEHICLE_INSERTED` → `STATE_AWAITING_INSERT_JOB` (plus one message) | yes |
| `planner_core/src/schedule_events.cpp:63-64` | same rename | yes |
| `bay_rebalancing.cpp` `ClassifyBay` | `PROCESSING_INSERT` → 5 insert states, `PROCESSING_RETRIEVE` → 5 retrieve states, explicit NOT_USABLE list; adds `TODO(PVC): test this thoroughly in the garage` | mapping, not a rename: check the 10-state split |
| 16 scenario initial states | `state: 9 # vehicle inserted` → `state: 4 # awaiting insert job` | yes; no recorded output contains a bay state number |
| `agv_assignment_tests.cpp:317` | comment only | yes |
| `common_ros/src/garage_safety_checker.cpp` | `bay_is_idle` now also true for `TRANSITIONING_TO_PROCESSING_RETRIEVE` and `TRANSITIONING_TO_INSERT` | **not mechanical**, a safety behaviour change; outside the scheduler, but next to SW2-1211's area |

Jon's branches: `jmg/SW2-1284/blift-idle-agv-deadlock` (now `d18cf7cb7`, the rewrite of `ce0200ae4`) only
compares with `STATE_READY_TO_RETRIEVE`, and its new scenario uses states 2 and 3. It merges clean with #1081.
SW2-1171 and `jmg/SW2-1211/check-before-mutating` also merge clean with #1081, and #1080 and #1081 don't overlap.

```bash
git diff origin/main...review/pr1081 -- src/interfaces/interfaces/msg/BayReport.msg src/planner src/common_ros/src/garage_safety_checker.cpp
git merge-tree --write-tree --name-only review/pr1081 jmg/SW2-1284/blift-idle-agv-deadlock
```

## Not checked

- Nothing built or run locally; no `SCHEDULER_CHECK_RECORDINGS=1` run, so "recordings move" (finding 3) is inferred
  from the code, not observed.
- Root cause of the triple-pick failure (finding 2).
- Planning time with the larger SIPP state space (finding 7).
- Whether the real AGV pauses on STRAFE↔ROTATE (the sim now says no).
- The non-planner parts of #1081 (bay state machine, central, sim).

## State check, 2026-11-19

- Head still `4af41f533` (pushed 2026-11-18 20:15 UTC, before the review); nothing new pushed. 4 commits behind main.
- Paula replied to 2 threads, changes not pushed yet:
  - VRC stops (reply on Jacob's thread 4621360756): helper moved to layout.cpp, shared with agvhito; `IsRestrictedVertex` calls it.
  - VRC gate times test (4621680164): "added door transition times".
- No reply yet on: triple pick, re-record, agvctl.yaml strafe question, `const Node&`, and the 3 nits.
- CI on 4af41f533 (run 44390708280): fails Triple pick retrieve and scheduler-motion-planner unit tests; everything else passes.

## Recheck, 2026-11-19 ~23:50 UTC: new head 40ee43cda (rebased on main, 0 behind)

- Fixed: VRC stops (new `volley::IsRestrictedNode` in common_ros/layout.cpp, agvhito copy removed, `IsRestrictedVertex` calls it);
  gate test (`VrcMultiFloorRideUsesCoalescedCost` adds `VrcDoorsDuration()`, plus new `VrcRidePaysGatesOnce`);
  `const Node&`; optional access in static_path_planning.cpp; stale comment at :468 removed (:247 kept);
  `is_` names (`is_wheel_turn_needed`, `IsWheelTurnRequired`); strafe speed 0.6 -> 0.4 in params.yaml (answers the agvctl question).
- New: loaded + restricted takes the lower speed instead of multiplying (commit 53f4a26ab); action_graph uses `VrcDoorsDuration()` (same value).
- Left: `restricted` local in tray_path_search.cpp:39; no recordings re-recorded; InsertVrcActionsIntoDag cycle-skip untouched, so triple pick
  likely still fails; no replies on triple pick or recordings.
- CI run 44640893201 started on the new head.
- CI run 44640893201 on 40ee43cda passed, triple pick included (job 135975036825). Not a fix: no commit on the branch or
  from main touches action_graph.cpp's cycle-skip, vrc/ or execution_state.cpp. The old failing log (job 135113632672)
  has the VRC "Already at floor" no-op once; the passing log has none. The new timings (strafe 0.4, loaded+restricted
  min, VRC stops restricted) change the plan so the bad ordering no longer happens in this test. The bug is still latent.
- Local run, 2026-11-19, worktree of 40ee43cda in container /tmp (removed after), `colcon test --packages-select scheduler scheduler_advanced_tests`:
  plain 153 tests, 0 failures; with SCHEDULER_CHECK_RECORDINGS=1, 64 failures, all "recorded output of <scenario>.yaml differ"
  (charge, bay, retrieve, insert, tray assignment, move, repark, clear waypoints jobs). Same check on main base 482e0a947: 0 failures.
  So the PR's cost changes move 64 recordings; they need re-recording in this PR.
